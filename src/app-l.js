/* ===================== APP – phần L: Learning mode (Test move · đe dọa/phòng thủ · bước tới/lùi) ===================== */
const LM={on:false,sim:null,stack:[],cache:new Map(),threat:false,tok:0,busy:false,plyN:0};
const LMH={
  on(){return LM.on;},
  canSelect(sq){if(!LM.on)return null;const v=LM.sim.b[sq];return !!v&&((v&8)>>3)===LM.sim.turn;},
  targets(sq){if(!LM.on)return null;const out=[],seen={};for(const m of LM.sim.legal())if(m.f===sq&&!seen[m.t]){seen[m.t]=1;out.push({to:m.t,cap:!!m.c,promo:!!m.pr});}return out;},
  onMove(f,t,pr){
    if(!LM.on)return false;
    const m=LM.sim.legal().find(x=>x.f===f&&x.t===t&&(x.pr||0)===(pr||0));
    if(m)lmPlay(m);else Sound.play('illegal');
    return true;
  }
};
const LM_ARROW={risk:'#ff5d5d',gain:'#37c871',best:'#2d9cff'};
function lmReset(c){
  LM.on=false;LM.tok++;LM.sim=null;LM.stack=[];LM.cache.clear();LM.busy=false;LM.threat=false;
  const on=!!(c&&c.mode!=='mp'&&c.mode!=='2p');
  const bt=$('#btnTest'),bh=$('#btnThreat'),bar=$('#lmBar');
  if(bt)bt.hidden=!on;if(bh){bh.hidden=!on;bh.classList.remove('on');}
  if(bar){bar.hidden=true;bar.innerHTML='';}
  if(board){board.setMarks(null);board.removeSysArrows&&board.removeSysArrows();}
  const tb=$('#testBan');if(tb)tb.hidden=true;
}
function lmCurrentPos(){return LM.on?LM.sim:Pos.fromFEN(G.fens[G.viewIdx]);}
function lmEnter(){if(G&&G.cfg.hl)return;
  const g=G;if(!g||g.cfg.mode==='mp'||g.cfg.mode==='2p')return;
  if(g.over||g.hold||drawing){toast('Không thể Test move lúc này.');return;}
  if(g.viewIdx!==g.plies.length||g.pos.turn!==g.me){toast('Chờ tới lượt bạn (ở nước hiện tại) rồi bấm Test mode.');return;}
  if(LM.on){lmExit();return;}
  helpClear();board.clearArrows();board.clearSel();
  LM.on=true;LM.sim=g.pos.clone();LM.stack=[];LM.plyN=g.plies.length;LM.busy=false;LM.tok++;
  $('#btnTest').classList.add('on');g.usedHelp=true;$('#testBan').hidden=false;
  CoachH.testOn();
  lmAn(g.pos.toFEN());
  lmRefresh();
}
function lmExit(){
  const was=LM.on;LM.on=false;LM.tok++;LM.sim=null;LM.stack=[];LM.busy=false;
  const bt=$('#btnTest');if(bt)bt.classList.remove('on');
  const tb=$('#testBan');if(tb)tb.hidden=true;
  if(!G)return;
  if(was)CoachH.testOff();
  if(was){board.clearSel();board.set(Pos.fromFEN(G.fens[G.viewIdx]),hlFor(G.viewIdx));}
  lmOnRender();
}
function lmOnRender(){
  const bar=$('#lmBar');if(!bar)return;
  if(!G||G.cfg.mode==='mp'||G.cfg.mode==='2p'){bar.hidden=true;return;}
  if(LM.on){if(G.over||G.plies.length!==LM.plyN||G.pos.turn!==G.me){lmExit();}return;}
  if(LM.threat&&!G.over){lmRenderBar(true);}
  else{bar.hidden=true;bar.innerHTML='';board.setMarks(null);board.removeSysArrows&&board.removeSysArrows();}
}
function lmToggleThreat(){if(G&&G.cfg.hl)return;
  if(!G||G.cfg.mode==='mp'||G.cfg.mode==='2p')return;
  LM.threat=!LM.threat;$('#btnThreat').classList.toggle('on',LM.threat);
  if(LM.on)lmRefresh();else lmOnRender();
}
/* phân tích có cache; thử lại nếu bị engine nền huỷ */
async function lmAn(fen){
  if(LM.cache.has(fen))return LM.cache.get(fen);
  const g=G;if(g){const i=g.fens.lastIndexOf(fen);if(i>=0&&g.analysis[i]){LM.cache.set(fen,Promise.resolve(g.analysis[i]));return g.analysis[i];}}
  const pr=(async()=>{
    const pos=Pos.fromFEN(fen),legal=pos.legal();
    if(!legal.length)return Analysis.termAnalysis(pos);
    if(pos.insufficient()||pos.half>=100)return {terminal:'draw',lines:[{move:null,cp:0,depth:99,multipv:1}]};
    const P=ENG.an.kind==='stockfish'?AN_SF:AN_FB;
    for(let k=0;k<6;k++){
      const r=await ENG.an.analyze({fen,depth:P.depth,movetime:P.movetime+400,multipv:Math.min(3,legal.length),skill:20});
      const lines=r&&!r.cancelled?r.lines.filter(l=>l.move):[];
      if(lines.length)return {lines,depth:r.depth};
      await new Promise(res=>setTimeout(res,350));
    }
    throw new Error('engine busy');
  })();
  LM.cache.set(fen,pr);
  pr.catch(()=>LM.cache.delete(fen));
  return pr;
}
function lmPlay(m){
  const sim=LM.sim,fenBefore=sim.toFEN();
  const rec={m,uci:sim.uci(m),san:sim.san(m),fenBefore,color:sim.turn,piece:PN[(m.p&7)-1],isPromo:!!m.pr};
  const ba=book.moves.get(sim.key());rec.book=!!(ba&&ba.some(e=>e.uci===rec.uci));
  const p2=sim.clone();p2.make(m);rec.fenAfter=p2.toFEN();rec.cap=!!m.c;
  LM.stack.push(rec);LM.sim=p2;LM.tok++;
  const chk=p2.inCheck();
  board.animate(m,p2,{last:[m.f,m.t],check:chk?p2.ks[p2.turn]:null});
  Sound.play(chk?'check':m.c?'capture':'move');
  if(m.c)board.burst(m.t,'cap');
  lmAn(rec.fenAfter);
  lmRefresh();
}
function lmBack(){
  if(!LM.on||!LM.stack.length)return;
  LM.stack.pop();LM.tok++;LM.busy=false;
  const p=Pos.fromFEN(LM.stack.length?LM.stack[LM.stack.length-1].fenAfter:G.fens[G.plies.length]);
  LM.sim=p;const last=LM.stack[LM.stack.length-1];
  board.set(p,last?{last:[last.m.f,last.m.t],check:p.inCheck()?p.ks[p.turn]:null}:{check:p.inCheck()?p.ks[p.turn]:null});
  Sound.play('move');lmRefresh();
}
async function lmStep(){
  if(!LM.on||LM.busy)return;
  LM.busy=true;const tok=LM.tok;lmRefresh(true);
  try{
    const A=await lmAn(LM.sim.toFEN());
    if(tok!==LM.tok||!LM.on)return;
    const ln=A.lines&&A.lines[0];const m=ln&&ln.move?LM.sim.fromUci(ln.move):null;
    LM.busy=false;
    if(!m){toast('Không còn nước nào để bước tiếp.');lmRefresh();return;}
    lmPlay(m);
  }catch(e){if(tok===LM.tok){LM.busy=false;toast('Engine đang bận, thử lại nhé.');lmRefresh();}}
}
function lmCommit(){
  if(!LM.on||!LM.stack.length)return;
  const first=LM.stack[0];if(first.color!==G.me)return;
  const m=G.pos.legal().find(x=>x.f===first.m.f&&x.t===first.m.t&&(x.pr||0)===(first.m.pr||0));
  lmExit();
  if(m)playMove(m,false);
}
/* ---- Insight → HTML + dấu trên bàn cờ ---- */
const LM_ST={hanging:'không ai bảo vệ',['bad-trade']:'đổi sẽ bị lỗ'};
function lmNames(pos,list){return list.map(s=>Insight.lab2(pos,s)).join(', ');}
function lmApplyMarks(pos,I){
  const marks={};
  I.pressured.forEach(p=>marks[p.sq]='prs');
  I.eAtt.forEach(p=>marks[p.sq]='prs');
  I.risk.forEach(p=>marks[p.sq]='risk');
  I.wins.forEach(p=>marks[p.sq]='gain');
  board.setMarks(marks);
  board.removeSysArrows&&board.removeSysArrows();
  const cheapest=(arr)=>arr.slice().sort((a,b)=>Chess.VAL[pos.b[a]&7]-Chess.VAL[pos.b[b]&7])[0];
  let n=0;
  for(const p of I.risk){if(n>=4)break;const a=cheapest(p.attackedBy);if(a!=null){board.addArrow(a,p.sq,LM_ARROW.risk);n++;}}
  for(const p of I.wins){if(n>=7)break;const a=cheapest(p.attackedBy);if(a!=null){board.addArrow(a,p.sq,LM_ARROW.gain);n++;}}
}
function lmInsightHTML(pos,I){
  const h=[];
  const li=(cls,t)=>h.push('<div class="li '+cls+'">'+t+'</div>');
  if(I.inCheck)li('r','⚠ <b>Vua bạn đang bị chiếu.</b>');
  if(I.risk.length)li('r','🔴 <b>Có thể bị mất:</b> '+I.risk.map(p=>'<b>'+esc(Insight.label(p))+'</b> ('+LM_ST[p.status]+'; bị '+esc(lmNames(pos,p.attackedBy))+' tấn công'+(p.defendedBy.length?', được '+esc(lmNames(pos,p.defendedBy))+' bảo vệ':'')+')').join('; '));
  else if(!I.inCheck)li('g','✅ Không quân nào của bạn bị mất không đáng.');
  if(I.pressured.length)li('o','🟠 <b>Đang bị tấn công nhưng đủ bảo vệ:</b> '+I.pressured.map(p=>esc(Insight.label(p))).join(', '));
  if(I.wins.length)li('g','🟢 <b>Bạn có thể ăn lời:</b> '+I.wins.map(p=>'<b>'+esc(Insight.label(p))+'</b> (bằng '+esc(lmNames(pos,p.attackedBy))+')').join('; '));
  if(I.eAtt.length)li('b','🔵 <b>Bạn đang gây áp lực:</b> '+I.eAtt.map(p=>esc(Insight.label(p))).join(', '));
  const thr=(arr)=>arr.slice(0,4).map(t=>'<b>'+esc(t.san)+'</b>'+(t.gain>0?' (+'+t.gain+')':t.gain<0?' <span class="lm-bad">(lỗ '+(-t.gain)+')</span>':'')).join(', ');
  if(I.oppThreats.length)li('r',(pos.turn===(1-I.me)?'⚔ Đối thủ <b>có thể đi</b>: ':'⚔ Nếu đối thủ được đi, họ sẽ có: ')+thr(I.oppThreats));
  if(I.myThreats.length)li('g','🗡 '+(pos.turn===I.me?'Bạn có thể đi':'Nếu tới lượt bạn')+': '+thr(I.myThreats));
  return h.join('');
}
function lmRenderBar(threatOnly,busy){
  const bar=$('#lmBar');bar.hidden=false;
  const pos=lmCurrentPos(),me=G.me;
  const I=Insight.insight(pos,me);I.me=me;
  lmApplyMarks(pos,I);
  let html='';
  if(threatOnly){
    html='<div class="lm-h">🛡 Bản đồ đe dọa <small>(đỏ = có thể mất · xanh = ăn lời được · cam = bị đánh nhưng đủ bảo vệ)</small></div><div class="lm-ins">'+lmInsightHTML(pos,I)+'</div>';
  }else{
    const chips=LM.stack.map((r,i)=>'<span class="lm-chip'+(r.color===me?' me':'')+'">'+(r.color===me?'Bạn':'Đối thủ')+' '+esc(r.san)+'</span>').join('<span class="lm-sep">›</span>');
    html='<div class="lm-h">🧪 <b>Test move</b> <span id="lmEv"></span></div>'+
      '<div class="lm-chips">'+(chips||'<span class="lm-hint">Kéo/bấm quân để thử một nước — chưa đi thật, thoải mái xem trước.</span>')+'</div>'+
      '<div class="lm-rate" id="lmRate"></div><div class="lm-next" id="lmNext"></div><div class="lm-ins">'+lmInsightHTML(pos,I)+'</div>'+
      '<div class="hb"><button class="gbtn" id="lmBack"'+(LM.stack.length?'':' disabled')+'>◀ Lùi</button>'+
      '<button class="gbtn" id="lmStep"'+(busy||LM.busy?' disabled':'')+'>'+(busy||LM.busy?'⏳ …':(pos.turn===me?'Bước ▶ (nước tốt nhất của bạn)':'Bước ▶ (đối thủ đáp)'))+'</button>'+
      '<button class="gbtn green" id="lmGo"'+(LM.stack.length&&LM.stack[0].color===me?'':' disabled')+'>✔ Đi nước này</button>'+
      '<button class="gbtn" id="lmX">Đóng</button></div>';
  }
  bar.innerHTML=html;
  if(threatOnly)return;
  $('#lmBack').onclick=lmBack;$('#lmStep').onclick=lmStep;$('#lmGo').onclick=lmCommit;$('#lmX').onclick=lmExit;
}
const LM_PVN=7;
function lmPvSan(pos,pv){const p=pos.clone(),out=[];for(const u of pv.slice(0,LM_PVN)){const m=p.fromUci(u);if(!m)break;const num=p.turn===0?(p.full+'.'):(out.length?'':p.full+'…');out.push((num?num+' ':'')+p.san(m));p.make(m);}return out.join(' ');}
function lmTopMoves(pos,A,me,color){
  return (A.lines||[]).slice(0,3).map((l,k)=>{const m=pos.fromUci(l.move);if(!m)return null;
    const cp=pos.turn===me?l.cp:-l.cp;return {san:pos.san(m),f:m.f,t:m.t,w:Math.round(wp(cp)),k,pv:l.pv||[l.move],mate:l.mate};}).filter(Boolean);
}
async function lmFill(){
  const tok=LM.tok;if(!LM.on)return;
  const sim=LM.sim,fen=sim.toFEN(),me=G.me;
  let A1;try{A1=await lmAn(fen);}catch(e){return;}
  if(tok!==LM.tok||!LM.on)return;
  const ev=$('#lmEv');
  if(ev&&A1.lines&&A1.lines[0]){const cp=sim.turn===me?A1.lines[0].cp:-A1.lines[0].cp;const w=Math.round(wp(cp));
    ev.innerHTML='— thế cờ: bạn <b>'+(w>=62?'đang hơn':w>=45?'cân bằng':w>=30?'hơi kém':'đang kém')+'</b> ('+w+'% thắng)'+(A1.lines[0].mate?' · có chiếu bí':'');}
  const last=LM.stack[LM.stack.length-1],rt=$('#lmRate'),nx=$('#lmNext');if(!rt)return;
  // what to do from the CURRENT test position
  const top=lmTopMoves(sim,A1,me);
  const showNext=()=>{
    if(!nx||!top.length||!A1.lines[0].move)return;
    const mineTurn=sim.turn===me;
    board.removeSysArrows&&0;
    top.forEach((t,k)=>board.addArrow(t.f,t.t,mineTurn?(k===0?'#2d9cff':'#7fb8f0'):(k===0?'#ff5d5d':'#ff9a94')));
    const line=A1.lines[0].pv?lmPvSan(sim,A1.lines[0].pv):'';
    nx.innerHTML='<div class="lm-box '+(mineTurn?'mine':'opp')+'"><div class="lm-bh">'+(mineTurn?'🎯 <b>Bạn nên đi tiếp:</b>':'🤖 <b>Đối thủ sẽ đi:</b>')+'</div>'+
      top.map((t,k)=>'<span class="lm-mv'+(k===0?' top':'')+'">'+(k===0?'★ ':'')+esc(t.san)+' <small>'+t.w+'%</small></span>').join('')+
      (line?'<div class="lm-pv">Dự đoán: '+esc(line)+'</div>':'')+'</div>';
  };
  if(!last){rt.innerHTML='';showNext();return;}
  rt.innerHTML='<span class="lm-wait">⏳ Đang đánh giá '+esc(last.san)+'…</span>';
  let A0;try{A0=await lmAn(last.fenBefore);}catch(e){return;}
  if(tok!==LM.tok||!LM.on)return;
  const r=Analysis.classifyMove(last,A0,A1,0);const B=BADGES[r.cls];
  const who=last.color===me?'Bạn':'Đối thủ';
  let extra='';
  if(r.bestUci&&r.bestUci!==last.uci&&r.bestSan){extra=' · Tốt hơn: <b>'+esc(r.bestSan)+'</b>';
    const f=Chess.sqIdx(r.bestUci.slice(0,2)),t=Chess.sqIdx(r.bestUci.slice(2,4));board.addArrow(f,t,LM_ARROW.best);}
  const dl=Math.round(r.wBest-r.wPlayed);
  rt.innerHTML='<span class="fb" style="background:'+B.c+'">'+B.t+'</span> <span>'+who+' đi <b>'+esc(last.san)+'</b> '+FB_TXT[r.cls]+extra+'</span>'+
    '<div class="lm-sub">Cơ hội thắng của '+(last.color===me?'bạn':'đối thủ')+': '+Math.round(r.wBest)+'% (nước tốt nhất) → <b>'+Math.round(r.wPlayed)+'%</b> (nước này)'+(dl>0?' · mất '+dl+'%':'')+'</div>';
  showNext();
  if(last.color===me){
    const replySan=top.length&&sim.turn!==me?top[0].san:'…';
    CoachH.testRate(last.san,r.cls,replySan);
    // after my test move, also show what I should do after the opponent's best reply
    if(top.length&&sim.turn!==me&&A1.lines[0].move){
      const m1=sim.fromUci(A1.lines[0].move);
      if(m1){const p2=sim.clone();p2.make(m1);
        lmAn(p2.toFEN()).then(A2=>{if(tok!==LM.tok||!LM.on)return;const t2=lmTopMoves(p2,A2,me);if(!t2.length)return;
          nx.innerHTML+='<div class="lm-box mine"><div class="lm-bh">🎯 <b>Nếu đối thủ đáp '+esc(replySan)+', bạn nên:</b></div>'+t2.map((t,k)=>'<span class="lm-mv'+(k===0?' top':'')+'">'+(k===0?'★ ':'')+esc(t.san)+' <small>'+t.w+'%</small></span>').join('')+'</div>';
          },()=>{});}
    }
  }
  if(r.cls==='brilliant'||r.cls==='great')Sound.play(r.cls);else if(r.cls==='blunder'||r.cls==='mistake')Sound.play(r.cls);
}
function lmRefresh(busy){
  if(!LM.on)return;
  lmRenderBar(false,busy);
  if(!busy)lmFill();
}
function lmInit(){
  $('#btnTest').onclick=lmEnter;$('#btnThreat').onclick=lmToggleThreat;
}
