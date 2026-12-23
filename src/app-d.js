/* ===================== APP – phần D: Learn (Courses + Learn from mistake) ===================== */
const VN_PC=['','Tốt','Mã','Tượng','Xe','Hậu','Vua'];
const SIDE_VN=['Trắng','Đen'];
let LN=null,lboard=null; // LN = trạng thái bài đang học
let lnTok=0,lnTimers=[],lnBlink=null;
const lnClear=()=>{if(typeof ghostStop==='function')ghostStop();lnTimers.forEach(clearTimeout);lnTimers=[];if(lnBlink){clearInterval(lnBlink);lnBlink=null;}if(lboard)lboard.removeSysArrows();};
const lnLater=(fn,ms)=>{const t=setTimeout(fn,ms);lnTimers.push(t);return t;};
function LD(){if(!profile)return {done:{},mist:[]};if(!profile.learn)profile.learn={done:{},mist:[]};if(!profile.learn.done)profile.learn.done={};if(!profile.learn.mist)profile.learn.mist=[];return profile.learn;}
/* ---------- Lưu thế cờ gọn: [mã quân, x, y, ...] ---------- */
function packPos(pos){const a=[];for(let s=0;s<128;s++){if(s&0x88){s+=7;continue;}const v=pos.b[s];if(v)a.push(v,s&7,s>>4);}return a;}
function fenFromPacked(s){
  const g=[];for(let i=0;i<8;i++)g.push(new Array(8).fill(0));
  for(let i=0;i<s.p.length;i+=3)g[s.p[i+2]][s.p[i+1]]=s.p[i];
  let f='';for(let r=7;r>=0;r--){let e=0;for(let x=0;x<8;x++){const v=g[r][x];if(!v){e++;continue;}if(e){f+=e;e=0;}const ch='pnbrqk'[(v&7)-1];f+=(v&8)?ch:ch.toUpperCase();}if(e)f+=e;if(r)f+='/';}
  const c=(s.c&1?'K':'')+(s.c&2?'Q':'')+(s.c&4?'k':'')+(s.c&8?'q':'');
  return f+' '+(s.t?'b':'w')+' '+(c||'-')+' '+(s.e>=0?Chess.sqName(s.e):'-')+' 0 1';
}
/* g = ván; ply = nước của người chơi gây lỗi; rep = nước đối thủ trả lời (có thể null) */
const LN_FINE=20;
const LN_MIN_LOSS=22,LN_PER_GAME=3;   // chỉ lưu lỗi nặng (mất ≥22% xác suất thắng), tối đa 3 thế/ván
function lnCapture(g,ply,kind,rep){
  try{
    if(!profile||!ply||ply.color!==g.me||g.cfg.mode==='2p')return;
    const pos=Pos.fromFEN(ply.fenBefore);
    if(pos.inCheck()||pos.legal().length<=1)return;      // bị ép, không có gì để học
    const key=pos.key();const D=LD();
    let s=D.mist.find(x=>x.key===key&&x.mv===ply.uci);
    const th=kind==='check'?('chiếu bằng '+(rep?VN_PC[PN.indexOf(rep.piece)+1].toLowerCase():'')):(rep&&rep.captured?'mất quân':'sai lầm');
    if(s&&s.flag)return;
    const lossV=Math.round((ply.loss||0)*10)/10;
    if(!s){ // giữ tối đa LN_PER_GAME thế nặng nhất mỗi ván
      const mine=D.mist.filter(x=>x.gid===g.id&&x.sess===g.started);
      if(mine.length>=LN_PER_GAME){const lo=mine.reduce((a,b)=>(a.loss||0)<=(b.loss||0)?a:b);if((lo.loss||0)>=lossV)return;D.mist.splice(D.mist.indexOf(lo),1);}
    }
    if(s){s.loss=Math.max(s.loss||0,lossV);s.n++;s.solved=false;s.ok=0;s.d=Date.now();s.op=oppElo(g.cfg);if(kind==='check')s.k='check';if(rep)s.rp=rep.uci;s.th=th;}
    else{
      s={key,k:kind,p:packPos(pos),t:pos.turn,c:pos.cast,e:pos.ep,mv:ply.uci,rp:rep?rep.uci:'',op:oppElo(g.cfg),d:Date.now(),n:1,ok:0,solved:false,th,loss:lossV,gid:g.id,sess:g.started};
      D.mist.unshift(s);
      if(D.mist.length>80){const i=D.mist.map((x,j)=>[x,j]).reverse().find(([x])=>x.solved);D.mist.splice(i?i[1]:D.mist.length-1,1);}
    }
    saveProfile();
  }catch(e){console.warn('lnCapture',e);}
}
/* ---------- Hub ---------- */
function showLearn(tab){
  $('#setup').hidden=true;$('#game').hidden=true;closeReview&&closeReview();$('#learn').hidden=false;
  if(!lboard)initLnBoard();
  lnHub(tab||LN_TAB);
}
let LN_TAB='courses';
function lnLeave(){lnClear();lnTok++;LN=null;$('#learn').hidden=true;showSetup();}
function lnHub(tab){
  lnClear();lnTok++;LN=null;LN_TAB=tab;
  $('#lnPlay').hidden=true;$('#lnHub').hidden=false;$('#lnTitle').innerHTML='📖 Learn';
  const D=LD(),cnt=D.mist.filter(x=>!x.solved).length;
  const tabs='<div class="seg ln-tabs"><button data-t="courses" class="'+(tab==='courses'?'on':'')+'">Learn courses</button><button data-t="mist" class="'+(tab==='mist'?'on':'')+'">Learn from mistake'+(cnt?' <span class="ln-badge">'+cnt+'</span>':'')+'</button><button data-t="sit" class="'+(tab==='sit'?'on':'')+'">Xử lí tình huống</button></div>';
  $('#lnHub').innerHTML=tabs+'<div id="lnBody"></div>';
  $$('#lnHub .ln-tabs button').forEach(b=>b.onclick=()=>lnHub(b.dataset.t));
  tab==='courses'?lnCourses():tab==='sit'?sitHub():lnMistList();
}
function lnRecommended(){
  const D=LD(),elo=profile?profile.elo:800,out={};
  Lessons.CATS.forEach(c=>{
    const arr=Lessons.LIST.filter(l=>l.cat===c.id).sort((a,b)=>a.lv-b.lv);
    const nx=arr.find(l=>!D.done[l.id]&&l.lv<=elo+300);if(nx)out[nx.id]=1;
  });return out;
}
function lnCourses(){
  const D=LD(),rec=lnRecommended(),elo=profile?Math.round(profile.elo):null;
  const total=Lessons.LIST.length,done=Lessons.LIST.filter(l=>D.done[l.id]).length;
  const recNames=Object.keys(rec).map(id=>Lessons.byId[id].name);
  let h='<div class="card ln-sum"><b>'+done+'/'+total+'</b> bài đã hoàn thành'+(elo?' · Elo của bạn <b>'+elo+'</b>':'')+
        (recNames.length?'<div class="tt">\u2b50 Gợi ý hợp trình độ: '+recNames.slice(0,3).map(esc).join(' · ')+'</div>':'')+'</div>';
  Lessons.CATS.forEach(c=>{
    const arr=Lessons.LIST.filter(l=>l.cat===c.id).sort((a,b)=>a.lv-b.lv);
    h+='<div class="ln-cat"><div class="ln-cth" style="border-color:'+c.color+'"><b>'+esc(c.name)+'</b><span>'+esc(c.sub)+'</span></div><div class="ln-grid">';
    arr.forEach((l,i)=>{
      const d=D.done[l.id];
      h+='<button class="ln-cell'+(d?' done':'')+(rec[l.id]?' rec':'')+'" data-id="'+l.id+'" style="--cc:'+c.color+'"><span class="no">'+(i+1)+'</span>'+
         '<span class="nm">'+esc(l.name)+'</span><span class="st">'+(d?'✔ Xong'+(d.n>1?' ×'+d.n:''):(rec[l.id]?'\u2b50 Gợi ý':({move:'1 nước',line:'Khai cuộc',mate:'Chơi với máy'})[l.type]))+'</span></button>';
    });
    h+='</div></div>';
  });
  $('#lnBody').innerHTML=iconize(h);
  $$('#lnBody .ln-cell').forEach(b=>b.onclick=()=>lnOpenLesson(Lessons.byId[b.dataset.id]));
}
function iconize(h){return h.split('\u2b50').join('<svg class="ic"><use href="#i-flame"/></svg>');}
function lnMistList(){
  const D=LD(),L=D.mist.slice().sort((a,b)=>(a.solved-b.solved)||(b.d-a.d));
  if(!L.length){$('#lnBody').innerHTML='<div class="card ln-sum"><b>Chưa có thế cờ nào.</b><div class="tt">Khi bạn bị chiếu hoặc đi một nước sai lầm trong ván đấu, thế cờ lúc đó sẽ được lưu lại ở đây (chỉ vài chục số) để Stockfish dạy bạn cách xử lý.</div></div>';return;}
  const open=L.filter(x=>!x.solved);
  const th={};D.mist.forEach(x=>{th[x.th]=(th[x.th]||0)+x.n;});
  const top=Object.entries(th).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([k,v])=>esc(k)+' ('+v+')').join(' · ');
  let h='<div class="card ln-sum"><b>'+open.length+'</b> thế cờ cần ôn · '+(L.length-open.length)+' đã thuộc<div class="tt">Hay gặp: '+top+'</div>'+
        (open.length?'<button class="big-green" id="mAll" style="margin-top:10px">Học '+open.length+' thế cờ chưa thuộc</button><button class="gbtn" id="mClean" style="margin-top:8px;width:100%">🧹 Lọc bỏ các lỗi nhẹ</button><div class="tt" id="mCleanSt"></div>':'')+'</div><div class="ln-ml">';
  L.forEach((s,i)=>{
    h+='<button class="ln-mi'+(s.solved?' done':'')+'" data-k="'+s.key+'|'+s.mv+'"><span class="mt">'+(s.k==='check'?'Bị chiếu':'Sai lầm')+' · '+esc(s.th)+'</span>'+
       '<span class="ms">Bạn cầm '+SIDE_VN[s.t]+' · đã đi <b>'+esc(s.mv)+'</b>'+(s.op?' · đối thủ ~'+s.op:'')+' · '+s.n+' lần</span>'+
       '<span class="st">'+(s.flag?'🚩 Bạn báo: '+esc(FLAG_LBL[s.flag.r]||'khác'):s.solved?'✔ Đã thuộc':'Chưa thuộc')+'</span></button>';
  });
  h+='</div>';$('#lnBody').innerHTML=iconize(h);
  const all=$('#mAll');if(all)all.onclick=()=>lnMistStart(open,0);
  const cl=$('#mClean');if(cl)cl.onclick=()=>lnCleanMinor(open);
  $$('#lnBody .ln-mi').forEach(b=>b.onclick=()=>{
    const s=D.mist.find(x=>x.key+'|'+x.mv===b.dataset.k);const q=[s].concat(open.filter(x=>x!==s));lnMistStart(q,0);});
}
/* Lọc các thế cũ mà thực ra chỉ là lỗi nhẹ: phân tích nhanh từng thế, xoá thế mất < LN_FINE % xác suất thắng */
let lnCleaning=false;
async function lnCleanMinor(open){
  if(lnCleaning)return;lnCleaning=true;const st=$('#mCleanSt'),btn=$('#mClean');if(btn)btn.disabled=true;
  const D=LD();let removed=0,i=0;
  try{
    for(const s of open.slice()){
      i++;if(st)st.textContent='Đang phân tích '+i+'/'+open.length+'… (đã bỏ '+removed+')';
      if(s.loss==null){
        const pos=Pos.fromFEN(fenFromPacked(s)),pm=pos.fromUci(s.mv),lg=pos.legal();if(!pm||!lg.length){D.mist.splice(D.mist.indexOf(s),1);removed++;continue;}
        const A=await ENG.an.analyze({fen:pos.toFEN(),depth:11,movetime:500,multipv:1,skill:20});const b=(A.lines||[])[0];if(!b)continue;
        pos.make(pm);let pw;
        if(!pos.legal().length)pw=pos.inCheck()?100:50;
        else{const B=await ENG.an.analyze({fen:pos.toFEN(),depth:11,movetime:500,multipv:1,skill:20});const l=(B.lines||[])[0];pw=l?100-wp(l.cp):50;}
        s.loss=Math.round(Math.max(0,wp(b.cp)-pw)*10)/10;
      }
      if(s.loss<LN_FINE){D.mist.splice(D.mist.indexOf(s),1);removed++;}
    }
  }catch(e){console.warn('clean',e);}
  saveProfile();lnCleaning=false;
  if(LN_TAB==='mist'&&!$('#lnHub').hidden)lnHub('mist');
  toast('Đã bỏ '+removed+' thế là lỗi nhẹ.');
}
/* ---------- Bàn cờ + khung huấn luyện ---------- */
function initLnBoard(){
  lboard=new BoardView($('#lboard'),{
    canSelect:sq=>{if(!LN||LN.busy||LN.done)return false;const v=LN.pos.b[sq];return !!v&&((v&8)>>3)===LN.me&&LN.pos.turn===LN.me;},
    targets:sq=>{const out=[],seen={};if(!LN)return out;for(const m of LN.pos.legal())if(m.f===sq&&!seen[m.t]){seen[m.t]=1;out.push({to:m.t,cap:!!m.c,promo:!!m.pr});}return out;},
    onMove:(f,t,pr)=>{if(!LN||LN.busy||LN.done)return;const m=LN.pos.legal().find(x=>x.f===f&&x.t===t&&(x.pr||0)===(pr||0));if(m)lnUserMove(m);else Sound.play('illegal');},
    disabled:()=>!LN||LN.busy||LN.done||LN.pos.turn!==LN.me,
    moverColor:()=>LN?LN.me:0
  });
  ghostWatch();
  $('#lnBack').onclick=()=>{if(LN){lnHub(LN.fromTab||LN_TAB);}else lnLeave();};
}
function coach(html,cls){if(LN&&!LN.flagging)LN.lastCoach=[html,cls];const el=$('#lnCoach');el.className='card coach '+(cls||'');el.innerHTML=iconize(html);}
function lnTries(){const n=LN.wrong;return '<span class="tries" title="Số lần sai">'+[0,1].map(i=>'<i class="'+(i<n?'x':'')+'"></i>').join('')+'</span>';}
function lnCtl(btns){
  if(LN&&!LN.flagging)LN.lastCtl=btns;
  $('#lnCtl').classList.remove('opts');
  $('#lnCtl').innerHTML=btns.map(b=>'<button class="'+(b.cls||'gbtn')+'" id="'+b.id+'">'+b.t+'</button>').join('');
  btns.forEach(b=>{$('#'+b.id).onclick=b.f;});
}
function lnSetBoard(pos,flip){lboard.setFlip(!!flip);lboard.set(pos,{});lboard.clearArrows();}
function lnApply(m,dim){
  const pos=LN.pos;const san=pos.san(m);const cap=!!m.c;pos.make(m);
  const chk=pos.inCheck(),end=chk&&!pos.legal().length;
  lboard.animate(m,pos,{last:[m.f,m.t],check:chk?pos.ks[pos.turn]:null});
  if(cap)lboard.burst(m.t,'cap');if(m.pr)lboard.burst(m.t,'promo');
  Sound.play(end?'mate':chk?'check':m.pr?'promote':(m.fl&6)?'castle':cap?'capture':'move');
  if(end)lboard.burst(pos.ks[pos.turn],'mate');
  return san;
}
function lnShowArrow(uci,pos){
  const f=Chess.sqIdx(uci.slice(0,2)),t=Chess.sqIdx(uci.slice(2,4));const pc=pos.b[f];const type=pc&&(pc&7)===2?'N':null;
  let on=true;lboard.addArrow(f,t,'#ffb020',type);
  if(lnBlink)clearInterval(lnBlink);
  lnBlink=setInterval(()=>{on=!on;if(on)lboard.addArrow(f,t,'#ffb020',type);else lboard.removeSysArrows();},750);
}
/* undo nước sai sau 1 giây */
function lnWrong(m,msg,onAfter){
  const pos=LN.pos,tok=lnTok;LN.busy=true;
  const san=lnApply(m);LN.wrong++;
  Sound.play('illegal');
  coach('<div class="ch"><b>'+esc(LN.title)+'</b>'+lnTries()+'</div><div class="bad">❌ <b>'+esc(san)+'</b> — '+msg+'</div>','bad');
  lnLater(()=>{
    if(tok!==lnTok||!LN)return;
    pos.unmake(m);lboard.set(pos,{last:LN.lastHL||null});
    LN.busy=false;
    if(onAfter)onAfter();
  },1000);
}
/* ---------- Bài học (courses) ---------- */
function lnOpenLesson(l,fromTab,mode){
  lnClear();const tok=++lnTok;
  const pos=Pos.fromFEN(l.fen||Chess.START);
  const me=l.type==='line'?(l.side==='b'?1:0):pos.turn;
  LN={kind:'lesson',l,pos,me,wrong:0,busy:false,done:false,title:l.name,learn:l.type==='line'&&mode!=='try',step:0,movesUsed:0,fromTab:fromTab||'courses',lastHL:null,mv:l.type==='line'?l.moves.map(x=>x):null};
  $('#lnHub').hidden=true;$('#lnPlay').hidden=false;$('#lnTitle').textContent=l.name;
  lnSetBoard(pos,me===1);
  coach('<div class="ch"><b>'+esc(l.name)+'</b>'+(LN.learn?'':lnTries())+'</div><div class="goal">🎯 '+esc(l.goal)+'</div><div class="tt">'+esc(l.intro||'')+'</div>'+(LN.learn?'<div class="tt">📖 <b>Chế độ học:</b> mình chỉ từng nước bằng mũi tên và giải thích, bạn đi theo. Xong rồi bạn tự thử lại không có mũi tên.</div>':l.type==='line'?'<div class="tt">✍ <b>Tự thử:</b> không có mũi tên, sai 2 lần mới có gợi ý.</div>':''));
  lnCtl(lnLessonCtl(l));
  if(l.type==='line'&&pos.turn!==me)lnLater(()=>lnLineBot(tok),700);
  else if(LN.learn)lnLater(()=>{if(tok===lnTok)lnTeach();},450);
}
function lnLessonCtl(l){
  const re=()=>lnOpenLesson(l,LN.fromTab,LN.learn?'learn':'try');
  const b=[];
  if(l.type==='line')b.push(LN.learn?{id:'lcTry',t:'✍ Tự thử luôn',f:()=>lnOpenLesson(l,LN.fromTab,'try')}:{id:'lcLearn',t:'📖 Xem hướng dẫn',f:()=>lnOpenLesson(l,LN.fromTab,'learn')});
  b.push({id:'lcRe',t:'↻ Làm lại',f:re},{id:'lcSk',t:'Danh sách bài',f:()=>lnHub('courses')});
  return b;
}
/* chế độ học: chỉ nước tiếp theo bằng mũi tên + giải thích TRƯỚC khi đi */
function lnTeach(){
  if(!LN||!LN.learn||LN.done||LN.kind!=='lesson')return;
  const l=LN.l,i=LN.step,pos=LN.pos;if(i>=l.moves.length||pos.turn!==LN.me)return;
  const m=pos.fromSan(l.moves[i]);if(!m)return;
  const why=(l.c&&l.c[i])||say('hint_'+lnHintKind(pos,pos.uci(m)));
  lboard.clearSel&&lboard.clearSel();lnClear();lnShowArrow(pos.uci(m),pos);
  const nth=Math.floor(i/2)+1,tot=Math.ceil(l.moves.length/2);
  coach('<div class="ch"><b>'+esc(l.name)+'</b><span class="cnt">Nước '+nth+'/'+tot+'</span></div><div class="goal">📖 Nước của bạn: <b>'+esc(l.moves[i])+'</b> <small>('+esc(mvTxt(m))+')</small></div><div class="tt">💬 '+esc(why)+'</div><div class="tt">👉 Đi theo mũi tên nhấp nháy.</div>');
}
function lnLineBot(tok){
  if(tok!==lnTok||!LN||LN.done)return;
  const L=LN.l,i=LN.step;if(i>=L.moves.length){lnComplete();return;}
  const m=LN.pos.fromSan(L.moves[i]);if(!m)return;
  LN.busy=true;lnApply(m);LN.lastHL=[m.f,m.t];LN.step++;
  if(L.c&&L.c[i])lnNote(L.c[i],false);
  lnLater(()=>{if(tok!==lnTok||!LN)return;LN.busy=false;if(LN.step>=L.moves.length)lnComplete();else if(LN.learn)lnTeach();},350);
}
function lnNote(txt,mine){
  const el=$('#lnCoach .note');const h='<div class="note '+(mine?'me':'')+'">'+(mine?'Bạn':'Đối thủ')+': '+esc(txt)+'</div>';
  if(el)el.insertAdjacentHTML('beforebegin',h);else $('#lnCoach').insertAdjacentHTML('beforeend',h);
}
function lnPredOK(m,pos,l){
  if(l.ans)return l.ans.includes(pos.uci(m));
  if(l.pred==='castle')return !!(m.fl&6);
  pos.make(m);let ok=false;
  if(l.pred==='check')ok=pos.inCheck();
  else if(l.pred==='mate')ok=pos.inCheck()&&!pos.legal().length;
  pos.unmake(m);return ok;
}
function lnHintMove(l,pos){
  if(l.type==='line')return l.moves[LN.step];
  for(const m of pos.legal())if(lnPredOK(m,pos,l))return pos.san(m,false)&&pos.uci(m);
  return null;
}
function lnUserMove(m){
  if(LN.kind==='mist')return lnMistMove(m);
  if(LN.kind==='sit')return sitMove(m);
  const l=LN.l,tok=lnTok,pos=LN.pos;
  if(l.type==='line'){
    const exp=pos.fromSan(l.moves[LN.step]);
    if(exp&&exp.f===m.f&&exp.t===m.t&&(exp.pr||0)===(m.pr||0)){
      const i=LN.step;lnApply(m);LN.lastHL=[m.f,m.t];LN.step++;LN.wrong=0;lnClear();
      coach('<div class="ch"><b>'+esc(l.name)+'</b>'+lnTries()+'</div><div class="goal">🎯 '+esc(l.goal)+'</div>');
      if(l.c&&l.c[i])lnNote(l.c[i],true);
      if(LN.step>=l.moves.length){lnComplete();return;}
      LN.busy=true;lnLater(()=>{LN.busy=false;lnLineBot(tok);},450);
    }else{
      const hint=LN.wrong>=1;
      lnWrong(m,say(hint?'lineWrong2':'lineWrong1'),()=>{
        if(LN.learn){lnTeach();return;}
        if(LN.wrong>=2){lnShowArrow(l.moves[LN.step]&&pos.uci(pos.fromSan(l.moves[LN.step])),pos);coach('<div class="ch"><b>'+esc(l.name)+'</b>'+lnTries()+'</div><div class="tt">'+say('arrow')+'</div>');}
        else coach('<div class="ch"><b>'+esc(l.name)+'</b>'+lnTries()+'</div><div class="tt">'+say('retry1')+'</div>');
      });
    }
    return;
  }
  if(l.type==='move'){
    if(lnPredOK(m,pos,l)){
      lnApply(m);LN.busy=true;lnClear();lnComplete(l.win);
    }else{
      let msg=l.wrong||say('wrongGeneric');
      pos.make(m);if(!pos.inCheck()&&!pos.legal().length)msg=say('stalemate');
      pos.unmake(m);
      lnWrong(m,msg,()=>{
        if(LN.wrong>=2){const u=lnHintMove(l,pos);if(u){lnShowArrow(u,pos);}coach('<div class="ch"><b>'+esc(l.name)+'</b>'+lnTries()+'</div><div class="tt">'+say('arrow')+'</div>');}
        else coach('<div class="ch"><b>'+esc(l.name)+'</b>'+lnTries()+'</div><div class="goal">🎯 '+esc(l.goal)+'</div><div class="tt">'+say('retry1')+'</div>');
      });
    }
    return;
  }
  if(l.type==='mate')lnMateMove(m);
}
async function lnMateMove(m){
  const l=LN.l,tok=lnTok,pos=LN.pos;
  LN.busy=true;lnClear();lnApply(m);LN.movesUsed++;
  if(pos.inCheck()&&!pos.legal().length){lnComplete(l.win);return;}
  if(!pos.legal().length){lnMateFail('Hòa pat! Đối thủ hết nước đi mà không bị chiếu.');return;}
  if(LN.movesUsed>=l.max){lnMateFail('Hết '+l.max+' nước mà chưa chiếu hết.');return;}
  coach('<div class="ch"><b>'+esc(l.name)+'</b><span class="cnt">Nước '+LN.movesUsed+'/'+l.max+'</span></div><div class="tt">Máy đang chống cự…</div>');
  const r=await ENG.bot.analyze({fen:pos.toFEN(),depth:10,movetime:300,multipv:1,skill:20});
  if(tok!==lnTok||!LN)return;
  const rm=r.best&&pos.fromUci(r.best)||pos.legal()[0];
  await new Promise(res=>lnLater(res,250));if(tok!==lnTok||!LN)return;
  lnApply(rm);LN.lastHL=[rm.f,rm.t];
  coach('<div class="ch"><b>'+esc(l.name)+'</b><span class="cnt">Nước '+(LN.movesUsed+1)+'/'+l.max+'</span></div><div class="goal">🎯 '+esc(l.goal)+'</div><div class="tt">'+esc(l.intro||'')+'</div>');
  LN.busy=false;
  lnCtl([{id:'lcHt',t:'💡 Gợi ý',f:lnMateHint},{id:'lcRe',t:'↻ Làm lại',f:()=>lnOpenLesson(l,LN.fromTab)},{id:'lcSk',t:'Danh sách bài',f:()=>lnHub('courses')}]);
}
async function lnMateHint(){
  if(!LN||LN.busy)return;const tok=lnTok,pos=LN.pos;LN.busy=true;
  const r=await ENG.an.analyze({fen:pos.toFEN(),depth:14,movetime:800,multipv:1,skill:20});
  if(tok!==lnTok||!LN)return;LN.busy=false;
  if(r.best)lnShowArrow(r.best,pos);
}
function lnMateFail(msg){
  const tok=lnTok,l=LN.l;
  Sound.play('blunder');coach('<div class="ch"><b>'+esc(l.name)+'</b></div><div class="bad">❌ '+esc(msg)+' Thử lại sau 2 giây…</div>','bad');
  lnLater(()=>{if(tok===lnTok)lnOpenLesson(l,LN.fromTab);},2200);
}
function lnComplete(text){
  lnClear();const l=LN.l;LN.done=true;LN.busy=false;
  if(LN.learn&&l.type==='line'){
    Sound.play('great');lboard.burst(LN.pos.ks[LN.me],'brill');
    coach('<div class="ch"><b>'+esc(l.name)+'</b></div><div class="good">📖 Xong phần học!</div><div class="tt">Giờ bấm <b>Tự thử</b>: bạn đi lại từ đầu <b>không có mũi tên</b>. Làm đúng hết mới tính là hoàn thành bài.</div>','good');
    lnCtl([{id:'lcTry',t:'✍ Tự thử ngay',cls:'gbtn green',f:()=>lnOpenLesson(l,LN.fromTab,'try')},{id:'lcLearn',t:'📖 Xem lại',f:()=>lnOpenLesson(l,LN.fromTab,'learn')},{id:'lcSk',t:'Danh sách bài',f:()=>lnHub('courses')}]);
    return;
  }
  const D=LD();const d=D.done[l.id]||{n:0};d.n++;d.t=Date.now();D.done[l.id]=d;saveProfile();
  Sound.play('great');lboard.burst(LN.pos.ks[LN.me],'brill');
  const list=Lessons.LIST.filter(x=>x.cat===l.cat).sort((a,b)=>a.lv-b.lv);const nx=list[list.findIndex(x=>x.id===l.id)+1];
  coach('<div class="ch"><b>'+esc(l.name)+'</b></div><div class="good">🎉 <b>Hoàn thành!</b> '+esc(text||l.win||'')+'</div>','good');
  lnCtl([{id:'lcRe',t:'↻ Làm lại',f:()=>lnOpenLesson(l,LN.fromTab,l.type==='line'?'try':undefined)},nx?{id:'lcNx',t:'Bài tiếp ▶',cls:'gbtn green',f:()=>lnOpenLesson(nx,LN.fromTab)}:null,{id:'lcSk',t:'Danh sách bài',f:()=>lnHub('courses')}].filter(Boolean));
}
/* ---------- Learn from mistake ---------- */
const lnCache=new Map();
const fmtCp=r=>r.mate!=null?(r.mate>0?'chiếu hết sau '+r.mate+' nước':'bị chiếu hết sau '+(-r.mate)+' nước'):((r.cp>=0?'+':'')+(r.cp/100).toFixed(1));
function pvSan(pos,pv,n){const p=pos.clone();const out=[];for(const u of pv.slice(0,n)){const m=p.fromUci(u);if(!m)break;out.push(p.san(m));p.make(m);}return out;}
function hangingOf(pos,color){ // quân của `color` bị tấn công mà không được bảo vệ
  const out=[];for(let s=0;s<128;s++){if(s&0x88){s+=7;continue;}const v=pos.b[s];if(!v||((v&8)>>3)!==color||(v&7)===6)continue;
    if(pos.attacked(s,1-color)&&!pos.attacked(s,color))out.push(VN_PC[v&7]+' '+Chess.sqName(s));}
  return out;
}
/* ---------- Hình mờ phát lại nước lần trước (chỉ hình mờ chạy, quân thật không động) ---------- */
let ghostGen=0,ghostTimers=[],ghostOn=false,ghostW=null;
function ghostLayer(){let l=lboard.el.querySelector('.bv-ghost');if(!l){l=document.createElement('div');l.className='bv-ghost';lboard.el.insertBefore(l,lboard.fxL);}return l;}
const ghostXf=sq=>{const d=lboard.disp(sq);return 'translate('+d.c*100+'%,'+d.r*100+'%)';};
function ghostMk(v,sq,cls){const e=document.createElement('div');e.className='gp '+cls;e.innerHTML=Pieces.svg(pieceCode(v));e.style.transform=ghostXf(sq);ghostLayer().appendChild(e);return e;}
function ghostStop(){ghostOn=false;ghostGen++;ghostTimers.forEach(clearTimeout);ghostTimers=[];if(lboard){const l=lboard.el.querySelector('.bv-ghost');if(l)l.innerHTML='';}}
function ghostStart(){
  ghostStop();
  if(!LN||LN.kind!=='mist'||!LN.R||LN.done||LN.busy||lboard.sel!==null)return;
  const pos=LN.pos,pm=pos.fromUci(LN.s.mv);if(!pm)return;
  const p2=pos.clone();p2.make(pm);const rm=LN.R.replyUci?p2.fromUci(LN.R.replyUci):null;
  const g=++ghostGen;ghostOn=true;
  const T=(fn,ms)=>ghostTimers.push(setTimeout(()=>{if(g===ghostGen)fn();},ms));
  const cycle=()=>{
    const L=ghostLayer();L.innerHTML='';
    const mine=ghostMk(pm.p,pm.f,'me');
    T(()=>{mine.style.transform=ghostXf(pm.t);},500);
    T(()=>{if(pm.c)lboard.burst(pm.t,'cap');},1300);
    if(rm){
      T(()=>{const o=ghostMk(rm.p,rm.f,'opp');ghostTimers.push(setTimeout(()=>{if(g===ghostGen)o.style.transform=ghostXf(rm.t);},600));},1900);
      T(()=>{
        if(rm.c){lboard.burst(rm.t,'cap');if(rm.t===pm.t)mine.style.opacity='0';}
        const p3=p2.clone();p3.make(rm);if(p3.inCheck())lboard.burst(p3.ks[p3.turn],'mate');
      },3100);
    }
    T(()=>{L.style.opacity='0';},rm?4300:2400);
    T(()=>{L.innerHTML='';L.style.opacity='1';},rm?4800:2900);
    T(cycle,rm?5600:3700);
  };
  cycle();
}
function ghostWatch(){
  if(ghostW)return;
  ghostW=setInterval(()=>{
    const want=!!(LN&&LN.kind==='mist'&&LN.R&&!LN.done&&!LN.busy&&lboard&&lboard.sel===null&&!$('#lnPlay').hidden);
    if(want&&!ghostOn)ghostStart();else if(!want&&ghostOn)ghostStop();
  },150);
}
/* gợi ý bằng lời kiểu "thử tấn công?" dựa vào bản chất nước tốt nhất */
function lnHintKind(pos,uci){
  const m=pos.fromUci(uci);if(!m)return 'generic';const me=pos.turn;const p2=pos.clone();p2.make(m);
  if(p2.inCheck())return 'attack';
  if(m.c)return 'capture';
  if((m.fl&6)||(m.p&7)===6)return 'king';
  if(pos.attacked(m.f,1-me))return 'save';
  const t=m.p&7;
  if((t===2||t===3)&&(m.f>>4)===(me===0?0:7))return 'develop';
  if(t===1&&((m.t&7)===3||(m.t&7)===4))return 'center';
  return 'generic';
}
const mvTxt=(m)=>VN_PC[m.p&7]+' '+Chess.sqName(m.f)+' → '+Chess.sqName(m.t)+(m.c?' (ăn '+VN_PC[m.c&7].toLowerCase()+')':'');
function lnMistStart(queue,idx){
  lnClear();const tok=++lnTok;const s=queue[idx];
  if(!s){return lnMistEnd(queue);}
  $('#lnHub').hidden=true;$('#lnPlay').hidden=false;$('#lnTitle').textContent='Learn from mistake';
  const pos=Pos.fromFEN(fenFromPacked(s)),me=s.t;
  LN={kind:'mist',s,queue,idx,pos,me,wrong:0,busy:true,done:false,title:'Thế cờ '+(idx+1)+'/'+queue.length,fromTab:'mist',lastHL:null,usedArrow:false};
  lnSetBoard(pos,me===1);
  coach('<div class="ch"><b>'+esc(LN.title)+'</b></div><div class="tt">🧠 Stockfish đang phân tích thế cờ này để dạy bạn…</div>');
  lnCtl([{id:'lcSk',t:'Danh sách',f:()=>lnHub('mist')}]);
  lnPrepare(s,pos).then(R=>{
    if(tok!==lnTok||!LN)return;
    LN.R=R;
    if(!R){coach('<div class="ch"><b>'+esc(LN.title)+'</b></div><div class="bad">Không phân tích được (engine chưa sẵn sàng). Thử lại sau.</div>');lnCtl([{id:'lcSk',t:'Danh sách',f:()=>lnHub('mist')}]);return;}
    if(R.fine){s.solved=true;s.ok=1;saveProfile();coach('<div class="ch"><b>'+esc(LN.title)+'</b></div><div class="good">Ở thế này nước bạn đã đi (<b>'+esc(R.playedTxt)+'</b>) thực ra vẫn ổn theo Stockfish – không phải sai lầm. Không cần học bài này.</div>','good');lnCtl([{id:'lcNx',t:'Bài tiếp ▶',cls:'gbtn green',f:()=>lnMistStart(queue,idx+1)},{id:'lcList',t:'Danh sách',f:()=>lnHub('mist')}]);return;}
    LN.busy=false;lnMistIntro();
    lnCtl([{id:'lcHint',t:'💡 Gợi ý',f:lnMistHint},{id:'lcFlag',t:'🚩 Nhận xét sai',f:lnFlag},{id:'lcSk',t:'⏭ Bỏ qua',f:()=>lnMistStart(queue,idx+1)},{id:'lcList',t:'Danh sách',f:()=>lnHub('mist')}]);
  });
}
async function lnPrepare(s,pos){
  if(lnCache.has(s.key+s.mv))return lnCache.get(s.key+s.mv);
  const fen=pos.toFEN(),legal=pos.legal();
  const A=await ENG.an.analyze({fen,depth:16,movetime:2200,multipv:Math.min(4,legal.length),skill:20});
  const lines=(A.lines||[]).filter(l=>l.move);if(!lines.length)return null;
  const best=lines[0],bestW=wp(best.cp);
  const pm=pos.fromUci(s.mv);if(!pm)return null;
  const playedSan=pos.san(pm);
  const p2=pos.clone();p2.make(pm);
  let playedW,replyUci=s.rp||'',replyPv=[],cpAfter=null;
  const lg2=p2.legal();
  if(!lg2.length){playedW=p2.inCheck()?100:50;}
  else{
    const B=await ENG.an.analyze({fen:p2.toFEN(),depth:14,movetime:1000,multipv:1,skill:20});
    const bl=(B.lines||[])[0];
    if(bl){playedW=100-wp(bl.cp);cpAfter=bl;replyPv=bl.pv||[];if(!replyUci)replyUci=bl.move;}else playedW=50;
  }
  const loss=bestW-playedW;
  const accepted=lines.filter(l=>bestW-wp(l.cp)<=5).map(l=>l.move);
  const R={fen,best,lines,bestW,playedW,loss,fine:loss<LN_FINE,accepted,playedSan,replyUci,replyPv,cpAfter,
    bestSan:pos.san(pos.fromUci(best.move)),bestPv:pvSan(pos,best.pv||[best.move],4)};
  // sự kiện sau nước sai
  const rm=replyUci?p2.fromUci(replyUci):null;
  R.playedTxt=mvTxt(pm);
  if(rm){R.replyTxt=mvTxt(rm);R.replySan=p2.san(rm);R.replyPiece=VN_PC[rm.p&7];R.replyCap=rm.c?VN_PC[rm.c&7]:null;R.replyFrom=Chess.sqName(rm.f);R.replyTo=Chess.sqName(rm.t);p2.make(rm);R.replyCheck=p2.inCheck();p2.unmake(rm);}
  R.hang=hangingOf(pos,me_of(pos));
  lnCache.set(s.key+s.mv,R);return R;
}
function me_of(pos){return pos.turn;}
function lnMistIntro(){
  const R=LN.R,s=LN.s,pos=LN.pos;
  const side=SIDE_VN[LN.me];
  let past='Lần trước ở đúng thế cờ này, bạn đã đi <b>'+esc(R.playedTxt)+'</b> <small>('+esc(R.playedSan)+')</small>';
  if(R.replySan)past+=' và đối thủ đáp <b>'+esc(R.replyTxt)+'</b> <small>('+esc(R.replySan)+')</small>'+(R.replyCheck?' – chiếu '+(R.replyCap?'và ăn '+R.replyCap.toLowerCase():'vua')+' của bạn':R.replyCap?' – ăn mất '+R.replyCap.toLowerCase()+' của bạn':'')+'.';
  else past+='.';
  past+='<div class="ghn">👻 Hình mờ trên bàn cờ đang phát lại: <span class="gme">quân bạn</span> rồi <span class="gopp">quân đối thủ</span>. Chạm vào 1 quân của bạn thì hình mờ tạm tắt.</div>';
  const ks=Chess.sqName(pos.ks[LN.me]);
  const hang=R.hang.length?say('hangYes',{list:R.hang.map(esc).join(', ')}):say('hangNo');
  const qs=DialogueData.think.map(t=>'<li>'+t.replace('{ks}',ks).replace('{hang}',hang)+'</li>').join('');
  coach('<div class="ch"><b>'+esc(LN.title)+'</b>'+lnTries()+'<span class="cnt">'+side+' đi</span></div>'+
        '<div class="tt">'+past+'</div><div class="think">Hãy nghĩ theo thứ tự:<ol>'+qs+'</ol></div><div class="goal">🎯 Tìm nước đi <b>tốt hơn</b> (mũi tên chỉ hiện sau 2 lần sai).</div>');
}
function lnMistHint(){
  if(!LN||LN.kind!=='mist'||LN.busy||LN.done)return;
  LN.usedArrow=true;lboard.clearSel();lnClear();lnShowArrow(LN.R.best.move,LN.pos);
  coach('<div class="ch"><b>'+esc(LN.title)+'</b>'+lnTries()+'</div><div class="tt">💡 Mũi tên nhấp nháy là nước Stockfish chọn. Đi thử và nghĩ <b>vì sao</b> nó tốt. <i>(Bài này sẽ chưa tính là đã thuộc.)</i></div>');
}
async function lnMistMove(m){
  const R=LN.R,pos=LN.pos,tok=lnTok,uci=pos.uci(m);
  LN.busy=true;
  let ok=R.accepted.includes(uci),wpu=null;
  if(!ok){
    pos.make(m);
    if(!pos.legal().length){wpu=pos.inCheck()?100:50;}
    else{const r=await ENG.an.analyze({fen:pos.toFEN(),depth:12,movetime:600,multipv:1,skill:20});if(tok!==lnTok||!LN)return;const l=(r.lines||[])[0];wpu=l?100-wp(l.cp):50;LN.lastReply=l;}
    pos.unmake(m);
    if(R.bestW-wpu<=6)ok=true;
  }
  if(tok!==lnTok||!LN)return;
  if(ok){
    const san=lnApply(m);LN.done=true;lnClear();
    const first=LN.wrong===0&&!LN.usedArrow;
    const s=LN.s;
    if(first){s.ok=(s.ok||0)+1;s.solved=true;}else{s.ok=0;s.solved=false;}
    saveProfile();
    Sound.play('great');
    const isBest=uci===R.best.move;
    coach('<div class="ch"><b>'+esc(LN.title)+'</b></div><div class="good">🎉 <b>'+say('congrats')+'</b> <b>'+esc(san)+'</b> '+(isBest?say('mistBest'):say('mistGood',{best:'<b>'+esc(R.bestSan)+'</b>'}))+'</div>'+
      '<div class="tt">'+lnWhy(R)+'</div><div class="tt"><b id="lnCd">…</b></div>','good');
    lnCtl([{id:'lcNx',t:'Bài tiếp ▶',cls:'gbtn green',f:()=>{lnClear();lnMistStart(LN.queue,LN.idx+1);}},{id:'lcFlag',t:'🚩 Nhận xét sai',f:lnFlag},{id:'lcStop',t:'⏸ Dừng lại',f:()=>{lnClear();const e=$('#lnCd');if(e)e.textContent='Đã dừng – đọc xong thì bấm "Bài tiếp".';$('#lcStop').remove();}},{id:'lcList',t:'Danh sách',f:()=>lnHub('mist')}]);
    lnNext(tok,Math.min(25000,Math.max(9000,(R.bestPv.join(' ').length+(R.playedTxt||'').length+200)*60)),true);
    return;
  }
  // sai
  const rep=LN.lastReply;let why='nước này vẫn để đối thủ có lợi.';
  if(rep&&rep.move){const p2=pos.clone();p2.make(m);const rm=p2.fromUci(rep.move);if(rm){const rs=p2.san(rm);p2.make(rm);why='đối thủ sẽ trả lời <b>'+esc(rs)+'</b>'+(p2.inCheck()?' (chiếu)':'')+(rm.c?', ăn '+VN_PC[rm.c&7].toLowerCase():'')+' ('+fmtCp(rep)+' cho họ).';}}
  LN.busy=false;
  lnWrong(m,why,()=>{
    if(LN.wrong>=2){LN.usedArrow=true;lnShowArrow(R.best.move,pos);coach('<div class="ch"><b>'+esc(LN.title)+'</b>'+lnTries()+'</div><div class="tt">'+say('mistArrow')+'</div>');}
    else coach('<div class="ch"><b>'+esc(LN.title)+'</b>'+lnTries()+'</div><div class="tt">'+say('mistWrong1')+'</div><div class="hintline">💡 '+say('hint_'+lnHintKind(pos,R.best.move))+'</div>');
  });
}
/* ---------- Báo nhận xét sai ---------- */
const FLAG_OPTS=[['trade','Đó là trade (đổi quân có lợi)'],['trap','Đó là bẫy (trap)'],['sac','Đó là hy sinh (sacrifice)'],['gambit','Đó là gambit'],['worth','Nước đáng giá, hợp lý'],['key','Nước quan trọng / bắt buộc'],['other','Lý do khác']];
const FLAG_LBL={};FLAG_OPTS.forEach(([k,v])=>FLAG_LBL[k]=v.replace(/^Đó là /,''));
function lnFlag(){
  if(!LN||LN.kind!=='mist'||!LN.R||LN.flagging)return;
  lnClear();lboard.clearSel&&lboard.clearSel();LN.busyPrev=LN.busy;LN.flagging=true;LN.busy=true;
  const R=LN.R;
  coach('<div class="ch"><b>🚩 Nhận xét sai?</b></div><div class="tt">Nước bạn đã đi: <b>'+esc(R.playedTxt)+'</b>'+(R.replySan?' → đối thủ đáp <b>'+esc(R.replyTxt)+'</b>':'')+'. Theo bạn đó là gì?</div>');
  lnCtl(FLAG_OPTS.map(([k,v])=>({id:'fl_'+k,t:v,cls:'gbtn',f:()=>lnFlagDo(k)})).concat([{id:'fl_x',t:'↩ Hủy',cls:'gbtn',f:lnFlagCancel}]));
  $('#lnCtl').classList.add('opts');
}
function lnFlagCancel(){
  if(!LN)return;LN.flagging=false;LN.busy=LN.busyPrev;
  if(LN.lastCoach)coach(LN.lastCoach[0],LN.lastCoach[1]);if(LN.lastCtl)lnCtl(LN.lastCtl);
}
async function lnFlagDo(code){
  if(!LN)return;const tok=lnTok,s=LN.s,R=LN.R,pos=LN.pos;
  s.flag={r:code,t:Date.now()};s.solved=true;s.ok=1;saveProfile();
  coach('<div class="ch"><b>🚩 Đã ghi nhận: '+esc(FLAG_LBL[code])+'</b></div><div class="tt">🔍 Stockfish đang kiểm tra lại sâu hơn…</div>');
  lnCtl([]);
  let txt;
  try{
    const p0=Pos.fromFEN(R.fen),pm=p0.fromUci(s.mv);
    const A=await ENG.an.analyze({fen:R.fen,depth:20,movetime:3000,multipv:1,skill:20});
    const bw=wp((A.lines[0]||{cp:0}).cp);
    p0.make(pm);let pw;
    if(!p0.legal().length)pw=p0.inCheck()?100:50;
    else{const B=await ENG.an.analyze({fen:p0.toFEN(),depth:20,movetime:3000,multipv:1,skill:20});pw=100-wp((B.lines[0]||{cp:0}).cp);}
    if(tok!==lnTok||!LN)return;
    const loss=Math.round(bw-pw);
    txt=loss<8?'Kiểm tra sâu hơn thì <b>bạn đúng</b>: nước <b>'+esc(R.playedSan)+'</b> chỉ kém nước tốt nhất ~'+Math.max(0,loss)+'% – gần như ngang nhau. Mình đã bỏ bài này.'
      :'Kiểm tra sâu hơn Stockfish vẫn thấy nước <b>'+esc(R.playedSan)+'</b> kém nước tốt nhất ~'+loss+'% cơ hội thắng <small>(so với đối thủ chơi hoàn hảo)</small>. Nhưng nếu đó là <b>'+esc(FLAG_LBL[code])+'</b> thì có thể rất đáng thử với người thật. Mình ghi nhận ý bạn và sẽ không nhắc lại thế này nữa.';
  }catch(e){txt='Mình đã ghi nhận và sẽ không nhắc lại thế này nữa.';}
  if(tok!==lnTok||!LN)return;
  LN.flagging=false;
  coach('<div class="ch"><b>🚩 Cảm ơn bạn!</b></div><div class="good">'+txt+'</div>','good');
  lnCtl([{id:'lcNx',t:'Bài tiếp ▶',cls:'gbtn green',f:()=>lnMistStart(LN.queue,LN.idx+1)},{id:'lcList',t:'Danh sách',f:()=>lnHub('mist')}]);
}
function lnWhy(R){
  let t='Nước của bạn lần trước (<b>'+esc(R.playedTxt)+'</b>) đánh giá thấp hơn nước tốt nhất khoảng <b>'+Math.round(R.loss)+'%</b> cơ hội thắng';
  if(R.replySan)t+=', vì đối thủ có <b>'+esc(R.replyTxt)+'</b>';
  t+='. ';
  if(R.bestPv.length>1)t+='Ý tưởng của Stockfish: <b>'+R.bestPv.join(' ')+'</b> (đánh giá '+fmtCp(R.best)+').';
  return t;
}
function lnNext(tok,ms,count){
  if(count){let n=Math.round(ms/1000);const el=$('#lnCd');
    const tick=()=>{if(tok!==lnTok)return;const e=$('#lnCd');if(e)e.textContent='Tự động qua bài tiếp sau '+n+' giây…';if(n--<=0){lnMistStart(LN.queue,LN.idx+1);return;}lnLater(tick,1000);};tick();return;}
  lnLater(()=>{if(tok===lnTok&&LN)lnMistStart(LN.queue,LN.idx+1);},ms);
}
function lnMistEnd(queue){
  lnClear();LN=null;lnTok++;
  const left=LD().mist.filter(x=>!x.solved).length;
  $('#lnPlay').hidden=false;$('#lnHub').hidden=true;
  coach('<div class="ch"><b>Xong!</b></div><div class="good">🏆 Bạn đã ôn xong '+queue.length+' thế cờ. '+(left?('Còn <b>'+left+'</b> thế chưa thuộc – làm lại để nhớ lâu hơn.'):'Tất cả đều đã thuộc! Nếu sau này bạn lại mắc lỗi tương tự, thế cờ sẽ được lưu lại và dạy lại.')+'</div>','good');
  lnCtl([{id:'lcList',t:'Về danh sách',cls:'gbtn green',f:()=>lnHub('mist')}]);
}
function learnBack(){ // dùng cho nút Back của Android
  if($('#learn').hidden)return false;
  if(!$('#lnPlay').hidden){lnHub(LN&&LN.fromTab||LN_TAB);return true;}
  lnLeave();return true;
}
function initLearn(){
  $('#btnLearn').onclick=async()=>{
    if(!profile)await askEstimatedElo(false);
    if(G&&!G.over){if(G.plies.length>=2&&!(await ask('Bỏ ván đang chơi để vào phần Learn? (Tính là thua nếu đã đi ≥ 2 nước)','Vào Learn','Tiếp tục')))return;resignQuiet();}
    showLearn();
  };
  $('#btnLearnSetup').onclick=()=>$('#btnLearn').click();
}
