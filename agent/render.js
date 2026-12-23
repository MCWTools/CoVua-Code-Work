'use strict';
/* Board -> SVG (self-contained) -> PNG through headless Edge/Chrome (no extra dependencies). */
const fs = require('fs'), path = require('path'), os = require('os');
const { spawn } = require('child_process');
const vm = require('vm');
const SRC = path.join(__dirname, '..', 'src');
const ctx = vm.createContext({}); ctx.self = ctx;
vm.runInContext(fs.readFileSync(path.join(SRC, 'pieces.js'), 'utf8'), ctx);
const SH = ctx.Pieces.SH;
const LIGHT = '#ebecd0', DARK = '#739552', LAST = 'rgba(255,235,59,.45)', CHECK = 'rgba(235,60,60,.6)';
const SKIN = { w: 'style="--f:#fdfdfd;--s:#262522;--d:#262522"', b: 'style="--f:#3a3835;--s:#151413;--d:#f2f2f2"' };

/* fen: placement string, opts: {flip, last:[from,to] as 'e2','e4', check:'e1', size, arrows:[[from,to,color]], title} */
function svg(fen, opts = {}) {
  const S = opts.size || 640, sq = S / 8, flip = !!opts.flip, pad = 22, W = S + pad * 2;
  const rows = fen.split(' ')[0].split('/');
  const at = (f, r) => { // f 0..7 file, r 0..7 rank (0 = rank 1)
    const row = rows[7 - r]; let c = 0;
    for (const ch of row) { if (ch >= '1' && ch <= '8') c += +ch; else { if (c === f) return ch; c++; } }
    return null;
  };
  const px = (f, r) => [pad + (flip ? 7 - f : f) * sq, pad + (flip ? r : 7 - r) * sq];
  const name = s => [s.charCodeAt(0) - 97, s.charCodeAt(1) - 49];
  let o = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${W}" viewBox="0 0 ${W} ${W}" font-family="Segoe UI,Arial,sans-serif">`;
  o += `<rect width="${W}" height="${W}" fill="#262522"/>`;
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const [x, y] = px(f, r); o += `<rect x="${x}" y="${y}" width="${sq}" height="${sq}" fill="${(f + r) % 2 ? LIGHT : DARK}"/>`;
  }
  for (const s of opts.last || []) { const [f, r] = name(s), [x, y] = px(f, r); o += `<rect x="${x}" y="${y}" width="${sq}" height="${sq}" fill="${LAST}"/>`; }
  if (opts.check) { const [f, r] = name(opts.check), [x, y] = px(f, r); o += `<rect x="${x}" y="${y}" width="${sq}" height="${sq}" fill="${CHECK}"/>`; }
  for (let i = 0; i < 8; i++) { // coordinates
    const f = flip ? 7 - i : i, r = flip ? i : 7 - i;
    o += `<text x="${pad + i * sq + sq / 2}" y="${W - 6}" fill="#bbb" font-size="14" text-anchor="middle">${'abcdefgh'[f]}</text>`;
    o += `<text x="7" y="${pad + i * sq + sq / 2 + 5}" fill="#bbb" font-size="14" text-anchor="middle">${r + 1}</text>`;
  }
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const ch = at(f, r); if (!ch) continue;
    const white = ch === ch.toUpperCase(), [x, y] = px(f, r);
    o += `<g transform="translate(${x},${y}) scale(${sq / 100})" ${SKIN[white ? 'w' : 'b']}>${SH[ch.toUpperCase()]}</g>`;
  }
  for (const [a, b, col] of opts.arrows || []) {
    const [f1, r1] = name(a), [f2, r2] = name(b), [x1, y1] = px(f1, r1), [x2, y2] = px(f2, r2);
    const c1 = [x1 + sq / 2, y1 + sq / 2], c2 = [x2 + sq / 2, y2 + sq / 2];
    o += `<line x1="${c1[0]}" y1="${c1[1]}" x2="${c2[0]}" y2="${c2[1]}" stroke="${col || '#ff9800'}" stroke-width="${sq / 7}" stroke-linecap="round" opacity=".75"/><circle cx="${c2[0]}" cy="${c2[1]}" r="${sq / 5}" fill="${col || '#ff9800'}" opacity=".75"/>`;
  }
  return o + '</svg>';
}

function browser() {
  const c = [process.env.COVUA_BROWSER, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'];
  return c.find(p => p && fs.existsSync(p));
}
async function png(svgText, outFile) {
  const exe = browser(); if (!exe) throw new Error('Không tìm thấy Edge/Chrome để chụp PNG (đặt COVUA_BROWSER)');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'covua-shot-'));
  const m = /width="(\d+)" height="(\d+)"/.exec(svgText);
  const html = path.join(dir, 'b.html');
  fs.writeFileSync(html, `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#262522}</style>${svgText}`);
  await new Promise((res, rej) => {
    const p = spawn(exe, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--user-data-dir=${path.join(dir, 'u')}`, `--screenshot=${outFile}`, `--window-size=${m[1]},${+m[2] + 0}`, require('url').pathToFileURL(html).href], { stdio: 'ignore', windowsHide: true });
    const t = setTimeout(() => { p.kill(); rej(new Error('chụp PNG quá thời gian')); }, 25000);
    p.on('exit', () => { clearTimeout(t); res(); }); p.on('error', rej);
  });
  fs.rmSync(dir, { recursive: true, force: true });
  if (!fs.existsSync(outFile)) throw new Error('không tạo được PNG');
  return outFile;
}
module.exports = { svg, png };
