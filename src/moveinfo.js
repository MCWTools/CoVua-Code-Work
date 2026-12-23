/* ===== MoveInfo: describe WHY a move was played (develop / defend / attack / check / ...) for Coach review ===== */
(function(root){
'use strict';
const {Pos,VAL,sqName}=root.Chess;
const EN=['','pawn','knight','bishop','rook','queen','king'];
const VI=['','Tốt','Mã','Tượng','Xe','Hậu','Vua'];
const CENTER=new Set([0x33,0x34,0x43,0x44]);            // d4 e4 d5 e5
const INNER=new Set([0x22,0x23,0x24,0x25,0x32,0x35,0x42,0x45,0x52,0x53,0x54,0x55]);
const T=(k,cls,en,vi)=>({k,cls,en,vi});
function tags(fenBefore,m,plyNo){
  const pos=Pos.fromFEN(fenBefore),me=pos.turn,t=m.p&7;
  const out=[];
  let pm0,pm1,p2;
  try{
    pm0=root.Insight.pieceMap(pos);
    p2=pos.clone();p2.make(m);
    pm1=root.Insight.pieceMap(p2);
  }catch(e){return out;}
  const at=(pm,s)=>pm.find(x=>x.sq===s);
  const chk=p2.inCheck(),mate=chk&&p2.legal().length===0;
  if(mate)out.push(T('mate','good','Checkmate!','Chiếu hết!'));
  else if(chk)out.push(T('check','good','Gives check','Chiếu Vua'));
  if(pos.inCheck())out.push(T('answer','info','Answers the check','Đỡ nước chiếu'));
  if(m.fl&2)out.push(T('castle','good','Castles kingside: king to safety, rook joins the game','Nhập thành cánh Vua: Vua an toàn, Xe vào cuộc'));
  else if(m.fl&4)out.push(T('castle','good','Castles queenside: king to safety, rook joins the game','Nhập thành cánh Hậu: Vua an toàn, Xe vào cuộc'));
  if(m.pr)out.push(T('promo','good','Promotes the pawn to a '+EN[m.pr],'Phong Tốt thành '+VI[m.pr]));
  if(m.c){
    const ct=m.c&7,mine=at(pm1,m.t);
    const recap=mine&&(mine.status==='hanging'||mine.status==='bad-trade');
    if(recap&&VAL[ct]<VAL[t])out.push(T('capture','bad','Captures the '+EN[ct]+' on '+sqName(m.t)+' but the '+EN[t]+' can be taken back','Ăn '+VI[ct]+' ở '+sqName(m.t)+' nhưng '+VI[t]+' có thể bị ăn lại'));
    else if(recap)out.push(T('capture','info','Captures the '+EN[ct]+' on '+sqName(m.t)+': an even trade','Ăn '+VI[ct]+' ở '+sqName(m.t)+': một cuộc đổi quân ngang'));
    else out.push(T('capture','good','Captures the '+EN[ct]+' on '+sqName(m.t)+' and wins material','Ăn '+VI[ct]+' ở '+sqName(m.t)+' và lời quân'));
  }
  // attacks created by the moved piece
  const me2=at(pm1,m.t);
  if(me2&&t!==6){
    const tg=pm1.filter(x=>x.color!==me&&x.t!==6&&x.attackedBy.includes(m.t)&&(x.status==='hanging'||x.status==='bad-trade'||x.val>VAL[t]));
    const big=tg.filter(x=>x.val>=3);
    if(!m.c&&big.length>=2)out.push(T('fork','good','Fork: attacks the '+big.map(x=>EN[x.t]+' on '+x.name).join(' and the '),'Đòn đôi: cùng lúc tấn công '+big.map(x=>VI[x.t]+' '+x.name).join(' và ')));
    else if(tg.length&&!chk){const x=tg.sort((a,b)=>b.val-a.val)[0];
      out.push(T('attack','good',(x.status==='safe'||x.status==='defended'?'Attacks the '+EN[x.t]+' on '+x.name+' with a '+EN[t]:'Attacks the '+(x.defendedBy.length?'':'undefended ')+EN[x.t]+' on '+x.name),
        'Tấn công '+(x.defendedBy.length?'':'(không ai bảo vệ) ')+VI[x.t]+' '+x.name+' bằng '+VI[t]));}
  }
  // defence / escape
  const was=at(pm0,m.f);
  if(was&&t!==6&&(was.status==='hanging'||was.status==='bad-trade')&&me2&&me2.status!=='hanging'&&me2.status!=='bad-trade')
    out.push(T('escape','good','Saves the '+EN[t]+' from danger','Cứu '+VI[t]+' khỏi nguy hiểm'));
  else{
    for(const x of pm0){
      if(x.color!==me||x.t===6||x.sq===m.f)continue;
      if(x.status==='hanging'||x.status==='bad-trade'){const y=at(pm1,x.sq);
        if(y&&y.color===me&&y.status!=='hanging'&&y.status!=='bad-trade'){out.push(T('defend','good','Defends the '+EN[x.t]+' on '+x.name,'Bảo vệ '+VI[x.t]+' '+x.name));break;}}
    }
  }
  // hangs something
  const hang=pm1.filter(x=>x.color===me&&x.t!==6&&(x.status==='hanging'||x.status==='bad-trade')).filter(x=>{const o=at(pm0,x.sq);return !o||!(o.status==='hanging'||o.status==='bad-trade')||x.sq===m.t;}).sort((a,b)=>b.val-a.val)[0];
  if(hang&&!mate)out.push(T('hang','bad','Leaves the '+EN[hang.t]+' on '+hang.name+' exposed','Để '+VI[hang.t]+' '+hang.name+' bị hở'));
  // development / centre / structure
  const back=me===0?0:7;
  if((t===2||t===3)&&(m.f>>4)===back&&(plyNo||0)<30&&!m.c)out.push(T('develop','good','Develops the '+EN[t],'Phát triển '+VI[t]));
  if(t===1&&CENTER.has(m.t)&&!m.c)out.push(T('centre','good','Claims the centre with a pawn','Chiếm trung tâm bằng Tốt'));
  else if(t!==1&&t!==6&&INNER.has(m.t)&&!m.c&&(plyNo||0)<24)out.push(T('centre','info','Eyes the centre','Hướng về trung tâm'));
  if(t===4&&!m.c){
    const f=m.t&7;let own=false,opp=false;
    for(let r=0;r<8;r++){const v=pos.b[r*16+f];if(v&7&&(v&7)===1){if(((v&8)>>3)===me)own=true;else opp=true;}}
    if(!own&&!opp)out.push(T('file','good','Rook to an open file','Xe lên cột mở'));else if(!own)out.push(T('file','good','Rook to a half-open file','Xe lên cột nửa mở'));
  }
  if(t===6&&!(m.fl&6)&&!m.c)out.push(T('kingmove','info','King steps aside (castling rights may be lost)','Vua tự đi (có thể mất quyền nhập thành)'));
  const dir=me===0?1:-1;
  if(t!==1&&t!==6&&!m.c&&((m.t>>4)-(m.f>>4))*dir<0)out.push(T('retreat','info','Retreats the '+EN[t],'Lùi '+VI[t]));
  if(t===1&&!m.c&&!m.pr&&!out.some(x=>x.k==='centre'))out.push(T('push','info','Pawn push: gains space','Đẩy Tốt: chiếm thêm không gian'));
  return out.slice(0,4);
}
const txt=(arr,lang)=>arr.map(x=>lang==='vi'?x.vi:x.en);
root.MoveInfo={tags,txt,EN,VI};
})(typeof self!=='undefined'?self:this);
