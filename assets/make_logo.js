'use strict';
/* Generates the app logo as SVG (assets/logo.svg + assets/logo-fg.svg for the Android adaptive icon) from the game's own knight piece. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = vm.createContext({}); ctx.self = ctx;
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'pieces.js'), 'utf8'), ctx);
const N = ctx.Pieces.SH.N;
const knight = (s, x, y) => `<g transform="translate(${x},${y}) scale(${s})" style="--f:#fbfbf8;--s:#1b1a18;--d:#1b1a18">${N}</g>`;
const defs = `<defs>
<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3f6b2a"/><stop offset="1" stop-color="#1c2b17"/></linearGradient>
<radialGradient id="gl" cx=".5" cy=".42" r=".55"><stop offset="0" stop-color="#a5dc6a" stop-opacity=".55"/><stop offset="1" stop-color="#a5dc6a" stop-opacity="0"/></radialGradient>
<clipPath id="rr"><rect width="1024" height="1024" rx="230"/></clipPath></defs>`;
// board pattern strip along the bottom
let squares = '';
for (let r = 0; r < 2; r++) for (let f = 0; f < 8; f++) if ((f + r) % 2 === 0) squares += `<rect x="${f * 128}" y="${832 + r * 96}" width="128" height="96" fill="#ebecd0" opacity=".16"/>`;
const full = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${defs}
<g clip-path="url(#rr)"><rect width="1024" height="1024" fill="url(#bg)"/>${squares}<circle cx="512" cy="450" r="420" fill="url(#gl)"/></g>
<rect x="6" y="6" width="1012" height="1012" rx="226" fill="none" stroke="#a5dc6a" stroke-opacity=".55" stroke-width="12"/>
${knight(8.2, 100, 70)}
<path d="M300 905 H724" stroke="#a5dc6a" stroke-width="14" stroke-linecap="round" opacity=".9"/></svg>`;
// adaptive icon foreground: knight inside the 66% safe zone, transparent background
const fg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${knight(5.6, 232, 190)}</svg>`;
fs.writeFileSync(path.join(__dirname, 'logo.svg'), full);
fs.writeFileSync(path.join(__dirname, 'logo-fg.svg'), fg);
console.log('logo svg written');
