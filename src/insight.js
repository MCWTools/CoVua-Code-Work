/* ===== Insight: ai đang tấn công / bảo vệ quân nào, quân nào có thể bị mất (dùng cho Learning mode & agent) ===== */
(function(root){
'use strict';
const {Pos,qMat,VAL,sqName}=root.Chess;
const OFF_N=[-33,-31,-18,-14,14,18,31,33],OFF_K=[-17,-16,-15,-1,1,15,16,17],OFF_B=[-17,-15,15,17],OFF_R=[-16,-1,1,16];
const TYPE=['','P','N','B','R','Q','K'];

/* các ô của quân màu `by` đang tấn công ô `sq` (không tính ghim / quân phía sau xếp hàng) */
function attackers(pos,sq,by){
  const b=pos.b,cb=by<<3,out=[];let s;
  if(by===0){for(const d of [-15,-17]){s=sq+d;if(!(s&0x88)&&b[s]===1)out.push(s);}}
  else{for(const d of [15,17]){s=sq+d;if(!(s&0x88)&&b[s]===(1|8))out.push(s);}}
  for(const o of OFF_N){s=sq+o;if(!(s&0x88)&&b[s]===(2|cb))out.push(s);}
  for(const o of OFF_K){s=sq+o;if(!(s&0x88)&&b[s]===(6|cb))out.push(s);}
  for(const o of OFF_B){s=sq+o;while(!(s&0x88)){const v=b[s];if(v){if(v===(3|cb)||v===(5|cb))out.push(s);break;}s+=o;}}
  for(const o of OFF_R){s=sq+o;while(!(s&0x88)){const v=b[s];if(v){if(v===(4|cb)||v===(5|cb))out.push(s);break;}s+=o;}}
  return out;
}
/* vật chất tối đa `attColor` thắng được khi ăn tại `sq` (có tính chuỗi ăn lại). >0 = thắng quân */
function gainAt(pos,sq,attColor){
  const p=pos.clone();p.turn=attColor;p.ep=-1;
  const before=p.matDiff();let best=0;
  for(const m of p.pseudo(true)){
    if(m.t!==sq||!m.c)continue;
    const q=p.clone();q.make(m);
    if(q.attacked(q.ks[attColor],1-attColor))continue; // nước ăn bất hợp lệ (để lộ vua)
    const d=-qMat(q)-before;if(d>best)best=d;
  }
  return best;
}
/* mọi quân trên bàn + thông tin tấn công/bảo vệ */
function pieceMap(pos){
  const list=[];
  for(let s=0;s<128;s++){
    if(s&0x88){s+=7;continue;}
    const v=pos.b[s];if(!v)continue;
    const color=(v&8)>>3,t=v&7;
    const att=attackers(pos,s,1-color),def=attackers(pos,s,color);
    const o={sq:s,name:sqName(s),color,t,type:TYPE[t],val:VAL[t],attackedBy:att,defendedBy:def,gain:0,status:'safe'};
    if(t===6){o.status=att.length?'check':'safe';}
    else if(att.length){
      o.gain=gainAt(pos,s,1-color);
      o.status=o.gain>0?(def.length?'bad-trade':'hanging'):'defended';
    }else o.status=def.length?'safe':'loose';
    list.push(o);
  }
  return list;
}
const PNAME={P:'Tốt',N:'Mã',B:'Tượng',R:'Xe',Q:'Hậu',K:'Vua'};
const label=p=>PNAME[p.type]+' '+p.name;
const lab2=(pos,s)=>PNAME[TYPE[pos.b[s]&7]]+' '+sqName(s);

/* các nước ăn lời của bên `color` nếu tới lượt họ (đe doạ), và nước chiếu */
function threatMoves(pos,color){
  const p=pos.clone();p.turn=color;p.ep=-1;const out=[];
  const before=p.matDiff();
  for(const m of p.legal()){
    const q=p.clone();q.make(m);
    const chk=q.inCheck();let gain=0;
    if(m.c){gain=-qMat(q)-before;}
    else if(m.pr){gain=VAL[m.pr]-1;}
    if(gain>0||chk)out.push({uci:p.uci(m),san:p.san(m),f:m.f,t:m.t,gain,check:chk,capture:!!m.c,piece:TYPE[m.p&7]});
  }
  out.sort((a,b)=>b.gain-a.gain||(b.check?1:0)-(a.check?1:0));
  return out;
}
/* tổng hợp theo góc nhìn của `me` */
function insight(pos,me){
  const pcs=pieceMap(pos);const en=1-me;
  const mine=pcs.filter(p=>p.color===me&&p.t!==6),theirs=pcs.filter(p=>p.color===en&&p.t!==6);
  const risk=mine.filter(p=>p.status==='hanging'||p.status==='bad-trade').sort((a,b)=>b.val-a.val);
  const pressured=mine.filter(p=>p.status==='defended');
  const loose=mine.filter(p=>p.status==='loose');
  const wins=theirs.filter(p=>p.status==='hanging'||p.status==='bad-trade').sort((a,b)=>b.val-a.val);
  const eAtt=theirs.filter(p=>p.status==='defended');
  return {
    pieces:pcs,risk,pressured,loose,wins,eAtt,
    inCheck:pos.turn===me&&pos.inCheck(),
    oppThreats:threatMoves(pos,en).slice(0,5),
    myThreats:threatMoves(pos,me).slice(0,5),
    legalCount:(pos.turn===me?pos.legal().length:null)
  };
}
const api={attackers,gainAt,pieceMap,threatMoves,insight,label,lab2,PNAME};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Insight=api;
})(typeof self!=='undefined'?self:this);
