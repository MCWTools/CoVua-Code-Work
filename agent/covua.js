#!/usr/bin/env node
'use strict';
/* Command line client for the Cờ Vua Master agent API.   node agent/covua.js help */
const fs = require('fs'), os = require('os'), path = require('path');
const { spawn } = require('child_process');
const PORT = +process.env.COVUA_AGENT_PORT || 47610;
const BASE = `http://127.0.0.1:${PORT}`;
const CURSOR = path.join(os.tmpdir(), 'covua-cursor-' + PORT + '.txt');

async function call(method, p, body) {
  const r = await fetch(BASE + p, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(660000) });
  const type = r.headers.get('content-type') || '';
  if (type.startsWith('image/')) return { buf: Buffer.from(await r.arrayBuffer()) };
  const text = await r.text();
  try { return JSON.parse(text); } catch (e) { return { raw: text }; }
}
async function alive() { try { const r = await fetch(BASE + '/health', { signal: AbortSignal.timeout(1000) }); return r.ok; } catch (e) { return false; } }
async function ensureAgent() {
  if (await alive()) return;
  const child = spawn(process.execPath, [path.join(__dirname, 'agent.js')], { detached: true, stdio: 'ignore', windowsHide: true });
  child.unref();
  for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 250)); if (await alive()) return; }
  throw new Error('không khởi động được agent');
}
function flags(args) { const o = {}, rest = []; for (let i = 0; i < args.length; i++) { const a = args[i]; if (a.startsWith('--')) { const k = a.slice(2); const nx = args[i + 1]; if (nx === undefined || nx.startsWith('--')) o[k] = true; else { o[k] = nx; i++; } } else rest.push(a); } return { o, rest }; }
const out = j => console.log(typeof j === 'string' ? j : JSON.stringify(j, null, 2));

function brief(e) { // one line per event for `wait`
  switch (e.type) {
    case 'opp_move': return `[${e.n}] OPP MOVE ${e.move.moveNumber}${e.move.color === 'white' ? '.' : '...'} ${e.move.san}${e.check ? ' (check)' : ''}${e.checkmate ? ' (CHECKMATE)' : ''}`;
    case 'my_move': return `[${e.n}] my move ${e.move.san}`;
    case 'chat': return `[${e.n}] CHAT: ${e.text}`;
    case 'game_start': return `[${e.n}] GAME START — I am ${e.me}, opponent ${e.opp.name}${e.opp.elo ? ' (' + e.opp.elo + ')' : ''}, time ${e.time}s+${e.inc}`;
    case 'game_over': return `[${e.n}] GAME OVER — ${e.result.winner === 'me' ? 'I WON' : e.result.winner === 'opp' ? 'I LOST' : 'DRAW'}: ${e.result.text}`;
    case 'draw_offer': return `[${e.n}] DRAW OFFER from opponent`;
    case 'undo_request': return `[${e.n}] UNDO REQUEST from opponent (takes back ${e.k} ply) — run: undo accept|decline`;
    case 'room_open': return `[${e.n}] room open, waiting for the player to join`;
    case 'error': return `[${e.n}] ERROR: ${e.message}`;
    default: return `[${e.n}] ${e.type}` + (e.message ? ': ' + e.message : '');
  }
}

const HELP = `covua.js — control Cờ Vua Master from scripts / Claude Code
  start | stop | health | state
  open [--color w|b|r] [--time SEC] [--inc SEC] [--pin 1234] [--elo N] [--fen "FEN"]   open a virtual room (waits for the player)
  join [--ip 127.0.0.1] [--room ID] [--pin 1234]                          join a room hosted in the app
  rooms [--ip IP]                                                        list open rooms
  board [--flip]            ASCII board + FEN        shot [file.png] [--flip] [--arrow e2e4,g1f3]   PNG screenshot
  moves | pgn | legal [from-square] | check <move> | move <move>
  threats [--side me|opp]                 exact attack/defence facts: pieces at risk, wins, checks (no engine guess)
  analysis [--depth N] [--multipv N]      eval, best lines, forced-move info
  review [--wait SEC]                     every move classified (brilliant/great/best/mistake/blunder…)
  suggest [--elo N]                       engine move at that Elo (not played)
  autoplay <elo|full|off>                 let the agent play its own moves at that Elo
  chat <text…> | chats [--since N]
  wait [SEC]                              block until something happens (opponent move, chat, draw offer, game over)
  resign | draw offer|accept|decline | undo request|accept|decline
  get /path | post /path '{json}'         raw API access`;

(async () => {
  const [cmd, ...args] = process.argv.slice(2); const { o, rest } = flags(args);
  if (!cmd || cmd === 'help') return out(HELP);
  if (cmd === 'stop') { if (await alive()) out(await call('POST', '/quit')); else out('agent not running'); return; }
  await ensureAgent();
  switch (cmd) {
    case 'start': case 'health': return out(await call('GET', '/health'));
    case 'state': return out(await call('GET', '/state'));
    case 'open': return out(await call('POST', '/room/open', { color: o.color || 'r', time: +o.time || 0, inc: +o.inc || 0, pin: o.pin || '', elo: o.elo ? +o.elo : undefined, fen: o.fen }));
    case 'join': return out(await call('POST', '/room/join', { ip: o.ip, room: o.room, pin: o.pin || '', elo: o.elo ? +o.elo : undefined }));
    case 'rooms': return out(await call('GET', '/rooms' + (o.ip ? '?ip=' + o.ip : '')));
    case 'board': { const j = await call('GET', '/board' + (o.flip ? '?flip=1' : '')); if (!j.ok) return out(j); return out(`${j.ascii}\nFEN: ${j.fen}\nturn: ${j.turn} | I am: ${j.me}`); }
    case 'shot': { const file = path.resolve(rest[0] || path.join(os.tmpdir(), 'covua-board.png')); const q = []; if (o.flip) q.push('flip=1'); if (o.arrow) q.push('arrow=' + o.arrow); const r = await call('GET', '/board.png' + (q.length ? '?' + q.join('&') : '')); if (!r.buf) return out(r); fs.writeFileSync(file, r.buf); return out(file); }
    case 'moves': return out(await call('GET', '/moves'));
    case 'pgn': return out((await call('GET', '/pgn')).raw || '');
    case 'legal': return out(await call('GET', '/legal' + (rest[0] ? '?from=' + rest[0] : '')));
    case 'check': { const j = await call('GET', '/check?move=' + encodeURIComponent(rest.join(' '))); if (!j.ok || !j.legal) return out(j); return out(`legal: ${j.san} (${j.uci})${j.capture ? ' capture' : ''}${j.castle ? ' castle' : ''}${j.promotion ? ' promotion' : ''}${j.givesCheckmate ? ' CHECKMATE' : j.givesCheck ? ' check' : ''}${j.givesStalemate ? ' STALEMATE' : ''}${j.yourTurn ? '' : '  [not your turn]'}`); }
    case 'move': { const j = await call('POST', '/move', { move: rest.join(' ') }); if (!j.ok) return out(j); return out(`played ${j.played.san} (${j.played.uci})${j.played.check ? ' check' : ''}${j.over ? ' — GAME OVER: ' + j.result.text + (j.result.winner === 'me' ? ' (I won)' : j.result.winner === 'opp' ? ' (I lost)' : '') : ''}
FEN ${j.fen}`); }
    case 'analysis': return out(await call('GET', '/analysis?depth=' + (o.depth || 14) + '&multipv=' + (o.multipv || 3)));
    case 'threats': return out(await call('GET', '/threats' + (o.side ? '?side=' + o.side : '')));
    case 'review': return out(await call('GET', '/review?wait=' + (o.wait || 20)));
    case 'suggest': return out(await call('GET', '/suggest' + (o.elo ? '?elo=' + o.elo : '')));
    case 'autoplay': { const v = rest[0]; if (!v) return out(await call('GET', '/state').then(s => s.autoplay)); if (v === 'off') return out(await call('POST', '/autoplay', { on: false })); return out(await call('POST', '/autoplay', { on: true, elo: v === 'full' ? null : +v })); }
    case 'chat': return out(await call('POST', '/chat', { text: rest.join(' ') }));
    case 'chats': return out(await call('GET', '/chat?since=' + (o.since || 0)));
    case 'wait': {
      let since = 0, boot = ''; try { const [b, n] = fs.readFileSync(CURSOR, 'utf8').split(':'); boot = b; since = +n || 0; } catch (e) { /* first run */ }
      const st = await call('GET', '/state'); if (st.boot !== boot) since = 0;           // agent restarted -> cursor is stale
      if (o.reset) since = st.lastEvent;
      const j = await call('GET', `/events?since=${since}&wait=${+rest[0] || 55}`);
      if (j.last != null) fs.writeFileSync(CURSOR, j.boot + ':' + j.last);
      if (!j.events || !j.events.length) return out('(no new events) ' + JSON.stringify(j.state || {}));
      j.events.forEach(e => console.log(brief(e)));
      const s = await call('GET', '/state'); const g = s.game;
      if (g) console.log(`-- state: ${g.over ? 'game over' : g.myTurn ? 'MY TURN' : "opponent's turn"} | ${g.turn} to move | move ${g.moveNumber} | FEN ${g.fen}`);
      return;
    }
    case 'resign': return out(await call('POST', '/resign'));
    case 'draw': return out(await call('POST', '/draw', { action: rest[0] || 'offer' }));
    case 'undo': return out(await call('POST', '/undo', { action: rest[0] || 'request' }));
    case 'get': return out(await call('GET', rest[0]));
    case 'post': return out(await call('POST', rest[0], rest[1] ? JSON.parse(rest[1]) : {}));
    default: out(HELP); process.exitCode = 1;
  }
})().catch(e => { console.error('ERROR:', e.message); process.exit(1); });
