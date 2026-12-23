'use strict';
/* Stockfish 19 (npm "stockfish" package) driven over UCI on stdio. Jobs are serialised per instance. */
const { spawn } = require('child_process');
const path = require('path');
const SF = path.join(__dirname, '..', 'node_modules', 'stockfish', 'bin', 'stockfish-19-lite-single.js');

class Engine {
  constructor(name) { this.name = name; this.p = null; this.q = []; this.cur = null; this.buf = ''; this.opts = {}; this.ready = null; }
  start() {
    if (this.ready) return this.ready;
    this.ready = new Promise((resolve, reject) => {
      this.p = spawn(process.execPath, [SF], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
      this.p.on('error', reject);
      this.p.on('exit', () => { this.ready = null; this.p = null; if (this.cur) { this.cur.resolve({ lines: [], best: null }); this.cur = null; } });
      this.p.stderr.on('data', () => {});
      let stage = 0;
      this.p.stdout.on('data', d => {
        this.buf += d.toString();
        let i;
        while ((i = this.buf.indexOf('\n')) >= 0) {
          const line = this.buf.slice(0, i).trim(); this.buf = this.buf.slice(i + 1);
          if (stage === 0 && line === 'uciok') { stage = 1; this._w('setoption name Hash value 32'); this._w('isready'); }
          else if (stage === 1 && line === 'readyok') { stage = 2; resolve(); }
          else if (stage === 2) this._line(line);
        }
      });
      this._w('uci');
      setTimeout(() => reject(new Error('Stockfish start timeout')), 20000).unref();
    });
    return this.ready;
  }
  _w(s) { try { this.p.stdin.write(s + '\n'); } catch (e) { /* process gone */ } }
  stop() { if (this.p) { try { this._w('quit'); this.p.kill(); } catch (e) { /* ignore */ } } }
  /* req: {fen, depth, movetime, multipv, elo}  elo => UCI_LimitStrength (1320..3190) */
  async analyze(req) {
    await this.start();
    return new Promise(resolve => { this.q.push({ req, resolve, lines: {} }); this._pump(); });
  }
  _pump() {
    if (this.cur || !this.q.length) return;
    const job = this.q.shift(); this.cur = job; const r = job.req;
    const want = { MultiPV: Math.max(1, r.multipv || 1), UCI_LimitStrength: r.elo ? 'true' : 'false' };
    if (r.elo) want.UCI_Elo = Math.max(1320, Math.min(3190, Math.round(r.elo)));
    for (const k in want) if (this.opts[k] !== want[k]) { this._w('setoption name ' + k + ' value ' + want[k]); this.opts[k] = want[k]; }
    this._w('position fen ' + r.fen);
    let go = 'go';
    if (r.depth) go += ' depth ' + r.depth;
    if (r.movetime) go += ' movetime ' + r.movetime;
    if (!r.depth && !r.movetime) go += ' depth 12';
    this._w(go);
  }
  _line(line) {
    const job = this.cur; if (!job) return;
    if (line.startsWith('info') && line.includes(' pv ') && line.includes('score')) {
      const m = /depth (\d+).*?multipv (\d+) score (cp|mate) (-?\d+).*? pv (.+)$/.exec(line);
      if (!m) return;
      const d = +m[1], k = +m[2], pv = m[5].trim().split(/\s+/);
      const o = { move: pv[0], pv, depth: d, multipv: k };
      if (m[3] === 'cp') o.cp = +m[4]; else { o.mate = +m[4]; o.cp = o.mate > 0 ? 10000 - o.mate : -10000 - o.mate; }
      const prev = job.lines[k]; if (!prev || d >= prev.depth) job.lines[k] = o;
    } else if (line.startsWith('bestmove')) {
      const best = line.split(/\s+/)[1];
      const lines = Object.keys(job.lines).map(Number).sort((a, b) => a - b).map(k => job.lines[k]);
      this.cur = null;
      job.resolve({ lines, best: best === '(none)' ? null : best, depth: lines.length ? lines[0].depth : 0 });
      this._pump();
    }
  }
}
module.exports = { Engine };
