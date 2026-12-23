#!/usr/bin/env node
'use strict';
/*
 * Cờ Vua Master – external control agent.
 *
 * A headless peer that speaks the app's own LAN-room protocol (WebSocket, port 47600) and exposes a
 * local HTTP API (default 127.0.0.1:47610) so an external script / Claude Code can:
 *   open a virtual room or join one, read the board, take PNG screenshots, list moves, validate moves,
 *   play moves, see check/checkmate/forced moves, get Stockfish analysis and per-move classification
 *   (brilliant, great, best, mistake, blunder ...), chat, resign, offer/accept draws, and play at a given Elo.
 *
 *   node agent/agent.js            start the API server
 *   node agent/covua.js <command>  command line client (see README)
 */
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { Chess, Core, Analysis, Insight, book, Pos } = require('./lib');
const { Engine } = require('./engine');
const Render = require('./render');

const HTTP_PORT = +process.env.COVUA_AGENT_PORT || 47610;
const RELAY_PORT = +process.env.COVUA_RELAY_PORT || 47600;
const AGENT_NAME = process.env.COVUA_AGENT_NAME || 'Claude';
const ROOT = path.join(__dirname, '..');
const PN = 'PNBRQK';
const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const rnd = (a, b) => a + Math.random() * (b - a);
const colName = c => (c === 0 ? 'white' : 'black');

/* ------------------------------------------------------------------ engines */
const ENG = { play: new Engine('play'), an: new Engine('analysis') };

/* ------------------------------------------------------------------ session state */
const BOOT = uid();
const S = {
  phase: 'idle',            // idle | hosting | joining | playing | over
  ws: null, role: null, token: null, roomId: null, relayIp: '127.0.0.1',
  hostCfg: null, joinInfo: null, retry: null, peerOff: false,
  events: [], evN: 0, waiters: [],
  chat: [], chatRead: 0,
  autoplay: { on: false, elo: null },
  game: null, lastGame: null,
  agentElo: 1500,
  playToken: 0, playing: false,
  an: new Map(), anQueue: Promise.resolve(),
};

function emit(type, data = {}) {
  const e = { n: ++S.evN, t: Date.now(), type, ...data };
  S.events.push(e); if (S.events.length > 600) S.events.shift();
  const w = S.waiters; S.waiters = [];
  for (const f of w) f();
  return e;
}

/* ------------------------------------------------------------------ game model */
function newGame(c) {
  const pos = c.fen ? Pos.fromFEN(c.fen) : Pos.start();
  const g = {
    gid: c.gid, me: c.me, oppName: c.oppName, oppElo: c.oppElo, time: c.time, inc: c.inc, fen0: c.fen || null,
    pos, fens: [pos.toFEN()], keys: [pos.key()], plies: [], over: false, result: null, opening: '',
    clock: { ms: [c.time * 1000, c.time * 1000], inc: c.inc, active: null, last: 0 }, timed: c.time > 0,
    turnStart: Date.now(), startedAt: Date.now(), drawOffer: null, undoReq: null, peerGone: false,
  };
  return g;
}
function canMate(pos, color) {
  let minors = 0;
  for (let i = 0; i < 128; i++) {
    if (i & 0x88) { i += 7; continue; }
    const v = pos.b[i]; if (!v || ((v & 8) >> 3) !== color) continue; const t = v & 7;
    if (t === 1 || t === 4 || t === 5) return true; if (t === 2 || t === 3) minors++;
  }
  return minors >= 2;
}
function detectEnd(g) {
  const pos = g.pos, legal = pos.legal();
  if (!legal.length) return pos.inCheck() ? { winner: 1 - pos.turn, reason: 'checkmate' } : { winner: null, reason: 'stalemate' };
  if (pos.insufficient()) return { winner: null, reason: 'insufficient' };
  if (pos.dead()) return { winner: null, reason: 'dead' };
  if (pos.half >= 100) return { winner: null, reason: 'fifty' };
  const k = g.keys[g.keys.length - 1]; let n = 0; for (const x of g.keys) if (x === k) n++;
  if (n >= 3) return { winner: null, reason: 'threefold' };
  return null;
}
function tickClock(g) {
  if (!g.timed || g.clock.active == null) return;
  const now = Date.now(); g.clock.ms[g.clock.active] -= now - g.clock.last; g.clock.last = now;
}
function liveClocks(g) {
  if (g.timed && !g.over) tickClock(g);
  return g.timed ? { white: Math.max(0, Math.round(g.clock.ms[0])), black: Math.max(0, Math.round(g.clock.ms[1])), active: g.clock.active == null ? null : colName(g.clock.active), incSec: g.clock.inc } : null;
}

/* applies a legal move object, records it, detects the end. returns the record */
function applyMove(g, m, by) {
  const pos = g.pos, color = pos.turn;
  const keyBefore = pos.key(), fenBefore = pos.toFEN();
  const san = pos.san(m), uci = pos.uci(m);
  const piece = PN[(m.p & 7) - 1], captured = m.c ? PN[(m.c & 7) - 1] : null;
  const ba = book.moves.get(keyBefore); const isBook = !!(ba && ba.some(e => e.uci === uci));
  if (g.timed && g.clock.active != null) { tickClock(g); g.clock.ms[color] += g.clock.inc * 1000; }
  const timeMs = Date.now() - g.turnStart;
  pos.make(m);
  const check = pos.inCheck();
  const rec = {
    i: g.plies.length + 1, color, by, uci, san, piece, captured, fenBefore, fenAfter: pos.toFEN(), timeMs,
    isCheck: check, isMate: false, isCastle: !!(m.fl & 6), isPromo: !!m.pr, book: isBook,
    clockLeft: g.timed ? Math.round(g.clock.ms[color]) : null, cls: null,
  };
  g.plies.push(rec); g.fens.push(rec.fenAfter); g.keys.push(pos.key());
  g.turnStart = Date.now();
  if (g.timed && g.plies.length >= 2) { g.clock.active = pos.turn; g.clock.last = Date.now(); }
  const nm = book.names.get(pos.key()); if (nm) g.opening = nm;
  const end = detectEnd(g);
  rec.isMate = !!(end && end.reason === 'checkmate');
  return { rec, end };
}
function endGame(g, res) {
  if (g.over) return;
  tickClock(g); g.clock.active = null; g.over = true; g.result = res;
  S.phase = 'over'; S.playToken++;
  emit('game_over', { result: resultView(g), pgn: pgnOf(g) });
  sendRaw({ t: 'bye' });
  closeSock();
}
const REASONS = { dead: 'Thế cờ chết', checkmate: 'Chiếu hết', resign: 'Đầu hàng', timeout: 'Hết giờ', stalemate: 'Hết nước đi (hòa pat)', insufficient: 'Không đủ quân chiếu hết', fifty: 'Luật 50 nước', threefold: 'Lặp thế 3 lần', agreement: 'Hai bên thỏa thuận hòa', left: 'Đối thủ rời phòng' };
function resultView(g) {
  const r = g.result; if (!r) return null;
  return { winner: r.winner == null ? null : (r.winner === g.me ? 'me' : 'opp'), winnerColor: r.winner == null ? null : colName(r.winner), reason: r.reason, text: REASONS[r.reason] || r.reason, abandoned: !!r.abandoned };
}

/* ------------------------------------------------------------------ relay connection */
function sendRaw(o) { try { if (S.ws && S.ws.readyState === 1) { S.ws.send(JSON.stringify(o)); return true; } } catch (e) { /* ignore */ } return false; }
function closeSock() { const w = S.ws; S.ws = null; try { w && w.close(); } catch (e) { /* ignore */ } }
function connect(ip) {
  return new Promise((res, rej) => {
    let ws; try { ws = new WebSocket(`ws://${ip}:${RELAY_PORT}/ws`); } catch (e) { rej(e); return; }
    const to = setTimeout(() => { try { ws.close(); } catch (e) { /* ignore */ } rej(new Error('timeout kết nối relay')); }, 3000);
    ws.onopen = () => { clearTimeout(to); res(ws); };
    ws.onerror = () => { clearTimeout(to); rej(new Error('không kết nối được relay ' + ip + ':' + RELAY_PORT)); };
  });
}
function attach(ws) {
  S.ws = ws;
  ws.onmessage = e => { let j; try { j = JSON.parse(e.data); } catch (x) { return; } onMsg(j).catch(err => emit('error', { message: String(err && err.message || err) })); };
  ws.onclose = () => {
    if (S.ws !== ws) return; S.ws = null;
    const g = S.game;
    if (g && !g.over && S.token) reconnect(); else if (S.phase === 'hosting' || S.phase === 'joining') { S.phase = 'idle'; emit('room_closed'); }
  };
}
function reconnect() {
  if (S.retry) return; const t0 = Date.now(); S.peerOff = true;
  emit('connection_lost');
  const tick = async () => {
    const g = S.game;
    if (!g || g.over || Date.now() - t0 > 90000) { S.retry = null; if (g && !g.over) { g.result = null; endGameAbandon(g); } return; }
    try { const ws = await connect(S.relayIp); attach(ws); sendRaw({ t: 'resume', room: S.roomId, token: S.token, role: S.role }); } catch (e) { /* retry */ }
    S.retry = setTimeout(tick, 2000);
  };
  S.retry = setTimeout(tick, 500);
}
function endGameAbandon(g) { endGame(g, { winner: null, reason: 'left', abandoned: true }); }

async function onMsg(j) {
  const t = j.t;
  if (t === 'err') { emit('error', { message: 'relay: ' + j.c }); if (j.c === 'gone' && S.retry) { clearTimeout(S.retry); S.retry = null; const g = S.game; if (g && !g.over) endGameAbandon(g); } if (S.phase === 'joining') { S.phase = 'idle'; closeSock(); } return; }
  if (t === 'hosted') { S.token = j.token || null; emit('room_open', { room: S.hostCfg.meta, ip: j.ip }); return; }
  if (t === 'resumed') { clearTimeout(S.retry); S.retry = null; S.peerOff = false; emit('connection_restored'); const g = S.game; if (g) sendRaw({ t: 'sync', moves: g.plies.map(p => p.uci) }); return; }
  if (t === 'peer_off') { S.peerOff = true; emit('peer_disconnected'); return; }
  if (t === 'peer_on') { S.peerOff = false; emit('peer_reconnected'); const g = S.game; if (g) sendRaw({ t: 'sync', moves: g.plies.map(p => p.uci) }); return; }
  if (t === 'guest') { // we host and somebody joined
    const c = S.hostCfg; if (!c || S.phase !== 'hosting') return;
    const hostColor = c.color === 'r' ? (Math.random() < .5 ? 'w' : 'b') : c.color;
    const gid = uid();
    sendRaw({ t: 'start', fen: c.meta.fen, pname: c.meta.pname, gid, hostColor, time: c.time, inc: c.inc, name: AGENT_NAME, elo: S.agentElo, moves: [], clk: null, resume: false });
    beginGame({ gid, me: hostColor === 'w' ? 0 : 1, oppName: j.name || 'Player', oppElo: j.elo || null, time: c.time, inc: c.inc, fen: c.meta.fen });
    return;
  }
  if (t === 'joined') { S.token = j.token || null; S.roomId = j.room && j.room.id; S.phase = 'joining'; emit('joined_room', { room: j.room }); return; }
  if (t === 'start') { // we joined; host starts
    const myColor = j.hostColor === 'w' ? 'b' : 'w';
    sendRaw({ t: 'adopt', moves: j.moves || [], clk: j.clk || null });
    beginGame({ gid: j.gid, me: myColor === 'w' ? 0 : 1, oppName: j.name || 'Player', oppElo: j.elo || null, time: j.time, inc: j.inc, fen: j.fen || null, moves: j.moves || [], clk: j.clk });
    return;
  }
  if (t === 'chat') {
    if (typeof j.text !== 'string' || !j.text.trim()) return;
    const id = String(j.id || uid()); if (S.chat.some(m => m.id === id)) return;
    const m = { id, from: 'opp', text: j.text.slice(0, 300), ts: Date.now() }; S.chat.push(m); if (S.chat.length > 500) S.chat.shift();
    emit('chat', { id, text: m.text }); return;
  }
  const g = S.game; if (!g || g.over) return;
  if (t === 'sync') { // opponent has moves we lack
    const rm = j.moves || [];
    for (let i = g.plies.length; i < rm.length; i++) { const m = g.pos.legal().find(x => g.pos.uci(x) === rm[i]); if (!m) break; await handleMove(g, m, 'opp', null); if (g.over) break; }
    return;
  }
  if (t === 'move') {
    if (j.raw) { emit('unsupported', { message: 'đối thủ dùng nước đi đặc biệt (raw) — agent không hỗ trợ' }); return; }
    const m = g.pos.legal().find(x => g.pos.uci(x) === j.uci);
    if (!m) { emit('error', { message: 'đối thủ gửi nước không hợp lệ: ' + j.uci }); return; }
    if (g.pos.turn === g.me) { emit('error', { message: 'đối thủ đi khi chưa tới lượt: ' + j.uci }); return; }
    await handleMove(g, m, 'opp', j.ms); return;
  }
  if (t === 'resign') { endGame(g, { winner: g.me, reason: 'resign' }); return; }
  if (t === 'drawReq') { g.drawOffer = 'opp'; emit('draw_offer'); return; }
  if (t === 'drawAcc') { if (g.drawOffer === 'me') endGame(g, { winner: null, reason: 'agreement' }); return; }
  if (t === 'drawDec') { g.drawOffer = null; emit('draw_declined'); return; }
  if (t === 'undoReq') { g.undoReq = { from: 'opp', k: j.k, n: j.n }; emit('undo_request', { k: j.k, atPlies: j.n }); return; }
  if (t === 'undoAcc') { if (g.undoReq && g.undoReq.from === 'me' && g.plies.length === j.n) undoPlies(g, j.k); g.undoReq = null; return; }
  if (t === 'undoDec') { g.undoReq = null; emit('undo_declined'); return; }
  if (t === 'left') { if (!g.over) { endGameAbandon(g); } return; }
}

/* ------------------------------------------------------------------ game flow */
function beginGame(c) {
  const g = newGame(c); S.game = g; S.phase = 'playing'; S.peerOff = false; S.chatRead = S.chat.length; S.playToken++;
  S.anQueue = Promise.resolve();
  if (c.moves && c.moves.length) for (const u of c.moves) { const m = g.pos.legal().find(x => g.pos.uci(x) === u); if (!m) break; applyMove(g, m, 'opp'); }
  if (c.clk && g.timed) g.clock.ms = [c.clk[0], c.clk[1]];
  emit('game_start', { me: colName(g.me), opp: { name: g.oppName, elo: g.oppElo }, time: g.time, inc: g.inc });
  queueReview(g);
  maybeAutoplay();
}
async function handleMove(g, m, by, remoteMs, afterApply) {
  const { rec, end } = applyMove(g, m, by);
  if (afterApply) afterApply(rec); // must reach the opponent before a possible 'bye'
  if (by === 'opp' && remoteMs != null && g.timed) g.clock.ms[1 - g.me] = remoteMs;
  g.drawOffer = null;
  emit(by === 'opp' ? 'opp_move' : 'my_move', { move: summarizePly(rec), fen: rec.fenAfter, check: rec.isCheck, checkmate: rec.isMate });
  queueReview(g);
  if (end) { endGame(g, end); return rec; }
  maybeAutoplay();
  return rec;
}
function undoPlies(g, k) {
  if (!k || k > g.plies.length) return;
  S.playToken++;
  g.plies.length -= k; g.fens.length = g.plies.length + 1; g.keys.length = g.plies.length + 1;
  g.pos = Pos.fromFEN(g.fens[g.fens.length - 1]); g.turnStart = Date.now();
  if (g.timed) { g.clock.active = g.plies.length >= 2 ? g.pos.turn : null; g.clock.last = Date.now(); }
  emit('undo_done', { k, plies: g.plies.length });
  maybeAutoplay();
}
setInterval(() => { // flag detection (same rule as the app)
  const g = S.game; if (!g || g.over || !g.timed || g.clock.active == null || S.peerOff) return;
  tickClock(g); const c = g.clock.active;
  if (g.clock.ms[c] <= 0) {
    g.clock.ms[c] = 0; const w = 1 - c;
    endGame(g, canMate(g.pos, w) ? { winner: w, reason: 'timeout' } : { winner: null, reason: 'timeout', flagged: c });
  }
}, 250).unref();

/* ------------------------------------------------------------------ analysis */
const wp = Core.wp;
function aKey(fen, depth, mpv) { return fen.split(' ').slice(0, 4).join(' ') + '|' + depth + '|' + mpv; }
async function analyzeFen(fen, o = {}) {
  const depth = o.depth || 12, mpv = o.multipv || 3;
  const key = aKey(fen, depth, mpv); if (S.an.has(key)) return S.an.get(key);
  const p = Pos.fromFEN(fen); const legal = p.legal();
  let A;
  if (!legal.length) A = Analysis.termAnalysis(p);
  else {
    const r = await ENG.an.analyze({ fen, depth, multipv: Math.min(mpv, legal.length), movetime: o.movetime || 2500 });
    A = { lines: r.lines, depth: r.depth };
  }
  S.an.set(key, A); if (S.an.size > 800) S.an.delete(S.an.keys().next().value);
  return A;
}
const REVIEW = { depth: 12, multipv: 3 };
async function reviewPly(g, i) { // i = index in g.plies
  const rec = g.plies[i]; if (!rec || rec.cls) return rec;
  const A0 = await analyzeFen(rec.fenBefore, REVIEW), A1 = await analyzeFen(rec.fenAfter, REVIEW);
  if (g.plies[i] !== rec) return rec; // undone meanwhile
  const prev = g.plies[i - 1];
  const r = Analysis.classifyMove({ uci: rec.uci, fenBefore: rec.fenBefore, piece: rec.piece, isPromo: rec.isPromo, book: rec.book }, A0, A1, prev && prev.loss != null ? prev.loss : 0);
  Object.assign(rec, { cls: r.cls, loss: r.loss, bestUci: r.bestUci, bestSan: r.bestSan, wPlayed: Math.round(r.wPlayed), wBest: Math.round(r.wBest), sac: r.sac });
  const top = A1.lines && A1.lines[0];
  rec.evalAfter = A1.terminal ? { cp: A1.terminal === 'mate' ? -10000 : 0, mate: A1.terminal === 'mate' ? 0 : undefined } : (top ? { cp: toWhite(top.cp, rec.fenAfter), mate: top.mate != null ? toWhiteMate(top.mate, rec.fenAfter) : undefined } : null);
  return rec;
}
function toWhite(cp, fen) { return fen.split(' ')[1] === 'w' ? cp : -cp; }
function toWhiteMate(m, fen) { return fen.split(' ')[1] === 'w' ? m : -m; }
function queueReview(g) {
  S.anQueue = S.anQueue.then(async () => {
    for (let i = 0; i < g.plies.length; i++) { if (g.plies[i].cls) continue; try { await reviewPly(g, i); } catch (e) { emit('error', { message: 'review: ' + e.message }); break; } }
  }).catch(() => {});
  return S.anQueue;
}

/* position facts incl. forced-move detection */
async function positionInfo(g, o = {}) {
  const pos = g.pos, fen = pos.toFEN(), legal = pos.legal();
  const info = { fen, turn: colName(pos.turn), inCheck: pos.inCheck(), legalCount: legal.length, forced: { legalOnly: legal.length === 1, onlyGoodMove: false, reason: null } };
  if (!legal.length) { info.terminal = pos.inCheck() ? 'checkmate' : 'stalemate'; return info; }
  const A = await analyzeFen(fen, { depth: o.depth || 14, multipv: Math.max(2, o.multipv || 3), movetime: o.movetime || 4000 });
  const lines = (A.lines || []).map(l => ({ move: l.move, san: sanOf(pos, l.move), cp: l.cp, cpWhite: toWhite(l.cp, fen), mate: l.mate, winPct: Math.round(wp(l.cp) * 10) / 10, depth: l.depth, pv: sanLine(fen, l.pv.slice(0, 8)) }));
  info.depth = A.depth; info.lines = lines; info.best = lines[0] || null;
  if (lines[0]) {
    info.evalWhiteCp = lines[0].cpWhite; info.mate = lines[0].mate != null ? toWhiteMate(lines[0].mate, fen) : null;
    info.winPctForSideToMove = lines[0].winPct;
    if (lines[1]) {
      const gap = wp(lines[0].cp) - wp(lines[1].cp);
      if (gap >= 25 || (lines[0].mate > 0 && !(lines[1].mate > 0))) { info.forced.onlyGoodMove = true; info.forced.reason = 'mọi nước khác thua rõ rệt (chênh win% ' + Math.round(gap) + ')'; }
    }
    if (legal.length === 1) info.forced.reason = 'chỉ có 1 nước đi hợp lệ' + (info.inCheck ? ' (đang bị chiếu)' : '');
  }
  return info;
}
function sanOf(pos, uci) { try { const m = pos.fromUci(uci); return m ? pos.san(m) : uci; } catch (e) { return uci; } }
function sanLine(fen, ucis) { const p = Pos.fromFEN(fen), out = []; for (const u of ucis) { const m = p.fromUci(u); if (!m) break; out.push(p.san(m)); p.make(m); } return out; }

/* ------------------------------------------------------------------ playing at a given Elo */
function weightedPick(arr, wf) { let tot = 0; const ws = arr.map(x => { const w = Math.max(0, wf(x)); tot += w; return w; }); if (tot <= 0) return arr[Math.floor(Math.random() * arr.length)]; let r = Math.random() * tot; for (let i = 0; i < arr.length; i++) { r -= ws[i]; if (r <= 0) return arr[i]; } return arr[arr.length - 1]; }
const uciOf = m => Chess.sqName(m.f) + Chess.sqName(m.t) + (m.pr ? 'nbrq'[m.pr - 2] : '');
/* ChessBot error model from the app (blunders / softmax over multipv / capture greed) */
function humanPick(P, lines, legal) {
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const cands = lines.filter(l => l.move).map(l => ({ uci: l.move, w: wp(l.cp) }));
  if (!cands.length) return uciOf(pick(legal));
  cands.sort((a, b) => b.w - a.w); const best = cands[0];
  if (P.pCapture > 0 && Math.random() < P.pCapture) { const caps = legal.filter(m => m.c); if (caps.length) return uciOf(weightedPick(caps, m => 1 + Chess.VAL[m.c & 7])); }
  let pB = P.pBlunder;
  if (P.elo >= 900) { const bm = legal.find(m => uciOf(m) === best.uci), second = cands[1]; if (bm && bm.c && Chess.VAL[bm.c & 7] >= 3 && (!second || best.w - second.w >= 18)) pB *= P.elo >= 1200 ? .12 : .3; }
  if (pB > 0 && Math.random() < Math.min(.9, pB)) {
    if (P.elo < 450 && Math.random() < .65) return uciOf(pick(legal));
    const bad = cands.filter(c => best.w - c.w >= 14);
    const sel = bad.length ? weightedPick(bad, c => Math.exp(-(best.w - c.w) / 45)) : (cands.length > 1 ? pick(cands.slice(1)) : cands[0]);
    return sel.uci;
  }
  let sel = best; if (P.temp > 0 && cands.length > 1) sel = weightedPick(cands, c => Math.exp((c.w - best.w) / P.temp));
  return sel.uci;
}
/* returns {uci, san, elo, source} ; elo null/>=3190 -> full strength */
async function chooseMove(g, elo, budgetMs) {
  const pos = g.pos, fen = pos.toFEN(), legal = pos.legal();
  if (!legal.length) return null;
  if (legal.length === 1) return { uci: uciOf(legal[0]), san: pos.san(legal[0]), elo, source: 'only-move' };
  const t = Math.max(120, Math.min(budgetMs || 1500, 1500));
  let uci, source;
  if (!elo || elo >= 3190) { const r = await ENG.play.analyze({ fen, movetime: Math.min(t, 1500), depth: 22 }); uci = r.best; source = 'stockfish-full'; }
  else if (elo >= 1320) { const r = await ENG.play.analyze({ fen, movetime: Math.min(t, 700), elo }); uci = r.best; source = 'stockfish-uci-elo'; }
  else {
    const P = Core.botParams(elo);
    const arr = book.moves.get(pos.key());
    if (arr && arr.length && g.plies.length < P.bookPlies && Math.random() < P.pBook) {
      const pool = arr.filter(e => !e.x || P.elo < 1100);
      if (pool.length) { const e = weightedPick(pool, x => x.w); if (legal.find(m => uciOf(m) === e.uci)) return { uci: e.uci, san: sanOf(pos, e.uci), elo, source: 'book' }; }
    }
    const r = await ENG.play.analyze({ fen, depth: P.depth, movetime: Math.max(60, Math.min(t, 400)), multipv: Math.min(P.multipv, legal.length) });
    uci = humanPick(P, r.lines, legal); source = 'chessbot-model';
  }
  if (!uci || !legal.find(m => uciOf(m) === uci)) uci = uciOf(legal[Math.floor(Math.random() * legal.length)]);
  return { uci, san: sanOf(pos, uci), elo: elo || null, source };
}
async function maybeAutoplay() {
  const g = S.game; if (!S.autoplay.on || !g || g.over || S.phase !== 'playing' || g.pos.turn !== g.me || S.playing || S.peerOff) return;
  S.playing = true; const token = ++S.playToken;
  try {
    const budget = g.timed ? Math.max(150, Math.min(g.clock.ms[g.me] / 25 + g.clock.inc * 600, g.clock.ms[g.me] * .2)) : 1500;
    const t0 = Date.now();
    const mv = await chooseMove(g, S.autoplay.elo, budget);
    const elo = S.autoplay.elo || 3200; const delay = elo < 1200 ? rnd(700, 2600) : elo < 2000 ? rnd(500, 1800) : rnd(450, 1400);
    await sleep(Math.max(0, Math.min(delay, g.timed ? budget : 9e9) - (Date.now() - t0)));
    if (token !== S.playToken || g.over || g.pos.turn !== g.me) return;
    await playMyMove(g, mv.uci, { auto: true, why: mv.source });
  } catch (e) { emit('error', { message: 'autoplay: ' + e.message }); }
  finally { S.playing = false; }
}
async function playMyMove(g, text, o = {}) {
  if (!g || g.over) throw new Error('không có ván đang chơi');
  if (S.peerOff) throw new Error('đối thủ đang mất kết nối');
  if (g.pos.turn !== g.me) throw new Error('chưa tới lượt (đang là lượt ' + colName(g.pos.turn) + ')');
  const m = parseMove(g.pos, text); if (m.error) throw new Error(m.error);
  S.playToken++;
  const rec = await handleMove(g, m.move, 'me', null, r => sendRaw({ t: 'move', uci: r.uci, raw: 0, ms: g.timed ? r.clockLeft : null }));
  return rec;
}
function parseMove(pos, text) {
  text = String(text || '').trim(); if (!text) return { error: 'thiếu nước đi' };
  const legal = pos.legal();
  const bare = text.toLowerCase().replace(/[-\s]/g, '');
  if (/^[a-h][1-8][a-h][1-8][nbrq]?$/.test(bare)) {
    const exact = legal.find(m => pos.uci(m) === bare); if (exact) return { move: exact };
    const promos = legal.filter(m => Chess.sqName(m.f) + Chess.sqName(m.t) === bare.slice(0, 4) && m.pr);
    if (promos.length && bare.length === 4) return { error: 'cần chọn quân phong: ' + promos.map(m => pos.uci(m)).join(', ') };
    return { error: 'nước ' + bare + ' không hợp lệ ở thế cờ này' };
  }
  const m = pos.fromSan(text); if (m) return { move: m };
  return { error: 'không hiểu/không hợp lệ: "' + text + '" (dùng UCI như e2e4 hoặc SAN như Nf3)' };
}

/* ------------------------------------------------------------------ views */
function summarizePly(r) {
  return { i: r.i, moveNumber: Math.ceil(r.i / 2), by: r.by, color: colName(r.color), san: r.san, uci: r.uci, piece: r.piece, captured: r.captured, check: r.isCheck, checkmate: r.isMate, castle: r.isCastle, promotion: r.isPromo, book: r.book,
    classification: r.cls, lossWinPct: r.loss, bestMove: r.bestSan || null, bestUci: r.bestUci || null, winPctAfterForMover: r.wPlayed, evalAfterWhite: r.evalAfter || null, thinkMs: r.timeMs, clockLeftMs: r.clockLeft };
}
function ascii(fen) {
  const rows = fen.split(' ')[0].split('/'); let o = '  a b c d e f g h\n';
  rows.forEach((row, i) => { let line = ''; for (const ch of row) { if (ch >= '1' && ch <= '8') line += '. '.repeat(+ch); else line += ch + ' '; } o += (8 - i) + ' ' + line + (8 - i) + '\n'; });
  return o + '  a b c d e f g h';
}
function pgnOf(g) {
  const res = g.result ? (g.result.winner == null ? '1/2-1/2' : g.result.winner === 0 ? '1-0' : '0-1') : '*';
  const w = g.me === 0 ? AGENT_NAME : g.oppName, b = g.me === 0 ? g.oppName : AGENT_NAME;
  let s = `[Event "Cờ Vua Master LAN"]\n[Date "${new Date().toISOString().slice(0, 10).replace(/-/g, '.')}"]\n[White "${w}"]\n[Black "${b}"]\n[Result "${res}"]\n`;
  if (g.fen0) s += `[SetUp "1"]\n[FEN "${g.fen0}"]\n`;
  s += '\n'; g.plies.forEach(p => { if (p.color === 0) s += Math.ceil(p.i / 2) + '. '; s += p.san + ' '; });
  return s + res;
}
function gameView(g, withLegal = true) {
  const pos = g.pos, last = g.plies[g.plies.length - 1];
  const legal = g.over ? [] : pos.legal();
  const end = g.over ? null : detectEnd(g);
  return {
    gid: g.gid, me: colName(g.me), opponent: { name: g.oppName, elo: g.oppElo }, turn: colName(pos.turn), myTurn: !g.over && pos.turn === g.me,
    fen: pos.toFEN(), moveNumber: pos.full, plyCount: g.plies.length, opening: g.opening || null,
    inCheck: pos.inCheck(), checkmate: !!(g.result && g.result.reason === 'checkmate') || !!(end && end.reason === 'checkmate'), stalemate: !!(g.result && g.result.reason === 'stalemate'),
    drawClaimable: { fifty: pos.half >= 100, halfmoveClock: pos.half },
    forcedMove: legal.length === 1 ? { uci: pos.uci(legal[0]), san: pos.san(legal[0], true, legal) } : null,
    legalMoves: withLegal ? legal.map(m => pos.san(m, true, legal)) : undefined, legalCount: legal.length,
    lastMove: last ? summarizePly(last) : null, clocks: liveClocks(g), timeControl: g.timed ? { baseSec: g.time, incSec: g.inc } : null,
    over: g.over, result: resultView(g), drawOffer: g.drawOffer, undoRequest: g.undoReq, peerDisconnected: S.peerOff,
  };
}
function stateView() {
  const g = S.game || null;
  return {
    ok: true, boot: BOOT, phase: S.phase, agent: { name: AGENT_NAME, elo: S.agentElo, httpPort: HTTP_PORT },
    room: S.hostCfg && S.phase === 'hosting' ? { ...S.hostCfg.meta, pin: S.hostCfg.pin ? 'set' : null } : null,
    game: g ? gameView(g) : null, autoplay: S.autoplay,
    chat: { total: S.chat.length, unread: S.chat.slice(S.chatRead).filter(m => m.from === 'opp').length },
    lastEvent: S.evN,
  };
}

/* ------------------------------------------------------------------ relay bootstrap */
async function relayInfo(ip = '127.0.0.1') {
  try { const r = await fetch(`http://${ip}:${RELAY_PORT}/info`, { signal: AbortSignal.timeout(1500), cache: 'no-store' }); const j = await r.json(); return j && j.app === 'covua' ? j : null; } catch (e) { return null; }
}
function exeCandidates() {
  return [process.env.COVUA_EXE, path.join(process.env.LOCALAPPDATA || '', 'Programs', 'CoVuaMaster', 'CoVuaMaster.exe'), path.join(ROOT, 'exe', 'CoVuaMaster.exe')].filter(p => p && fs.existsSync(p));
}
let pyChild = null; // fallback relay we started ourselves; it would answer the app's own port, so stop it with the agent
async function ensureRelay() {
  if (await relayInfo()) return { up: true, started: false };
  const exe = exeCandidates()[0];
  if (exe) { spawn(exe, [], { detached: true, stdio: 'ignore', windowsHide: false }).unref(); for (let i = 0; i < 40; i++) { await sleep(250); if (await relayInfo()) return { up: true, started: 'app', exe }; } }
  const py = path.join(ROOT, 'pc', 'covua_host.py');
  if (fs.existsSync(py)) { pyChild = spawn(process.env.COVUA_PYTHON || 'python', [py], { detached: true, stdio: 'ignore', windowsHide: true, env: { ...process.env, PYTHONUTF8: '1' } }); pyChild.unref(); for (let i = 0; i < 24; i++) { await sleep(250); if (await relayInfo()) return { up: true, started: 'python-host' }; } }
  throw new Error('relay (cổng ' + RELAY_PORT + ') không chạy. Hãy mở app Cờ Vua Master (CoVuaMaster.exe) hoặc chạy pc/covua_host.py');
}
async function openRoom(o) {
  if (S.phase === 'playing') throw new Error('đang có ván — resign hoặc đợi kết thúc trước');
  resetSession();
  const relay = await ensureRelay();
  const color = ['w', 'b', 'r'].includes(o.color) ? o.color : (o.color === 'white' ? 'w' : o.color === 'black' ? 'b' : 'r');
  if (o.elo) S.agentElo = Math.round(+o.elo);
  let fen = null; if (o.fen) { try { fen = Pos.fromFEN(String(o.fen)).toFEN(); } catch (e) { throw new Error('FEN không hợp lệ'); } }
  const meta = { id: uid(), elo: S.agentElo, color, time: Math.max(0, +o.time || 0), inc: Math.max(0, +o.inc || 0), resume: null, moves: 0, fen, pname: fen ? (o.name || 'Custom position') : null };
  const ws = await connect('127.0.0.1'); attach(ws);
  S.role = 'host'; S.roomId = meta.id; S.relayIp = '127.0.0.1'; S.hostCfg = { meta, pin: o.pin || '', color, time: meta.time, inc: meta.inc }; S.phase = 'hosting';
  sendRaw({ t: 'host', room: meta, pin: o.pin || '' });
  emit('room_opening', { room: meta });
  return { relay, room: meta };
}
async function joinRoom(o) {
  if (S.phase === 'playing') throw new Error('đang có ván — resign hoặc đợi kết thúc trước');
  resetSession();
  await ensureRelay();
  const ip = o.ip || '127.0.0.1'; const info = await relayInfo(ip);
  if (!info) throw new Error('không thấy máy chủ ở ' + ip);
  const room = (info.rooms || []).find(r => !o.room || r.id === o.room);
  if (!room) throw new Error('không có phòng nào đang mở ở ' + ip);
  if (o.elo) S.agentElo = Math.round(+o.elo);
  const ws = await connect(ip); attach(ws); S.role = 'guest'; S.relayIp = ip; S.roomId = room.id; S.phase = 'joining';
  sendRaw({ t: 'join', room: room.id, pin: o.pin || '', name: AGENT_NAME, elo: S.agentElo });
  return { room };
}
function resetSession() {
  clearTimeout(S.retry); S.retry = null; closeSock(); S.token = null; S.roomId = null; S.role = null; S.hostCfg = null; S.peerOff = false; S.playToken++; S.playing = false;
  if (S.game) S.lastGame = S.game; S.game = null; S.phase = 'idle'; S.chat = []; S.chatRead = 0;
}

/* ------------------------------------------------------------------ HTTP API */
const routes = {};
const route = (method, p, fn) => { routes[method + ' ' + p] = fn; };
const needGame = () => { if (!S.game) throw new Error('chưa có ván cờ (phase=' + S.phase + ')'); return S.game; };
const viewGame = () => S.game || S.lastGame;

route('GET', '/health', async () => ({ ok: true, phase: S.phase, relay: !!(await relayInfo()), engine: !!ENG.an.p }));
route('GET', '/state', async () => stateView());
route('GET', '/rooms', async q => { const ip = q.ip || '127.0.0.1'; const i = await relayInfo(ip); return { ok: true, relay: !!i, ip, rooms: i ? i.rooms : [] }; });
route('POST', '/room/open', async (q, b) => ({ ok: true, ...(await openRoom(b)) }));
route('POST', '/room/join', async (q, b) => ({ ok: true, ...(await joinRoom(b)) }));
route('POST', '/room/close', async () => { if (S.phase === 'hosting') sendRaw({ t: 'cancel' }); resetSession(); return { ok: true }; });
route('GET', '/board', async q => {
  const g = viewGame(); if (!g) throw new Error('chưa có ván');
  const fen = g.pos.toFEN(); const flip = q.flip != null ? q.flip === '1' || q.flip === 'true' : g.me === 1;
  return { ok: true, fen, ascii: ascii(fen), flipped: flip, turn: colName(g.pos.turn), me: colName(g.me) };
});
function boardSvg(q) {
  const g = viewGame(); if (!g) throw new Error('chưa có ván');
  const last = g.plies[g.plies.length - 1]; const flip = q.flip != null ? q.flip === '1' || q.flip === 'true' : g.me === 1;
  const arrows = []; if (q.arrow) for (const a of String(q.arrow).split(',')) if (/^[a-h][1-8][a-h][1-8]$/.test(a)) arrows.push([a.slice(0, 2), a.slice(2), '#ff9800']);
  const ks = g.pos.ks[g.pos.turn];
  return Render.svg(g.pos.toFEN(), { flip, last: last ? [last.uci.slice(0, 2), last.uci.slice(2, 4)] : [], check: g.pos.inCheck() ? Chess.sqName(ks) : null, arrows, size: +q.size || 640 });
}
route('GET', '/board.svg', async q => ({ raw: boardSvg(q), type: 'image/svg+xml' }));
route('GET', '/board.png', async q => {
  const out = path.join(os.tmpdir(), 'covua-board-' + Date.now() + '.png');
  await Render.png(boardSvg(q), out); const b = fs.readFileSync(out); fs.rmSync(out, { force: true });
  return { raw: b, type: 'image/png' };
});
route('POST', '/screenshot', async (q, b) => { // saves a PNG and returns its path (handy for tools that read image files)
  const out = path.resolve(b.path || path.join(os.tmpdir(), 'covua-board.png'));
  await Render.png(boardSvg({ ...q, ...b }), out); return { ok: true, path: out };
});
route('GET', '/moves', async () => { const g = viewGame(); if (!g) throw new Error('chưa có ván'); return { ok: true, count: g.plies.length, moves: g.plies.map(summarizePly), pgn: pgnOf(g), opening: g.opening || null }; });
route('GET', '/pgn', async () => { const g = viewGame(); if (!g) throw new Error('chưa có ván'); return { raw: pgnOf(g), type: 'text/plain; charset=utf-8' }; });
route('GET', '/legal', async q => {
  const g = needGame(); const pos = g.pos, legal = pos.legal();
  const list = legal.filter(m => !q.from || Chess.sqName(m.f) === q.from).map(m => ({ uci: pos.uci(m), san: pos.san(m, true, legal), capture: !!m.c, promotion: !!m.pr, castle: !!(m.fl & 6) }));
  return { ok: true, turn: colName(pos.turn), count: list.length, moves: list };
});
route('GET', '/check', async q => { // is this move legal, and what does it do?
  const g = needGame(); const pos = g.pos; const r = parseMove(pos, q.move);
  if (r.error) return { ok: true, legal: false, reason: r.error, yourTurn: pos.turn === g.me };
  const m = r.move, legal = pos.legal(); const san = pos.san(m, true, legal), uci = pos.uci(m);
  pos.make(m); const chk = pos.inCheck(), mate = chk && pos.legal().length === 0, stale = !chk && pos.legal().length === 0; pos.unmake(m);
  return { ok: true, legal: true, yourTurn: pos.turn === g.me, uci, san, capture: !!m.c, castle: !!(m.fl & 6), promotion: !!m.pr, givesCheck: chk, givesCheckmate: mate, givesStalemate: stale };
});
route('POST', '/move', async (q, b) => {
  const g = needGame(); const rec = await playMyMove(g, b.move || q.move);
  return { ok: true, played: summarizePly(rec), fen: g.pos.toFEN(), over: g.over, result: resultView(g), checkmate: rec.isMate };
});
route('GET', '/analysis', async q => {
  const g = viewGame(); if (!g) throw new Error('chưa có ván');
  const info = await positionInfo(g, { depth: +q.depth || 14, multipv: +q.multipv || 3, movetime: +q.movetime || 4000 });
  return { ok: true, ...info, lastMove: g.plies.length ? summarizePly(g.plies[g.plies.length - 1]) : null };
});
route('GET', '/threats', async q => { // who attacks / defends what (engine-free, exact): use this before warning the opponent
  const g = viewGame(); if (!g) throw new Error('chưa có ván');
  const pos = g.pos.clone(), side = q.side === 'opp' ? 1 - g.me : g.me, I = Insight.insight(pos, side);
  const nm = s => Chess.sqName(s), T = ' PNBRQK', pn = s => T[pos.b[s] & 7] + nm(s);
  const pc = p => ({ piece: p.type, square: p.name, status: p.status, winsMaterial: p.gain, attackedBy: p.attackedBy.map(pn), defendedBy: p.defendedBy.map(pn) });
  const tm = t => ({ move: t.san, uci: t.uci, gain: t.gain, check: t.check });
  return { ok: true, forColor: colName(side), turn: colName(pos.turn), inCheck: I.inCheck, atRisk: I.risk.map(pc), attackedButDefended: I.pressured.map(pc), undefended: I.loose.map(pc),
    canWinMaterial: I.wins.map(pc), opponentThreats: I.oppThreats.map(tm), ownThreats: I.myThreats.map(tm) };
});
route('GET', '/review', async q => {
  const g = viewGame(); if (!g) throw new Error('chưa có ván');
  const t0 = Date.now(), maxWait = (+q.wait || 20) * 1000;
  await Promise.race([queueReview(g), sleep(maxWait)]);
  const done = g.plies.filter(p => p.cls).length;
  const counts = {}; for (const p of g.plies) if (p.cls) { const k = colName(p.color) + ':' + p.cls; counts[k] = (counts[k] || 0) + 1; }
  const sideAcc = c => { const l = g.plies.filter(p => p.color === c && p.loss != null); return l.length ? Math.round(Core.accOfLoss(l.reduce((s, p) => s + p.loss, 0) / l.length) * 10) / 10 : null; };
  return { ok: true, analysed: done, total: g.plies.length, complete: done === g.plies.length, waitedMs: Date.now() - t0, accuracy: { white: sideAcc(0), black: sideAcc(1) }, counts, moves: g.plies.map(summarizePly) };
});
route('GET', '/suggest', async q => {
  const g = needGame(); const elo = q.elo ? +q.elo : (S.autoplay.elo || null);
  const mv = await chooseMove(g, elo, +q.movetime || 1200);
  return { ok: true, forColor: colName(g.pos.turn), elo: elo || 'full', ...mv };
});
route('POST', '/autoplay', async (q, b) => {
  const on = b.on === undefined ? true : !!b.on; S.autoplay = { on, elo: on && b.elo ? Math.round(+b.elo) : null };
  if (on && b.elo && !S.game) S.agentElo = Math.round(+b.elo);
  emit('autoplay', { ...S.autoplay }); maybeAutoplay(); return { ok: true, autoplay: S.autoplay };
});
route('POST', '/chat', async (q, b) => {
  const text = String(b.text || '').trim().slice(0, 300); if (!text) throw new Error('tin nhắn rỗng');
  if (!S.ws || S.ws.readyState !== 1) throw new Error('chưa kết nối phòng');
  const id = uid(); sendRaw({ t: 'chat', id, text, ts: Date.now() });
  S.chat.push({ id, from: 'me', text, ts: Date.now() }); return { ok: true, id };
});
route('GET', '/chat', async q => {
  const since = +q.since || 0; const list = S.chat.map((m, i) => ({ n: i + 1, from: m.from, text: m.text, ts: m.ts })).filter(m => m.n > since);
  if (q.markRead !== '0') S.chatRead = S.chat.length;
  return { ok: true, total: S.chat.length, messages: list };
});
route('GET', '/events', async q => {
  const since = +q.since || 0, wait = Math.min(+q.wait || 0, 600) * 1000;
  const pick = () => S.events.filter(e => e.n > since && (!q.types || String(q.types).split(',').includes(e.type)));
  let list = pick();
  if (!list.length && wait > 0) {
    await new Promise(res => { const t = setTimeout(done, wait); function done() { clearTimeout(t); const i = S.waiters.indexOf(chk); if (i >= 0) S.waiters.splice(i, 1); res(); } const chk = () => { if (pick().length) done(); else S.waiters.push(chk); }; S.waiters.push(chk); });
    list = pick();
  }
  return { ok: true, boot: BOOT, last: S.evN, events: list, state: S.game ? { turn: colName(S.game.pos.turn), myTurn: !S.game.over && S.game.pos.turn === S.game.me, over: S.game.over } : null };
});
route('POST', '/resign', async () => { const g = needGame(); if (g.over) throw new Error('ván đã kết thúc'); sendRaw({ t: 'resign' }); endGame(g, { winner: 1 - g.me, reason: 'resign' }); return { ok: true, result: resultView(g) }; });
route('POST', '/draw', async (q, b) => {
  const g = needGame(); if (g.over) throw new Error('ván đã kết thúc'); const a = b.action || 'offer';
  if (a === 'offer') { g.drawOffer = 'me'; sendRaw({ t: 'drawReq' }); return { ok: true, sent: true }; }
  if (g.drawOffer !== 'opp') throw new Error('đối thủ chưa xin hòa');
  if (a === 'accept') { sendRaw({ t: 'drawAcc' }); endGame(g, { winner: null, reason: 'agreement' }); return { ok: true, result: resultView(g) }; }
  if (a === 'decline') { sendRaw({ t: 'drawDec' }); g.drawOffer = null; return { ok: true }; }
  throw new Error('action: offer | accept | decline');
});
route('POST', '/undo', async (q, b) => {
  const g = needGame(); const a = b.action || 'request';
  if (a === 'request') { const k = g.pos.turn === g.me ? (g.plies.length >= 2 ? 2 : 0) : (g.plies.length >= 1 ? 1 : 0); if (!k) throw new Error('chưa có nước để hoàn tác'); g.undoReq = { from: 'me', k, n: g.plies.length }; sendRaw({ t: 'undoReq', k, n: g.plies.length }); return { ok: true, k }; }
  const r = g.undoReq; if (!r || r.from !== 'opp') throw new Error('đối thủ chưa xin hoàn tác');
  if (a === 'accept' && g.plies.length === r.n) { sendRaw({ t: 'undoAcc', k: r.k, n: r.n }); g.undoReq = null; undoPlies(g, r.k); return { ok: true }; }
  sendRaw({ t: 'undoDec', k: r.k, n: r.n }); g.undoReq = null; return { ok: true, declined: true };
});
route('POST', '/quit', async () => { try { if (pyChild) pyChild.kill(); } catch (e) { /* already gone */ } setTimeout(() => process.exit(0), 100); return { ok: true }; });

function readBody(req) { return new Promise(res => { let d = ''; req.on('data', c => { d += c; if (d.length > 1e6) req.destroy(); }); req.on('end', () => { try { res(d ? JSON.parse(d) : {}); } catch (e) { res({}); } }); }); }
const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1'); const q = Object.fromEntries(u.searchParams);
  const fn = routes[req.method + ' ' + u.pathname];
  const send = (code, body, type = 'application/json; charset=utf-8') => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(body); };
  if (!fn) return send(404, JSON.stringify({ ok: false, error: 'không có endpoint ' + req.method + ' ' + u.pathname, endpoints: Object.keys(routes) }));
  try {
    const out = await fn(q, req.method === 'POST' ? await readBody(req) : {});
    if (out && out.raw !== undefined) send(200, out.raw, out.type); else send(200, JSON.stringify(out));
  } catch (e) { send(400, JSON.stringify({ ok: false, error: String(e && e.message || e) })); }
});
server.on('error', e => { if (e.code === 'EADDRINUSE') { console.error(`Cổng ${HTTP_PORT} đã được dùng — agent đang chạy rồi?`); process.exit(2); } throw e; });
server.listen(HTTP_PORT, '127.0.0.1', () => {
  console.log(`covua-agent API: http://127.0.0.1:${HTTP_PORT}  (relay cổng ${RELAY_PORT})`);
  ENG.an.start().catch(e => console.error('Stockfish lỗi:', e.message));
});
process.on('exit', () => { ENG.an.stop(); ENG.play.stop(); });
process.on('SIGINT', () => process.exit(0));
