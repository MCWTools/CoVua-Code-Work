/* ===================== APP – phần C: màn Review (Learn more) + khởi tạo ===================== */
let rv=null;
function closeReview(){const e=document.getElementById('review');if(e)e.remove();rv=null;}
const fmtEval=cp=>cp==null?'—':(Math.abs(cp)>=9000?(10000-Math.abs(cp)<=0?'Chiếu hết':(cp>0?'#':'-#')+(10000-Math.abs(cp))):((cp>0?'+':'')+(cp/100).toFixed(2)));
function allAnalyzed(g){
  for(let i=0;i<=g.plies.length;i++)if(!g.analysis[i])return false;
  return g.plies.every(p=>p.cls);
}
function openReview(g){
  closeReview();
  const el=document.createElement('div');el.id='review';
  el.innerHTML='<div class="rv-top"><h2>📊 Phân tích ván cờ</h2><div style="display:flex;gap:8px"><button class="gbtn" id="rvClose">✕ Đóng</button><button class="gbtn green" id="rvAgain">↻ Chơi lại</button></div></div><div class="rv-wrap" id="rvBody"><div class="sbox"><div class="sub">Đang phân tích từng nước đi bằng Stockfish…</div><div class="prog"><i id="rvProg"></i></div><div id="rvProgTxt" class="sub"></div></div></div>';
  document.body.appendChild(el);
  $('#rvClose').onclick=()=>{closeReview();};
  $('#rvAgain').onclick=()=>{closeReview();startGame({...g.cfg});};
  rv={g};
  if(g===G)queueAnalysis(g);
  const poll=()=>{
    if(!rv||rv.g!==g)return;
    const done=g.analysis.filter(Boolean).length,tot=g.plies.length+1;
    const pr=$('#rvProg');if(pr){pr.style.width=Math.round(done/tot*100)+'%';$('#rvProgTxt').textContent=done+' / '+tot+' thế cờ';}
    if(allAnalyzed(g)){onAnalysisIdle(g);buildReview(g);}else setTimeout(poll,250);
  };
  poll();
}
function bandOf(e){return Core.rankBand(e);}
function buildReview(g){
  const rec={plies:g.plies,me:g.me,result:g.result,timed:g.timed,initialClock:g.initialClock};
  const M=Analysis.deepStats(rec);const ins=Analysis.buildInsights(rec,M);const tags=Analysis.playstyle(M,rec);const plan=Analysis.trainingPlan(M,ins,profile.elo);
  const res=g.result,me=g.me;const won=res.winner===me,lost=res.winner===1-me;
  const perf=Core.perfVsOpp(M.perf,ratingOpp(g),M.n);const r=g.rating;
  const accMe=M.acc==null?0:M.acc,accOp=M.opp.acc==null?0:M.opp.acc;
  const body=$('#rvBody');
  const eloLine=r.rated?('<div class="big '+(r.delta>=0?'green':'redc')+'">'+Math.round(r.before)+' → '+Math.round(r.after)+'</div><div class="sm">'+(r.delta>=0?'+':'')+r.delta+' Elo · '+esc(Core.rankName(r.after))+(r.helpCapped?(r.helpCapped==='undo'?' · đã dùng Hoàn tác nên Elo chỉ tính một nửa':' · đã dùng Help me nên không được cộng Elo'):'')+'</div>'):('<div class="big" style="color:var(--tx2)">'+Math.round(profile.elo)+'</div><div class="sm">Ván không tính Elo ('+(r.reason==='preset'?'ván Preset':r.reason==='undo'?'đã dùng Hoàn tác':'quá ngắn')+')</div>');
  body.innerHTML=
   '<div class="rv-sum">'+
   '<div class="sbox"><div class="big" style="font-family:var(--font)">'+(won?'🏆 Thắng':lost?'💀 Thua':'🤝 Hòa')+'</div><div class="lab">Kết quả</div><div class="sm">'+esc(REASONS[res.reason]||'')+' · '+Math.ceil(g.plies.length/2)+' nước</div></div>'+
   '<div class="sbox"><div class="big"><span class="green">'+accMe.toFixed(1)+'</span><span style="color:var(--tx3);font-size:20px"> vs </span><span style="color:var(--tx2)">'+accOp.toFixed(1)+'</span></div><div class="lab">Độ chính xác (bạn vs '+esc(oppLabel(g.cfg))+')</div></div>'+
   '<div class="sbox"><div class="big" style="color:var(--gold)">'+(perf||'—')+'</div><div class="lab">Elo ước tính của bạn ở ván này</div><div class="sm">'+(perf?esc(bandOf(perf)):'')+'</div></div>'+
   '<div class="sbox">'+eloLine+'<div class="lab">Elo hiện tại (gốc '+Math.round(profile.base)+')</div></div></div>'+
   '<div class="tabs" id="rvTabs"><button data-t="ov" class="on">Tổng quan</button><button data-t="co">🎓 Coach</button><button data-t="mv">Nước đi</button><button data-t="cp">Ăn quân</button><button data-t="st">Phong cách</button><button data-t="im">Cần cải thiện</button></div>'+
   '<div id="rvPane"></div>';
  rv.M=M;rv.ins=ins;rv.tags=tags;rv.plan=plan;rv.idx=g.plies.length;rv.tab=(g.coach&&g.coach!=='off')?'co':'ov';
  $$('#rvTabs button').forEach(x=>x.classList.toggle('on',x.dataset.t===rv.tab));rv.perf=perf;
  $$('#rvTabs button').forEach(b=>b.onclick=()=>{rv.tab=b.dataset.t;$$('#rvTabs button').forEach(x=>x.classList.toggle('on',x===b));renderTab();});
  renderTab();
}
function dotHTML(c){const B=BADGES[c];return '<span class="dot" style="background:'+B.c+'">'+B.t+'</span>';}
function renderTab(){
  const g=rv.g,p=$('#rvPane');rv.board=null;
  ({ov:tabOverview,co:tabCoach,mv:tabMoves,cp:tabCaptures,st:tabStyle,im:tabImprove})[rv.tab](g,p);
}
/* ---- Tổng quan ---- */
function tabOverview(g,p){
  const M=rv.M,O=M.opp;
  let rows='';
  Analysis.CLS_ORDER.forEach(c=>{rows+='<tr><td>'+dotHTML(c)+esc(Analysis.CLS_VN[c])+'</td><td><b>'+M.counts[c]+'</b></td><td>'+O.counts[c]+'</td></tr>';});
  const ph=(n,a,k)=>'<div class="phase"><span>'+n+'</span><div class="bar"><i style="width:'+(a==null?0:Math.round(a))+'%;background:'+(a==null?'#555':a>=85?'var(--green)':a>=65?'#f7c631':'var(--red)')+'"></i></div><b>'+(a==null?'—':Math.round(a)+'%')+'</b></div>';
  const mine=g.plies.filter(x=>x.color===g.me);
  p.innerHTML='<div class="rv-grid"><div><h3 class="sec" style="margin-top:0">Phân loại nước đi</h3><table class="tbl"><tr><th></th><th>Bạn</th><th>'+esc(oppLabel(g.cfg))+'</th></tr>'+rows+'</table></div>'+
   '<div><h3 class="sec" style="margin-top:0">Độ chính xác theo giai đoạn</h3>'+ph('Khai cuộc',M.open)+ph('Trung cuộc',M.mid)+ph('Tàn cuộc',M.end)+
   '<h3 class="sec">Thông số trận</h3><table class="tbl"><tr><td>Số nước của bạn</td><td><b>'+M.n+'</b></td></tr><tr><td>Thời gian TB mỗi nước</td><td><b>'+(M.avgTime!=null?(M.avgTime/1000).toFixed(1)+'s':'—')+'</b></td></tr>'+
   '<tr><td>Số lần ăn quân / chiếu</td><td><b>'+M.captures+' / '+M.checks+'</b></td></tr><tr><td>Nhập thành</td><td><b>'+(M.castlePly?('nước '+M.castlePly):'không')+'</b></td></tr>'+
   '<tr><td>Từ ?! đến ?? (lỗi)</td><td><b>'+(M.counts.inaccuracy+M.counts.mistake+M.counts.miss+M.counts.blunder)+'</b></td></tr></table></div></div>'+
   '<h3 class="sec">Biểu đồ thế trận (nhấn để xem nước đó)</h3><canvas class="gr" id="grC"></canvas>';
  drawGraph($('#grC'),g,null,idx=>{rv.idx=idx;rv.tab='mv';$$('#rvTabs button').forEach(x=>x.classList.toggle('on',x.dataset.t==='mv'));renderTab();});
}
function drawGraph(cv,g,cur,onPick){
  const w=cv.width=cv.clientWidth*2,h=cv.height=cv.clientHeight*2,ctx=cv.getContext('2d');
  const n=g.plies.length;ctx.fillStyle='#3a3835';ctx.fillRect(0,0,w,h);
  const X=i=>n?w*i/n:0;const Y=i=>{const cp=g.evalW[i];const v=cp==null?50:wp(cp);return h*(1-v/100);};
  ctx.beginPath();ctx.moveTo(0,h);for(let i=0;i<=n;i++)ctx.lineTo(X(i),Y(i));ctx.lineTo(w,h);ctx.closePath();ctx.fillStyle='#f4f4f4';ctx.fill();
  ctx.strokeStyle='#888';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,h/2);ctx.lineTo(w,h/2);ctx.stroke();
  for(let i=1;i<=n;i++){const q=g.plies[i-1];if(!q.cls)continue;if(['blunder','mistake','miss','brilliant','great','inaccuracy'].includes(q.cls)){
    ctx.fillStyle=BADGES[q.cls].c;ctx.beginPath();ctx.arc(X(i),Y(i),q.color===g.me?9:5,0,7);ctx.fill();if(q.color===g.me){ctx.strokeStyle='#000';ctx.lineWidth=2;ctx.stroke();}}}
  if(cur!=null){ctx.strokeStyle='#81b64c';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(X(cur),0);ctx.lineTo(X(cur),h);ctx.stroke();}
  cv.onclick=e=>{const r=cv.getBoundingClientRect();onPick(clamp(Math.round((e.clientX-r.left)/r.width*n),0,n));};
}
/* ---- Nước đi ---- */
function tabMoves(g,p){
  p.innerHTML='<div class="rv-grid"><div><div class="rvb"><div id="rvBoard"></div></div>'+
   '<div class="navrow" style="margin-top:10px"><button class="ibtn" id="rF">⏮</button><button class="ibtn" id="rP">◀</button><button class="ibtn" id="rN">▶</button><button class="ibtn" id="rL">⏭</button><button class="ibtn" id="rBest" title="Nước tốt nhất kế tiếp">⏩ Lỗi kế</button></div>'+
   '<div class="expl" id="rvExpl"></div><canvas class="gr" id="grC2" style="height:90px;margin-top:10px"></canvas></div>'+
   '<div><div class="card rvmoves" id="rvMoves"></div></div></div>';
  rv.board=new BoardView($('#rvBoard'),{disabled:()=>true});
  rv.board.setFlip(g.me===1);
  const list=$('#rvMoves');let h='';
  for(let i=0;i<g.plies.length;i+=2){
    const w=g.plies[i],b=g.plies[i+1];
    const cell=(q,idx)=>q?'<span class="c" data-i="'+idx+'">'+(q.cls?dotHTML(q.cls):'')+esc(q.san)+'</span>':'<span></span>';
    h+='<div class="mv"><span class="n">'+(i/2+1)+'.</span>'+cell(w,i+1)+cell(b,i+2)+'</div>';
  }
  list.innerHTML=h;$$('.c',list).forEach(c=>c.onclick=()=>rvGo(+c.dataset.i));
  $('#rF').onclick=()=>rvGo(0);$('#rP').onclick=()=>rvGo(rv.idx-1);$('#rN').onclick=()=>rvGo(rv.idx+1);$('#rL').onclick=()=>rvGo(g.plies.length);
  $('#rBest').onclick=()=>{for(let i=rv.idx+1;i<=g.plies.length;i++){const q=g.plies[i-1];if(q.color===g.me&&['inaccuracy','mistake','miss','blunder'].includes(q.cls)){rvGo(i);return;}}toast('Không còn lỗi nào phía sau.');};
  rvGo(rv.idx);
}
function rvGo(i){
  const g=rv.g;i=clamp(i,0,g.plies.length);rv.idx=i;
  if(!rv.board)return;
  const pos=Pos.fromFEN(g.fens[i]);rv.board.set(pos,hlFor2(g,i));
  const q=i>0?g.plies[i-1]:null;
  rv.board.showBadge(q&&q.cls?q.m.t:null,q&&q.cls);rv.board.removeSysArrows();
  if(q&&q.bestUci&&q.uci!==q.bestUci&&['inaccuracy','mistake','miss','blunder','good','excellent'].includes(q.cls)){
    const f=Chess.sqIdx(q.bestUci.slice(0,2)),t=Chess.sqIdx(q.bestUci.slice(2,4));
    const pt=pos&&Pos.fromFEN(q.fenBefore);const v=pt.b[f];
    rv.board.addArrow(f,t,'#3fd16a',v?PN[(v&7)-1]:null);
  }
  $$('#rvMoves .c').forEach(c=>c.classList.toggle('on',+c.dataset.i===i));
  const on=$('#rvMoves .c.on');if(on)on.scrollIntoView({block:'nearest'});
  $('#rvExpl').innerHTML=explain(g,i);
  const cv=$('#grC2');if(cv)drawGraph(cv,g,i,rvGo);
}
function hlFor2(g,idx){const p=idx>0?g.plies[idx-1]:null;if(!p)return {};const pos=Pos.fromFEN(g.fens[idx]);return {last:[p.m.f,p.m.t],check:pos.inCheck()?pos.ks[pos.turn]:null};}
function explain(g,i){
  if(i===0)return '<div class="h">Thế cờ ban đầu</div>Dùng ◀ ▶ hoặc nhấn vào nước đi để xem từng nước. Mũi tên xanh là nước tốt hơn engine đề nghị.';
  const q=g.plies[i-1];const who=q.color===g.me?'Bạn':'Đối thủ';const B=BADGES[q.cls]||{t:'',c:'#666'};
  let t='<div class="h"><span class="dot" style="background:'+B.c+';display:inline-grid;place-items:center;width:26px;height:26px;border-radius:50%;color:#fff;font-size:12px">'+B.t+'</span>'+Math.ceil(i/2)+(q.color?'...':'.')+' '+esc(q.san)+' — '+esc(Analysis.CLS_VN[q.cls]||'')+'</div>';
  const parts=[];
  parts.push(who+' đi '+Analysis.NAMES[q.piece]+(q.captured?', ăn '+Analysis.NAMES[q.captured]:'')+(q.isCheck?', chiếu':'')+'.');
  if(q.loss>0&&q.cls!=='book')parts.push('Nước này làm giảm ~<b>'+q.loss+'%</b> cơ hội thắng so với nước tốt nhất.');
  const gaveMate=/#$/.test(q.san);
  if(q.bestSan&&q.uci!==q.bestUci&&!gaveMate)parts.push('Nước tốt nhất: <b>'+esc(q.bestSan)+'</b> (mũi tên xanh).');
  if(q.cls==='brilliant')parts.push('Một đòn hy sinh quân đúng lúc — engine xác nhận đây là nước rất hay!');
  if(q.cls==='great')parts.push('Đây gần như là nước duy nhất giữ/thắng thế trận.');
  if(q.cls==='book')parts.push('Nước đi trong lý thuyết khai cuộc.');
  if(gaveMate)parts.push('<b>Chiếu hết!</b> Ván đấu kết thúc bằng nước này.');
  if(q.bestMate>0&&q.uci!==q.bestUci&&!gaveMate)parts.push('Lẽ ra có đường <b>chiếu hết</b> trong '+q.bestMate+' nước!');
  if(q.timeMs!=null)parts.push('Thời gian: '+(q.timeMs/1000).toFixed(1)+'s.');
  parts.push('Đánh giá sau nước: <b>'+fmtEval(g.evalW[i])+'</b>.');
  return t+parts.join(' ')+coTagHTML(g,i);
}
/* ---- Ăn quân ---- */
function tabCaptures(g,p){
  const caps=g.plies.filter(q=>q.captured);const me=g.me;
  const mineCap={},lostCap={};
  caps.forEach(q=>{const t=q.captured;if(q.color===me)mineCap[t]=(mineCap[t]||0)+1;else lostCap[t]=(lostCap[t]||0)+1;});
  const sumV=o=>Object.keys(o).reduce((s,k)=>s+o[k]*Chess.VAL[PN.indexOf(k)+1],0);
  const icons=(o,colorOfPiece)=>Object.keys(o).sort((a,b)=>'QRBNP'.indexOf(a)-'QRBNP'.indexOf(b)).map(k=>'<span style="display:inline-flex;align-items:center;margin-right:8px">'+Pieces.svg(colorOfPiece+k)+'×'+o[k]+'</span>').join('')||'<span style="color:var(--tx3)">chưa có</span>';
  const myC=me?'b':'w',opC=me?'w':'b';
  let rows='';
  caps.forEach(q=>{
    const idx=q.i;const next=g.plies[idx];
    const recap=next&&next.captured&&next.uci.slice(2,4)===q.uci.slice(2,4);
    let tag='';if(recap)tag='<span class="tg">Đổi quân</span>';
    else if(q.delta!=null&&q.delta>=2)tag='<span class="tg" style="background:#2f3a24;color:#cfe8a8">Lời quân</span>';
    else if(q.delta!=null&&q.delta<=-2)tag='<span class="tg" style="background:#4a2a2a;color:#f3b0b0">Mất quân</span>';
    rows+='<div class="capl" data-i="'+idx+'">'+Pieces.svg((q.color?'b':'w')+q.piece)+'<span style="color:var(--tx3)">→</span>'+Pieces.svg((q.color?'w':'b')+q.captured)+'<span class="t"><b>'+(q.color===me?'Bạn':'Đối thủ')+'</b> · '+Math.ceil(idx/2)+(q.color?'...':'.')+esc(q.san)+(q.cls?' '+dotHTML(q.cls):'')+'</span>'+tag+'</div>';
  });
  const mn=sumV(mineCap),ln=sumV(lostCap);
  p.innerHTML='<div class="rv-grid"><div><h3 class="sec" style="margin-top:0">Bạn đã ăn</h3><div class="mat">'+icons(mineCap,opC)+'</div><div style="color:var(--tx2);margin-top:4px">Tổng giá trị: <b>'+mn+'</b> điểm</div>'+
   '<h3 class="sec">Bạn bị ăn</h3><div class="mat">'+icons(lostCap,myC)+'</div><div style="color:var(--tx2);margin-top:4px">Tổng giá trị: <b>'+ln+'</b> điểm</div>'+
   '<div class="expl" style="margin-top:14px">Cán cân ăn quân: <b class="'+(mn>=ln?'green':'redc')+'">'+(mn-ln>=0?'+':'')+(mn-ln)+'</b> điểm vật chất. '+(mn>ln?'Bạn ăn nhiều hơn bị ăn.':mn<ln?'Bạn bị ăn nhiều hơn — kiểm tra lại các nước mất quân.':'Hai bên ngang nhau.')+'</div></div>'+
   '<div><h3 class="sec" style="margin-top:0">Lịch sử ăn quân ('+caps.length+')</h3><div class="card" style="padding:0;max-height:480px;overflow:auto">'+(rows||'<div style="padding:14px;color:var(--tx3)">Không có quân nào bị ăn.</div>')+'</div></div></div>';
  $$('.capl',p).forEach(c=>c.onclick=()=>{rv.idx=+c.dataset.i;rv.tab='mv';$$('#rvTabs button').forEach(x=>x.classList.toggle('on',x.dataset.t==='mv'));renderTab();});
}
/* ---- Phong cách ---- */
function insCard(i){return '<div class="ins '+(i.t==='good'?'good':'')+'"><div class="ic">'+i.ico+'</div><div><h4>'+esc(i.title)+'</h4><p>'+i.body+'</p>'+(i.fix?'<div class="fix">💡 '+esc(i.fix)+'</div>':'')+'</div></div>';}
function tabStyle(g,p){
  const M=rv.M;const perf=rv.perf||profile.elo;
  const goods=rv.ins.filter(i=>i.t==='good').sort((a,b)=>b.sev-a.sev);
  const bads=rv.ins.filter(i=>i.t==='bad').sort((a,b)=>b.sev-a.sev);
  const summary='Ở ván này bạn chơi ở mức khoảng <b style="color:var(--gold)">'+perf+' Elo</b> ('+esc(bandOf(perf))+'). '+
    (goods.length?'Điểm mạnh nổi bật: <b>'+esc(goods[0].title)+'</b>. ':'')+(bads.length?'Cần ưu tiên sửa: <b>'+esc(bads[0].title)+'</b>.':'Chưa phát hiện lỗi lớn nào — tuyệt vời!');
  p.innerHTML='<div class="expl" style="margin-top:0">'+summary+'</div><h3 class="sec">Phong cách chơi của bạn</h3>'+
    rv.tags.map(t=>'<div class="tag"><b>'+esc(t[0])+'</b><span>'+esc(t[1])+'</span></div>').join('')+
    '<h3 class="sec">Điểm tốt</h3>'+(goods.map(insCard).join('')||'<div style="color:var(--tx3)">Chưa có điểm nổi bật — chơi thêm vài ván nữa nhé.</div>');
}
function tabImprove(g,p){
  const bads=rv.ins.filter(i=>i.t==='bad').sort((a,b)=>b.sev-a.sev);
  p.innerHTML='<h3 class="sec" style="margin-top:0">Những lỗi bạn mắc trong ván này</h3>'+(bads.map(insCard).join('')||'<div class="expl">Không phát hiện lỗi đáng kể. Hãy thử thách mình với đối thủ mạnh hơn!</div>')+
    '<h3 class="sec">Bạn cần làm gì để tiến bộ</h3><ol class="plan card" style="padding-left:34px">'+rv.plan.map(x=>'<li><b>'+esc(x.title)+':</b> '+esc(x.text)+'</li>').join('')+'</ol>';
}
/* ===================== Khởi tạo ===================== */
(function init(){
  document.body.insertAdjacentHTML('afterbegin',Pieces.symbols()+Icons.sprite());
  if(profile&&profile.settings&&profile.settings.sound===false)Sound.on=false;
  setupUI();renderHeader();renderProfile();
  $('#btnStart').disabled=true;
  // điều khiển
  $('#btnUndo').onclick=()=>undo();$('#btnDraw2').onclick=()=>$('#btnDraw').click();
  $('#btnFlip').onclick=()=>{if(!G)return;board.setFlip(!board.flip);renderBars();updateClocks();};
  $('#btnDraw').onclick=()=>{if(!G)return;drawing?exitDraw():enterDraw();};
  $('#drDone').onclick=exitDraw;$('#drUndo').onclick=()=>board.undoArrow();$('#drClear').onclick=()=>board.clearArrows();
  $('#btnDrawOffer').onclick=offerDraw;$('#btnResign').onclick=resign;$('#btnReviewNow').onclick=()=>G&&openReview(G);
  $('#nvFirst').onclick=()=>gotoView(0);$('#nvPrev').onclick=()=>gotoView(G.viewIdx-1);$('#nvNext').onclick=()=>gotoView(G.viewIdx+1);$('#nvLast').onclick=()=>gotoView(G.plies.length);
  $('#tgBadge').onchange=()=>{if(G){renderMoves();showBadgeFor(G.viewIdx);}};
  $('#tgEval').onchange=()=>renderEval();
  document.addEventListener('keydown',e=>{
    if(/INPUT|TEXTAREA/.test((e.target||{}).tagName))return;
    if(rv&&rv.board){if(e.key==='ArrowLeft')rvGo(rv.idx-1);else if(e.key==='ArrowRight')rvGo(rv.idx+1);return;}
    if(!G||$('#game').hidden)return;
    if(e.key==='ArrowLeft')gotoView(G.viewIdx-1);else if(e.key==='ArrowRight')gotoView(G.viewIdx+1);
    else if(e.key==='ArrowUp')gotoView(0);else if(e.key==='ArrowDown')gotoView(G.plies.length);
    else if(e.key==='Escape'&&drawing)exitDraw();else if(e.key==='f'||e.key==='F')$('#btnFlip').click();
    else if(e.ctrlKey||e.metaKey||e.altKey)return;
    else if((e.key==='h'||e.key==='H')&&!(G&&G.cfg.hl))$('#btnHelp').click();
    else if((e.key==='u'||e.key==='U')&&!(G&&G.cfg.hl))$('#btnUndo').click();
    else if(e.key==='e'||e.key==='E'){const t=$('#tgEval');t.checked=!t.checked;t.onchange();}
    else if(e.key==='d'||e.key==='D')$('#btnDraw').click();
  });
  document.addEventListener('pointerdown',()=>Sound.unlock(),{once:true});
  mpInit();chatInit();psInit();sxInit();try{mpFetchIp();}catch(e){}setTimeout(mpAutoResume,400);initLearn();initHelp();lmInit();coInit();
  startEngines();
  if(!profile)askEstimatedElo(false);
  window.__chess={Chess,Pos,wp:Core.wp||wp,uciOf,sitGenMid:(t,e)=>sitGenMid(t,e),sitEnd:(a,b)=>sitEnd(a,b),chooseHuman,endGame,helpSentence,get LN(){return LN;},get G(){return G;},get board(){return board;},startGame,playMove,ENG,Core,Analysis,book,openReview,get profile(){return profile;}};
})();
window.__onBack=function(){
  const md=document.querySelector('.modal');if(md){const b=md.querySelector('button');if(b&&!md.querySelector('#rsLearn')){b.click();return true;}return true;}
  if(rv){closeReview();return true;}
  if(learnBack())return true;
  if(drawing){exitDraw();return true;}
  if(!$('#game').hidden&&G&&!G.over){resign();return true;}
  if(!$('#game').hidden){showSetup();return true;}
  return false;
};
