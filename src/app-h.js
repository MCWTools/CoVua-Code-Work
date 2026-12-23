/* ===================== APP – phần H: "Help me" – Stockfish gợi ý bằng lời ===================== */
const HPN=['','Tốt','Mã','Tượng','Xe','Hậu','Vua'];
let helping=false,helpTok=0;
function helpClear(){helpTok++;helping=false;const b=$('#helpBar');if(b){b.hidden=true;b.innerHTML='';}if(board)board.removeSysArrows&&board.removeSysArrows();}
function hHang(pos,color){ // quân (trừ Vua) của `color` bị tấn công mà không được bảo vệ
  const out=[];for(let s=0;s<128;s++){if(s&0x88){s+=7;continue;}const v=pos.b[s];if(!v||((v&8)>>3)!==color||(v&7)===6)continue;
    if(pos.attacked(s,1-color)&&!pos.attacked(s,color))out.push({sq:s,t:v&7});}
  return out;
}
function helpSentence(pos,line){
  const V=Chess.VAL,sq=Chess.sqName;
  const m=pos.fromUci(line.move);if(!m)return 'Hãy thử một nước phát triển quân an toàn.';
  const me=pos.turn,en=1-me,nm=m.p&7,P=HPN[nm],from=sq(m.f),to=sq(m.t);
  const X=m.c?HPN[m.c&7]:null;
  const p2=pos.clone();p2.make(m);
  const check=p2.inCheck(),mated=check&&!p2.legal().length;
  const mateN=line.mate>0?line.mate:0;
  const before=pos.matDiff(),after=-Chess.qMat(p2),delta=after-before;
  // đòn tiếp theo trong biến chính (để nói "hỗ trợ")
  let nxt=null;
  if(line.pv&&line.pv.length>=3){try{const p3=p2.clone();const m1=p3.fromUci(line.pv[1]);if(m1){p3.make(m1);const m2=p3.fromUci(line.pv[2]);if(m2){const p4=p3.clone();p4.make(m2);nxt={p:HPN[m2.p&7],to:sq(m2.t),chk:p4.inCheck(),cap:m2.c?HPN[m2.c&7]:null};}}}catch(e){}}
  if(mated)return 'Bạn nên dùng '+P+(X?' ăn '+X+' tại':' lên')+' '+to+' để <b>chiếu bí</b>.';
  if(pos.inCheck()){
    if(m.c)return 'Bạn đang bị chiếu – nên dùng '+P+' ăn '+X+' tại '+to+' để thoát.';
    if(nm===6)return 'Bạn đang bị chiếu – nên đưa Vua tới '+to+'.';
    return 'Bạn đang bị chiếu – nên dùng '+P+' chặn tại '+to+'.';
  }
  if(mateN&&mateN<=4)return 'Bạn nên '+(check?'dùng '+P+' lên '+to+' để chiếu':'đi '+P+' tới '+to)+' – dẫn tới <b>chiếu bí trong '+mateN+' nước</b>.';
  if(m.fl&6)return 'Bạn nên nhập thành '+((m.fl&2)?'cánh Vua':'cánh Hậu')+' để bảo vệ Vua.';
  if(m.pr)return 'Bạn nên đẩy Tốt lên '+to+' và phong '+HPN[m.pr]+'.';
  if(delta<=-2&&line.cp>-80){
    return 'Bạn nên <b>hy sinh</b> '+P+(X?' (ăn '+X+')':'')+' tại '+to+(nxt?' để '+nxt.p+' có thể lên '+nxt.to+(nxt.chk?' chiếu':nxt.cap?' ăn '+nxt.cap:''):' để lấy thế tấn công')+'.';
  }
  if(pos.full<=10&&nm===1&&delta<=-1)return 'Bạn nên <b>gambit</b> Tốt: đẩy Tốt lên '+to+', cho đi 1 Tốt để lấy thế và tốc độ phát triển.';
  if(m.c){
    if(m.c&&(m.c&7)===5)return 'Bạn nên ăn <b>Hậu</b> bằng '+P+' tại '+to+'.';
    if(p2.attacked(m.t,en)&&V[nm]>=V[m.c&7]&&nm!==1)return 'Bạn nên dùng '+P+' đổi lấy '+X+' tại '+to+'.';
    return 'Bạn nên dùng '+P+' ăn '+X+' tại '+to+'.';
  }
  const hb=hHang(pos,me),ha=hHang(p2,me);
  const movedHang=hb.find(h=>h.sq===m.f);
  if(movedHang&&!ha.find(h=>h.sq===m.t))return P+' ở '+from+' đang bị đe dọa – bạn nên đưa nó tới '+to+'.';
  const saved=hb.find(h=>h.sq!==m.f&&!ha.find(a=>a.sq===h.sq));
  if(saved)return 'Bạn nên đem '+P+' lên '+to+' để <b>bảo vệ/hỗ trợ</b> '+HPN[saved.t]+' tại '+sq(saved.sq)+'.';
  if(nm===6)return 'Bạn nên đưa <b>Vua</b> tới '+to+' để an toàn hơn.';
  // mục tiêu bị tấn công sau nước đi
  const p3=p2.clone();p3.turn=me;p3.ep=-1;
  const tg=p3.pseudo(true).filter(x=>x.f===m.t&&x.c&&(x.c&7)!==6&&(!p2.attacked(x.t,en)||V[x.c&7]>V[nm])).map(x=>({n:HPN[x.c&7],s:sq(x.t)}));
  if(check&&tg.length)return 'Bạn nên dùng '+P+' lên '+to+' để <b>chiếu</b> và đồng thời tấn công '+tg[0].n+' tại '+tg[0].s+'.';
  if(check)return 'Bạn nên dùng '+P+' lên '+to+' để <b>chiếu</b>.';
  if(tg.length>=2)return 'Bạn nên đem '+P+' lên '+to+' để <b>chĩa đôi</b> '+tg[0].n+' và '+tg[1].n+'.';
  if(tg.length===1)return 'Bạn nên đem '+P+' lên '+to+' để <b>tấn công</b> '+tg[0].n+' tại '+tg[0].s+'.';
  if((nm===2||nm===3)&&(m.f>>4)===(me===0?0:7))return 'Bạn nên <b>phát triển</b> '+P+' lên '+to+'.';
  if(nm===1&&((m.t&7)===3||(m.t&7)===4))return 'Bạn nên đẩy Tốt lên '+to+' để chiếm trung tâm.';
  if(nm===1)return 'Bạn nên đẩy Tốt lên '+to+'.';
  return 'Bạn nên đưa '+P+' từ '+from+' tới '+to+'.';
}
async function helpMe(){if(G&&G.cfg.hl)return;
  if(G&&(G.cfg.mode==='mp'||G.cfg.mode==='2p'))return;
  const g=G;if(!g||g.over||helping)return;
  if(g.pos.turn!==g.me||g.viewIdx!==g.plies.length){toast('Chờ tới lượt bạn (và đang ở nước hiện tại) rồi bấm Help me.');return;}
  if(!g.usedHelp&&!(await ask('Dùng Help me thì ván này không được cộng Elo (thua vẫn bị trừ). Tiếp tục?','Dùng Help me','Hủy')))return;
  if(g!==G||g.over||g.pos.turn!==g.me)return;
  g.usedHelp=true;helping=true;const tok=++helpTok;
  const bar=$('#helpBar');bar.hidden=false;bar.innerHTML='💡 Stockfish đang nghĩ giúp bạn…';
  let r;try{r=await ENG.an.analyze({fen:g.pos.toFEN(),depth:16,movetime:1800,multipv:1,skill:20});}catch(e){r=null;}
  if(tok!==helpTok||g!==G||g.over)return;
  helping=false;
  const line=r&&(r.lines||[]).find(l=>l.move);
  if(!line){bar.innerHTML='Chưa lấy được gợi ý (engine bận). Thử lại nhé.';return;}
  const txt=helpSentence(g.pos,line);
  const w=wp(line.cp);const evt=line.mate>0?'bạn đang có đường <b>chiếu bí</b>':line.mate<0?'bạn đang bị đe dọa chiếu bí':w>=62?'bạn đang hơn':w>=45?'thế cờ cân bằng':w>=30?'bạn hơi kém':'bạn đang kém';
  bar.innerHTML='<div>💡 '+txt+'</div><div class="ev">Stockfish: '+evt+'.</div><div class="hb"><button class="gbtn" id="hbArrow">Chỉ nước đó</button><button class="gbtn" id="hbX">Đóng</button></div>';
  $('#hbArrow').onclick=()=>{const f=Chess.sqIdx(line.move.slice(0,2)),t=Chess.sqIdx(line.move.slice(2,4));const pc=g.pos.b[f];board.removeSysArrows();board.addArrow(f,t,'#37c871',pc&&(pc&7)===2?'N':null);};
  $('#hbX').onclick=()=>helpClear();
}
function initHelp(){$('#btnHelp').onclick=helpMe;}
