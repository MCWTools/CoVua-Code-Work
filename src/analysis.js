/* ===== Phân loại nước đi (kiểu chess.com) + thống kê ván + danh sách nhận xét tiếng Việt ===== */
(function(root){
'use strict';
const {wp,accOfLoss,perfElo,clamp}=root.Core;const {Pos,qMat,VAL}=root.Chess;
const NAMES={P:'Tốt',N:'Mã',B:'Tượng',R:'Xe',Q:'Hậu',K:'Vua'};
const CLS_VN={brilliant:'Xuất sắc (Brilliant)',great:'Tuyệt vời (Great)',best:'Tốt nhất (Best)',excellent:'Rất tốt (Excellent)',good:'Tốt (Good)',book:'Khai cuộc (Book)',inaccuracy:'Thiếu chính xác (Inaccuracy)',mistake:'Sai lầm (Mistake)',miss:'Bỏ lỡ (Miss)',blunder:'Blunder (Sai lầm nặng)'};
const CLS_ORDER=['brilliant','great','best','excellent','good','book','inaccuracy','mistake','miss','blunder'];

function termAnalysis(pos){
  if(pos.inCheck())return {terminal:'mate',lines:[{move:null,cp:-10000,mate:0,depth:99,multipv:1}]};
  return {terminal:'stalemate',lines:[{move:null,cp:0,depth:99,multipv:1}]};
}
function sacValue(fenBefore,uci){
  try{const p=Pos.fromFEN(fenBefore);const m=p.fromUci(uci);if(!m)return 0;const before=p.matDiff();p.make(m);return before+qMat(p);}catch(e){return 0;}
}
/* mv: record nước đi, A0 = phân tích vị trí trước, A1 = phân tích vị trí sau */
function classifyMove(mv,A0,A1,prevOppLoss){
  const best=A0.lines[0];
  if(!best)return {cls:'good',loss:0,wBest:50,wPlayed:50};
  const wBest=wp(best.cp);let wPlayed;
  const pl=A0.lines.find(l=>l.move===mv.uci);
  const mated=A1.terminal==='mate';
  if(mated)wPlayed=100;else if(mv.uci===best.move)wPlayed=wBest;else if(pl)wPlayed=wp(pl.cp);else wPlayed=wp(-A1.lines[0].cp);
  let loss=(mv.uci===best.move||mated)?0:Math.max(0,wBest-wPlayed);
  // Vị trí đã thắng/thua rõ rệt thì chênh lệch win% không còn ý nghĩa nhiều (tránh báo blunder oan khi vẫn đang thắng lớn)
  if(loss>0&&!mated){
    const hi=Math.min(wBest,wPlayed);
    if(hi>=82)loss*=Math.max(.35,1-(hi-82)/28);
    else if(Math.max(wBest,wPlayed)<=12)loss*=.5;
    // nước không nằm trong multipv: so sánh hai lần phân tích khác nhau nên có nhiễu -> khoan dung hơn
    if(!pl&&mv.uci!==best.move)loss=Math.max(0,loss-2.5);
  }
  const sac=sacValue(mv.fenBefore,mv.uci);
  let cls;
  if(loss<=0.25)cls='best';else if(loss<=2)cls='excellent';else if(loss<=5)cls='good';else if(loss<=10)cls='inaccuracy';else if(loss<=20)cls='mistake';else cls='blunder';
  if(mv.book&&loss<12)cls='book';
  else{
    if((cls==='inaccuracy'||cls==='mistake')&&prevOppLoss>=10&&wBest>=60)cls='miss';
    const second=A0.lines[1];
    if(cls==='best'&&second&&mv.uci===best.move){
      const gap=wBest-wp(second.cp);
      if(gap>=15&&wBest<97&&wBest>20)cls='great';
    }
    if((cls==='best'||cls==='great'||(cls==='excellent'&&loss<=1.2))&&sac>=2&&wBest<90&&wPlayed>=45&&(mv.piece!=='K')&&!mv.isPromo)cls='brilliant';
  }
  let bestSan=null;
  try{const p=Pos.fromFEN(mv.fenBefore);const bm=p.fromUci(best.move);if(bm)bestSan=p.san(bm);}catch(e){}
  return {cls,loss:Math.round(loss*10)/10,wBest,wPlayed,bestUci:best.move,bestSan,sac,gap:A0.lines[1]?wBest-wp(A0.lines[1].cp):null,bestMate:best.mate};
}
/* ---------- Gắn thêm thông tin chiến thuật cho từng nước ---------- */
function enrich(plies){
  for(const mv of plies){
    if(mv._rich)continue;
    try{
      const p=Pos.fromFEN(mv.fenBefore);const m=p.fromUci(mv.uci);if(!m)continue;
      const m0=p.matDiff();const q0=qMat(p);mv.potential=q0-m0;
      mv.threat=0;
      if(!p.inCheck()){const n=p.clone();n.turn^=1;n.ep=-1;mv.threat=qMat(n)-n.matDiff();}
      p.make(m);
      mv.delta=-qMat(p)-m0;
      mv.oppGain=qMat(p)-p.matDiff();
    }catch(e){}
    mv._rich=true;
  }
}
const phaseOf=(mv)=>{const mn=Math.ceil(mv.i/2);
  let np=14;try{np=Pos.fromFEN(mv.fenAfter).nonPawnMat();}catch(e){}
  if(mn<=10&&np>=40)return 'open';if(np<=24)return 'end';return 'mid';};
const avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
function sideMetrics(rec,color){
  const mv=rec.plies.filter(p=>p.color===color&&p.cls);
  const all=rec.plies.filter(p=>p.color===color);
  const counts={};CLS_ORDER.forEach(c=>counts[c]=0);mv.forEach(p=>counts[p.cls]++);
  const n=mv.length;const losses=mv.map(p=>p.loss);
  const accs=mv.map(p=>accOfLoss(p.loss));
  const byPhase={open:[],mid:[],end:[]};
  mv.forEach(p=>byPhase[phaseOf(p)].push(accOfLoss(p.loss)));
  const M={color,n,count:all.length,counts,acc:n?avg(accs):null,avgLoss:avg(losses)||0,
    open:avg(byPhase.open),mid:avg(byPhase.mid),end:avg(byPhase.end),nOpen:byPhase.open.length,nMid:byPhase.mid.length,nEnd:byPhase.end.length};
  M.perf=M.acc==null?null:perfElo(M.acc);
  return M;
}
function deepStats(rec){
  const me=rec.me;enrich(rec.plies);
  const mine=rec.plies.filter(p=>p.color===me);
  const M=sideMetrics(rec,me);M.opp=sideMetrics(rec,1-me);
  M.idx={};const L=(k,p)=>{(M.idx[k]=M.idx[k]||[]).push(p.i);};
  M.hang=0;M.hangQ=0;M.ignored=0;M.missedCap=0;M.missedMate=0;M.badSacs=0;M.goodSacs=0;M.captures=0;M.checks=0;M.freeTaken=0;
  M.lostAdv=0;M.castlePly=null;M.queenEarly=0;M.kingEarly=0;M.flank=0;M.timePress=0;
  mine.forEach((p,k)=>{
    const mn=k+1;
    if(p.captured)M.captures++;if(p.isCheck)M.checks++;
    if(p.isCastle&&M.castlePly==null)M.castlePly=mn;
    if(p.cls){
      if(p.delta!=null&&p.delta<=-3&&p.loss>=10){M.hang++;L('hang',p);if(p.delta<=-8){M.hangQ++;L('hangQ',p);}
        if(p.threat>=2&&p.oppGain>=2){M.ignored++;L('ignored',p);}}
      if(p.potential>=2&&p.delta!=null&&p.delta<=p.potential-2&&p.loss>=5&&!(p.delta<=-3)){M.missedCap++;L('missedCap',p);}
      if(p.bestMate>0&&p.uci!==p.bestUci&&p.loss>=5){M.missedMate++;L('missedMate',p);}
      if(p.sac>=2){if(p.loss<=5){M.goodSacs++;L('goodSac',p);}else if(p.loss>=10){M.badSacs++;L('badSac',p);}}
      if(p.wBefore>=75&&p.wAfter<=55){M.lostAdv++;L('lostAdv',p);}
      if(p.potential>=2&&p.captured&&p.loss<=2)M.freeTaken++;
      if(p.clockLeft!=null&&rec.timed&&p.clockLeft<rec.initialClock*0.15&&(p.cls==='blunder'||p.cls==='mistake')){M.timePress++;L('timePress',p);}
    }
    if(mn<=6&&p.piece==='Q'&&!p.captured){M.queenEarly++;L('queenEarly',p);}
    if(mn<=12&&p.piece==='K'&&!p.isCastle){M.kingEarly++;L('kingEarly',p);}
    if(mn<=8&&p.piece==='P'&&/^[agbh]/.test(p.uci)&&!p.captured){M.flank++;L('flank',p);}
  });
  M.sameMax=0;{
    const track={};
    mine.slice(0,10).forEach(p=>{
      if(p.piece==='P'||p.piece==='K'||p.isCastle)return;
      const from=p.uci.slice(0,2),to=p.uci.slice(2,4);let key=null;
      for(const k in track){if(track[k].at===from){key=k;break;}}
      if(key==null){key='k'+p.i;track[key]={at:to,n:1};}else{track[key].at=to;track[key].n++;}
      M.sameMax=Math.max(M.sameMax,track[key].n);
    });
  }
  M.avgTime=avg(mine.filter(p=>p.timeMs!=null).map(p=>p.timeMs));
  M.undev=null;{
    const p10=mine[9];
    if(p10){try{const pp=Pos.fromFEN(p10.fenAfter);const home=me===0?[[1,2],[6,2],[2,3],[5,3]]:[[113,2],[118,2],[114,3],[117,3]];let c=0;
      for(const [sq,t] of home){const v=pp.b[sq];if(v&&(v&7)===t&&((v&8)>>3)===me)c++;}M.undev=c;}catch(e){}}
  }
  const myW=mine.filter(p=>p.wAfter!=null).map(p=>p.wAfter);
  M.maxW=myW.length?Math.max.apply(null,myW):50;M.minW=myW.length?Math.min.apply(null,myW):50;
  let run=0,maxRun=0;myW.forEach(w=>{if(w>=80){run++;maxRun=Math.max(maxRun,run);}else run=0;});M.advRun=maxRun;
  M.firstBlunder=(mine.find(p=>p.cls==='blunder')||{}).i||null;
  M.backRank=false;
  if(rec.result&&rec.result.reason==='checkmate'&&rec.result.winner===1-me){
    try{const last=rec.plies[rec.plies.length-1];const pp=Pos.fromFEN(last.fenAfter);const ks=pp.ks[me];const back=me===0?0:7;
      if((ks>>4)===back&&(last.piece==='R'||last.piece==='Q')&&(last.uci.charCodeAt(3)-49)===back)M.backRank=true;}catch(e){}
  }
  M.bookMoves=M.counts.book;
  return M;
}
const mvList=(M,k,rec)=>{const a=(M.idx[k]||[]).slice(0,4);return a.map(i=>{const p=rec.plies[i-1];return Math.ceil(i/2)+(p.color?'...':'.')+p.san;}).join(', ');};
function buildInsights(rec,M){
  const out=[];const me=rec.me,res=rec.result||{};
  const iwon=res.winner===me,ilost=res.winner===1-me;
  const add=o=>out.push(o);const n=M.n;
  const B=M.counts.blunder,Mi=M.counts.mistake,In=M.counts.inaccuracy,Ms=M.counts.miss;
  if(B>=1)add({t:'bad',sev:60+B*8,ico:'??',title:'Có '+B+' nước blunder (??)',
    body:'Blunder là nước làm bạn mất quân, mất lợi thế lớn hoặc bị chiếu hết. Nước blunder đầu tiên của bạn: '+(M.firstBlunder?('nước thứ '+Math.ceil(M.firstBlunder/2)):'—')+'.',
    fix:'Trước KHI bấm đi, hãy "kiểm tra blunder": (1) đối thủ có thể ăn quân nào của mình sau nước này? (2) có nước chiếu / đe dọa nào bất ngờ không? (3) quân vừa đi có bị bỏ lại không được bảo vệ không?'});
  if(M.hang>=1)add({t:'bad',sev:55+M.hang*7,ico:'♟',title:'Bỏ quân cho đối thủ ăn ('+M.hang+' lần)',
    body:'Có '+M.hang+' nước khiến bạn mất vật chất ròng ≥ 3 điểm (một quân nhẹ) mà không được đền bù: '+mvList(M,'hang',rec)+'.',
    fix:'Đếm "người tấn công – người bảo vệ" trên ô quân sắp đứng. Nếu số quân đối thủ tấn công ≥ số quân bảo vệ thì đừng đặt quân ở đó. Tập đọc bàn cờ theo thứ tự: chiếu → ăn quân → đe dọa.'});
  if(M.hangQ>=1)add({t:'bad',sev:75,ico:'♛',title:'Mất Hậu hoặc quân nặng',body:'Bạn để mất quân rất giá trị (Hậu/Xe) trong '+M.hangQ+' nước: '+mvList(M,'hangQ',rec)+'.',
    fix:'Mỗi lần Hậu/Xe di chuyển, kiểm tra ô đến có bị Tốt, Mã, Tượng đối thủ canh không. Quân nặng chỉ vào ô an toàn hoặc khi có chiếu hết/đổi có lợi.'});
  if(M.ignored>=1)add({t:'bad',sev:58+M.ignored*5,ico:'⚠',title:'Phớt lờ đe dọa của đối thủ ('+M.ignored+' lần)',
    body:'Đối thủ đang đe dọa ăn quân của bạn nhưng nước bạn đi không giải quyết đe dọa đó: '+mvList(M,'ignored',rec)+'.',
    fix:'Sau MỖI nước của đối thủ hãy hỏi "Nó vừa làm gì? Nó đang đe dọa gì?". Có 4 cách xử lý: ăn quân tấn công, di chuyển quân bị tấn công, chặn đường, hoặc bảo vệ.'});
  if(M.missedCap>=1)add({t:'bad',sev:45+M.missedCap*6,ico:'🎯',title:'Bỏ lỡ cơ hội ăn quân miễn phí ('+M.missedCap+' lần)',
    body:'Đối thủ để quân hớ nhưng bạn không tận dụng: '+mvList(M,'missedCap',rec)+'.',
    fix:'Khi tới lượt luôn quét: "quân nào của đối thủ không được bảo vệ hoặc bị canh bởi quân rẻ hơn?" trước khi tính kế hoạch dài. Luyện bài tập "Hanging pieces".'});
  if(M.missedMate>=1)add({t:'bad',sev:70,ico:'#',title:'Bỏ lỡ nước chiếu hết',body:'Có '+M.missedMate+' lần bạn có đường chiếu hết (mate) nhưng không đi: '+mvList(M,'missedMate',rec)+'.',
    fix:'Luyện các mẫu chiếu hết cơ bản (Hậu+Xe, hai Xe, chiếu hết hàng cuối, Smothered mate) và bài tập "mate in 1/2/3". Mỗi lượt hãy thử mọi nước CHIẾU của mình trước.'});
  if(M.badSacs>=1)add({t:'bad',sev:50+M.badSacs*6,ico:'🔥',title:'Hy sinh quân liều lĩnh ('+M.badSacs+' lần)',
    body:'Bạn hy sinh quân nhưng engine thấy không có đền bù: '+mvList(M,'badSac',rec)+'.',
    fix:'Chỉ hy sinh khi tính được rõ: chiếu hết, thắng lại quân, hoặc phá vỡ thế phòng thủ vua. Nếu chưa thấy "đường ra" thì hãy giữ quân.'});
  if(n>=10&&M.castlePly==null&&rec.plies.length>=24)add({t:'bad',sev:48,ico:'🏰',title:'Không nhập thành',body:'Cả ván bạn không nhập thành nên Vua nằm giữa bàn cờ, dễ bị tấn công và Xe không vào trận được.',
    fix:'Mục tiêu khai cuộc: phát triển Mã/Tượng, nhập thành trước nước thứ 8–10, rồi mới tính tấn công.'});
  else if(M.castlePly&&M.castlePly>12)add({t:'bad',sev:30,ico:'🏰',title:'Nhập thành quá muộn (nước '+M.castlePly+')',body:'Nhập thành muộn khiến Vua dễ bị chiếu và Xe chưa vào trận.',fix:'Cố gắng nhập thành trong 10 nước đầu.'});
  if(M.queenEarly>=1)add({t:'bad',sev:40,ico:'♛',title:'Đưa Hậu ra quá sớm',body:'Hậu ra trong 6 nước đầu: '+mvList(M,'queenEarly',rec)+'. Đối thủ vừa phát triển vừa đuổi Hậu (mất nhịp).',
    fix:'Giữ Hậu ở nhà đến khi Mã và Tượng đã ra. Chỉ ra Hậu sớm khi có đòn cụ thể.'});
  if(M.sameMax>=3)add({t:'bad',sev:36,ico:'🔁',title:'Đi đi lại lại cùng một quân trong khai cuộc',body:'Bạn dùng cùng 1 quân tới '+M.sameMax+' lần trong 10 nước đầu, bỏ lỡ việc phát triển quân khác.',
    fix:'Nguyên tắc: mỗi quân chỉ đi 1 lần trong khai cuộc trừ khi có lý do chiến thuật. Đưa hết quân nhẹ vào trận rồi mới đi tiếp.'});
  if(M.flank>=3)add({t:'bad',sev:30,ico:'♟',title:'Đẩy nhiều Tốt cánh (a/b/g/h) quá sớm',body:'Bạn đẩy '+M.flank+' Tốt ở rìa trong 8 nước đầu nhưng chưa kiểm soát trung tâm.',fix:'Ưu tiên Tốt trung tâm (e/d/c/f), sau đó mới tới Tốt cánh.'});
  if(M.kingEarly>=1)add({t:'bad',sev:38,ico:'♚',title:'Đi Vua sớm mà không nhập thành',body:'Vua di chuyển trong 12 nước đầu: '+mvList(M,'kingEarly',rec)+'. Mất quyền nhập thành, Vua dễ bị tấn công.',fix:'Chỉ đi Vua tay khi bất đắc dĩ; hãy nhập thành.'});
  if(M.undev!=null&&M.undev>=2)add({t:'bad',sev:42,ico:'🐴',title:'Quân nhẹ còn nằm nguyên chỗ cũ sau 10 nước',body:'Sau 10 nước còn '+M.undev+' Mã/Tượng chưa phát triển.',fix:'Mỗi nước khai cuộc nên đưa 1 quân mới ra chơi. Đếm: "mình đã phát triển bao nhiêu quân?"'});
  if(M.open!=null&&M.nOpen>=4&&M.open<70)add({t:'bad',sev:40,ico:'📖',title:'Khai cuộc còn yếu (chính xác '+Math.round(M.open)+'%)',body:'Độ chính xác giai đoạn khai cuộc thấp hơn mức khá.',fix:'Chọn 1 bộ khai cuộc đơn giản (vd. Italian/London hoặc Caro-Kann) và học 6–8 nước đầu cùng ý tưởng.'});
  if(M.mid!=null&&M.nMid>=4&&M.mid<65)add({t:'bad',sev:48,ico:'⚔',title:'Trung cuộc dính nhiều sai lầm (chính xác '+Math.round(M.mid)+'%)',body:'Đây là giai đoạn bạn mất điểm nhiều nhất.',fix:'Luyện chiến thuật (ghim, đòn đôi, tấn công kép) 15 phút mỗi ngày; tính kĩ các nước ăn/chiếu trước khi đi.'});
  if(M.end!=null&&M.nEnd>=3&&M.end<65)add({t:'bad',sev:44,ico:'🏁',title:'Tàn cuộc còn kém (chính xác '+Math.round(M.end)+'%)',body:'Bạn dễ mất điểm khi còn ít quân.',fix:'Học tàn cuộc cơ bản: Vua+Tốt vs Vua (đối lập), quy tắc hình vuông, Xe tàn cuộc (Lucena, Philidor).'});
  if(M.lostAdv>=1)add({t:'bad',sev:52+M.lostAdv*4,ico:'📉',title:'Để vuột lợi thế lớn ('+M.lostAdv+' lần)',body:'Có lúc bạn đang hơn rõ rệt nhưng 1 nước đi làm thế trận cân bằng/xấu: '+mvList(M,'lostAdv',rec)+'.',
    fix:'Khi đang hơn: đơn giản hóa (đổi quân), đừng tham tấn công. Chọn nước an toàn nhất, kiểm tra kĩ đe dọa của đối thủ.'});
  if(M.advRun>=4&&!iwon)add({t:'bad',sev:56,ico:'🏆',title:'Có thế thắng nhưng không chuyển hóa được',body:'Bạn từng giữ thế rất hơn trong nhiều nước liên tiếp nhưng không thắng.',fix:'Luyện "converting a winning position": đổi quân khi hơn, cướp Tốt qua đường, chiếu hết với quân thừa. Đặt mục tiêu chiếu hết, đừng chơi qua loa.'});
  if(res.reason==='timeout'&&ilost)add({t:'bad',sev:55,ico:'⏱',title:'Thua vì hết giờ',body:'Bạn hết thời gian trước khi kết thúc ván.',fix:'Phân bổ giờ: khai cuộc đi nhanh, dành thời gian ở nước then chốt. Đừng dùng quá 10% giờ cho một nước.'});
  if(M.timePress>=1)add({t:'bad',sev:36,ico:'⏳',title:'Sai lầm khi còn ít giờ',body:'Khi đồng hồ dưới 15% bạn mắc '+M.timePress+' sai lầm/blunder.',fix:'Tập chơi nhanh dựa vào nguyên tắc, đừng suy nghĩ quá lâu ở khai cuộc.'});
  if(M.avgTime!=null&&M.avgTime<2200&&(B+Mi)>=2&&n>=8)add({t:'bad',sev:46,ico:'⚡',title:'Đi quá nhanh, hấp tấp',body:'Trung bình chỉ '+(M.avgTime/1000).toFixed(1)+'s/nước nhưng có '+(B+Mi)+' sai lầm nặng.',fix:'Đặt quy tắc "nghĩ ít nhất 5 giây ở nước có ăn quân/chiếu". Dùng thời gian rảnh để kiểm tra blunder.'});
  if(M.avgTime!=null&&M.avgTime>25000&&rec.timed)add({t:'bad',sev:25,ico:'🐢',title:'Suy nghĩ quá lâu mỗi nước',body:'Trung bình '+(M.avgTime/1000).toFixed(0)+'s/nước dễ dẫn tới thiếu giờ về sau.',fix:'Đừng cố tìm nước hoàn hảo. Nếu có 2 nước ngang nhau, chọn nước an toàn và đi tiếp.'});
  if(In>=5)add({t:'bad',sev:34,ico:'?!',title:'Nhiều nước thiếu chính xác nhỏ ('+In+')',body:'Các lỗi nhỏ tích tụ dần làm thế trận xấu đi.',fix:'Trước khi đi, so sánh 2–3 nước ứng viên thay vì đi nước đầu tiên nghĩ ra.'});
  if(Ms>=2)add({t:'bad',sev:38,ico:'✕',title:'Không tận dụng sai lầm của đối thủ ('+Ms+' lần "Miss")',body:'Đối thủ đi sai nhưng bạn không trừng phạt.',fix:'Sau khi đối thủ đi lạ/đi xấu, hãy tìm ngay chuỗi nước chiếu – ăn – đe dọa mạnh nhất.'});
  if(M.backRank)add({t:'bad',sev:60,ico:'♜',title:'Bị chiếu hết hàng cuối (back-rank mate)',body:'Vua bị kẹt sau hàng Tốt của chính mình.',fix:'Tạo "luft" (đi Tốt h/g) sớm, và luôn để ý Xe/Hậu đối thủ vào hàng cuối.'});
  if(n>=20&&M.captures/n<.08&&!iwon)add({t:'bad',sev:22,ico:'🛡',title:'Chơi quá thụ động',body:'Rất ít khi ăn/đổi quân hay chủ động tạo đe dọa.',fix:'Tìm kế hoạch: chiếm cột mở cho Xe, tấn công Tốt yếu, tạo Tốt thông.'});
  if(res.reason==='resign'&&ilost&&rec.plies.length<20)add({t:'bad',sev:20,ico:'🏳',title:'Đầu hàng khá sớm',body:'Ván còn rất dài, vẫn còn cơ hội cầm cự.',fix:'Cố chơi tiếp: nhiều ván ở mọi trình độ vẫn lật ngược nhờ đối thủ sai lầm.'});
  if(M.counts.brilliant>=1)add({t:'good',sev:60,ico:'!!',title:'Tìm ra '+M.counts.brilliant+' nước Brilliant!!',body:'Bạn đã tìm đúng một đòn hy sinh quân rất hay: '+(rec.plies.filter(p=>p.color===me&&p.cls==='brilliant').slice(0,3).map(p=>Math.ceil(p.i/2)+'.'+p.san).join(', '))+'.',fix:''});
  if(M.counts.great>=1)add({t:'good',sev:40,ico:'!',title:M.counts.great+' nước Great (!) – nước duy nhất',body:'Bạn tìm ra nước đi duy nhất giữ/thắng thế trận.',fix:''});
  if(B===0&&Mi<=1&&n>=10)add({t:'good',sev:50,ico:'✔',title:'Gần như không sai lầm lớn',body:'Không có blunder và rất ít mistake — nền tảng vững.',fix:''});
  if(M.open!=null&&M.nOpen>=4&&M.open>=88)add({t:'good',sev:30,ico:'📖',title:'Khai cuộc tốt (chính xác '+Math.round(M.open)+'%)',body:'Bạn phát triển quân hợp lý.',fix:''});
  if(M.end!=null&&M.nEnd>=3&&M.end>=88)add({t:'good',sev:30,ico:'🏁',title:'Tàn cuộc chắc tay',body:'Độ chính xác tàn cuộc '+Math.round(M.end)+'%.',fix:''});
  if(M.castlePly&&M.castlePly<=8)add({t:'good',sev:22,ico:'🏰',title:'Nhập thành sớm (nước '+M.castlePly+')',body:'Vua được bảo vệ tốt.',fix:''});
  if(M.goodSacs>=1)add({t:'good',sev:34,ico:'🔥',title:'Hy sinh có tính toán ('+M.goodSacs+')',body:'Bạn dám hy sinh khi engine xác nhận có đền bù.',fix:''});
  if(M.freeTaken>=1)add({t:'good',sev:20,ico:'🎯',title:'Biết tận dụng quân bị bỏ rơi',body:'Bạn ăn '+M.freeTaken+' quân miễn phí đúng lúc.',fix:''});
  if(M.hang===0&&M.ignored===0&&n>=12)add({t:'good',sev:26,ico:'🛡',title:'Giữ quân rất cẩn thận',body:'Không bỏ quân cho ăn không và không phớt lờ đe dọa.',fix:''});
  if(M.bookMoves>=5)add({t:'good',sev:18,ico:'♗',title:'Biết lý thuyết khai cuộc',body:'Bạn đi theo sách '+M.bookMoves+' nước đầu.',fix:''});
  if(M.avgTime!=null&&M.avgTime<6000&&M.acc>=82&&n>=10)add({t:'good',sev:24,ico:'⚡',title:'Trực giác tốt',body:'Đi nhanh nhưng vẫn chính xác (~'+Math.round(M.acc)+'%).',fix:''});
  if(M.minW<=25&&(iwon||res.winner==null))add({t:'good',sev:50,ico:'🔄',title:'Lội ngược dòng!',body:'Có lúc bạn bị thế xấu nhưng vẫn lật được ván.',fix:''});
  if(M.advRun>=4&&iwon)add({t:'good',sev:34,ico:'🏆',title:'Chuyển hóa thế thắng tốt',body:'Khi có lợi thế bạn đã chiến thắng.',fix:''});
  if(iwon&&res.reason==='checkmate')add({t:'good',sev:28,ico:'#',title:'Tự tay chiếu hết',body:'Bạn kết thúc ván bằng chiếu hết.',fix:''});
  return out;
}
function playstyle(M,rec){
  const n=Math.max(1,M.n),tags=[];
  const capR=M.captures/n,chkR=M.checks/n;const err=(M.counts.blunder+M.counts.mistake)/n;
  if((M.badSacs>=1||err>=.15)&&(capR+chkR)>=.35)tags.push(['Liều lĩnh','Bạn thích lao vào tấn công, ăn quân và chiếu liên tục, đôi khi bất chấp rủi ro. Phong cách hấp dẫn nhưng dễ bị trừng phạt.']);
  if(M.goodSacs>=1||M.counts.brilliant>=1)tags.push(['Tấn công có tính toán','Dám hy sinh quân khi thấy đường thắng — dấu hiệu của tư duy chiến thuật.']);
  if(capR<.2&&err<.1&&n>=15)tags.push(['Thủ thế chắc chắn','Bạn chơi chậm rãi, ít rủi ro, ưu tiên an toàn cho quân và Vua.']);
  if(capR>=.3&&M.badSacs===0)tags.push(['Thích đổi quân','Bạn hay ăn/đổi quân để đơn giản hóa ván cờ.']);
  if(M.avgTime!=null&&M.avgTime<2500&&n>=8)tags.push(['Hấp tấp','Bạn đi rất nhanh — tốt cho blitz, nhưng dễ bỏ sót đe dọa.']);
  if(M.avgTime!=null&&M.avgTime>15000)tags.push(['Cẩn trọng, nghĩ lâu','Bạn dành nhiều thời gian suy nghĩ mỗi nước.']);
  if(M.counts.great+M.counts.brilliant>=3)tags.push(['Chiến thuật gia','Bạn tìm được nhiều nước đi then chốt.']);
  if(M.open!=null&&M.mid!=null&&M.nOpen>=4&&M.open-M.mid>=15)tags.push(['Mạnh khai cuộc, yếu trung cuộc','Bạn vào ván tốt nhưng mất kiểm soát khi thế cờ phức tạp.']);
  if(M.end!=null&&M.mid!=null&&M.nEnd>=3&&M.end-M.mid>=12)tags.push(['Tàn cuộc tốt','Càng ít quân bạn càng chắc.']);
  if(!tags.length)tags.push(['Cân bằng','Chưa có thiên hướng quá nổi bật: phối hợp tấn công và phòng thủ khá đều.']);
  return tags.slice(0,3);
}
function trainingPlan(M,insights,myElo){
  const plan=[];const bads=insights.filter(i=>i.t==='bad').sort((a,b)=>b.sev-a.sev);
  bads.slice(0,4).forEach(b=>{if(b.fix)plan.push({title:b.title,text:b.fix});});
  if(myElo<800)plan.push({title:'Nền tảng',text:'Học 3 nguyên tắc: kiểm soát trung tâm, phát triển quân nhẹ, nhập thành. Giải 10 bài "mate in 1" mỗi ngày.'});
  else if(myElo<1200)plan.push({title:'Chiến thuật cơ bản',text:'Luyện đòn đôi (fork), ghim (pin), tấn công kép: 15 bài mỗi ngày. Chơi ván dài (10+ phút) để tập tính toán.'});
  else if(myElo<1600)plan.push({title:'Tính toán & kế hoạch',text:'Tập "Candidate moves": liệt kê 3 nước ứng viên và tính đủ 3 nước đáp trả. Học tàn cuộc Xe cơ bản.'});
  else if(myElo<2000)plan.push({title:'Chiều sâu',text:'Học cấu trúc Tốt, quân tốt/xấu, và xây kho khai cuộc cho cả 2 màu. Phân tích lại mọi ván thua.'});
  else plan.push({title:'Hoàn thiện',text:'Luyện tàn cuộc chuyên sâu, chuẩn bị khai cuộc kĩ và tính biến dài (7+ nước).'});
  plan.push({title:'Thói quen sau mỗi ván',text:'Xem lại các nước Mistake/Blunder, tự tìm nước tốt hơn trước khi xem engine gợi ý.'});
  return plan;
}
root.Analysis={classifyMove,termAnalysis,deepStats,buildInsights,playstyle,trainingPlan,sideMetrics,enrich,CLS_VN,CLS_ORDER,NAMES,phaseOf};
})(typeof self!=='undefined'?self:this);
