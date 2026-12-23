/* ===================== APP – phần X: tính năng bí mật (Hint ẩn, Swap bí mật, Troll) ===================== */
const SX={open:false,armed:false,pending:null,troll:false,taps:0,tt:0,busy:false};
function sxFlag(){if(!G||G.secret)return;G.secret=true;if(G.cfg.mode==='mp')mpSend({t:'flag'});}
function sxBar(){
  let b=$('#secretBar');if(b)return b;
  b=document.createElement('div');b.id='secretBar';b.hidden=true;
  b.innerHTML='<div class="sx-row"><button class="gbtn" id="sxHint">🔍 Hint</button><button class="gbtn" id="sxSwap">⇅ Swap</button><button class="gbtn" id="sxTroll">☠ Troll</button><button class="gbtn" id="sxX">✕</button></div><div class="sx-msg" id="sxMsg"></div>';
  const w=$('#board').closest('.board-wrap')||$('#board').parentNode;w.after(b);
  $('#sxHint').onclick=sxHint;$('#sxSwap').onclick=()=>{SX.armed=!SX.armed;sxFlag();sxRender();};
  $('#sxTroll').onclick=()=>{SX.troll=!SX.troll;if(SX.troll)sxFlag();if(G)G.troll=SX.troll;sxRender();board.set(G.pos,{last:null});};
  $('#sxX').onclick=()=>sxToggle(false);
  return b;
}
function sxMsg(h){const m=$('#sxMsg');if(m)m.innerHTML=h||'';}
function sxRender(){
  $('#sxSwap').classList.toggle('on',SX.armed);$('#sxTroll').classList.toggle('on',SX.troll);
  if(SX.armed)sxMsg('Swap: chọn quân của bạn rồi chọn ô bất kỳ. Đối thủ không thấy; quân sẽ đổi chỗ ngay sau nước đi kế tiếp của họ.');
  else if(SX.pending)sxMsg('Swap đã đặt: '+Chess.sqName(SX.pending.f)+' → '+Chess.sqName(SX.pending.t)+' (chờ đối thủ đi)');
  else if(SX.troll)sxMsg('Troll: đi/ăn ở đâu cũng được, kể cả ăn Vua.');else sxMsg('');
}
function sxToggle(on){SX.open=on===undefined?!SX.open:on;sxBar().hidden=!SX.open||!G;if(!SX.open){SX.armed=false;}if(G)sxRender();}
async function sxHint(){
  const g=G;if(!g||g.over||SX.busy)return;sxFlag();SX.busy=true;sxMsg('Stockfish đang nghĩ…');
  let r;try{r=await ENG.an.analyze({fen:g.pos.toFEN(),depth:16,movetime:1500,multipv:1,skill:20});}catch(e){r=null;}
  SX.busy=false;if(g!==G)return;
  const line=r&&(r.lines||[]).find(l=>l.move);if(!line){sxMsg('Chưa có gợi ý, thử lại.');return;}
  const pos=g.pos;const mv=pos.legal().find(x=>pos.uci(x)===line.move);
  sxMsg('💡 <b>'+(mv?esc(pos.san(mv)):line.move)+'</b> — '+esc(helpSentence(pos,line)));
}
function sxRaw(uci){
  const pos=G.pos,f=Chess.sqIdx(uci.slice(0,2)),t=Chess.sqIdx(uci.slice(2,4));
  return {f,t,p:pos.b[f],c:pos.b[t]||0,fl:0,pr:0,raw:true};
}
function sxTrollMove(f,t){const m=sxRaw(G.pos.uciSq?G.pos.uciSq(f,t):Chess.sqName(f)+Chess.sqName(t));playMove(m,false);}
/* teleport: tráo / ăn bằng tay, không tốn lượt */
function sxApplyTp(g,f,t){
  const b=g.pos.b,a=b[f],c=b[t];if(!a||f===t||(c&7)===6||(a&7)===6&&false)return false;
  if((a&7)===1&&((t>>4)===0||(t>>4)===7))return false;
  b[t]=a;b[f]=(c&&((c&8)===(a&8)))?c:0;g.pos.ep=-1;
  if((a&7)===6)g.pos.ks[(a&8)>>3]=t;if(c&&(c&7)===6&&(c&8)===(a&8))g.pos.ks[(c&8)>>3]=f;
  const last=g.plies[g.plies.length-1];
  if(last){last.fenAfter=g.pos.toFEN();g.fens[g.fens.length-1]=last.fenAfter;g.keys[g.keys.length-1]=g.pos.key();}
  board.set(g.pos,{last:last?[last.m.f,last.m.t]:null});g.secret=true;
  return true;
}
const SXH={
  after(g,rec,byBot){
    if(!byBot||!SX.pending)return;const p=SX.pending;SX.pending=null;
    const v=g.pos.b[p.f];if(!v||((v&8)>>3)!==g.me){sxRender();return;}
    if(sxApplyTp(g,p.f,p.t)){if(g.cfg.mode==='mp'){mpSend({t:'tp',f:p.f,t2:p.t});mpSaveNow&&mpSaveNow();}Sound.play('castle');}
    sxRender();
  },
  canSelect(sq){
    if(!G||G.over||G.hold||drawing||G.viewIdx!==G.plies.length)return null;
    const v=G.pos.b[sq];if(!v||((v&8)>>3)!==G.me)return null;
    if(SX.armed&&!SX.pending)return true;
    return null;
  },
  targets(sq){
    if(SX.armed&&!SX.pending){const o=[];for(let s=0;s<128;s++){if(s&0x88){s+=7;continue;}if(s===sq)continue;const v=G.pos.b[s];if(v&&(v&7)===6)continue;o.push({to:s,cap:!!v&&((v&8)>>3)!==G.me,promo:false});}return o;}
    if(SX.troll&&G.pos.turn===G.me){const o=[];for(let s=0;s<128;s++){if(s&0x88){s+=7;continue;}if(s===sq)continue;const v=G.pos.b[s];if(v&&((v&8)>>3)===G.me)continue;o.push({to:s,cap:!!v,promo:false});}return o;}
    return null;
  },
  onMove(f,t){
    if(SX.armed&&!SX.pending){SX.pending={f,t};SX.armed=false;board.clearArrows();board.addArrow(f,t,'#a855f7');sxRender();return true;}
    if(SX.troll&&G.pos.turn===G.me){const m=sxRaw(Chess.sqName(f)+Chess.sqName(t));const ok=G.pos.legal().some(x=>x.f===f&&x.t===t);if(ok)return false;playMove(m,false);return true;}
    return false;
  }
};
function sxInit(){
  const brand=document.querySelector('.brand');
  const tap=()=>{const n=performance.now();SX.taps=(n-SX.tt<700)?SX.taps+1:1;SX.tt=n;if(SX.taps>=5){SX.taps=0;sxToggle();}};
  if(brand)brand.addEventListener('click',tap);
  document.addEventListener('keydown',e=>{if(e.ctrlKey&&e.shiftKey&&e.code==='KeyX'){e.preventDefault();sxToggle();}});
}
function sxReset(){SX.armed=false;SX.pending=null;SX.troll=false;const b=$('#secretBar');if(b){b.hidden=!SX.open;sxRender();}}
