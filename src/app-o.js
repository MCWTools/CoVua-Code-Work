/* ===================== APP – phần O: Play Coach (Coach Anton) ===================== */
const CO={level:'balanced',lang:'en',log:[],talkT:null,exprT:null,timer:null};
const CO_LV=['off','learn','balanced','tryhard'];
const CO_LVN={learn:'Learn',balanced:'Balanced',tryhard:'Tryhard'};
try{const j=JSON.parse(localStorage.getItem('covua_coach')||'{}');if(CO_LV.includes(j.level))CO.level=j.level;if(j.lang==='vi'||j.lang==='en')CO.lang=j.lang;}catch(e){}
function coSave(){try{localStorage.setItem('covua_coach',JSON.stringify({level:CO.level,lang:CO.lang}));}catch(e){}}
const coOn=()=>!!G&&CO.level!=='off'&&G.cfg.mode!=='mp'&&G.cfg.mode!=='2p';
const coName=()=>CoachFace.PERSONAS.coach.name;
const coChance=(lvl)=>CO.level==='learn'?lvl[0]:CO.level==='balanced'?lvl[1]:lvl[2];   // probability per level [learn,balanced,tryhard]
const CO_EXPR={brilliant:'wow',great:'grin',best:'happy',excellent:'happy',good:'happy',book:'think',inaccuracy:'think',mistake:'worried',miss:'think',blunder:'shocked'};
/* ---------- panel ---------- */
function coPlace(){
  const p=$('#cpanel');if(!p)return;
  const wide=window.matchMedia('(min-width:1000px) and (min-height:640px)').matches;
  const side=$('#game .side'),col=$('#game .board-col');
  if(wide){if(p.parentNode!==side)side.insertBefore(p,side.firstChild);}
  else if(p.parentNode!==col)col.insertBefore(p,$('#helpBar'));
}
function coFace(expr,talk){const f=$('#cpFace');if(f)CoachFace.setExpr(f,'coach',expr,talk);}
function coExpr(expr,hold){
  clearTimeout(CO.exprT);coFace(expr);CO.expr=expr;
  const fc=$('#cpFace');if(fc){fc.classList.remove('hop','shake');void fc.offsetWidth;if(expr==='wow'||expr==='grin')fc.classList.add('hop');else if(expr==='shocked'||expr==='worried')fc.classList.add('shake');}
  CO.exprT=setTimeout(()=>coFace('neutral'),hold||5200);
}
function coTalk(ms){
  if(LOWPOW){clearTimeout(CO.talkT);return;}   // điện thoại: không lật miệng liên tục (gây vẽ lại SVG, đơ máy)
  clearTimeout(CO.talkT);const t0=Date.now();let k=0;const fc=$('#cpFace');
  const step=()=>{if(Date.now()-t0>ms){coFace(CO.expr||'neutral');if(fc)fc.classList.remove('talk');return;}if(fc)fc.classList.add('talk');coFace(CO.expr||'neutral',k++%2?'talkA':'talkB');CO.talkT=setTimeout(step,130);};
  step();
}
function coRender(){
  const p=$('#cpanel');if(!p)return;
  p.hidden=!coOn();if(p.hidden)return;
  $('#cpName').textContent=coName();
  $('#cpTitle').textContent=CoachFace.PERSONAS.coach.title[CO.lang];
  $('#cpLv').innerHTML=['learn','balanced','tryhard'].map(l=>'<button data-l="'+l+'" class="'+(CO.level===l?'on':'')+'">'+CO_LVN[l]+'</button>').join('')+'<button data-l="off" title="Off">✕</button>';
  $$('#cpLv button').forEach(b=>b.onclick=()=>coSetLevel(b.dataset.l));
  $('#cpLang').textContent=CO.lang.toUpperCase();
  const L=CO.log.slice(-3);
  $('#cpLog').innerHTML=L.map((m,i)=>'<div class="cp-msg'+(i===L.length-1?' cur':'')+'">'+m.t+(m.sub?'<div class="cp-sub">'+m.sub+'</div>':'')+'</div>').join('');
  const act=$('#cpAct');act.innerHTML='';
  const last=CO.log[CO.log.length-1];
  if(last&&last.acts)for(const a of last.acts){const b=document.createElement('button');b.className='cp-btn'+(a.cls?' '+a.cls:'');b.innerHTML=a.label;b.onclick=()=>{a.fn();};act.appendChild(b);}
  const lg=$('#cpLog');lg.scrollTop=lg.scrollHeight;
  const st=$('#cpStr');if(st)st.textContent=G&&G.coachEff?('≈ '+G.coachEff):'';
}
function coSetLevel(l){
  CO.level=l;coSave();
  if(G&&G.cfg.mode!=='mp'&&G.cfg.mode!=='2p'){G.coach=l;}
  if(l==='off'){const p=$('#cpanel');if(p)p.hidden=true;return;}
  coRender();coSay('levelSwitch',{name:coName()},'happy');
}
function coSay(cat,vars,expr,o){
  if(!coOn())return;o=o||{};
  const t=CoachLines.line(CO.lang,cat,CO.level,vars);if(!t)return;
  coPushMsg(t,expr||'neutral',o);
}
function coPushMsg(t,expr,o){
  o=o||{};
  CO.log.push({t:esc(t).replace(/\n/g,'<br>'),sub:o.sub||'',acts:o.acts||null});if(CO.log.length>40)CO.log.shift();
  coRender();coExpr(expr||'neutral');coTalk(Math.min(2200,300+t.length*28));
}
function coLangToggle(){CO.lang=CO.lang==='en'?'vi':'en';coSave();coRender();if(rv&&rv.tab==='co')renderTab();}
/* ---------- adaptive strength ---------- */
function coWinPct(g){ // user's win% from the latest analysed position
  for(let i=g.plies.length;i>=0;i--){const A=g.analysis[i];if(A&&A.lines&&A.lines[0]&&!A.terminal){const turn=Pos.fromFEN(g.fens[i]).turn;const cp=turn===g.me?A.lines[0].cp:-A.lines[0].cp;return wp(cp);}}
  return 50;
}
function coEff(g,label){
  const lv=g.coach;if(!lv||lv==='off'||g.cfg.mode==='mp'||g.cfg.mode==='2p')return label;
  const pe=profile?profile.elo:label,w=coWinPct(g);
  let base,d=0;
  if(lv==='learn'){base=label*.5+(pe-100)*.5;if(w<45)d-=Math.min(450,(45-w)*14);else if(w>70)d+=Math.min(100,(w-70)*4);d-=60;}
  else if(lv==='balanced'){base=label*.5+pe*.5;if(w<40)d-=Math.min(300,(40-w)*8);else if(w>65)d+=Math.min(200,(w-65)*6);}
  else{base=Math.max(label,pe+150);d=80;}
  const eff=clamp(Math.round(base+d),100,3500);
  g.coachEff=eff;g.coachSum=(g.coachSum||0)+eff;g.coachN=(g.coachN||0)+1;g.coachAvg=Math.round(g.coachSum/g.coachN);
  coRender();return eff;
}
/* ---------- hooks (called from app-b.js) ---------- */
const CoachH={
  eff:coEff,
  start(g){
    clearInterval(CO.timer);
    g.coach=(g.cfg.mode==='mp'||g.cfg.mode==='2p')?'off':(g.cfg.coach||CO.level);CO.level=g.coach;
    g.co={open:'',said:{},evalSay:-99,w:50,thinkPly:-1,idle:0};CO.log=[];
    coPlace();
    if(!coOn()){const p=$('#cpanel');if(p)p.hidden=true;return;}
    coRender();
    coSay('start',{name:coName()},'happy');
    CO.timer=setInterval(()=>{const g=G;if(!coOn()||g.over||g.pos.turn!==g.me||g.viewIdx!==g.plies.length)return;
      if(performance.now()-g.turnStart>45000&&g.co.thinkPly!==g.plies.length){g.co.thinkPly=g.plies.length;if(CO.level!=='tryhard')coSay('think',{},'think');}},4000);
  },
  played(g,rec,byBot){
    if(!coOn()||g!==G)return;
    const n=g.plies.length,me=g.me;
    // new opening name
    const nm=Systems.at(g.fens[n],g.keys[n],book.names);
    if(nm&&nm!==g.co.open){g.co.open=nm;if(Math.random()<coChance([1,.6,0]))coSay('opening',{open:nm},'think');}
    if(rec.color===me){
      if(rec.isCastle&&Math.random()<coChance([1,.5,0]))coSay('castle',{},'happy');
      else if(rec.isPromo)coSay('promo',{},'wow');
      else if(rec.isCheck&&Math.random()<coChance([.8,.5,.15]))coSay('checkGiven',{},CO.level==='tryhard'?'smug':'worried');
    }else{
      if(rec.isCheck){coSay('checkRecv',{},CO.level==='tryhard'?'smug':'neutral');}
      else if(rec.captured&&Math.random()<coChance([.9,.5,.2])){const pn=Insight.PNAME[rec.captured];coSay('captureLost',{piece:CO.lang==='vi'?pn:({P:'pawn',N:'knight',B:'bishop',R:'rook',Q:'queen'})[rec.captured]},CO.level==='tryhard'?'smug':'neutral');}
      // warnings about the user's own position (user to move now)
      if(!g.over&&g.pos.turn===me&&!rec.isCheck){
        const pos=g.pos;
        // stalemate danger: user is clearly ahead and one legal move stalemates the bot
        if(CO.level!=='tryhard'&&pos.material(me)-pos.material(1-me)>=3){
          let opp=0;for(let i=0;i<128;i++){if(i&0x88){i+=7;continue;}const v=pos.b[i];if(v&&((v&8)>>3)!==me&&(v&7)!==6)opp++;}
          if(opp<=3){const lg=pos.legal();let st=0;for(const m of lg){pos.make(m);if(!pos.inCheck()&&pos.legal().length===0)st++;pos.unmake(m);}
            if(st>0&&st<lg.length){coSay('stalemateWarn',{},'worried',{});return;}}
        }
        if(CO.level==='learn'&&Math.random()<.85){
          const I=Insight.insight(pos,me);
          if(I.risk.length){const p=I.risk[0];const pn=CO.lang==='vi'?Insight.PNAME[p.type]+' '+p.name:MoveInfo.EN[p.t]+' on '+p.name;coSay('hangWarn',{piece:pn},'worried');}
        }
      }
    }
    if(CO.level==='learn'&&n>8&&n%14===0&&Math.random()<.7)coSay('idle',{},'think');
  },
  rated(g,mv,i){
    if(!coOn()||g!==G||g.co.said[i])return;
    if(i<g.plies.length-2)return;
    const me=g.me,lang=CO.lang,cls=mv.cls;if(!cls)return;
    g.co.said[i]=1;
    const A=g.analysis[i];
    // coach commentary on the evaluation
    const evalSay=()=>{
      if(!A||!A.lines||!A.lines[0]||A.terminal||g.plies.length<8||i-g.co.evalSay<9)return false;
      const turn=Pos.fromFEN(g.fens[i]).turn,cp=turn===me?A.lines[0].cp:-A.lines[0].cp,w=wp(cp);g.co.w=w;
      const mate=A.lines[0].mate;
      if(mate!=null&&((turn===me&&mate<0)||(turn!==me&&mate>0))&&Math.abs(mate)<=(CO.level==='learn'?4:CO.level==='balanced'?2:0)){g.co.evalSay=i;coSay('mateWarn',{},'worried');return true;}
      let cat=null,ex='neutral';
      if(w>=90&&CO.level!=='tryhard'){cat='botResign';ex='sad';}
      else if(w>=78){cat='winning';ex=CO.level==='tryhard'?'smug':'worried';}
      else if(w<=18){cat='losing';ex=CO.level==='tryhard'?'smug':'happy';}
      else if(Math.abs(w-50)<=14&&g.plies.length>=14&&CO.level!=='tryhard'){cat='goodGame';ex='happy';}
      if(cat&&Math.random()<coChance([.9,.6,.5])){g.co.evalSay=i;coSay(cat,{},ex);return true;}
      return false;
    };
    if(mv.color!==me){
      if(['blunder','mistake'].includes(cls)&&Math.random()<.75)coSay('botBlunder',{},CO.level==='tryhard'?'shocked':'worried');
      else if(['brilliant','great'].includes(cls)&&Math.random()<.5)coSay('botStrong',{},'smug');
      else evalSay();
      return;
    }
    // my (the user's) move
    const tags=MoveInfo.tags(mv.fenBefore,mv.m,i);
    const good=tags.find(t=>t.cls==='good')||tags[0],bad=tags.find(t=>t.cls==='bad');
    const tx=t=>t?(lang==='vi'?t.vi:t.en):'';
    const bestSan=mv.bestSan||'';
    const err=['inaccuracy','mistake','miss','blunder'].includes(cls);
    const talk=err||['brilliant','great'].includes(cls)||Math.random()<coChance([1,.35,.08]);
    if(!talk){evalSay();return;}
    const acts=[];
    if(['mistake','blunder','miss'].includes(cls)&&!g.over&&i>=g.plies.length-1&&g.plies[i-1]===mv){
      acts.push({label:'↩ Undo',cls:'red',fn:()=>{undo();}});
      if(bestSan&&mv.bestUci&&CO.level!=='tryhard')acts.push({label:'💡 '+bestSan,fn:()=>{const f=Chess.sqIdx(mv.bestUci.slice(0,2)),t=Chess.sqIdx(mv.bestUci.slice(2,4));board.clearArrows();board.addArrow(f,t,'#3fd16a');}});
    }
    let sub='';
    if(CO.level!=='tryhard'){
      if(err&&bad)sub='⚠ '+esc(tx(bad));else if(good&&(CO.level==='learn'||Math.random()<.4))sub=(good.cls==='bad'?'⚠ ':'✔ ')+esc(tx(good));
    }
    coPushMsg(CoachLines.line(lang,cls,CO.level,{san:mv.san,best:bestSan}),CO.level==='tryhard'&&err?'smug':(CO_EXPR[cls]||'neutral'),{sub:sub,acts:acts.length?acts:null});
  },
  ended(g,res){
    if(!coOn()||g!==G)return;
    const me=g.me;let cat,ex;
    if(res.reason==='resign'&&res.winner!==me){cat='resign';ex='sad';}
    else if(res.winner==null){cat='endDraw';ex='neutral';}
    else if(res.winner===me){cat='endWin';ex=CO.level==='tryhard'?'shocked':'grin';}
    else{cat='endLose';ex=CO.level==='tryhard'?'smug':'happy';}
    coSay(cat,{},ex,{acts:[{label:'📋 Review with Coach Anton',cls:'green',fn:()=>openReview(g)}]});
  },
  undone(g){coSay('undo',{},'think');},
  testOn(){coSay('testOn',{},'think');},
  testOff(){coSay('testOff',{},'neutral');},
  testRate(san,cls,reply){
    if(!coOn())return;const rate=CoachLines.RATE[CO.lang][cls]||cls;
    coPushMsg(CoachLines.line(CO.lang,'testRate',CO.level,{san,rate,reply:reply||'…'}),CO_EXPR[cls]||'think');
  }
};
const CoH=CoachH;
function coInit(){
  const p=$('#cpanel');
  $('#cpFace').innerHTML=CoachFace.svg('coach','neutral');
  $('#cpLang').onclick=coLangToggle;
  window.addEventListener('resize',coPlace);
  // blink
  if(!LOWPOW)setInterval(()=>{const e=$('#cpFace .eyes');if(!e)return;e.style.transformBox='fill-box';e.style.transformOrigin='center';e.style.transition='transform .08s';e.style.transform='scaleY(.1)';setTimeout(()=>{e.style.transform='';},110);},3800);
  coPlace();
}
/* ---------- review tab: every move explained ---------- */
function coTagHTML(g,i){
  if(i<=0)return '';const q=g.plies[i-1];if(!q||!q.fenBefore)return '';
  let tags;try{tags=MoveInfo.tags(q.fenBefore,q.m,i);}catch(e){return '';}
  if(!tags.length)return '';
  return '<div class="ctags">'+tags.map(t=>'<span class="ctag '+t.cls+'">'+esc(CO.lang==='vi'?t.vi:t.en)+'</span>').join('')+'</div>';
}
function coOpeningTrail(g){
  const out=[];let cur='',from=0;
  for(let i=0;i<=g.plies.length;i++){const n=g.keys[i]?(Systems.at(g.fens[i],g.keys[i],book.names)||null):null;if(n&&n!==cur){if(cur)out[out.length-1].to=i-1;out.push({name:n,from:i,to:g.plies.length});cur=n;}}
  return out;
}
function tabCoach(g,p){
  const L=CO.lang;
  const trail=coOpeningTrail(g);
  const openAt={};trail.forEach(o=>openAt[o.from]=o.name);
  const mvName=i=>Math.ceil(i/2)+(i%2?'.':'…');
  p.innerHTML='<div class="rv-grid"><div><div class="co-rvhead"><div class="co-rvface" id="coRvFace"></div><div><b>'+esc(coName())+'</b><div class="co-sub">'+esc(CoachFace.PERSONAS.coach.title[L])+'</div>'+
    '<div class="co-sub">'+(trail.length?'📖 '+trail.map(o=>esc(o.name)+' <small>('+(L==='vi'?'nước':'moves')+' '+Math.max(1,Math.ceil(o.from/2))+'–'+Math.ceil(o.to/2)+')</small>').join(' → '):(L==='vi'?'Không vào khai cuộc nào trong sách':'No book opening reached'))+'</div></div><button class="ibtn" id="coRvLang">'+L.toUpperCase()+'</button></div>'+
    '<div class="rvb"><div id="rvBoard"></div></div>'+
    '<div class="navrow" style="margin-top:10px"><button class="ibtn" id="rF">⏮</button><button class="ibtn" id="rP">◀</button><button class="ibtn" id="rN">▶</button><button class="ibtn" id="rL">⏭</button><button class="ibtn" id="rBest">⏩ '+(L==='vi'?'Lỗi kế':'Next error')+'</button></div>'+
    '<div class="expl" id="rvExpl"></div><canvas class="gr" id="grC2" style="height:90px;margin-top:10px"></canvas></div>'+
    '<div><div class="card rvmoves co-list" id="coList"></div></div></div>';
  $('#coRvFace').innerHTML=CoachFace.svg('coach','neutral');
  $('#coRvLang').onclick=coLangToggle;
  rv.board=new BoardView($('#rvBoard'),{disabled:()=>true});rv.board.setFlip(g.me===1);
  let h='';
  for(let i=1;i<=g.plies.length;i++){
    const q=g.plies[i-1],mine=q.color===g.me;
    let tags=[];try{tags=MoveInfo.tags(q.fenBefore,q.m,i);}catch(e){}
    const B=q.cls?BADGES[q.cls]:null;
    h+='<div class="cr" data-i="'+i+'"><div class="cr-h"><span class="cn">'+mvName(i)+'</span><b class="csan">'+esc(q.san)+'</b>'+(B?'<span class="dot" style="background:'+B.c+'">'+B.t+'</span>':'')+
      '<span class="cwho '+(mine?'me':'op')+'">'+(mine?(L==='vi'?'Bạn':'You'):(L==='vi'?'Đối thủ':'Opponent'))+'</span>'+(q.cls?'<span class="ccls">'+esc(Analysis.CLS_VN[q.cls].replace(/ \(.*\)/,''))+'</span>':'')+'</div>'+
      (openAt[i]?'<div class="copen">📖 '+esc(openAt[i])+'</div>':'')+
      (tags.length?'<div class="ctags">'+tags.map(t=>'<span class="ctag '+t.cls+'">'+esc(L==='vi'?t.vi:t.en)+'</span>').join('')+'</div>':'')+
      (mine&&q.bestSan&&q.uci!==q.bestUci&&['inaccuracy','mistake','miss','blunder'].includes(q.cls)?'<div class="cbest">'+(L==='vi'?'Tốt hơn: ':'Better: ')+'<b>'+esc(q.bestSan)+'</b></div>':'')+'</div>';
  }
  $('#coList').innerHTML=h||'<div class="co-sub">—</div>';
  $$('#coList .cr').forEach(c=>c.onclick=()=>coGo(+c.dataset.i));
  $('#rF').onclick=()=>coGo(0);$('#rP').onclick=()=>coGo(rv.idx-1);$('#rN').onclick=()=>coGo(rv.idx+1);$('#rL').onclick=()=>coGo(g.plies.length);
  $('#rBest').onclick=()=>{for(let i=rv.idx+1;i<=g.plies.length;i++){const q=g.plies[i-1];if(q.color===g.me&&['inaccuracy','mistake','miss','blunder'].includes(q.cls)){coGo(i);return;}}toast(L==='vi'?'Không còn lỗi nào phía sau.':'No more errors ahead.');};
  coGo(rv.idx>0?rv.idx:(g.plies.length?1:0));
}
function coGo(i){
  rvGo(i);i=rv.idx;
  $$('#coList .cr').forEach(c=>c.classList.toggle('on',+c.dataset.i===i));
  const on=$('#coList .cr.on');if(on)on.scrollIntoView({block:'nearest'});
}
