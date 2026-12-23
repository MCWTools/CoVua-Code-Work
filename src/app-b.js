let gidSeq=0;
/* ===================== APP – phần B: ván cờ, bot, đồng hồ, phân tích ===================== */
function initBoard(){
  board=new BoardView($('#board'),{
    onLongPress:sq=>{if(!G)return;if(!drawing)enterDraw();board.pendArrow=sq;board.renderArrows();try{navigator.vibrate&&navigator.vibrate(25);}catch(_){}},
  canSelect:sq=>{const y=LMH.canSelect(sq);if(y!==null)return y;const x=SXH.canSelect(sq);if(x!==null)return x;if(!G||G.over||G.hold||drawing||G.viewIdx!==G.plies.length)return false;const v=G.pos.b[sq];if(G.cfg.mode==='2p')return !!v&&((v&8)>>3)===G.pos.turn;return !!v&&((v&8)>>3)===G.me&&G.pos.turn===G.me;},
    targets:sq=>{const lt=LMH.targets(sq);if(lt)return lt;const xt=SXH.targets(sq);if(xt)return xt;const out=[],seen={};for(const m of G.pos.legal())if(m.f===sq&&!seen[m.t]){seen[m.t]=1;out.push({to:m.t,cap:!!m.c,promo:!!m.pr});}return out;},
    onMove:(f,t,pr)=>{if(LMH.onMove(f,t,pr))return;if(SXH.onMove(f,t))return;const m=G.pos.legal().find(x=>x.f===f&&x.t===t&&(x.pr||0)===(pr||0));if(m)playMove(m,false);else Sound.play('illegal');},
    disabled:()=>LMH.on()?false:!G||G.over||G.hold||G.viewIdx!==G.plies.length||(G.cfg.mode!=='2p'&&G.pos.turn!==G.me&&!(SX.armed&&!SX.pending)),
    moverColor:()=>LMH.on()?LM.sim.turn:(G?(G.cfg.mode==='2p'?G.pos.turn:G.me):0),
    onArrowsChange:n=>{$('#drUndo').disabled=n===0;$('#drClear').disabled=n===0;}
  });
}
const REASONS={checkmate:'Chiếu hết',resign:'Đầu hàng',timeout:'Hết giờ',stalemate:'Hết nước đi (hòa pat)',insufficient:'Không đủ quân để chiếu hết',fifty:'Luật 50 nước',dead:'Thế cờ chết (không thể chiếu hết)',fivefold:'Lặp lại thế cờ 5 lần',seventyfive:'Luật 75 nước',threefold:'Lặp lại thế cờ 3 lần',agreement:'Hai bên đồng ý hòa',kingcap:'Vua bị ăn'};
function oppLabel(c){if(c.mode==='2p')return 'Người chơi 2';if(c.mode==='mp')return c.oppName||'Player';return c.mode==='bot'?('ChessBot '+c.elo):('Stockfish cấp '+c.level);}
function oppElo(c){if(c.mode==='2p')return 1200;if(c.mode==='mp')return c.oppElo||1200;return c.mode==='bot'?c.elo:SF_ELO[c.level-1];}
/* Elo THẬT của đối thủ dùng để tính Elo của bạn (bot nhãn thấp mạnh hơn nhãn) */
function ratingOpp(g){const c=g.cfg;if(g.coachAvg)return Core.realElo(g.coachAvg);if(c.mode==='bot')return Core.realElo(c.elo);return oppElo(c);}

function startGame(c){
  if(!profile){askEstimatedElo(false).then(()=>startGame(c));return;}
  ENG.bot.cancelAll();ENG.an.cancelAll();
  const me=c.mode==='2p'?0:c.color==='r'?(Math.random()<.5?0:1):(c.color==='w'?0:1);
  const timed=c.time>0;
  G={id:++gidSeq,cfg:c,me,botColor:1-me,pos:(c.fen?Pos.fromFEN(c.fen):Pos.start()),fens:[c.fen||Chess.START],keys:[(c.fen?Pos.fromFEN(c.fen):Pos.start()).key()],plies:[],analysis:[],evalW:[],
     viewIdx:0,over:false,result:null,usedUndo:false,usedHelp:false,turnStart:performance.now(),botBusy:false,botToken:0,agen:0,anRunning:false,
     clock:{ms:[c.time*1000,c.time*1000],inc:c.inc,timed,active:null,last:0},timed,initialClock:c.time*1000,started:Date.now(),opening:'',rating:null,perfDone:false};
  HLH.start(G);
  if(typeof sxReset==='function')sxReset();
  lmReset(c);
  if(c.mode==='mp'||c.mode==='2p')G.botColor=-1;if(c.mode!=='mp'&&typeof chatClose==='function')chatClose();$('#btnHelp').hidden=c.mode==='mp'||c.mode==='2p';
  document.body.classList.toggle('is2p',c.mode==='2p');
  $('#setup').hidden=true;$('#game').hidden=false;$('#learn').hidden=true;
  closeReview&&closeReview();
  if(!board)initBoard();
  board.el.classList.toggle('pvp',c.mode==='2p');
  board.setDrawMode(false);drawing=false;$('#drawBar').hidden=true;board.clearArrows();
  board.setFlip(me===1);board.set(G.pos,{});board.showBadge(null);
  helpClear();$('#btnReviewNow').hidden=true;$('#btnResign').disabled=false;$('#btnDrawOffer').disabled=false;
  $('#feedback').innerHTML=c.mode==='2p'?'Ván 2 người: <b>Trắng</b> (dưới) đi trước. Chúc vui vẻ!':'Ván mới: bạn cầm quân <b>'+(me?'Đen':'Trắng')+'</b> gặp <b>'+esc(oppLabel(c))+'</b>. Chúc may mắn!';
  Sound.play('start');renderAll();
  CoachH.start(G);
  if(G.pos.turn===G.botColor)botTurn();
  clearInterval(startGame._t);startGame._t=setInterval(clockTick,100);
}
function resignQuiet(){if(G&&!G.over&&(G.cfg.mode==='mp'||G.cfg.mode==='2p'))return;if(G&&!G.over)endGame(G,{winner:G.botColor,reason:'resign'},true);}

/* ---------- Render ---------- */
function topColor(){return board.flip?0:1;}
function renderAll(){renderBars();renderMoves();renderOpening();updateNav();updateClocks();renderEval();lmOnRender();}
function capturedFor(color,idx){ // quân mà `color` đã ăn tới ply idx
  const out=[];for(let i=0;i<idx;i++){const p=G.plies[i];if(p.color===color&&p.captured)out.push(p.captured);}
  const order='QRBNP';out.sort((a,b)=>order.indexOf(a)-order.indexOf(b));return out;
}
function renderBars(){
  if(!G)return;
  const idx=G.viewIdx;let p;try{p=Pos.fromFEN(G.fens[idx]);}catch(e){p=G.pos;}
  const adv=p.material(0)-p.material(1);
  const mk=(color)=>{
    const mine=color===G.me;
    const tp=G.cfg.mode==='2p';const name=tp?(color?'Người chơi 2':'Người chơi 1'):mine?'Bạn':oppLabel(G.cfg);const av=(mine||tp)?'🙂':(G.cfg.mode==='mp'?'🙂':G.cfg.mode==='bot'?'🤖':'🐟');
    const caps=capturedFor(color,idx);const oc=color?'w':'b';
    const a=color===0?adv:-adv;
    return '<div class="avatar">'+av+'</div><div class="pinfo"><div class="pname">'+esc(name)+' <small>'+(color?'(Đen)':'(Trắng)')+(mine&&!tp?' · '+Math.round(profile.elo):'')+'</small></div>'+
      '<div class="cap"><div class="g">'+caps.map(t=>Pieces.svg(oc+t)).join('')+'</div>'+(a>0?'<span class="adv">+'+a+'</span>':'')+'</div></div>'+
      '<div class="clock" id="clk'+color+'">--</div>';
  };
  $('#topBar').innerHTML=mk(topColor());$('#botBar').innerHTML=mk(1-topColor());
}
function updateClocks(){
  if(!G)return;
  for(const c of [0,1]){
    const el=$('#clk'+c);if(!el)continue;
    el.textContent=fmtTime(G.clock.ms[c],!G.timed);
    el.classList.toggle('inf',!G.timed);
    el.classList.toggle('act',G.clock.active===c&&!G.over);
    el.classList.toggle('low',G.timed&&G.clock.ms[c]<10000&&G.clock.ms[c]>0);
  }
}
function renderOpening(){
  if(!G)return;let nm='';
  nm=Systems.nameAt(G.fens,G.keys,G.viewIdx,book.names);
  $('#openingName').innerHTML='📖 '+(nm?esc(nm):'<span style="color:var(--tx3)">Chưa vào khai cuộc nào</span>');
  const oc=$('#openChip');if(oc){oc.innerHTML=nm?'📖 '+esc(nm):'';oc.hidden=!nm;}
}
function cellHTML(p){
  const B=p&&p.cls&&$('#tgBadge').checked?BADGES[p.cls]:null;
  return (B?'<span class="dot" style="background:'+B.c+'">'+B.t+'</span>':'')+esc(p.san);
}
function renderMoves(){
  if(!G)return;const box=$('#movesList');let h='';
  for(let i=0;i<G.plies.length;i+=2){
    const w=G.plies[i],b=G.plies[i+1];
    h+='<div class="mv"><span class="n">'+(i/2+1)+'.</span><span class="c'+(G.viewIdx===i+1?' on':'')+'" data-i="'+(i+1)+'">'+cellHTML(w)+'</span>'+
      (b?'<span class="c'+(G.viewIdx===i+2?' on':'')+'" data-i="'+(i+2)+'">'+cellHTML(b)+'</span>':'<span></span>')+'</div>';
  }
  box.innerHTML=h;
  $$('.c',box).forEach(c=>c.onclick=()=>gotoView(+c.dataset.i));
  const on=$('.c.on',box);if(on)on.scrollIntoView({block:'nearest'});else $('#movesBox').scrollTop=1e6;
}
function updateNav(){
  if(!G)return;
  $('#nvFirst').disabled=$('#nvPrev').disabled=G.viewIdx===0;
  $('#nvNext').disabled=$('#nvLast').disabled=G.viewIdx===G.plies.length;
  const canUndo=(!G.over||isDrawUndoable(G))&&((G.pos.turn===G.me&&G.plies.length>=2)||(G.pos.turn!==G.me&&G.plies.length>=1));
  $('#btnUndo').disabled=!canUndo;
}
function renderEval(){
  const on=$('#tgEval').checked;$('#evalbar').hidden=!on;if(!on||!G)return;
  const cp=G.evalW[G.viewIdx];const w=cp==null?50:wp(cp);
  $('#evalbar .w').style.height=w+'%';
}
function hlFor(idx){
  const p=idx>0?G.plies[idx-1]:null;if(!p)return {};
  const pos=Pos.fromFEN(G.fens[idx]);
  return {last:[p.m.f,p.m.t],check:pos.inCheck()?pos.ks[pos.turn]:null};
}
function gotoView(idx,silent){
  if(!G)return;if(LMH.on())lmExit();idx=clamp(idx,0,G.plies.length);if(idx===G.viewIdx&&!silent)return;
  const prev=G.viewIdx;G.viewIdx=idx;
  const pos=Pos.fromFEN(G.fens[idx]);
  if(idx===prev+1&&idx>0){board.animate(G.plies[idx-1].m,pos,hlFor(idx));}
  else board.set(pos,hlFor(idx));
  showBadgeFor(idx);
  if(G.over&&G.endFx&&idx===G.plies.length)applyEndFx();
  renderBars();renderMoves();renderOpening();updateNav();renderEval();
}
function showBadgeFor(idx){
  if(!G||idx<=0||!$('#tgBadge').checked){board.showBadge(null);return;}
  const p=G.plies[idx-1];board.showBadge(p.cls?p.m.t:null,p.cls);
}
/* ---------- Đồng hồ ---------- */
function clockTick(){
  const g=G;if(!g||g.over||!g.timed||g.clock.active==null)return;
  const now=performance.now();g.clock.ms[g.clock.active]-=now-g.clock.last;g.clock.last=now;
  const c=g.clock.active;
  if(g.clock.ms[c]<=0){g.clock.ms[c]=0;updateClocks();flag(g,c);return;}
  updateClocks();
}
function canMate(pos,color){
  let minors=0;for(let i=0;i<128;i++){if(i&0x88){i+=7;continue;}const v=pos.b[i];if(!v||((v&8)>>3)!==color)continue;const t=v&7;
    if(t===1||t===4||t===5)return true;if(t===2||t===3)minors++;}
  return minors>=2;
}
function flag(g,c){
  if(g.over)return;
  const w=1-c;
  if(!canMate(g.pos,w))endGame(g,{winner:null,reason:'timeout',flagged:c});else endGame(g,{winner:w,reason:'timeout'});
}
function tickClockNow(){const g=G;if(!g||!g.timed||g.clock.active==null)return;const now=performance.now();g.clock.ms[g.clock.active]-=now-g.clock.last;g.clock.last=now;}
/* ---------- Đi nước ---------- */
function detectEnd(g){
  const pos=g.pos;const legal=pos.legal();
  if(!legal.length){return pos.inCheck()?{winner:1-pos.turn,reason:'checkmate'}:{winner:null,reason:'stalemate'};}
  if(pos.insufficient())return {winner:null,reason:'insufficient'};
  if(pos.dead())return {winner:null,reason:'dead'};
  if(pos.half>=100)return {winner:null,reason:'fifty'};
  const k=g.keys[g.keys.length-1];let n=0;for(const x of g.keys)if(x===k)n++;
  if(n>=3)return {winner:null,reason:'threefold'};
  return null;
}
function playMove(m,byBot){
  const g=G;if(!g||g.over)return;
  if(typeof helpClear==='function')helpClear();
  const pos=g.pos,color=pos.turn;
  if(drawing)exitDraw();
  board.hidePromo();
  const keyBefore=pos.key(),fenBefore=pos.toFEN();
  let san,uci;if(m.raw){uci=Chess.sqName(m.f)+Chess.sqName(m.t);san=(((m.p&7)===1)?'':'NBRQK'[(m.p&7)-2]||'')+(m.c?'x':'')+Chess.sqName(m.t)+'!';g.secret=true;}else{san=pos.san(m);uci=pos.uci(m);}
  const piece=PN[(m.p&7)-1],captured=m.c?PN[(m.c&7)-1]:null;
  const ba=book.moves.get(keyBefore);const isBook=!!(ba&&ba.some(e=>e.uci===uci));
  const timeMs=performance.now()-g.turnStart;
  if(g.timed&&g.clock.active!=null){tickClockNow();g.clock.ms[color]+=g.clock.inc*1000;}
  const wasLive=g.viewIdx===g.plies.length;
  pos.make(m);
  const check=m.raw?false:pos.inCheck();
  const rec={i:g.plies.length+1,color,uci,san,piece,captured,fenBefore,fenAfter:pos.toFEN(),timeMs,isCheck:check,isCastle:!!(m.fl&6),isPromo:!!m.pr,book:isBook,
    clockLeft:g.timed?g.clock.ms[color]:null,m,byBot:!!byBot};
  g.plies.push(rec);g.fens.push(rec.fenAfter);g.keys.push(pos.key());
  g.turnStart=performance.now();
  if(g.timed&&g.plies.length>=2){g.clock.active=pos.turn;g.clock.last=performance.now();}
  const end=m.raw?((m.c&7)===6?{winner:color,reason:'kingcap'}:null):detectEnd(g);
  if(wasLive){
    g.viewIdx=g.plies.length;board.clearArrows();
    board.animate(m,pos,{last:[m.f,m.t],check:check?pos.ks[pos.turn]:null});board.showBadge(null);
    if(captured)board.burst(m.t,'cap');
    if(m.pr)board.burst(m.t,'promo');
  }
  // âm thanh
  if(end&&end.reason==='checkmate')Sound.play('mate');
  else if(check)Sound.play('check');
  else if(m.pr)Sound.play('promote');
  else if(m.fl&6)Sound.play('castle');
  else if(captured)Sound.play('capture');
  else Sound.play('move');
  if(check&&wasLive&&!(end&&end.reason==='checkmate'))board.shake();
  renderAll();
  queueAnalysis(g);
  if(g.cfg.mode==='mp')MPH.onPlayed(g,rec,byBot);
  SXH.after(g,rec,byBot);
  CoachH.played(g,rec,byBot);
  if(end)endGame(g,end);
  else if(g.cfg.hl&&byBot&&pos.turn===g.me)HLH.ask(g);
  else if(pos.turn===g.botColor)botTurn();
  if(g.cfg.hl&&!end)HLH.save(g);
}
/* ---------- Bot ---------- */
function thinkBudget(g){
  if(!g.timed)return Infinity;
  const rem=g.clock.ms[g.botColor];return clamp(rem/28+g.clock.inc*600,120,Math.max(150,rem*.22));
}
function weightedPick(arr,wf){
  let tot=0;const ws=arr.map(x=>{const w=Math.max(0,wf(x));tot+=w;return w;});if(tot<=0)return pick(arr);
  let r=Math.random()*tot;for(let i=0;i<arr.length;i++){r-=ws[i];if(r<=0)return arr[i];}return arr[arr.length-1];
}
/* Mô hình sai lầm theo Elo: blunder / softmax / tham ăn quân / đi nhanh bậy */
function humanPick(P,lines,legal,fast){
  const cands=lines.filter(l=>l.move).map(l=>({uci:l.move,w:wp(l.cp),cp:l.cp}));
  if(!cands.length)return pick(legal);
  const byU=u=>legal.find(m=>Pos.prototype.uci.call({},m)===u);
  const toMove=u=>{for(const m of legal){if(uciOf(m)===u)return m;}return null;};
  cands.sort((a,b)=>b.w-a.w);const best=cands[0];
  if(P.pCapture>0&&Math.random()<P.pCapture*(fast?1.4:1)){
    const caps=legal.filter(m=>m.c);if(caps.length)return weightedPick(caps,m=>1+Chess.VAL[m.c&7]);
  }
  let pB=P.pBlunder*(fast?1.6:1);
  // Người ~1300 hiếm khi bỏ lỡ việc ăn không quân hở: nếu nước tốt nhất là ăn quân nặng và vượt trội rõ rệt thì giảm mạnh xác suất bỏ qua
  if(P.elo>=900){
    const bm=toMove(best.uci);const second=cands[1];
    if(bm&&bm.c&&(Chess.VAL[bm.c&7]>=3)&&(!second||best.w-second.w>=18))pB*=P.elo>=1200?.12:.3;
  }
  if(pB>0&&Math.random()<Math.min(.9,pB)){
    if(P.elo<450&&Math.random()<.65)return pick(legal);
    const bad=cands.filter(c=>best.w-c.w>=14);
    const sel=bad.length?weightedPick(bad,c=>Math.exp(-(best.w-c.w)/45)):(cands.length>1?pick(cands.slice(1)):cands[0]);
    return toMove(sel.uci)||pick(legal);
  }
  let sel=best;
  if(P.temp>0&&cands.length>1){sel=weightedPick(cands,c=>Math.exp((c.w-best.w)/P.temp));}
  return toMove(sel.uci)||pick(legal);
}
/* Chế độ 'mù quáng theo mục tiêu': người chơi yếu hay chốt 1 mục tiêu (chiếu vua / ăn 1 quân) rồi lao vào,
   quên phòng thủ (không nhìn đe dọa của đối thủ, không kiểm tra quân mình có bị bỏ hở). */
function tunnelPick(g,pos,legal,P){
  const me=pos.turn,en=1-me,ek=pos.ks[en];
  const file=s=>s&7,rank=s=>s>>4;
  const dist=(a,b)=>Math.max(Math.abs(file(a)-file(b)),Math.abs(rank(a)-rank(b)));
  const T=g.tunnel;let best=[],tot=0;
  for(const m of legal){
    let sc=1+Math.random()*3;
    pos.make(m);
    const chk=pos.inCheck();const mate=chk&&pos.legal().length===0;
    pos.unmake(m);
    if(mate)return m;
    if(chk)sc+=34;
    if(m.c)sc+=8+Chess.VAL[m.c&7]*7;
    if(m.pr)sc+=40;
    const t=m.p&7;
    if(t!==6){sc+=(dist(m.f,ek)-dist(m.t,ek))*(T.goal==='king'?9:4);}   // tiến sát vua địch
    if(typeof T.goal==='number'){sc+=(dist(m.f,T.goal)-dist(m.t,T.goal))*8;if(m.t===T.goal)sc+=60;}
    if(t===5&&g.plies.length<10)sc+=6;            // thích đưa Hậu ra sớm
    if(t===6&&!(m.fl&6))sc-=12;                    // ít khi đi vua
    best.push([m,Math.max(.5,sc)]);tot+=Math.max(.5,sc);
  }
  let r=Math.random()*tot;for(const [m,w] of best){r-=w;if(r<=0)return m;}
  return best[0][0];
}
function uciOf(m){return Chess.sqName(m.f)+Chess.sqName(m.t)+(m.pr?'nbrq'[m.pr-2]:'');}
async function chooseHuman(g,pos,legal,hElo,budget,live){
  let choice=null,delay=600;const fen=pos.toFEN();
      if(!g.personality){
        const x=g.cfg.personality||{};const r=k=>x[k]==null?Math.round(Math.random()*100):x[k];
        g.personality={aggression:r('aggression'),risk:r('risk'),patience:r('patience'),tactics:r('tactics'),trap:r('trap'),blunder:r('blunder'),think:r('think')};
      }
      const P=Core.botParams(hElo);
      const q=g.personality;
      P.pBlunder=Math.max(0,P.pBlunder*(.55+q.blunder/55));
      P.pTunnel=Math.max(0,P.pTunnel*(.65+q.risk/100));
      P.temp=Math.max(1,P.temp*(.7+q.risk/100));
      P.pFast=Math.max(0,Math.min(.95,P.pFast*(1.35-q.patience/180)));
      P.depth=Math.max(1,Math.round(P.depth+(q.tactics-50)/35));
      if(!g.openingBroken&&g.cfg.opening){
        const spec=BookData.BOOK_LINES.find(x=>x[0]===g.cfg.opening);
        if(spec){const m=pos.fromSan(spec[1].split(/\s+/)[g.plies.length]);if(m){choice=m;g.lastBook=true;}else g.openingBroken=true;}
      }
      const fast=Math.random()<P.pFast;
      // 1) khai cuộc / gambit
      const ply=g.plies.length;
      const arr=book.moves.get(pos.key());
      if(!choice&&arr&&arr.length&&ply<P.bookPlies&&Math.random()<P.pBook){
        const pool=arr.filter(e=>!e.x||P.elo<1100);
        if(pool.length){const e=weightedPick(pool,x=>x.w);choice=legal.find(m=>uciOf(m)===e.uci)||null;g.lastBook=true;}
      }
      // thời gian suy nghĩ giả lập
      if(P.elo<1200){delay=fast?rnd(160,650):(Math.random()<.35?rnd(2800,6500):rnd(900,2600));}
      else if(P.elo<2000)delay=rnd(500,2200);else delay=rnd(450,1700);
      delay=Math.round(delay*(.65+q.think/90));
      // 'tunnel vision': nhớ mục tiêu rồi lao theo, quên phòng thủ
      if(!choice&&P.pTunnel>0&&legal.length){
        if(!g.tunnel||g.tunnel.left<=0){if(g.plies.length>=4&&Math.random()<P.pTunnel*.55){
          const caps=[];for(const p of g.plies.slice(-6))if(p.color===g.me)caps.push(p);
          g.tunnel={left:2+Math.floor(Math.random()*(2+P.pTunnel*5)),goal:Math.random()<.65?'king':(pos.legal().find(m=>m.c)||{}).t};
          if(g.tunnel.goal==null)g.tunnel.goal='king';
        }}
        if(g.tunnel&&g.tunnel.left>0){g.tunnel.left--;choice=tunnelPick(g,pos,legal,P);g.lastTunnel=true;if(!fast)delay=Math.min(delay,rnd(500,1800));}
      }
      if(!choice){
        const ms=Math.min(P.elo<1200?160:P.elo<2000?450:P.elo<2800?1000:1700,Number.isFinite(budget)?budget:99999);
        const r=await ENG.bot.analyze({fen,depth:P.depth,movetime:Math.max(60,Math.round(ms)),multipv:Math.min(P.multipv,legal.length),skill:20});
        if(!live())return null;
        choice=humanPick(P,r.lines,legal,fast);
        // Human-like bait: when enabled, occasionally prefer a forcing move that
        // creates a capture/check/threat sequence instead of the engine's top move.
        if(q.trap>=55&&r.lines.length>1&&Math.random()<(q.trap-50)/180){
          const forcing=legal.filter(m=>m.c||m.fl&1);
          if(forcing.length){
            const bait=forcing[Math.floor(Math.random()*forcing.length)];
            if(Math.random()<.65)choice=bait;
          }
        }
        // nước phức tạp → nghĩ lâu hơn một chút
        if(r.lines.length>2&&Math.abs(wp(r.lines[0].cp)-wp(r.lines[1].cp))<4)delay+=rnd(300,900);
      }
  return {choice,delay};
}
async function botDrawOffer(g){
  if(g.cfg.mode==='mp'||g.cfg.mode==='2p'||g.over||g.plies.length<60||(g.lastDrawOffer&&g.plies.length-g.lastDrawOffer<30))return false;
  const A=g.analysis[g.plies.length];if(!A||!A.lines[0])return false;
  const cp=g.pos.turn===g.botColor?A.lines[0].cp:-A.lines[0].cp;const w=wp(cp);
  if(w<45||w>55||g.pos.half<12)return false;
  g.lastDrawOffer=g.plies.length;
  const y=await ask('🤖 Đối thủ đề nghị hòa. Chấp nhận?','Chấp nhận','Từ chối');
  if(y&&G===g&&!g.over){endGame(g,{winner:null,reason:'agreement'});return true;}
  return false;
}
async function botTurn(){
  const g=G;if(!g||g.over||g.botBusy||g.pos.turn!==g.botColor)return;
  if(await botDrawOffer(g))return;if(g!==G||g.over||g.pos.turn!==g.botColor)return;
  g.botBusy=true;const token=++g.botToken;
  const pos=g.pos;const fen=pos.toFEN();const legal=pos.legal();const t0=performance.now();
  const budget=thinkBudget(g);let choice=null,delay=600;
  try{
    const L0=g.cfg.mode==='sf'?Core.SF_LEVELS[g.cfg.level-1]:null;let hElo=g.cfg.mode==='bot'?g.cfg.elo:(L0&&L0.human);
    if(hElo)hElo=CoachH.eff(g,hElo);
    if(hElo){
      const R=await chooseHuman(g,pos,legal,hElo,budget,()=>g===G&&token===g.botToken&&!g.over);
      if(!R){g.botBusy=false;return;}
      choice=R.choice;delay=R.delay;
    }else{
      const L=Core.SF_LEVELS[g.cfg.level-1];
      const r=await ENG.bot.analyze({fen,depth:L.depth||undefined,movetime:Math.max(60,Math.min(L.ms,Number.isFinite(budget)?budget:99999)),multipv:1,skill:L.skill});
      if(g!==G||token!==g.botToken||g.over){g.botBusy=false;return;}
      choice=r.best?legal.find(m=>uciOf(m)===r.best):null;
      delay=rnd(350,1100);
    }
  }catch(e){console.warn('bot error',e);}
  if(!choice)choice=pick(legal);
  if(Number.isFinite(budget))delay=Math.min(delay,budget);
  const wait=Math.max(0,delay-(performance.now()-t0));
  await new Promise(r=>setTimeout(r,wait));
  if(g!==G||token!==g.botToken||g.over){g.botBusy=false;return;}
  g.botBusy=false;
  if(g.pos.turn!==g.botColor)return;
  playMove(choice,true);
}
/* ---------- Hoàn tác vô hạn ---------- */
function isDrawUndoable(g){return !!(g&&g.over&&g.result&&g.result.winner==null&&g.cfg.mode!=='mp'&&!g.secret);}
/* Reopen a finished drawn game so Undo works; reverts the Elo that endGame applied. */
function reopenDraw(g){
  if(!isDrawUndoable(g))return false;
  if(g.rating&&g.rating.rated){
    const h=profile.history;
    if(h.length&&h[h.length-1]===g.histEntry)h.pop();
    profile.elo=g.rating.before;profile.games=Math.max(0,profile.games-1);profile.d=Math.max(0,profile.d-1);
    if(g.rdBefore!=null)profile.rd=g.rdBefore;
    saveProfile();
  }
  g.over=false;g.result=null;g.rating=null;g.histEntry=null;g.helpCapped='';g.endFx=false;g.score=null;
  if(g.timed)[0,1].forEach(c=>{if(g.clock.ms[c]<=0)g.clock.ms[c]=30000;});
  board.pcs.forEach(p=>p.el.classList.remove('half'));
  document.querySelectorAll('.modal').forEach(m=>m.remove());
  $('#btnResign').disabled=false;$('#btnDrawOffer').disabled=false;$('#btnReviewNow').hidden=true;
  renderHeader();
  return true;
}
function undo(forceK){
  let g=G;if(!g)return;if(g.cfg.hl)return;
  if(g.over&&!(forceK==null&&reopenDraw(g)))return;
  if(g.cfg.mode==='mp'&&forceK==null)return MPH.reqUndo();
  let k=0;
  if(forceK)k=forceK;else if(g.cfg.mode==='2p')k=g.plies.length>=1?1:0;else if(g.pos.turn===g.me)k=g.plies.length>=2?2:0;else k=g.plies.length>=1?1:0;
  if(!k)return;
  g.botToken++;g.botBusy=false;ENG.bot.cancelAll();ENG.an.cancelAll();g.agen++;g.anRunning=false;
  g.plies.length=g.plies.length-k;g.fens.length=g.plies.length+1;g.keys.length=g.plies.length+1;g.analysis.length=g.plies.length+1;g.evalW.length=g.plies.length+1;
  g.pos=Pos.fromFEN(g.fens[g.fens.length-1]);if(g.cfg.mode!=='mp')g.usedUndo=true;g.viewIdx=g.plies.length;
  g.turnStart=performance.now();
  if(g.timed)g.clock.active=g.plies.length>=2?g.pos.turn:null,g.clock.last=performance.now();
  board.clearArrows();board.set(g.pos,hlFor(g.viewIdx));showBadgeFor(g.viewIdx);
  $('#feedback').innerHTML=g.cfg.mode==='mp'?'↩ Đã hoàn tác.':'↩ Đã hoàn tác (ván này sẽ <b>không tính Elo</b>).';
  Sound.play('move');renderAll();queueAnalysis(g);
  if(g.cfg.mode!=='mp')CoachH.undone(g);
  if(g.pos.turn===g.botColor)botTurn();
}
/* ---------- Kết thúc ván ---------- */
function endGame(g,res,quiet){
  if(g.over)return;
  if(g.cfg.mode==='mp')MPH.onEnd(g);
  g.over=true;g.result=res;g.botToken++;g.botBusy=false;ENG.bot.cancelAll();
  if(g.cfg.hl)HLH.onEnd(g,res);
  tickClockNow();g.clock.active=null;
  if(drawing)exitDraw();
  const me=g.me;const score=res.winner==null?.5:(res.winner===me?1:0);
  g.score=score;
  // Elo (cập nhật dần)
  const rated=g.cfg.mode!=='2p'&&!g.cfg.hl&&!g.cfg.fen&&!g.secret&&(g.plies.length>=4||res.reason==='checkmate');
  const before=profile.elo;let delta=0;
  if(rated){
    const gl=Core.glicko(profile,ratingOpp(g),score,g.cfg.mode==='mp'?50:0);delta=gl.delta;g.rdBefore=gl.rdBefore;profile.rd=gl.rd;profile.lastT=Date.now();
    if(g.usedHelp&&delta>0){delta=0;g.helpCapped='help';}
    else if(g.usedUndo){delta=Math.round(delta*5)/10;g.helpCapped='undo';}
    profile.elo=clamp(Math.round((profile.elo+delta)*10)/10,100,3200);
    profile.games++;if(score===1)profile.w++;else if(score===0)profile.l++;else profile.d++;
    profile.history.push({t:Date.now(),opp:oppLabel(g.cfg),oppElo:ratingOpp(g),result:score===1?'W':score===0?'L':'D',before,after:profile.elo,delta:Math.round(delta*10)/10,moves:Math.ceil(g.plies.length/2),id:g.id,perf:null});
    if(profile.history.length>200)profile.history.shift();
    saveProfile();
  }
  g.rating={rated,before,after:profile.elo,delta:Math.round((profile.elo-before)*10)/10,reason:(!rated?(g.cfg.mode==='2p'?'2p':g.cfg.fen?'preset':'short'):''),helpCapped:g.helpCapped||''};
  g.histEntry=rated?profile.history[profile.history.length-1]:null;
  renderHeader();
  // hiệu ứng kết thúc
  g.endFx=true;applyEndFx();
  $('#btnResign').disabled=true;$('#btnDrawOffer').disabled=true;$('#btnReviewNow').hidden=false;updateNav();updateClocks();
  if(quiet)return;
  CoachH.ended(g,res);
  const mate=res.reason==='checkmate';
  setTimeout(()=>{Sound.play(score===1?'win':score===0?'lose':'draw');},mate?500:150);
  setTimeout(()=>{if(G===g)showResult(g);},mate?1500:1000);
  queueAnalysis(g);
}
function applyEndFx(){
  const g=G;if(!g||!g.over)return;const res=g.result;if(g.viewIdx!==g.plies.length)return;
  const pos=g.pos;
  if(res.reason==='checkmate'){
    const loser=res.winner===0?1:0;const ks=pos.ks[loser],ws=pos.ks[res.winner];
    board.setHL({last:g.plies.length?[g.plies[g.plies.length-1].m.f,g.plies[g.plies.length-1].m.t]:null,check:ks,mate:ks});
    const lp=board.pcs.get(ks),wpc=board.pcs.get(ws);
    if(lp)lp.el.classList.add('lose');if(wpc)wpc.el.classList.add('crown');
    board.burst(ks,'mate');board.shake();
  }else if(res.winner==null){
    [0,1].forEach(c=>{const p=board.pcs.get(pos.ks[c]);if(p)p.el.classList.add('half');});
  }else{
    const loser=1-res.winner;const p=board.pcs.get(pos.ks[loser]);if(p)p.el.classList.add('lose');
    const w=board.pcs.get(pos.ks[res.winner]);if(w)w.el.classList.add('crown');
  }
  g.endFx=false;
}
function showResult(g){
  const res=g.result,me=g.me;const won=res.winner===me,lost=res.winner===1-me;const tp2=g.cfg.mode==='2p';
  const title=tp2?(res.winner==null?'Hòa':(res.winner===0?'Trắng':'Đen')+' thắng! 🎉'):won?'Bạn thắng! 🎉':lost?'Bạn thua':'Hòa';
  const ico=won?'🏆':lost?'💀':'🤝';
  let why=REASONS[res.reason]||'';
  if(tp2){}else if(res.reason==='checkmate')why+=won?' — bạn đã chiếu hết đối thủ!':' — bạn bị chiếu hết.';
  if(res.reason==='timeout'&&res.winner==null)why='Hết giờ nhưng đối thủ không đủ quân để chiếu hết → hòa';
  if(!tp2&&res.reason==='resign'&&lost)why='Bạn đã đầu hàng';
  const r=g.rating;let rt;
  if(r.rated)rt='Elo: <b>'+Math.round(r.before)+' → '+Math.round(r.after)+'</b> <span class="'+(r.delta>=0?'W':'L')+'">('+(r.delta>=0?'+':'')+r.delta+')</span><br><span style="color:var(--tx3);font-size:12px">Hạng: '+esc(Core.rankName(r.after))+' · '+esc(Core.rankBand(r.after))+'</span>';
  else rt='<span style="color:var(--tx2)">Ván này không tính Elo ('+(tp2?'ván 2 người':'ván quá ngắn')+')</span>';
  const m=modal('<div class="ico">'+ico+'</div><h2>'+title+'</h2><div class="sub">'+esc(why)+'</div><div class="rt">'+rt+'</div>'+
    '<div class="btns"><button class="gbtn" id="rsRestart">↻ Chơi lại (Restart)</button><button class="gbtn green" id="rsLearn">📊 Tìm hiểu thêm (Learn more)</button></div>'+
    '<div style="margin-top:12px"><button class="ibtn" id="rsSetup">⚙ Đổi cài đặt / đối thủ</button>'+(isDrawUndoable(g)?' <button class="ibtn" id="rsUndo">↩ Hoàn tác</button>':'')+'</div>',{sticky:true});
  if($('#rsUndo',m.el))$('#rsUndo',m.el).onclick=()=>{m.close();undo();};
  $('#rsRestart',m.el).onclick=()=>{m.close();startGame({...g.cfg,color:g.cfg.color});};
  $('#rsLearn',m.el).onclick=()=>{m.close();openReview(g);};
  $('#rsSetup',m.el).onclick=()=>{m.close();showSetup();};
}
/* ---------- Hòa / đầu hàng ---------- */
async function offerDraw(){
  const g=G;if(!g||g.over)return;if(g.cfg.mode==='mp')return MPH.offerDraw();
  if(g.cfg.mode==='2p'){if(await ask('Hai bên đồng ý hòa?','Đồng ý hòa','Không'))endGame(g,{winner:null,reason:'agreement'});return;}
  if(g.plies.length<10){toast('Chơi thêm vài nước rồi hãy xin hòa.');return;}
  const A=g.analysis[g.plies.length];
  if(!A||!A.lines[0]){toast('Đối thủ đang xem xét…');return;}
  const stm=g.pos.turn;const cpStm=A.lines[0].cp;const botCp=stm===g.botColor?cpStm:-cpStm;const w=wp(botCp);
  const accept=w<=40||(w<=47&&g.plies.length>70);
  if(accept){endGame(g,{winner:null,reason:'agreement'});}else{toast('🤖 Đối thủ từ chối hòa.');}
}
async function resign(){
  const g=G;if(!g||g.over)return;if(g.cfg.mode==='mp')return MPH.resign();
  if(g.cfg.mode==='2p'){const c=g.pos.turn;if(await ask((c?'Đen':'Trắng')+' (bên đang đến lượt) đầu hàng?','Đầu hàng','Chơi tiếp'))endGame(g,{winner:1-c,reason:'resign'});return;}
  if(await ask('Bạn chắc chắn muốn đầu hàng?','Đầu hàng','Chơi tiếp'))endGame(g,{winner:g.botColor,reason:'resign'});
}
/* ---------- Công cụ vẽ mũi tên ---------- */
function enterDraw(){drawing=true;$('#btnDraw2')&&$('#btnDraw2').classList.add('on');board.setDrawMode(true);$('#drawBar').hidden=false;$('#btnDraw').classList.add('on');board.clearSel();$('#drUndo').disabled=board.arrows.length===0;$('#drClear').disabled=board.arrows.length===0;}
function exitDraw(){drawing=false;$('#btnDraw2')&&$('#btnDraw2').classList.remove('on');board.setDrawMode(false);$('#drawBar').hidden=true;$('#btnDraw').classList.remove('on');}
/* ---------- Phân tích nền (đánh giá từng nước) ---------- */
const AN_SF=LOWPOW?{depth:10,movetime:600}:{depth:12,movetime:1100},AN_FB={depth:3,movetime:700};
function queueAnalysis(g){
  if(g.anRunning)return;g.anRunning=true;
  (async()=>{
    while(g===G&&!g.secret){
      let idx=-1;for(let i=0;i<=g.plies.length;i++){if(!g.analysis[i]){idx=i;break;}}
      if(idx<0)break;
      while(g===G&&g.botBusy&&!g.over)await new Promise(r=>setTimeout(r,120));   // nhường CPU cho bot (tránh 2 engine chạy chồng gây đơ)
      if(g!==G)break;
      const gen=g.agen;
      let A;
      try{A=await analyzeAt(g,idx);}catch(e){console.warn(e);A=null;}
      if(g!==G||g.agen!==gen){if(g===G&&g.agen!==gen)return;break;}
      if(!A){await new Promise(r=>setTimeout(r,300));continue;}
      g.analysis[idx]=A;
      const w=A.lines[0];const turn=Pos.fromFEN(g.fens[idx]).turn;
      g.evalW[idx]=w?(turn===0?w.cp:-w.cp):0;
      if(idx>=1)classifyAt(g,idx);if(idx<g.plies.length&&g.analysis[idx+1])classifyAt(g,idx+1);
      if(idx===g.viewIdx)renderEval();
    }
    if(g===G)g.anRunning=false;
    if(g===G&&g.over)onAnalysisIdle(g);
  })();
}
async function analyzeAt(g,idx){
  const fen=g.fens[idx];const pos=Pos.fromFEN(fen);const legal=pos.legal();
  if(!legal.length)return Analysis.termAnalysis(pos);
  if(pos.insufficient()||pos.half>=100)return {terminal:'draw',lines:[{move:null,cp:0,depth:99,multipv:1}]};
  if(g.over&&idx===g.plies.length&&g.result&&g.result.winner==null)return {terminal:'draw',lines:[{move:null,cp:0,depth:99,multipv:1}]};
  const P=ENG.an.kind==='stockfish'?AN_SF:AN_FB;
  const r=await ENG.an.analyze({fen,depth:P.depth,movetime:P.movetime,multipv:Math.min(3,legal.length),skill:20});
  if(r.cancelled)return null;
  const lines=r.lines.filter(l=>l.move);
  if(!lines.length)return null;
  return {lines,depth:r.depth};
}
function classifyAt(g,i){
  const mv=g.plies[i-1];if(!mv)return;
  const A0=g.analysis[i-1],A1=g.analysis[i];if(!A0||!A1)return;
  const prev=i>=2?g.plies[i-2]:null;
  const r=Analysis.classifyMove(mv,A0,A1,prev&&prev.loss!=null?prev.loss:0);
  Object.assign(mv,{cls:r.cls,loss:r.loss,wBefore:r.wBest,wAfter:r.wPlayed,bestUci:r.bestUci,bestSan:r.bestSan,sac:r.sac,gap:r.gap,bestMate:r.bestMate});
  mv.wAfter=r.wPlayed;
  CoachH.rated(g,mv,i);
  if(mv.color===g.me&&['mistake','blunder','miss'].includes(mv.cls)&&mv.loss!=null&&mv.loss>=LN_MIN_LOSS&&(mv.wBefore==null||(mv.wBefore>=25&&mv.wBefore<=94))){const nx=g.plies[i];const rp=nx&&nx.color!==g.me?nx:null;lnCapture(g,mv,rp&&rp.isCheck?'check':'blunder',rp);}
  // cập nhật UI
  const cell=document.querySelector('#movesList .c[data-i="'+i+'"]');if(cell)cell.innerHTML=cellHTML(mv);
  if(g.viewIdx===i)showBadgeFor(i);
  if(i===g.plies.length||i===g.plies.length-0)feedbackFor(g,mv);
  if(i===g.plies.length||g.viewIdx===i){
    if(['brilliant','great'].includes(mv.cls)&&g.viewIdx===i){Sound.play(mv.cls);if(mv.cls==='brilliant')board.burst(mv.m.t,'brill');}
    else if(['blunder','mistake'].includes(mv.cls)&&mv.color===g.me&&g.viewIdx===i&&!g.over)Sound.play(mv.cls);
  }
}
const FB_TXT={brilliant:'là nước Brilliant!! — một đòn hy sinh xuất sắc',great:'là nước Great! — nước đi duy nhất',best:'là nước tốt nhất',excellent:'là nước rất tốt',good:'là nước tốt',book:'là nước trong sách khai cuộc',inaccuracy:'là nước thiếu chính xác',mistake:'là một sai lầm (Mistake)',miss:'bỏ lỡ cơ hội (Miss)',blunder:'là blunder (Sai lầm nặng)'};
function feedbackFor(g,mv){
  const B=BADGES[mv.cls];if(!B)return;
  const who=mv.color===g.me?'Bạn':'Đối thủ';
  let extra='';
  if(['inaccuracy','mistake','miss','blunder'].includes(mv.cls)&&mv.bestSan&&mv.uci!==mv.bestUci)extra=' · Tốt hơn: <b>'+esc(mv.bestSan)+'</b>';
  $('#feedback').innerHTML='<span class="fb" style="background:'+B.c+'">'+B.t+'</span><span>'+who+': <b>'+esc(mv.san)+'</b> '+FB_TXT[mv.cls]+extra+'</span>';
}
function onAnalysisIdle(g){
  // áp dụng điều chỉnh Elo nhỏ theo chất lượng nước đi (một lần, ±3)
  if(g.perfDone||!g.histEntry||!g.over)return;
  const M=Analysis.sideMetrics({plies:g.plies},g.me);
  if(M.n<8||M.acc==null)return;
  g.perfDone=true;
  const perf=Core.perfVsOpp(Core.perfElo(M.acc),ratingOpp(g),M.n);let adj=Math.round(clamp((perf-profile.elo)/120,-3,3)*10)/10;if(g.usedHelp&&adj>0)adj=0;if(g.usedUndo)adj=Math.round(adj*5)/10;
  g.histEntry.perf=perf;
  if(Math.abs(adj)>=.1){profile.elo=clamp(Math.round((profile.elo+adj)*10)/10,100,3200);g.histEntry.after=profile.elo;g.histEntry.delta=Math.round((g.histEntry.delta+adj)*10)/10;g.rating.after=profile.elo;g.rating.delta=g.histEntry.delta;g.rating.adj=adj;}
  saveProfile();renderHeader();
}
