/* ===== Hard Learning – logic thuần (không DOM): phát hiện chiến thuật, sinh 4 câu hỏi từ THẾ CỜ THẬT =====
   Mọi câu hỏi dựa trên: (1) luật cờ thật (Pos), (2) kết quả Stockfish MultiPV, (3) "null-move" (cho đối thủ đi tiếp) để đo đe dọa thật.
   Mỗi đáp án sai đều được KIỂM CHỨNG là sai trước khi đưa vào (không bịa đáp án sai bằng cảm tính). */
(function(root){
'use strict';
const C=root.Chess||(typeof require!=='undefined'?require('./rules.js'):null);
const {Pos,VAL,sqName,P,N,B,R,Q,K}=C;
const NAME=['','Tốt','Mã','Tượng','Xe','Hậu','Vua'];
const OFF_N=[-33,-31,-18,-14,14,18,31,33],OFF_K=[-17,-16,-15,-1,1,15,16,17],OFF_B=[-17,-15,15,17],OFF_R=[-16,-1,1,16];
const typ=v=>v&7,col=v=>(v&8)>>3,val=t=>t===K?100:VAL[t];
const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
const pname=(pos,sq)=>NAME[typ(pos.b[sq])]+' ở '+sqName(sq);

/* ---------- hình học ---------- */
function targets(pos,from){
  const v=pos.b[from],t=typ(v),c=col(v),out=[];
  if(t===P){for(const d of(c?[-15,-17]:[15,17])){const s=from+d;if(!(s&0x88))out.push(s);}return out;}
  if(t===N||t===K){for(const o of(t===N?OFF_N:OFF_K)){const s=from+o;if(!(s&0x88))out.push(s);}return out;}
  const offs=t===B?OFF_B:t===R?OFF_R:OFF_B.concat(OFF_R);
  for(const o of offs){let s=from+o;while(!(s&0x88)){out.push(s);if(pos.b[s])break;s+=o;}}
  return out;
}
function piecesOf(pos,c){const o=[];for(let i=0;i<128;i++){if(i&0x88){i+=7;continue;}const v=pos.b[i];if(v&&col(v)===c)o.push(i);}return o;}
function attackersOf(pos,sq,c){return piecesOf(pos,c).filter(s=>targets(pos,s).indexOf(sq)>=0);}
/* thay đổi vật chất của bên đi sau khi đi m và chuỗi ăn quân kết thúc (>0 lời, 0 ngang, <0 lỗ) */
function swapNet(pos,m){const before=pos.matDiff();pos.make(m);const q=C.qMat(pos,-100,100,0);pos.unmake(m);return -q-before;}
function isEP(pos,m){return !!m.c&&!pos.b[m.t];}
function mateIn1(pos){for(const m of pos.legal()){pos.make(m);const mt=pos.inCheck()&&pos.legal().length===0;pos.unmake(m);if(mt)return true;}return false;}

/* ---------- nhận diện ý tưởng chiến thuật của một nước đi ---------- */
function tagMove(pos,m){
  const us=pos.turn,them=1-us,t={};
  const valuable=sq=>{const v=pos.b[sq];return v&&col(v)===them&&(typ(v)===K||val(typ(v))>=3);};
  const hitBefore=new Set();
  for(const s of piecesOf(pos,us)){if(s===m.f)continue;const tp=typ(pos.b[s]);if(tp>=B&&tp<=Q)for(const q of targets(pos,s))if(valuable(q))hitBefore.add(s*128+q);}
  const defendedByCaptured=[];
  if(m.c&&!isEP(pos,m)){for(const q of targets(pos,m.t)){const v=pos.b[q];if(v&&col(v)===them&&q!==m.t&&val(typ(v))>=3)defendedByCaptured.push(q);}}
  t.net=swapNet(pos,m);t.capture=!!m.c;t.promo=!!m.pr;
  pos.make(m);
  try{
    t.check=pos.inCheck();t.mate=t.check&&pos.legal().length===0;
    const mt=typ(pos.b[m.t]),mv=val(mt);
    const atkThem=attackersOf(pos,m.t,them),defUs=attackersOf(pos,m.t,us);
    const safe=!atkThem.length||(Math.min(...atkThem.map(s=>val(typ(pos.b[s]))))>=mv&&defUs.length>0);
    const weak=s=>{const x=typ(pos.b[s]);if(!(x===K||val(x)>=3))return false;return x===K||val(x)>mv||!attackersOf(pos,s,them).length;};
    const tg=targets(pos,m.t).filter(s=>pos.b[s]&&col(pos.b[s])===them);
    const wk=tg.filter(weak);
    t.fork=safe&&mt!==K&&wk.length>=2;t.forkTargets=t.fork?wk:[];
    t.pin=false;t.skewer=false;t.pinSq=null;
    if(safe&&mt>=B&&mt<=Q){
      const offs=mt===B?OFF_B:mt===R?OFF_R:OFF_B.concat(OFF_R);
      for(const o of offs){let s=m.t+o,a=-1;while(!(s&0x88)){const v=pos.b[s];if(v){
        if(a<0){if(col(v)!==them)break;a=s;}
        else{if(col(v)===them){const va=val(typ(pos.b[a])),vb=val(typ(v));
          if(vb>va&&vb>=5&&va>=3){t.pin=true;t.pinSq=[a,s];}else if(va>vb&&va>=5&&vb>=3){t.skewer=true;t.pinSq=[a,s];}}break;}
      }s+=o;}}
    }
    t.disc=false;
    for(const s of piecesOf(pos,us)){if(s===m.t)continue;const tp=typ(pos.b[s]);if(tp>=B&&tp<=Q)for(const q of targets(pos,s))if(valuable(q)&&!hitBefore.has(s*128+q)&&(typ(pos.b[q])===K||weak(q))){t.disc=true;t.discSq=[s,q];}}
    t.removeDef=false;
    for(const q of defendedByCaptured){const at=attackersOf(pos,q,us);if(!at.length)continue;const df=attackersOf(pos,q,them);
      if(!df.length||val(typ(pos.b[q]))>Math.min(...at.map(s=>val(typ(pos.b[s]))))){t.removeDef=true;t.removeSq=q;}}
    t.sac=t.net<=-2&&!t.mate;
  }finally{pos.unmake(m);}
  return t;
}
function tagLabel(t){
  if(t.mate)return'chiếu hết';if(t.fork)return'đòn đánh đôi (fork)';if(t.pin)return'ghim';if(t.skewer)return'xiên (skewer)';
  if(t.disc)return'tấn công lộ (discovered attack)';if(t.removeDef)return'loại bỏ quân bảo vệ';if(t.check)return'nước chiếu';if(t.sac)return'hy sinh quân';return null;
}
const tagCat=t=>t.mate||t.check&&!t.fork&&!t.pin&&!t.skewer&&!t.disc?'check':t.fork?'fork':(t.pin||t.skewer)?'pin':t.disc?'disc':t.removeDef?'rem':t.check?'check':t.sac?'sac':null;
const CAT_TXT={check:'Có nước chiếu mang lại lợi thế',fork:'Có đòn đánh đôi (fork) thắng lợi thế',pin:'Có đòn ghim/xiên thắng lợi thế',disc:'Có đòn tấn công lộ (discovered attack) thắng lợi thế',rem:'Có thể loại bỏ quân bảo vệ để thắng quân',sac:'Một cú hy sinh quân dẫn tới thế thắng'};

/* ---------- xác suất thắng ---------- */
/* Nếu engine báo WDL (UCI_ShowWDL) thì dùng đúng WDL (permille, góc nhìn bên đi). Nếu không: xấp xỉ logistic
   W(cp)=1/(1+e^((100-cp)/50)), L(cp)=W(-cp), D=1-W-L (thang cp đã chuẩn hóa của Stockfish: +100cp ≈ 50% thắng). */
function wdlOf(line){
  if(line.wdl&&line.wdl.length===3){const[w,d,l]=line.wdl;const s=w+d+l||1000;return{w:w/s,d:d/s,l:l/s,src:'WDL'};}
  if(line.mate!==undefined){return line.mate>0?{w:1,d:0,l:0,src:'mate'}:{w:0,d:0,l:1,src:'mate'};}
  const f=x=>1/(1+Math.exp((100-x)/50));const w=f(line.cp),l=f(-line.cp);return{w,d:Math.max(0,1-w-l),l,src:'approx'};
}
const expScore=o=>o.w+o.d/2;
function fmtEval(line){if(line.mate!==undefined)return(line.mate>0?'#':'-#')+Math.abs(line.mate);const v=line.cp/100;return(v>0?'+':'')+v.toFixed(2);}

/* ---------- Câu 1: Threat Detection ----------
   Đe dọa THẬT = nước của đối thủ (khi ta "bỏ lượt") vừa có chủ đề chiến thuật (ăn quân có lời, chiếu hết, fork, ghim, lộ, hy sinh…)
   vừa được Stockfish chấm cao hơn rõ rệt (≥ 80 cp) so với những nước yên tĩnh khác của đối thủ. Quân "bị nhìn" mà bắt thì lỗ → KHÔNG phải đe dọa. */
function buildThreat(x){
  const pos=x.pos,us=pos.turn,them=1-us,dif=x.dif,A=x.A.lines;
  const last=x.lastMove;let explain='',marks={},arrows=[],hintMarks={};
  if(last)hintMarks[last.t]='loose';
  const opts=[];
  const mine=piecesOf(pos,us).filter(s=>typ(pos.b[s])!==K&&val(typ(pos.b[s]))>=3);
  const fin=(o,ex,mk,ar,hm,hint,meta)=>({skill:'threat',title:'Phát hiện đe dọa',prompt:'Đối thủ đang đe dọa điều gì?',options:o,explain:ex,marks:mk,arrows:ar,hintMarks:hm,hint,meta:meta||{}});
  if(pos.inCheck()){
    const ks=pos.ks[us],att=attackersOf(pos,ks,them);
    opts.push({text:'Vua của bạn đang bị chiếu'+(att.length?' bởi '+pname(pos,att[0]):'')+' – phải giải quyết ngay (ăn quân chiếu, chặn hoặc chạy vua)',correct:true,why:'Đúng: đối thủ vừa chiếu Vua. Mọi đe dọa khác phải chờ sau khi bạn thoát chiếu.'});
    opts.push({text:'Không có đe dọa chiến thuật tức thời',correct:false,why:'Sai: Vua đang bị chiếu – đây là đe dọa trực tiếp nhất.'});
    opts.push({text:'Vua của bạn đã bị chiếu hết',correct:false,why:'Sai: bạn vẫn còn nước thoát chiếu hợp lệ.'});
    const un=shuffle(mine.filter(s=>!attackersOf(pos,s,them).length));
    opts.push(un.length?{text:'Đối thủ đe dọa bắt '+pname(pos,un[0])+' của bạn',correct:false,why:'Sai: '+pname(pos,un[0])+' không bị quân nào của đối thủ tấn công.'}:{text:'Vua của bạn không bị tấn công',correct:false,why:'Sai: Vua đang bị chiếu.'});
    marks[ks]='risk';if(att.length){marks[att[0]]='risk';arrows.push([att[0],ks,'#ff3b30']);}
    return fin(opts,'Nước vừa rồi của đối thủ là nước chiếu. Khi bị chiếu, bạn chỉ được chọn nước thoát chiếu.',marks,arrows,hintMarks,'Nhìn Vua của bạn: có quân nào đang tấn công nó không?',{kind:'check'});
  }
  const np=pos.clone();np.turn=them;np.ep=-1;
  const NL=(x.T&&x.T.lines||[]).filter(l=>l.move);
  const legalNP=np.legal();
  const lineOf=new Map(NL.map(l=>[l.move,l]));
  // ứng viên đe dọa
  const cands=[];
  for(const m of legalNP){const t=tagMove(np,m);const u=np.uci(m);const ln=lineOf.get(u);
    let k=null;
    if(t.mate||(ln&&ln.mate>0&&ln.mate<=3))k='mate';
    else if(t.fork)k='fork';else if(t.disc)k='disc';else if(t.pin||t.skewer)k='pin';
    else if(t.capture&&t.net>0&&!isEP(np,m))k='piece';
    else if(t.removeDef&&t.net>=0)k='piece2';
    else if(t.sac)k='combo';
    else if(t.check)k='check';
    if(k)cands.push({m,u,t,k,ln,san:np.san(m)});
  }
  // đường chuẩn: nước "yên tĩnh" tốt nhất của đối thủ
  const quiet=NL.filter(l=>!cands.some(c=>c.u===l.move));
  const baseCp=quiet.length?quiet[0].cp:(NL.length?NL[NL.length-1].cp:0);
  const real=cands.filter(c=>c.ln&&(c.k==='mate'||c.ln.cp-baseCp>=80)).sort((a,b)=>b.ln.cp-a.ln.cp);
  // ưu tiên chiếu hết > fork > lộ > ghim > ăn quân > hy sinh > chiếu
  const pr={mate:0,fork:1,disc:2,pin:3,piece:4,piece2:4,combo:5,check:6};
  real.sort((a,b)=>(pr[a.k]-pr[b.k])||(b.ln.cp-a.ln.cp));
  const bt=real[0]||null;
  const kind=bt?(bt.k==='piece2'?'piece':bt.k):'none';
  const san=bt?bt.san:'';
  const gain=bt?Math.round(bt.ln.cp-baseCp):0;
  const cap=bt&&bt.m.c?np.b[bt.m.t]:0;
  const T={
    mate:'Đối thủ đe dọa chiếu hết bằng '+san,
    fork:bt&&bt.t.fork?'Đối thủ đe dọa đòn đánh đôi (fork) bằng '+san+', tấn công '+bt.t.forkTargets.map(s=>NAME[typ(np.b[s])]).join(' và '):'',
    disc:'Đối thủ đe dọa đòn tấn công lộ (discovered attack) khi đi '+san,
    pin:'Đối thủ đe dọa ghim/xiên quân của bạn bằng '+san,
    piece:bt?(bt.m.c?'Đối thủ đe dọa bắt '+NAME[typ(bt.m.c)]+' ở '+sqName(bt.m.t)+' của bạn (bằng '+san+')':'Đối thủ đe dọa thắng quân bằng '+san+' (loại bỏ quân bảo vệ)'):'',
    check:'Đối thủ đe dọa chiếu bằng '+san+' để giành lợi thế',
    combo:'Đối thủ đe dọa một tổ hợp chiến thuật (hy sinh quân) bắt đầu bằng '+san,
    none:'Không có đe dọa chiến thuật tức thời'
  };
  const gtxt=' (Stockfish: hơn các nước yên tĩnh khác của đối thủ khoảng '+gain+' cp)';
  const why={
    mate:'Đúng: nếu bạn không phản ứng, '+san+' dẫn tới chiếu hết'+(bt&&bt.ln&&bt.ln.mate?' (mate in '+bt.ln.mate+')':'')+'.',
    fork:'Đúng: '+san+' là đòn đánh đôi thật sự'+gtxt+'.',
    disc:'Đúng: đi '+san+' mở đường cho quân phía sau tấn công quân giá trị của bạn'+gtxt+'.',
    pin:'Đúng: '+san+' tạo thế ghim/xiên vào quân của bạn'+gtxt+'.',
    piece:'Đúng: '+san+' thắng vật chất thật sự (sau chuỗi đổi quân bạn vẫn mất quân)'+gtxt+'.',
    check:'Đúng: nước chiếu '+san+' khiến bạn mất thế chủ động'+gtxt+'.',
    combo:'Đúng: '+san+' hy sinh quân nhưng Stockfish cho thấy đủ bù đắp bằng tấn công'+gtxt+'.',
    none:'Đúng: có thể có quân bị "nhìn", nhưng không nước nào của đối thủ thắng lợi thế thật sự – mọi nước ăn đều bị đổi lại hoặc lỗ, và Stockfish không thấy nước nào nổi trội.'
  };
  opts.push({text:T[kind],correct:true,why:why[kind],kind});
  const fal=[];
  if(kind!=='piece'){
    const noReal=!cands.some(c=>c.k==='piece'||c.k==='piece2');   // không có nước ăn quân có lời nào
    let cand=mine.filter(s=>!attackersOf(np,s,them).length);
    if(dif>=2||!cand.length){const hard=mine.filter(s=>{const at=attackersOf(np,s,them);if(!at.length)return false;
      const minA=Math.min(...at.map(a=>val(typ(np.b[a]))));const defd=attackersOf(np,s,us).length>0;return defd&&minA>=val(typ(np.b[s]))&&!cands.some(c=>c.m.t===s&&c.m.c);});
      if(hard.length&&(dif>=2||!cand.length))cand=hard;}
    if(cand.length){const s=shuffle(cand)[0];const att=attackersOf(np,s,them).length>0;
      fal.push({text:'Đối thủ đe dọa bắt '+pname(pos,s)+' của bạn',correct:false,why:att?'Sai: '+pname(pos,s)+' có quân bảo vệ và đối thủ bắt sẽ lỗ vật chất – bị tấn công không có nghĩa là bị đe dọa thật.':'Sai: '+pname(pos,s)+' không bị quân nào của đối thủ tấn công.',kind:'piece'});}
  }
  if(kind!=='mate'&&!cands.some(c=>c.k==='mate'))
    fal.push({text:'Đối thủ đe dọa chiếu hết vua bạn trong 1–2 nước',correct:false,why:'Sai: đối thủ không có nước chiếu hết nào và Stockfish không thấy chuỗi chiếu hết.',kind:'mate'});
  if(kind!=='fork'&&!cands.some(c=>c.k==='fork'))
    fal.push({text:'Đối thủ đe dọa đòn đánh đôi (fork) vào hai quân của bạn',correct:false,why:'Sai: không có nước nào của đối thủ tạo được đòn đánh đôi an toàn.',kind:'fork'});
  if(kind!=='disc'&&!cands.some(c=>c.k==='disc'))
    fal.push({text:'Đối thủ đe dọa một đòn tấn công lộ (discovered attack)',correct:false,why:'Sai: không có nước nào của đối thủ mở đường để tạo đòn tấn công lộ.',kind:'disc'});
  if(kind!=='pin'&&!cands.some(c=>c.k==='pin'))
    fal.push({text:'Đối thủ đe dọa ghim quân của bạn vào quân giá trị hơn',correct:false,why:'Sai: không có nước nào của đối thủ tạo được thế ghim/xiên an toàn.',kind:'pin'});
  if(kind==='none')fal.push({text:'Đối thủ đe dọa một tổ hợp chiến thuật nhiều nước',correct:false,why:'Sai: Stockfish không thấy nước nào của đối thủ nổi trội hơn nước yên tĩnh – không có tổ hợp.',kind:'combo'});
  else fal.push({text:T.none,correct:false,why:'Sai: đây là đe dọa thật – '+T[kind].replace('Đối thủ đe dọa ','')+gtxt+'.',kind:'none'});
  for(const f of shuffle(fal)){if(opts.length>=4)break;if(!opts.some(o=>o.text===f.text))opts.push(f);}
  explain=kind==='none'?'Đối thủ không có đe dọa chiến thuật thật sự. Đừng hoảng chỉ vì quân bị "nhìn" – hãy đếm xem bắt có lời không.':'Mẹo: tự hỏi "nếu mình bỏ lượt, đối thủ đi gì?" – nước đó chính là đe dọa. Chỉ coi là đe dọa thật khi nó thắng lợi thế.';
  if(bt){arrows.push([bt.m.f,bt.m.t,'#ff3b30']);marks[bt.m.t]='risk';}
  else if(last)marks[last.t]='loose';
  return fin(opts,explain,marks,arrows,hintMarks,'Hãy nhìn nước vừa đi của đối thủ'+(last?' ('+sqName(last.f)+'→'+sqName(last.t)+')':'')+' và hỏi: nếu bạn bỏ lượt, họ sẽ đi gì tiếp?',{kind,gain});
}

/* ---------- Câu 2: Captures & Safety ---------- */
function buildCapture(x){
  const pos=x.pos,us=pos.turn,them=1-us,legal=x.legal,lines=x.A.lines;
  const best=lines[0],known=new Map(lines.map(l=>[l.move,l]));
  const info=new Map();   // target sq -> {tier, moves[]}
  for(const m of legal){if(!m.c)continue;
    const ep=isEP(pos,m);const tsq=ep?(m.t+(us===0?-16:16)):m.t;
    if(ep===false&&(typ(m.c)===K))continue;
    const net=swapNet(pos,m),ln=known.get(pos.uci(m));
    let tier=net>0?'win':net===0?'eq':'bad';
    let tactical=false;
    if(ln&&tier!=='bad'&&ln.cp<best.cp-150){tier='bad';tactical=true;}
    let sacOK=false;if(ln&&net<0&&ln.cp>=best.cp-40){tier='win';sacOK=true;}
    const e=info.get(tsq)||{sq:tsq,tier:'bad',ms:[]};
    const rank={win:3,eq:2,bad:1};
    e.ms.push({m,net,tier,tactical,sacOK,ep,san:pos.san(m),ln});
    if(rank[tier]>rank[e.tier]||!info.has(tsq))e.tier=tier;
    info.set(tsq,e);
  }
  const T=[...info.values()];
  const safeSet=T.filter(e=>e.tier!=='bad'),badSet=T.filter(e=>e.tier==='bad');
  const nameT=e=>{const v=e.ms[0].ep?(P|(them?8:0)):pos.b[e.sq];return NAME[typ(v)]+' ở '+sqName(e.sq)+(e.ms[0].ep?' (bắt tốt qua đường)':'');};
  const txt=set=>set.length?set.map(nameT).join(' và '):'Không có nước ăn quân an toàn nào';
  const keyOf=set=>set.map(e=>e.sq).sort().join(',');
  const oppSq=piecesOf(pos,them);
  const notCap=oppSq.filter(s=>!info.has(s));
  const mk=(set,why)=>({text:txt(set),set,correct:false,why});
  const correct={text:txt(safeSet),set:safeSet,correct:true};
  const cand=[];
  const seen=new Set([keyOf(safeSet)]);
  const add=(set,why)=>{const k=keyOf(set);if(seen.has(k))return;seen.add(k);cand.push(mk(set,why));};
  const whyBad=e=>{const b=e.ms.reduce((a,c)=>c.net<a.net?c:a,e.ms[0]);return b.tactical?nameT(e)+': ăn xong bạn rơi vào thế xấu (Stockfish đánh giá tệ hơn '+Math.round(best.cp-(b.ln?b.ln.cp:0))+' cp).':nameT(e)+': ăn xong bạn mất '+Math.abs(b.net)+' điểm vật chất (quân ăn bị bắt lại lời hơn).';};
  badSet.forEach(e=>add(safeSet.concat([e]),'Sai: gồm '+whyBad(e)));
  if(safeSet.length>1)safeSet.forEach((e,i)=>add(safeSet.filter((_,j)=>j!==i),'Sai: thiếu '+nameT(e)+' – ăn quân này vẫn an toàn.'));
  if(safeSet.length)add([],'Sai: có ít nhất '+nameT(safeSet[0])+' ăn an toàn.');
  if(safeSet.length&&badSet.length)add(badSet,'Sai: những nước ăn này đều lỗ – '+badSet.map(nameT).join(', ')+'.');
  if(T.length>1&&T.length!==safeSet.length)add(T,'Sai: không phải nước ăn nào cũng an toàn.');
  for(const s of shuffle(notCap)){if(cand.length>=8)break;
    const fake={sq:s,tier:'x',ms:[{ep:false}]};add(safeSet.concat([fake]),'Sai: không có quân nào của bạn ăn được '+NAME[typ(pos.b[s])]+' ở '+sqName(s)+(typ(pos.b[s])===K?' (không thể bắt Vua – chỉ có thể chiếu).':'.'));}
  if(cand.length<3){const nc=shuffle(notCap);for(let i=0;i<nc.length&&cand.length<6;i++)for(let j=i+1;j<nc.length&&cand.length<6;j++){
    const f1={sq:nc[i],tier:'x',ms:[{ep:false}]},f2={sq:nc[j],tier:'x',ms:[{ep:false}]};add([f1,f2],'Sai: không quân nào trong số này ăn được.');}}
  const opts=[correct].concat(shuffle(cand).slice(0,3));
  // giải thích
  let ex;
  if(!T.length)ex='Hiện không có nước ăn quân nào. Ăn quân chỉ đáng khi bạn có lời – luôn đếm số quân tấn công và bảo vệ.';
  else ex=T.map(e=>{const b=e.ms.reduce((a,c)=>c.net>a.net?c:a,e.ms[0]);
    const t=e.tier==='win'?(b.sacOK?'hy sinh quân nhưng Stockfish xác nhận có lợi ('+fmtEval(b.ln)+')':'ăn LỜI (+'+b.net+')'):e.tier==='eq'?'đổi ngang, an toàn':(b.tactical?'tệ về chiến thuật':'ăn LỖ ('+b.net+')');return nameT(e)+' – '+b.san+': '+t;}).join('\n');
  const marks={},arrows=[],hintMarks={};
  T.forEach(e=>{hintMarks[e.sq]='loose';marks[e.sq]=e.tier==='bad'?'risk':'gain';
    const b=e.ms.reduce((a,c)=>c.net>a.net?c:a,e.ms[0]);arrows.push([b.m.f,b.m.t,e.tier==='bad'?'#ff3b30':'#2ecc71']);});
  return{skill:'capture',title:'Ăn quân & an toàn',prompt:'Bạn có thể ăn an toàn những quân nào của đối thủ?',options:opts,explain:ex,marks,arrows,hintMarks,
    hint:'Với mỗi quân có thể ăn: có quân nào bảo vệ nó không? Quân ăn của bạn có rẻ hơn quân bảo vệ không?',
    meta:{legalCaps:T.length,safe:safeSet.length}};
}

/* ---------- Câu 3: Checks & Tactics ---------- */
function buildTactic(x){
  const pos=x.pos,legal=x.legal,lines=x.A.lines,dif=x.dif,best=lines[0];
  const known=new Map(lines.map(l=>[l.move,l]));const complete=lines.length>=legal.length;
  const floor=lines[lines.length-1].cp;
  const cpOf=u=>known.has(u)?known.get(u).cp:(complete?-99999:floor);
  const listed=u=>known.has(u);
  const tagged=[];
  for(const m of legal){const t=tagMove(pos,m);const c=tagCat(t);if(!c&&!t.mate)continue;tagged.push({m,u:pos.uci(m),t,c:t.mate?'check':c,san:pos.san(m)});}
  const GOOD=40,thr=dif>=2?100:dif===1?150:250;
  const good=tagged.filter(o=>listed(o.u)&&cpOf(o.u)>=best.cp-GOOD);
  const bad=tagged.filter(o=>cpOf(o.u)<=best.cp-thr&&(listed(o.u)?true:floor<=best.cp-thr));
  const goodCats=new Set(good.map(o=>o.c));
  let correct,opts=[],marks={},arrows=[],hintMarks={},ex='';
  const lab=o=>o.san+' – '+(tagLabel(o.t)||'chiến thuật');
  if(good.length){
    const rank={check:0,fork:1,pin:2,disc:3,rem:4,sac:5};
    good.sort((a,b)=>(cpOf(b.u)-cpOf(a.u))||((rank[a.c]||9)-(rank[b.c]||9)));
    const g0=good[0];
    const ln=known.get(g0.u);
    correct={text:lab(g0),correct:true,move:g0.u,why:'Đúng: '+g0.san+' ('+(tagLabel(g0.t)||'chiến thuật')+') được Stockfish chấm '+fmtEval(ln)+(g0.u===best.move?' – đúng là nước mạnh nhất.':' – chỉ kém nước tốt nhất '+Math.round(best.cp-ln.cp)+' cp.')};
    ex=correct.why.replace('Đúng: ','')+' Ý tưởng chiến thuật: '+(tagLabel(g0.t)||'—')+'.';
    arrows.push([g0.m.f,g0.m.t,'#2ecc71']);marks[g0.m.t]='gain';
  }else{
    correct={text:'Không có nước chiếu hay đòn chiến thuật nào có lợi – hãy đi nước hợp lý, an toàn',correct:true,
      why:'Đúng: Stockfish không tìm thấy nước chiếu/đòn chiến thuật nào đáng giá; nước tốt nhất là '+pos.san(pos.fromUci(best.move))+' ('+fmtEval(best)+').'};
    ex='Không phải thế cờ nào cũng có đòn. Khi không có chiến thuật, hãy phát triển quân, bảo vệ điểm yếu và cải thiện vị trí.';
    const bmv=pos.fromUci(best.move);if(bmv){arrows.push([bmv.f,bmv.t,'#2ecc71']);}
  }
  opts.push(correct);
  const fal=[];
  shuffle(bad.filter(o=>!good.some(g=>g.u===o.u))).slice(0,2).forEach(o=>{
    const ln=known.get(o.u);
    fal.push({text:lab(o),correct:false,move:o.u,why:'Sai: '+o.san+' trông hấp dẫn ('+(tagLabel(o.t)||'chiến thuật')+') nhưng '+(ln?'Stockfish chấm chỉ '+fmtEval(ln)+', kém nước tốt nhất '+Math.round(best.cp-ln.cp)+' cp':'là nước kém rõ rệt')+'.'});
    marks[o.m.t]=marks[o.m.t]||'risk';
  });
  const cats=shuffle(Object.keys(CAT_TXT).filter(c=>!goodCats.has(c)));
  for(const c of cats){if(fal.length>=5)break;fal.push({text:CAT_TXT[c],correct:false,why:'Sai: Stockfish không tìm thấy '+CAT_TXT[c].toLowerCase().replace('có ','đòn/nước ')+' nào thật sự có lợi ở thế cờ này.'});}
  if(good.length)fal.push({text:'Không có nước chiếu hay đòn chiến thuật nào có lợi – hãy đi nước hợp lý, an toàn',correct:false,why:'Sai: có '+(tagLabel(good[0].t)||'chiến thuật')+' tốt: '+good[0].san+'.'});
  const take=shuffle(fal);
  // ưu tiên 1 nước cụ thể xấu, rồi các ý tưởng
  const concrete=take.filter(f=>f.move),other=take.filter(f=>!f.move);
  for(const f of concrete.concat(other)){if(opts.length>=4)break;if(!opts.some(o=>o.text===f.text))opts.push(f);}
  const hintChecks=legal.filter(m=>{pos.make(m);const c=pos.inCheck();pos.unmake(m);return c;});
  hintChecks.forEach(m=>hintMarks[m.f]='loose');
  return{skill:'tactic',title:'Chiếu & chiến thuật',prompt:'Nước chiếu hoặc ý tưởng chiến thuật nào tốt nhất ở thế cờ này?',options:opts,explain:ex,marks,arrows,hintMarks,
    hint:'Hãy liệt kê mọi nước chiếu, mọi nước ăn quân và mọi nước tấn công hai quân cùng lúc. Nước nào thật sự thắng lợi thế?',
    meta:{goodTactics:good.length,checks:hintChecks.length}};
}

/* ---------- Câu 4: What will you play? ---------- */
function buildDecision(x){
  const pos=x.pos,lines=x.A.lines.filter(l=>l.move&&pos.fromUci(l.move)),dif=x.dif;
  const w0=wdlOf(lines[0]),e0=expScore(w0);
  const rows=lines.map((l,i)=>{const w=wdlOf(l);const m=pos.fromUci(l.move);return{l,m,uci:l.move,san:pos.san(m),w,e:expScore(w),loss:(e0-expScore(w))*100,cp:l.cp,eval:fmtEval(l),rank:i+1};});
  const sig=r=>(r.m.p&7)+'-'+(r.m.t&7);
  const targets=dif>=2?[2,4,8]:dif===1?[3,7,13]:[6,13,24];
  const chosen=[rows[0]];
  for(const tg of targets){
    const pool=rows.filter(r=>!chosen.includes(r)&&!chosen.some(c=>sig(c)===sig(r)&&c.m.f===r.m.f)&&!chosen.some(c=>c.m.f===r.m.f&&c.m.t===r.m.t));
    if(!pool.length)break;
    pool.sort((a,b)=>Math.abs(a.loss-tg)-Math.abs(b.loss-tg));chosen.push(pool[0]);
  }
  // nếu thiếu (ví dụ ít nước hợp lệ) – lấp bằng các nước còn lại
  for(const r of rows){if(chosen.length>=4)break;if(!chosen.includes(r))chosen.push(r);}
  const opts=shuffle(chosen).map(r=>({text:r.san,uci:r.uci,correct:r.loss<=5,best:r===rows[0],eval:r.eval,cp:r.cp,win:Math.round(r.w.w*1000)/10,draw:Math.round(r.w.d*1000)/10,lossP:Math.round(r.w.l*1000)/10,exp:Math.round(r.e*1000)/10,loss:Math.round(r.loss*10)/10,src:r.w.src,m:r.m,
    why:r===rows[0]?'Nước mạnh nhất theo Stockfish.':r.loss<=5?'Gần ngang nước tốt nhất (kém '+r.loss.toFixed(1)+' điểm kỳ vọng).':'Yếu hơn nước tốt nhất '+r.loss.toFixed(1)+' điểm kỳ vọng.'}));
  const bestO=opts.find(o=>o.best);
  const marks={},arrows=[];
  arrows.push([rows[0].m.f,rows[0].m.t,'#2ecc71']);marks[rows[0].m.t]='gain';
  return{skill:'decision',title:'Bạn sẽ đi gì?',prompt:'Bạn sẽ đi nước nào?',options:opts,table:true,explain:'Nước mạnh nhất: '+rows[0].san+' ('+rows[0].eval+', thắng '+bestO.win+'%, điểm kỳ vọng '+bestO.exp+'%).',marks,arrows,hintMarks:{},
    hint:'Hãy tìm quân yếu nhất của mình, quân nào của đối thủ đang hở, rồi chọn nước vừa an toàn vừa cải thiện thế cờ.',meta:{src:rows[0].w.src,n:opts.length}};
}

function build(x){
  const qs=[];
  if(!x.legal.length||!x.A||!x.A.lines||!x.A.lines.length)return [null,null,null,null];
  const b=(f,sk)=>{try{qs.push(f(x));}catch(e){console.warn('[HL] lỗi sinh câu '+sk,e);qs.push(null);}};
  b(buildThreat,'threat');b(buildCapture,'capture');b(buildTactic,'tactic');b(buildDecision,'decision');
  return qs;
}
root.HL={build,buildThreat,buildCapture,buildTactic,buildDecision,tagMove,tagLabel,wdlOf,expScore,fmtEval,attackersOf,swapNet,targets,piecesOf};
if(typeof module!=='undefined'&&module.exports)module.exports=root.HL;
})(typeof self!=='undefined'?self:this);
