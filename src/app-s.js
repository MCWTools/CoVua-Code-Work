/* ===================== Xử lí tình huống =====================
   Chọn giai đoạn (mở đầu / giữa ván / tàn cuộc) → tự tạo thế cờ hợp lệ → bạn đi vài nước
   để đạt mục tiêu. Đối thủ = bot (Elo bạn + 50, làm tròn 50). Có nút Trợ giúp (Stockfish). */
const SIT_PH={
  open:{name:'Mở đầu',sub:'Khai cuộc: phát triển quân, nhập thành, không mất quân',ic:'🏁',color:'#58a6ff'},
  mid:{name:'Giữa ván',sub:'Chiến thuật: chiếu hết, ăn quân, hoặc giữ thế tốt',ic:'⚔️',color:'#f0883e'},
  end:{name:'Tàn cuộc',sub:'Chiếu hết, phong cấp tốt, thắng quân',ic:'👑',color:'#a371f7'}
};
const sitBotElo=()=>Math.max(100,Math.min(3500,Math.round(((profile?profile.elo:800)+50)/50)*50));
function sitStats(){const D=LD();if(!D.sit)D.sit={};return D.sit;}
function sitHub(){
  const e=profile?Math.round(profile.elo):800,be=sitBotElo(),S=sitStats();
  let h='<div class="card ln-sum"><b>Xử lí tình huống</b><div class="tt">Chọn giai đoạn. Mình tự tạo một thế cờ hợp lệ, bạn đi vài nước để đạt mục tiêu. Đối thủ là bot <b>~'+be+'</b> Elo (Elo của bạn '+e+' + 50, làm tròn). Có nút <b>Trợ giúp</b> khi bí.</div></div><div class="sit-list">';
  Object.keys(SIT_PH).forEach(k=>{
    const p=SIT_PH[k],s=S[k]||{n:0,ok:0};
    h+='<button class="sit-ph" data-ph="'+k+'" style="--cc:'+p.color+'"><span class="nm">'+p.ic+' '+p.name+'</span><span class="ms">'+p.sub+'</span><span class="st">'+(s.n?'Đạt '+s.ok+'/'+s.n+' lần':'Chưa chơi')+'</span></button>';
  });
  h+='</div>';
  $('#lnBody').innerHTML=h;
  $$('#lnBody .sit-ph').forEach(b=>b.onclick=()=>sitNew(b.dataset.ph));
}

/* ---------- sinh thế cờ ---------- */
const sitSq=(f,r)=>r*16+f;
function sitFen(placed,turn){
  const map={};placed.forEach(([s,c])=>map[s]=c);const rows=[];
  for(let r=7;r>=0;r--){let s='',e=0;for(let f=0;f<8;f++){const c=map[r*16+f];if(c){if(e){s+=e;e=0;}s+=c;}else e++;}if(e)s+=e;rows.push(s);}
  return rows.join('/')+' '+(turn?'b':'w')+' - - 0 1';
}
function sitBookWalk(n){
  const pos=Pos.fromFEN(Chess.START);let k=0;
  while(k<n){
    const arr=(book.moves.get(pos.key())||[]).filter(e=>!e.x);if(!arr.length)break;
    const e=weightedPick(arr,x=>x.w);const m=pos.fromUci(e.uci);if(!m)break;pos.make(m);k++;
  }
  return {pos,k};
}
async function sitSelfPlay(pos,plies,tok){
  for(let i=0;i<plies;i++){
    const lg=pos.legal();if(!lg.length)return false;
    const r=await ENG.an.analyze({fen:pos.toFEN(),depth:8,movetime:50,multipv:Math.min(4,lg.length),skill:20});
    if(tok!==lnTok)return null;
    const ls=(r.lines||[]).filter(l=>l.move);
    let pk=null;if(ls.length)pk=ls[Math.random()<(i>=plies-8?.6:.8)?0:1+Math.floor(Math.random()*(ls.length-1))];
    const m=(pk&&pos.fromUci(pk.move))||lg[Math.floor(Math.random()*lg.length)];pos.make(m);
  }
  return pos.legal().length>0;
}
function sitHomeMinors(pos,color){
  let n=0;const home=color?7:0;
  for(let s=0;s<128;s++){if(s&0x88){s+=7;continue;}const v=pos.b[s];if(v&&((v&8)>>3)===color&&((v&7)===2||(v&7)===3)&&(s>>4)===home)n++;}
  return n;
}
function sitKingCastled(pos,color){const ks=pos.ks[color];return (ks>>4)!==(color?7:0)||(ks&7)!==4;}
function sitTactic(pos,line){
  const pv=line.pv&&line.pv.length?line.pv:[line.move];const p=pos.clone(),me=pos.turn;
  const base=p.matDiff();let bestCap=0,capPc=0,matePc=0;
  const mateIdx=line.mate>0?2*line.mate-2:-1;
  for(let i=0;i<Math.min(pv.length,6);i++){
    const m=p.fromUci(pv[i]);if(!m)break;
    if(p.turn===me){
      if(i===mateIdx)matePc=m.p&7;
      if(m.c&&Chess.VAL[m.c&7]>bestCap){bestCap=Chess.VAL[m.c&7];capPc=m.c&7;}
    }
    p.make(m);
  }
  const v=qMat(p);const gain=(p.turn===me?v:-v)-base;
  return {gain,bestCap,capPc,matePc};
}
function sitGoalFromLine(pos,line,phase){
  const t=sitTactic(pos,line);
  if(line.mate>0&&line.mate<=3){
    const nm=VN_PC[t.matePc]||'quân';
    return {type:'mate',max:line.mate+2,txt:'Chiếu hết trong '+line.mate+' nước',hint:'Chiếu hết với '+nm,tactic:true};
  }
  if(t.gain>=3){
    const G=Math.max(2,Math.min(t.bestCap||99,Math.floor(Math.min(t.gain,9)*.5)));
    const nm=t.capPc?('Ăn '+VN_PC[t.capPc]):'Thắng thêm quân';
    return {type:'gain',G,max:5,txt:'Thắng ít nhất '+G+' điểm vật chất (Tốt=1, Mã/Tượng=3, Xe=5, Hậu=9)',hint:t.capPc?nm+' (tìm cách ăn)':'Thắng quân bằng đòn chiến thuật (chĩa, ghim, bắt đôi…)',tactic:true};
  }
  return null;
}

async function sitGenOpen(tok){
  for(let t=0;t<8;t++){
    const {pos,k}=sitBookWalk(4+Math.floor(Math.random()*6));
    if(k<3||!pos.legal().length)continue;
    const me=pos.turn;
    const r=await ENG.an.analyze({fen:pos.toFEN(),depth:12,movetime:500,multipv:1,skill:20});
    if(tok!==lnTok)return null;
    const l0=r.lines&&r.lines[0];if(!l0||l0.mate!=null||Math.abs(l0.cp)>180)continue;
    const w0=wp(l0.cp);
    return {phase:'open',fen:pos.toFEN(),me,w0,plies:k,
      goal:{type:'hold',open:true,max:7,txt:'Trong 7 nước: ra gần hết Mã/Tượng và giữ thế cờ tốt (nên nhập thành)',hint:'Chiếm trung tâm → ra Mã/Tượng → nhập thành.'}};
  }
  return null;
}
async function sitGenMid(tok,elo){
  for(let t=0;t<9;t++){
    const w=sitBookWalk(6+Math.floor(Math.random()*5));
    const pos=w.pos;
    const ok=await sitSelfPlay(pos,10+Math.floor(Math.random()*9),tok);
    if(ok===null)return null;if(!ok)continue;
    const me=pos.turn;
    const r=await ENG.an.analyze({fen:pos.toFEN(),depth:14,movetime:800,multipv:1,skill:20});
    if(tok!==lnTok)return null;
    const l0=r.lines&&r.lines[0];if(!l0||!l0.move)continue;
    if(pos.inCheck())continue;
    const g=sitGoalFromLine(pos,l0,'mid');
    if(g)return {phase:'mid',fen:pos.toFEN(),me,w0:wp(l0.cp),goal:g,best:l0.move};
    if(t>=6&&Math.abs(l0.cp)<350&&l0.mate==null)
      return {phase:'mid',fen:pos.toFEN(),me,w0:wp(l0.cp),goal:{type:'hold',max:5,txt:'Đi 5 nước mà không mất quá 10% cơ hội thắng',hint:'Thế cờ yên: tìm kế hoạch, bảo vệ quân yếu, tăng áp lực.'}};
  }
  return null;
}
const SIT_END=[
  {id:'kq',lvl:0,strong:['Q'],weak:[],goal:'mate',nm:'Vua + Hậu vs Vua',hint:'Chiếu hết với Hậu (dồn Vua vào mép bàn, tránh hòa pat)'},
  {id:'krr',lvl:0,strong:['R','R'],weak:[],goal:'mate',nm:'Vua + 2 Xe vs Vua',hint:'Chiếu hết với Xe (hai Xe thay nhau chặn từng hàng)'},
  {id:'kr',lvl:1,strong:['R'],weak:[],goal:'mate',nm:'Vua + Xe vs Vua',hint:'Chiếu hết với Xe (dùng Vua của bạn hỗ trợ)'},
  {id:'kp',lvl:1,strong:['P'],weak:[],goal:'promote',nm:'Vua + Tốt vs Vua',hint:'Phong cấp Tốt thành Hậu (đưa Vua đi trước Tốt)'},
  {id:'kqr',lvl:2,strong:['Q'],weak:['R'],goal:'gain',G:5,nm:'Hậu vs Xe',hint:'Ăn Xe (dùng chiếu/đòn đôi để chĩa Vua và Xe)'},
  {id:'krp',lvl:2,strong:['R','P'],weak:['R'],goal:'promote',nm:'Xe + Tốt vs Xe',hint:'Phong cấp Tốt thành Hậu (cầu Xe + bảo vệ Tốt)'}
];
async function sitGenEnd(tok,elo){
  const lvl=elo<1000?0:elo<1500?1:2;
  const pool=SIT_END.filter(t=>t.lvl<=lvl&&(lvl<2||t.lvl>=1));
  for(let tries=0;tries<30;tries++){
    const T=pool[Math.floor(Math.random()*pool.length)];
    const me=Math.random()<.5?0:1,taken={},placed=[];
    const put=(c,pawn)=>{
      for(let k=0;k<60;k++){
        const f=Math.floor(Math.random()*8),r=pawn?1+Math.floor(Math.random()*6):Math.floor(Math.random()*8),s=sitSq(f,r);
        if(taken[s])continue;taken[s]=1;placed.push([s,c]);return s;
      }return -1;
    };
    const mk=me?(c=>c.toLowerCase()):(c=>c.toUpperCase()),ok=me?(c=>c.toUpperCase()):(c=>c.toLowerCase());
    const k1=put(mk('K')),k2=put(ok('K'));
    if(k1<0||k2<0)continue;
    if(Math.abs((k1&7)-(k2&7))<=1&&Math.abs((k1>>4)-(k2>>4))<=1)continue;
    let bad=false;
    T.strong.forEach(c=>{if(put(mk(c),c==='P')<0)bad=true;});T.weak.forEach(c=>{if(put(ok(c),c==='P')<0)bad=true;});
    if(bad)continue;
    const fen=sitFen(placed,me);
    let pos;try{pos=Pos.fromFEN(fen);}catch(e){continue;}
    if(pos.inCheck()||pos.attacked(k2,me)||!pos.legal().length)continue;
    const r=await ENG.an.analyze({fen,depth:14,movetime:700,multipv:1,skill:20});
    if(tok!==lnTok)return null;
    const l0=r.lines&&r.lines[0];if(!l0||!l0.move)continue;
    const w0=wp(l0.cp);
    let goal;
    if(T.goal==='mate'){
      if(!(l0.mate>0||l0.cp>=500))continue;
      goal={type:'mate',max:Math.min(25,(l0.mate>0?l0.mate:16)+6),txt:'Chiếu hết ('+T.nm+')',hint:T.hint};
    }else if(T.goal==='promote'){
      if(!(l0.cp>=250||l0.mate>0))continue;
      goal={type:'promote',max:T.id==='kp'?14:18,txt:'Phong cấp Tốt ('+T.nm+')',hint:T.hint};
    }else{
      if(!(l0.cp>=350||l0.mate>0))continue;
      goal={type:'gain',G:T.G,max:8,txt:'Thắng quân ('+T.nm+')',hint:T.hint};
    }
    return {phase:'end',fen,me,w0,goal,endId:T.id,best:l0.move};
  }
  return null;
}

/* ---------- vào / ra ---------- */
async function sitNew(phase){
  lnClear();const tok=++lnTok;
  const elo=sitBotElo();
  LN={kind:'gen',pos:Pos.fromFEN(Chess.START),me:0,busy:true,done:false,title:SIT_PH[phase].name,fromTab:'sit'};
  $('#lnHub').hidden=true;$('#lnPlay').hidden=false;$('#lnTitle').textContent='Xử lí tình huống · '+SIT_PH[phase].name;
  lnSetBoard(Pos.fromFEN(Chess.START),false);
  coach('<div class="ch"><b>'+SIT_PH[phase].ic+' '+SIT_PH[phase].name+'</b></div><div class="tt">⏳ Đang tạo thế cờ cho bạn…</div>');
  lnCtl([{id:'lcSk',t:'↩ Quay lại',f:()=>lnHub('sit')}]);
  let spec=null;
  try{spec=phase==='open'?await sitGenOpen(tok):phase==='mid'?await sitGenMid(tok,elo):await sitGenEnd(tok,profile?profile.elo:800);}catch(e){spec=null;}
  if(tok!==lnTok||!LN)return;
  if(!spec){
    coach('<div class="ch"><b>'+SIT_PH[phase].name+'</b></div><div class="bad">Chưa tạo được thế cờ phù hợp. Thử lại nhé.</div>','bad');
    lnCtl([{id:'lcNew',t:'↻ Thử lại',cls:'gbtn green',f:()=>sitNew(phase)},{id:'lcSk',t:'Chọn giai đoạn',f:()=>lnHub('sit')}]);return;
  }
  sitOpen(spec);
}
function sitOpen(spec){
  lnClear();const tok=++lnTok;
  const pos=Pos.fromFEN(spec.fen),me=spec.me,bot=sitBotElo();
  const plies=[];for(let i=0;i<(spec.plies||20);i++)plies.push({color:i%2});
  LN={kind:'sit',spec,pos,me,busy:false,done:false,title:'Xử lí tình huống · '+SIT_PH[spec.phase].name,fromTab:'sit',
      moves:0,helps:0,botElo:bot,base:pos.matDiff(),castled:sitKingCastled(pos,me),
      g:{plies,me,botColor:1-me,tunnel:null,cfg:{}}};
  $('#lnHub').hidden=true;$('#lnPlay').hidden=false;$('#lnTitle').textContent=LN.title;
  lnSetBoard(pos,me===1);
  sitPrompt();
  lnCtl(sitCtl());
}
const sitCtl=()=>[
  {id:'lcHelp',t:'💡 Trợ giúp',f:sitHelp},
  {id:'lcRe',t:'↻ Thế khác',f:()=>sitNew(LN.spec.phase)},
  {id:'lcSk',t:'Chọn giai đoạn',f:()=>lnHub('sit')}
];
function sitPrompt(extra){
  const L=LN,S=L.spec,G=S.goal,k=Math.min(L.moves+1,G.max);
  coach('<div class="ch"><b>'+SIT_PH[S.phase].ic+' '+SIT_PH[S.phase].name+'</b><span class="cnt">Nước '+k+'/'+G.max+'</span></div>'+
    '<div class="goal">🎯 '+esc(G.txt)+'</div>'+
    '<div class="tt">💡 Gợi ý: <b>'+esc(G.hint)+'</b></div>'+
    '<div class="tt">Bạn cầm <b>'+(L.me?'Đen':'Trắng')+'</b> · đối thủ bot ~'+L.botElo+'</div>'+(extra||''));
}

/* ---------- đi nước ---------- */
async function sitMove(m){
  const L=LN,tok=lnTok,pos=L.pos,G=L.spec.goal;
  L.busy=true;lnClear();
  if(m.fl&6)L.castled=true;
  lnApply(m);L.lastHL=[m.f,m.t];L.moves++;L.g.plies.push({color:L.me});
  if(!pos.legal().length){
    if(pos.inCheck()){lboard.burst(pos.ks[pos.turn],'mate');return sitEnd(true,'Chiếu hết! Bạn thắng đối thủ.');}
    return sitEnd(false,'Hòa pat (đối thủ hết nước mà không bị chiếu). Thử lại và chừa đường thoát cho Vua đối thủ.');
  }
  if(G.type==='promote'&&m.pr)return sitEnd(true,'Phong cấp thành công!');
  coach('<div class="ch"><b>'+SIT_PH[L.spec.phase].ic+' '+SIT_PH[L.spec.phase].name+'</b></div><div class="tt">Đối thủ đang nghĩ…</div>');
  const lg=pos.legal();
  let r=null;try{r=await chooseHuman(L.g,pos,lg,L.botElo,Infinity,()=>tok===lnTok&&LN===L);}catch(e){r=null;}
  if(tok!==lnTok||LN!==L)return;
  await new Promise(res=>lnLater(res,Math.min(r&&r.delay||500,900)));
  if(tok!==lnTok||LN!==L)return;
  const bm=(r&&r.choice)||lg[0];
  lnApply(bm);L.lastHL=[bm.f,bm.t];L.g.plies.push({color:1-L.me});
  if(!pos.legal().length){
    if(pos.inCheck()){lboard.burst(pos.ks[pos.turn],'mate');return sitEnd(false,'Bạn bị chiếu hết. Xem lại: đối thủ vừa đi nước nào đe dọa Vua của bạn?');}
    return sitEnd(false,'Hòa pat.');
  }
  // đánh giá mục tiêu
  const d=qMat(pos)-L.base;
  if(G.type==='gain'&&d>=G.G)return sitEnd(true,'Bạn đã thắng '+d+' điểm vật chất!');
  if(G.type==='promote'){
    let pawns=0;for(let s=0;s<128;s++){if(s&0x88){s+=7;continue;}const v=pos.b[s];if(v&&(v&7)===1&&((v&8)>>3)===L.me)pawns++;}
    if(!pawns)return sitEnd(false,'Tốt của bạn đã bị mất hoặc bị chặn. Lần sau giữ Tốt được bảo vệ nhé.');
  }
  if(L.moves>=G.max)return sitFinish();
  L.busy=false;sitPrompt();lnCtl(sitCtl());
}
async function sitFinish(){
  const L=LN,tok=lnTok,G=L.spec.goal;
  if(G.type==='mate')return sitEnd(false,'Hết '+G.max+' nước mà chưa chiếu hết.');
  if(G.type==='promote')return sitEnd(false,'Hết '+G.max+' nước mà chưa phong cấp.');
  if(G.type==='gain')return sitEnd(false,'Hết '+G.max+' nước mà chưa thắng đủ vật chất (mới '+(qMat(L.pos)-L.base)+'/'+G.G+').');
  // 'hold': hỏi Stockfish thế cờ cuối
  coach('<div class="ch"><b>'+SIT_PH[L.spec.phase].name+'</b></div><div class="tt">🔍 Stockfish đang chấm thế cờ của bạn…</div>');
  const r=await ENG.an.analyze({fen:L.pos.toFEN(),depth:12,movetime:700,multipv:1,skill:20});
  if(tok!==lnTok||LN!==L)return;
  const l0=r.lines&&r.lines[0],w1=l0?wp(l0.cp):50,loss=Math.round(L.spec.w0-w1);
  const checks=[];let ok=loss<=10;
  checks.push((loss<=10?'✔':'✘')+' Giữ thế cờ (mất '+Math.max(0,loss)+'% cơ hội, cho phép ≤10%)');
  if(G.open){
    const hm=sitHomeMinors(L.pos,L.me),cs=L.castled;
    checks.push((cs?'✔':'➖')+' Nhập thành '+(cs?'':'(chưa – nên làm sớm, không bắt buộc)'));checks.push((hm<=1?'✔':'✘')+' Ra Mã/Tượng (còn '+hm+' quân nhẹ ở hàng đầu, cho phép ≤1)');
    ok=ok&&hm<=1;
  }
  return sitEnd(ok,(ok?'Thế cờ cuối ổn!':'Chưa đạt, xem các mục dưới.')+'<div class="tt">'+checks.join('<br>')+'</div>',true);
}
function sitEnd(ok,msg,raw){
  const L=LN;if(!L)return;lnClear();L.done=true;L.busy=false;
  const S=sitStats(),p=L.spec.phase;S[p]=S[p]||{n:0,ok:0};S[p].n++;if(ok)S[p].ok++;saveProfile();
  Sound.play(ok?'great':'blunder');if(ok)lboard.burst(L.pos.ks[L.me],'brill');
  const used=L.helps?'<div class="tt">Đã dùng '+L.helps+' lần trợ giúp.</div>':'';
  coach('<div class="ch"><b>'+SIT_PH[p].ic+' '+SIT_PH[p].name+'</b></div><div class="'+(ok?'good':'bad')+'">'+(ok?'🎉 <b>Đạt mục tiêu!</b> ':'❌ ')+(raw?msg:esc(msg))+'</div>'+used,ok?'good':'bad');
  const b=[];
  if(ok)b.push({id:'lcNew',t:'Tình huống mới ▶',cls:'gbtn green',f:()=>sitNew(p)});
  else b.push({id:'lcTry',t:'↻ Thử lại thế này',cls:'gbtn green',f:()=>sitOpen(L.spec)},{id:'lcNew',t:'Thế khác',f:()=>sitNew(p)});
  if(!ok&&L.spec.best)b.push({id:'lcAns',t:'👀 Xem đáp án',f:()=>{
    const sp=L.spec;sitOpen(sp);const pp=Pos.fromFEN(sp.fen),mm=pp.fromUci(sp.best);
    sitPrompt('<div class="good">👀 Nước đầu tiên tốt nhất: <b>'+esc(mm?pp.san(mm):sp.best)+'</b> (mũi tên nhấp nháy). Thử đi theo rồi tự tìm các nước sau.</div>');lnShowArrow(sp.best,LN.pos);lnCtl(sitCtl());}});
  b.push({id:'lcSk',t:'Chọn giai đoạn',f:()=>lnHub('sit')});
  lnCtl(b);
}

/* ---------- trợ giúp ---------- */
async function sitHelp(){
  const L=LN;if(!L||L.kind!=='sit'||L.busy||L.done)return;
  const tok=lnTok,pos=L.pos;L.busy=true;L.helps++;
  const wasArrow=!!lnBlink;
  const r=await ENG.an.analyze({fen:pos.toFEN(),depth:16,movetime:1500,multipv:1,skill:20});
  if(tok!==lnTok||LN!==L)return;L.busy=false;
  const line=r.lines&&r.lines.find(l=>l.move);
  if(!line){sitPrompt('<div class="bad">Chưa lấy được gợi ý, thử lại.</div>');return;}
  sitPrompt('<div class="good">💡 '+helpSentence(pos,line)+'</div>');
  lnCtl([{id:'lcArrow',t:'➡ Chỉ nước đó',f:()=>{lnShowArrow(line.move,pos);}}].concat(sitCtl()));
}
