/* ===================== APP – Hard Learning Mode =====================
   Sau mỗi nước của bot: ván dừng, 4 câu hỏi sinh từ CHÍNH thế cờ đó (hl-logic.js + Stockfish MultiPV).
   Dùng lại ENG.bot (không tạo engine mới). Thống kê lưu riêng trong profile.hl – không đụng tới Elo thường. */
const HLSK=[['threat','Phát hiện đe dọa'],['capture','Ăn quân & an toàn'],['tactic','Chiếu & chiến thuật'],['decision','Ra quyết định']];
const HLDEF=()=>({total:0,correct:0,skills:{threat:{n:0,c:0,r:[]},capture:{n:0,c:0,r:[]},tactic:{n:0,c:0,r:[]},decision:{n:0,c:0,r:[]}},recent:[],streak:0,best:0,cStreak:0,cBest:0,cPerfect:0,sets:0,games:0,mist:{},curve:[],off:0,sub:'train',resume:null});
function hlS(){
  if(!profile)return HLDEF();
  const d=HLDEF();if(!profile.hl)profile.hl=d;const h=profile.hl;
  for(const k in d)if(h[k]===undefined)h[k]=d[k];
  for(const [k] of HLSK)if(!h.skills[k])h.skills[k]=d.skills[k];
  return h;
}
const hlPct=(a,b)=>b?Math.round(100*a/b):0;
const hlLive=(g,tok,n)=>g===G&&!g.over&&g.hl&&g.hl.tok===tok&&g.plies.length===n;
const HLH={
  /* cfg khi bấm Bắt đầu */
  cfg(base){const h=hlS();return {mode:'bot',coach:'off',time:0,inc:0,hl:{sub:h.sub,base},elo:clamp(base+h.off,100,3200)};},
  start(g){
    const on=!!(g.cfg&&g.cfg.hl);document.body.classList.toggle('ishl',on);
    const p=$('#hlPanel');if(p){p.hidden=!on;p.innerHTML='';}
    if(!on)return;
    g.hl={sub:g.cfg.hl.sub,base:g.cfg.hl.base||g.cfg.elo,tok:0,busy:false,qs:null,i:0,ans:[],sets:0};
    hlIdle(g);
  },
  ask(g){hlAsk(g);},
  save(g){
    if(!g.hl||g.over||!profile)return;const h=hlS();
    h.resume={fen:g.pos.toFEN(),me:g.me,sub:g.hl.sub,base:g.hl.base,elo:g.cfg.elo,n:g.plies.length};saveProfile();
  },
  onEnd(g,res){
    if(!g.hl||!profile)return;g.hl.tok++;const h=hlS();
    if(!g.hl.exited){h.games++;h.resume=null;}
    saveProfile();const p=$('#hlPanel');if(p){p.hidden=false;p.innerHTML='<div class="hl-idle"><span>Hard Learning: ván đã kết thúc. Xem Thống kê ở màn hình chọn chế độ.</span></div>';}
    if(board)board.setMarks({});
  },
  pane(){hlPane();}
};

/* ---------- màn hình chọn chế độ ---------- */
function hlPane(){
  const h=hlS();const el=$('#hlPane');
  const D={train:'Training: có nút Gợi ý, giải thích ngay sau mỗi câu, hiện xác suất thắng của cả 4 nước ở câu 4.',chal:'Challenge: không gợi ý, ẩn xác suất thắng đến khi bạn chốt đáp án, chấm điểm sau 4 câu và tính chuỗi thử thách.'};
  el.innerHTML='<div class="tier-card"><div class="tn">🧠 Hard Learning Mode</div><div class="tt">Sau MỖI nước của bot, ván dừng và bạn phải trả lời 4 câu về chính thế cờ đó: đe dọa, ăn quân an toàn, chiếu/chiến thuật, và nước bạn sẽ đi. Câu hỏi sinh từ thế cờ thật, chấm bằng Stockfish. Chọn Elo bot ở trên – bot tự tăng/giảm nhẹ theo kết quả của bạn.</div></div>'+
   '<label class="lb">Chế độ luyện</label><div class="seg" id="hlSub"><button data-s="train">Training</button><button data-s="chal">Challenge</button></div>'+
   '<div class="tier-card" id="hlSubD"></div>'+
   '<div class="hl-sum" id="hlSum"></div>'+
   '<div class="hl-act"><button class="gbtn" id="hlStatBtn">📊 Thống kê</button><button class="gbtn" id="hlResBtn" hidden>▶ Tiếp tục ván dang dở</button></div>';
  const draw=()=>{const s=hlS().sub;$$('#hlSub button').forEach(b=>b.classList.toggle('on',b.dataset.s===s));$('#hlSubD').innerHTML='<div class="tt">'+D[s]+'</div>';
    const t=hlS();$('#hlSum').innerHTML='<div class="row"><span>Câu đã trả lời</span><b>'+t.total+'</b></div><div class="row"><span>Độ chính xác</span><b>'+hlPct(t.correct,t.total)+'%</b></div><div class="row"><span>Điều chỉnh Elo bot</span><b>'+(t.off>=0?'+':'')+t.off+'</b></div>';};
  $$('#hlSub button').forEach(b=>b.onclick=()=>{hlS().sub=b.dataset.s;saveProfile();draw();});
  draw();
  $('#hlStatBtn').onclick=hlStats;
  const r=h.resume;const rb=$('#hlResBtn');
  if(r&&r.fen){rb.hidden=false;rb.onclick=()=>{
    const c={mode:'bot',coach:'off',time:0,inc:0,color:r.me?'b':'w',fen:r.fen,elo:r.elo,hl:{sub:hlS().sub,base:r.base}};startGame(c);};}
}

/* ---------- panel khi không có câu hỏi ---------- */
function hlIdle(g){
  const p=$('#hlPanel');if(!p||!g.hl)return;const h=hlS();
  p.innerHTML='<div class="hl-idle"><span>🧠 Hard Learning · <b>'+(g.hl.sub==='chal'?'Challenge':'Training')+'</b> · bot Elo <b>'+g.cfg.elo+'</b> · chuỗi đúng <b>'+h.streak+'</b></span><button id="hlExit">Thoát &amp; lưu ván</button></div>';
  const b=$('#hlExit');if(b)b.onclick=()=>hlExit(g);
}
async function hlExit(g){
  if(g!==G||g.over)return;
  if(!(await ask('Thoát và lưu ván này để chơi tiếp sau?','Thoát & lưu','Ở lại')))return;
  if(g!==G||g.over)return;
  if(g.hl.busy){g.hold=false;}
  HLH.save(g);const h=hlS();g.hl.exited=true;g.hl.tok++;g.over=true;g.botToken++;g.botBusy=false;ENG.bot.cancelAll();ENG.an.cancelAll();
  if(board)board.setMarks({});if(board)board.removeSysArrows&&board.removeSysArrows();
  h.resume={fen:g.pos.toFEN(),me:g.me,sub:g.hl.sub,base:g.hl.base,elo:g.cfg.elo,n:g.plies.length};saveProfile();
  showSetup();toast('Đã lưu ván. Chọn Hard Learning để tiếp tục.');
}

/* ---------- sinh câu hỏi ---------- */
async function hlGen(g,tok,n){
  const h=g.hl,pos=Pos.fromFEN(g.pos.toFEN());const legal=pos.legal();if(!legal.length)return null;
  const mob=LOWPOW;
  const A=await ENG.bot.analyze({fen:pos.toFEN(),depth:mob?10:12,movetime:mob?900:1500,multipv:Math.min(16,legal.length),skill:20});
  if(!hlLive(g,tok,n)||A.cancelled||!A.lines||!A.lines.length)return null;
  let T=null;
  if(!pos.inCheck()){
    const np=pos.clone();np.turn=1-np.turn;np.ep=-1;const nl=np.legal();
    if(nl.length){T=await ENG.bot.analyze({fen:np.toFEN(),depth:mob?9:11,movetime:mob?600:1000,multipv:Math.min(8,nl.length),skill:20});
      if(!hlLive(g,tok,n)||T.cancelled)return null;}
  }
  const rec=g.plies[g.plies.length-1];
  const D=hlDifs();
  const base={pos,legal,A,T,lastMove:rec&&rec.m};
  const mk=(f,sk)=>{try{return f(Object.assign({},base,{dif:D[sk]}));}catch(e){console.warn('[HL]',sk,e);return null;}};
  const qs=[mk(HL.buildThreat,'threat'),mk(HL.buildCapture,'capture'),mk(HL.buildTactic,'tactic'),mk(HL.buildDecision,'decision')].filter(Boolean);
  for(const q of qs){const a=q.options;for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}}   // đáp án đúng không bao giờ cố định ở vị trí A
  return qs;
}
/* độ khó từng kỹ năng: 0 dễ (đáp án sai rõ ràng) · 1 vừa · 2 khó (đáp án sai gần giống) */
function hlDifs(){
  const h=hlS(),o={};
  for(const [k] of HLSK){const s=h.skills[k];const r=s.r.slice(-10);const acc=r.length>=6?r.reduce((a,b)=>a+b,0)/r.length:.6;o[k]=acc>=.8?2:acc<.5?0:1;}
  return o;
}

/* ---------- vòng câu hỏi ---------- */
async function hlAsk(g){
  const h=g.hl;if(!h||g.over)return;
  g.hold=true;h.busy=true;const tok=++h.tok,n=g.plies.length;
  if(board){board.clearSel&&board.clearSel();board.setMarks({});}
  hlPanelHTML('<div class="hl-h"><span class="hl-badge">🧠 HARD LEARNING · '+(h.sub==='chal'?'CHALLENGE':'TRAINING')+'</span></div><div class="hl-load">⏳ Đang phân tích thế cờ để ra câu hỏi…</div>');
  let qs=null;
  try{qs=await hlGen(g,tok,n);}catch(e){console.warn('[HL] gen',e);}
  if(!hlLive(g,tok,n))return;
  if(!qs||!qs.length){h.busy=false;g.hold=false;hlIdle(g);toast('Không phân tích được thế cờ – bỏ qua câu hỏi lượt này.');return;}
  h.qs=qs;h.i=0;h.ans=[];hlShowQ(g);
}
function hlPanelHTML(html){const p=$('#hlPanel');p.hidden=false;p.innerHTML=html;try{p.scrollIntoView({block:'nearest',behavior:'smooth'});}catch(_){}}
function hlDots(h){return '<span class="hl-prog">'+h.qs.map((q,i)=>'<i class="hl-dot '+(h.ans[i]?(h.ans[i].ok?'ok':'no'):(i===h.i?'cur':''))+((h.sub==='chal'&&h.ans[i])?' done':'')+'"></i>').join('')+'<span>'+Math.min(h.i+1,h.qs.length)+'/'+h.qs.length+'</span></span>';}
function hlShowQ(g){
  const h=g.hl,q=h.qs[h.i];const chal=h.sub==='chal';
  if(board){board.setMarks({});board.removeSysArrows&&board.removeSysArrows();}
  let opts='';
  if(q.table&&!chal)opts+='<div class="hl-mvh"><span></span><span>Nước</span><span>Thắng</span><span>Kỳ vọng</span><span>Đánh giá</span></div>';
  q.options.forEach((o,i)=>{
    opts+='<button class="hl-opt" data-i="'+i+'"><span class="L">'+'ABCD'[i]+'</span>'+
      (q.table?(chal?'<b style="font-family:var(--mono)">'+esc(o.text)+'</b>':'<span class="hl-mv"><b>'+esc(o.text)+'</b><span>'+o.win+'%</span><span>'+o.exp+'%</span><span>'+esc(o.eval)+'</span></span>'):'<span>'+esc(o.text)+'</span>')+'</button>';
  });
  hlPanelHTML('<div class="hl-h"><span class="hl-badge">🧠 HARD LEARNING · '+(chal?'CHALLENGE':'TRAINING')+'</span>'+hlDots(h)+'</div>'+
    '<div class="hl-sk">'+esc(q.title)+'</div><div class="hl-q">'+esc(q.prompt)+'</div><div class="hl-opts" id="hlOpts">'+opts+'</div>'+
    '<div class="hl-act">'+(chal?'':'<button class="gbtn" id="hlHint">💡 Gợi ý</button>')+'</div><div id="hlHintBox"></div><div class="hl-res" id="hlRes" hidden></div>');
  $$('#hlOpts .hl-opt').forEach(b=>b.onclick=()=>hlAnswer(g,+b.dataset.i));
  const hb=$('#hlHint');if(hb)hb.onclick=()=>{
    $('#hlHintBox').innerHTML='<div class="hl-hint">💡 '+esc(q.hint)+'</div>';
    if(board)board.setMarks(q.hintMarks||{});
  };
}
function hlMistake(q,o){
  if(q.skill==='threat'){const ck=q.options.find(x=>x.correct).kind;if(o.kind==='none')return 'Bỏ sót đe dọa có thật';if(ck==='none')return 'Thấy đe dọa không có thật';return 'Nhầm loại đe dọa';}
  if(q.skill==='capture'){const c=q.options.find(x=>x.correct).set||[];const s=o.set||[];
    if(s.some(e=>e.tier==='bad'))return 'Tưởng nước ăn lỗ là an toàn';if(s.length<c.length)return 'Bỏ sót nước ăn an toàn';return 'Nhầm quân có thể ăn';}
  if(q.skill==='tactic'){if(o.move)return 'Mê nước chiến thuật trông đẹp nhưng yếu';if(q.options.find(x=>x.correct).move)return 'Bỏ sót đòn chiến thuật tốt';return 'Nhầm ý tưởng chiến thuật';}
  return o.loss>15?'Chọn nước sai lầm lớn':'Chọn nước yếu hơn nước tốt nhất';
}
function hlAnswer(g,i){
  const h=g.hl,q=h.qs[h.i];if(h.ans[h.i])return;
  const o=q.options[i],chal=h.sub==='chal';
  const ok=!!o.correct;
  h.ans[h.i]={i,ok,mk:ok?null:hlMistake(q,o)};
  hlRecord(q.skill,ok,h.ans[h.i].mk,chal);
  $$('#hlOpts .hl-opt').forEach((b,j)=>{b.disabled=true;if(j===i)b.classList.add('pick');});
  const hb=$('#hlHint');if(hb)hb.hidden=true;
  if(chal){ // Challenge: khóa đáp án, chưa lộ đúng/sai
    if(h.i<h.qs.length-1){h.i++;setTimeout(()=>{if(g===G&&!g.over)hlShowQ(g);},250);}
    else hlSummary(g);
    return;
  }
  hlReveal(g,q,i);
  const last=h.i>=h.qs.length-1;
  const R=$('#hlRes');
  R.insertAdjacentHTML('beforeend','<div class="hl-act"><button class="gbtn green" id="hlNext">'+(last?'Xem kết quả ▶':'Câu tiếp ▶')+'</button></div>');
  $('#hlNext').onclick=()=>{if(last)hlSummary(g);else{h.i++;hlShowQ(g);}};
  $('#hlDots')&&0;
}
/* hiện đúng/sai + giải thích + tô sáng bàn cờ */
function hlReveal(g,q,pickedI){
  const h=g.hl;
  $$('#hlOpts .hl-opt').forEach((b,j)=>{const o=q.options[j];b.classList.toggle('good',!!o.correct);b.classList.toggle('bad',j===pickedI&&!o.correct);
    if(o.why&&(o.correct||j===pickedI))b.insertAdjacentHTML('beforeend','');});
  const o=q.options[pickedI];
  let html='<div class="hd '+(o.correct?'ok':'no')+'">'+(o.correct?'✅ Chính xác!':'❌ Chưa đúng')+'</div>';
  if(q.table){
    html+='Bạn chọn <b>'+esc(o.text)+'</b>: thắng '+o.win+'% · hòa '+o.draw+'% · thua '+o.lossP+'% · điểm kỳ vọng '+o.exp+'% · đánh giá '+esc(o.eval)+' ('+(o.src==='WDL'?'WDL của Stockfish':'xấp xỉ từ centipawn')+').\n'+esc(o.why)+'\n'+esc(q.explain);
    html+='\n<small style="color:var(--tx3)">Thắng% = xác suất thắng · Kỳ vọng = thắng + ½ hòa · Đánh giá = centipawn/mate từ góc nhìn bên đi.</small>';
    if(!o.best){const b=q.options.find(x=>x.best);html+='\nSo với nước mạnh nhất <b>'+esc(b.text)+'</b>: kém '+o.loss+' điểm kỳ vọng.';}
  }else{
    html+=esc(o.why||'');if(!o.correct){const c=q.options.find(x=>x.correct);html+='\n<b>Đáp án đúng:</b> '+esc(c.text)+'\n'+esc(c.why||'');}
    html+='\n'+esc(q.explain);
  }
  const R=$('#hlRes');R.hidden=false;R.innerHTML=html;
  if(board){board.setMarks(q.marks||{});board.removeSysArrows&&board.removeSysArrows();(q.arrows||[]).forEach(a=>board.addArrow(a[0],a[1],a[2]));
    if(q.skill==='decision'&&o.m)board.addArrow(o.m.f,o.m.t,'#5c8bb0');}
}
/* ---------- tổng kết bộ 4 câu ---------- */
function hlSummary(g){
  const h=g.hl,chal=h.sub==='chal';
  const good=h.ans.filter(a=>a&&a.ok).length,tot=h.qs.length;
  const S=hlS();S.sets++;if(chal&&good===tot)S.cPerfect++;
  let items='';
  h.qs.forEach((q,i)=>{const a=h.ans[i],o=q.options[a.i];
    items+='<details style="margin:6px 0"'+(chal?'':'')+'><summary style="cursor:pointer;font-weight:700">'+(a.ok?'✅':'❌')+' '+esc(q.title)+' — '+esc(o.text)+'</summary><div class="hl-res" style="margin-top:6px">'+
      (q.table?'Bạn chọn <b>'+esc(o.text)+'</b>: thắng '+o.win+'% · kỳ vọng '+o.exp+'% · '+esc(o.eval)+'\n'+esc(o.why):esc(o.why||'')+(a.ok?'':'\n<b>Đáp án đúng:</b> '+esc(q.options.find(x=>x.correct).text))+'\n'+esc(q.explain))+'</div></details>';});
  // thích nghi độ khó bot
  const msg=hlAdapt(g);
  hlPanelHTML('<div class="hl-h"><span class="hl-badge">🧠 KẾT QUẢ</span><span class="hl-prog"><b style="font-size:18px;color:'+(good>=3?'var(--green)':good>=2?'var(--gold)':'var(--red)')+'">'+good+'/'+tot+'</b></span></div>'+
    items+'<div style="margin-top:8px;font-size:13px;color:var(--tx2)">Chuỗi đúng: <b>'+S.streak+'</b> (tốt nhất '+S.best+')'+(chal?' · Chuỗi Challenge: <b>'+S.cStreak+'</b> (tốt nhất '+S.cBest+')':'')+(msg?'<br>'+msg:'')+'</div>'+
    '<div class="hl-act"><button class="big-green" id="hlGo" style="margin-top:6px">▶ Tiếp tục ván</button></div>');
  if(board&&chal){/* Challenge: lộ bàn cờ của câu 4 sau khi chốt */const q=h.qs[tot-1];board.setMarks(q.marks||{});(q.arrows||[]).forEach(a=>board.addArrow(a[0],a[1],a[2]));}
  $('#hlGo').onclick=()=>hlContinue(g);
}
function hlContinue(g){
  const h=g.hl;if(g!==G||g.over)return;
  if(board){board.setMarks({});board.removeSysArrows&&board.removeSysArrows();}
  h.busy=false;h.qs=null;g.hold=false;
  if(g.timed&&g.clock){g.clock.active=g.plies.length>=2?g.pos.turn:null;g.clock.last=performance.now();}
  hlIdle(g);renderAll();
  try{$('#board').scrollIntoView({block:'nearest',behavior:'smooth'});}catch(_){}
  HLH.save(g);
}
/* ---------- thống kê + thích nghi ---------- */
function hlRecord(skill,ok,mk,chal){
  const S=hlS(),k=S.skills[skill];
  S.total++;k.n++;if(ok){S.correct++;k.c++;}k.r.push(ok?1:0);if(k.r.length>20)k.r.shift();
  S.recent.push(ok?1:0);if(S.recent.length>40)S.recent.shift();
  if(ok){S.streak++;if(S.streak>S.best)S.best=S.streak;}else S.streak=0;
  if(chal){if(ok){S.cStreak++;if(S.cStreak>S.cBest)S.cBest=S.cStreak;}else S.cStreak=0;}
  if(mk){S.mist[mk]=(S.mist[mk]||0)+1;}
  if(S.total%8===0){const r=S.recent.slice(-8);S.curve.push(Math.round(100*r.reduce((a,b)=>a+b,0)/r.length));if(S.curve.length>40)S.curve.shift();}
  saveProfile();
}
/* Bot chỉ chỉnh nhẹ (±50 Elo) và cần ≥ 8 câu gần nhất; một lần sai không đổi gì. */
function hlAdapt(g){
  const S=hlS();const r=S.recent.slice(-12);if(r.length<8)return '';
  const acc=r.reduce((a,b)=>a+b,0)/r.length;let d=0;
  if(acc>=.85&&S.off<400)d=50;else if(acc<=.4&&S.off>-400)d=-50;
  const weak=HLSK.map(([k,n])=>[k,n,S.skills[k]]).filter(x=>x[2].r.length>=6).sort((a,b)=>hlAcc(a[2])-hlAcc(b[2]))[0];
  let m='';
  if(d){S.off+=d;const e=clamp(g.hl.base+S.off,100,3200);g.cfg.elo=e;m=(d>0?'📈 Bạn đang làm tốt – bot tăng nhẹ lên':'📉 Bot giảm nhẹ xuống')+' Elo <b>'+e+'</b>.';saveProfile();}
  if(weak&&hlAcc(weak[2])<.5)m+=(m?'<br>':'')+'🎯 Kỹ năng cần luyện: <b>'+esc(weak[1])+'</b> ('+Math.round(100*hlAcc(weak[2]))+'%). Câu hỏi này sẽ được ra dễ hơn để bạn nắm chắc.';
  else if(hlDifs()[HLSK[0][0]]===2||Object.values(hlDifs()).some(x=>x===2))m+=(m?'<br>':'')+'🔥 Một số kỹ năng của bạn đã vững – đáp án sai sẽ khó phân biệt hơn.';
  return m;
}
const hlAcc=s=>{const r=s.r.slice(-10);return r.length?r.reduce((a,b)=>a+b,0)/r.length:0;};
function hlStats(){
  const S=hlS();
  const sk=HLSK.map(([k,n])=>{const s=S.skills[k];const p=hlPct(s.c,s.n);return '<div style="margin:8px 0"><div style="display:flex;justify-content:space-between"><b>'+esc(n)+'</b><span>'+p+'% · '+s.c+'/'+s.n+'</span></div><div class="hl-bar"><i style="width:'+p+'%"></i></div></div>';}).join('');
  const mist=Object.entries(S.mist).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([k,v])=>'<div class="row"><span>'+esc(k)+'</span><b>'+v+'</b></div>').join('')||'<div class="row"><span>Chưa có dữ liệu</span></div>';
  let spark='<small style="color:var(--tx3)">Cần ≥ 16 câu để vẽ biểu đồ.</small>';
  if(S.curve.length>=2){const w=300,hh=70,n=S.curve.length;const pts=S.curve.map((v,i)=>(8+i*(w-16)/(n-1))+','+(hh-8-(v/100)*(hh-16))).join(' ');
    spark='<svg viewBox="0 0 '+w+' '+hh+'" style="width:100%;background:var(--bg);border-radius:8px"><polyline fill="none" stroke="#81b64c" stroke-width="2.5" points="'+pts+'"/></svg><small style="color:var(--tx3)">Độ chính xác theo từng đợt 8 câu · '+S.curve[0]+'% → '+S.curve[n-1]+'% ('+(S.curve[n-1]-S.curve[0]>=0?'+':'')+(S.curve[n-1]-S.curve[0])+')</small>';}
  const m=modal('<h2 style="font-size:20px;margin:0 0 6px">📊 Thống kê Hard Learning</h2><small style="color:var(--tx3)">Tách riêng khỏi Elo thường.</small>'+
    '<div class="hl-stat"><div><b>'+S.total+'</b><small>câu đã trả lời</small></div><div><b>'+hlPct(S.correct,S.total)+'%</b><small>chính xác</small></div><div><b>'+S.streak+'</b><small>đúng liên tiếp (tốt nhất '+S.best+')</small></div><div><b>'+S.cStreak+'</b><small>chuỗi Challenge (tốt nhất '+S.cBest+')</small></div><div><b>'+S.games+'</b><small>ván hoàn thành</small></div><div><b>'+S.cPerfect+'</b><small>Challenge 4/4</small></div></div>'+
    '<div class="hl-sum">'+sk+'</div><h3 style="margin:12px 0 4px;font-size:15px">Lỗi hay gặp nhất</h3><div class="hl-sum">'+mist+'</div><h3 style="margin:12px 0 4px;font-size:15px">Tiến bộ theo thời gian</h3>'+spark+
    '<div class="btns" style="margin-top:12px"><button class="gbtn" id="hlReset">Xóa thống kê</button><button class="gbtn green" id="hlClose">Đóng</button></div>');
  $('#hlClose',m.el).onclick=()=>m.close();
  $('#hlReset',m.el).onclick=async()=>{if(await ask('Xóa toàn bộ thống kê Hard Learning?','Xóa','Giữ')){const r=profile.hl&&profile.hl.resume;profile.hl=HLDEF();profile.hl.resume=r;saveProfile();m.close();hlPane();}};
}
