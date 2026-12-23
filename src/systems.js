/* ===== Nhận diện "system" khai cuộc theo cách bố trí quân (không phụ thuộc thứ tự nước đi) =====
   London System, Colle, Torre, Stonewall, King's Indian Attack, Catalan setup, KID/Pirc setup, Hedgehog... */
(function(root){
'use strict';
function grid(fen){
  const rows=fen.split(' ')[0].split('/'),g={};
  for(let r=0;r<8;r++){let f=0;for(const ch of rows[r]){if(ch>='1'&&ch<='8')f+=+ch;else{g['abcdefgh'[f]+(8-r)]=ch;f++;}}}
  return g;
}
/* mỗi rule: [tên, hàm kiểm tra g] ; thứ tự = ưu tiên (cụ thể trước) */
const W=(g,sq,c)=>g[sq]===c, E=(g,sq)=>!g[sq];
const RULES=[
  ['Jobava London System',g=>W(g,'d4','P')&&W(g,'f4','B')&&W(g,'c3','N')&&W(g,'e3','P')&&!W(g,'f3','N')],
  ['London System',g=>W(g,'d4','P')&&W(g,'f4','B')&&W(g,'e3','P')&&W(g,'f3','N')],
  ['London System',g=>W(g,'d4','P')&&W(g,'f4','B')&&W(g,'e3','P')&&W(g,'d2','N')&&W(g,'c3','P')],
  ['London System',g=>W(g,'d4','P')&&W(g,'f4','B')&&W(g,'e3','P')&&W(g,'c3','P')&&E(g,'g1')],
  ['London System (Black, reversed)',g=>W(g,'d5','p')&&W(g,'f5','b')&&W(g,'e6','p')&&W(g,'f6','n')],
  ['Colle-Zukertort System',g=>W(g,'d4','P')&&W(g,'e3','P')&&W(g,'f3','N')&&W(g,'d3','B')&&W(g,'b3','P')&&W(g,'b2','B')],
  ['Colle System',g=>W(g,'d4','P')&&W(g,'e3','P')&&W(g,'f3','N')&&W(g,'d3','B')&&(W(g,'c3','P')||W(g,'d2','N'))&&!W(g,'c4','P')],
  ['Torre Attack',g=>W(g,'d4','P')&&W(g,'f3','N')&&W(g,'g5','B')&&W(g,'e3','P')],
  ['Stonewall Attack',g=>W(g,'d4','P')&&W(g,'e3','P')&&W(g,'f4','P')&&W(g,'d3','B')],
  ['Stonewall Defence (Dutch)',g=>W(g,'d5','p')&&W(g,'e6','p')&&W(g,'f5','p')&&W(g,'c6','p')&&W(g,'f6','n')],
  ['King\'s Indian Attack',g=>W(g,'f3','N')&&W(g,'g3','P')&&W(g,'g2','B')&&W(g,'d3','P')&&!W(g,'d4','P')],
  ['Catalan setup',g=>W(g,'d4','P')&&W(g,'c4','P')&&W(g,'g3','P')&&W(g,'g2','B')&&W(g,'f3','N')],
  ['King\'s Indian Defence (setup)',g=>W(g,'g6','p')&&W(g,'g7','b')&&W(g,'f6','n')&&W(g,'d6','p')&&W(g,'c4','P')],
  ['Pirc / Modern Defence (setup)',g=>W(g,'g6','p')&&W(g,'g7','b')&&W(g,'d6','p')&&W(g,'e4','P')],
  ['King\'s Indian setup (Black)',g=>W(g,'g6','p')&&W(g,'g7','b')&&W(g,'f6','n')&&W(g,'d6','p')],
  ['Queen\'s Indian setup (Black)',g=>W(g,'b6','p')&&W(g,'b7','b')&&W(g,'e6','p')&&W(g,'f6','n')&&W(g,'d4','P')],
  ['Hedgehog setup (Black)',g=>W(g,'a6','p')&&W(g,'b6','p')&&W(g,'d6','p')&&W(g,'e6','p')&&W(g,'f6','n')&&W(g,'c4','P')],
  ['Slav-style setup (Black)',g=>W(g,'d5','p')&&W(g,'c6','p')&&W(g,'e6','p')&&W(g,'f6','n')&&W(g,'d4','P')&&W(g,'c4','P')&&W(g,'f3','N')&&false]
];
const cache=new Map();
function detect(fen){
  const k=fen.split(' ')[0];if(cache.has(k))return cache.get(k);
  const g=grid(fen);let r=null;
  for(const [n,f] of RULES){try{if(f(g)){r=n;break;}}catch(e){}}
  if(cache.size>4000)cache.clear();cache.set(k,r);return r;
}
const base=n=>n.toLowerCase().replace(/\s*\(.*\)/,'').replace(/ system| attack| setup/,'');
/* tên tại đúng thế cờ: kết hợp sách khai cuộc + system */
function at(fen,key,names){
  const bk=names.get(key)||'';const sy=detect(fen);
  if(!sy)return bk;
  if(!bk)return sy;
  if(bk.toLowerCase().includes(base(sy)))return bk;
  return sy+' · '+bk;
}
/* tên mới nhất từ đầu ván tới idx (giữ tên khi thế cờ đã đi xa khỏi sách) */
function nameAt(fens,keys,idx,names){
  for(let i=idx;i>=0;i--){const n=at(fens[i],keys[i],names);if(n)return n;}
  return '';
}
root.Systems={detect,at,nameAt};
})(typeof self!=='undefined'?self:this);
