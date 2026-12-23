/* ===== Engine JS dự phòng (chạy trong Worker khi Stockfish wasm không tải được) ===== */
(function(){
'use strict';
const C=self.Chess;const {Pos}=C;
const INF=1e9,MATE=30000;
const PV=[0,100,320,330,500,900,0];
function pst(t,sq,col){
  const r=sq>>4,f=sq&7,rr=col?7-r:r;const cf=3.5-Math.abs(f-3.5),cr=3.5-Math.abs(r-3.5);
  switch(t){
    case 1:return rr*7+(rr>=3?cf*3:0)+(rr===1&&(f===3||f===4)?-10:0);
    case 2:return (cf+cr)*7-(rr===0?12:0);
    case 3:return (cf+cr)*3.5-(rr===0?8:0);
    case 4:return rr===6?12:(f===3||f===4?4:0);
    case 5:return (cf+cr)*1.5;
    case 6:return rr===0?((f<=2||f>=6)?18:0):-rr*10;
  }return 0;
}
function evalPos(pos){
  let s=0;const b=pos.b;
  for(let i=0;i<128;i++){if(i&0x88){i+=7;continue;}const v=b[i];if(!v)continue;const t=v&7,col=(v&8)>>3;
    const x=PV[t]+pst(t,i,col);s+=col?-x:x;}
  return pos.turn?-s:s;
}
function order(pos,moves,first){
  for(const m of moves){
    let sc=0;if(m.c)sc=10000+PV[m.c&7]*10-PV[m.p&7]/10;if(m.pr)sc+=9000;
    if(first&&m===first)sc+=1e6;m._s=sc;
  }
  moves.sort((a,b)=>b._s-a._s);
}
function qs(pos,alpha,beta,ply,ctx){
  if((ctx.nodes++&2047)===0&&Date.now()>ctx.deadline)ctx.stop=true;
  if(ctx.stop)return 0;
  const stand=evalPos(pos);
  if(stand>=beta)return stand;
  if(stand>alpha)alpha=stand;
  if(ply>30)return stand;
  const caps=pos.legal(true);order(pos,caps);
  for(const m of caps){
    pos.make(m);const sc=-qs(pos,-beta,-alpha,ply+1,ctx);pos.unmake(m);
    if(ctx.stop)return 0;
    if(sc>=beta)return sc;if(sc>alpha)alpha=sc;
  }
  return alpha;
}
function search(pos,depth,alpha,beta,ply,ctx){
  if((ctx.nodes++&2047)===0&&Date.now()>ctx.deadline)ctx.stop=true;
  if(ctx.stop)return 0;
  const chk=pos.inCheck();
  if(pos.half>=100)return 0;
  if(depth<=0&&(!chk||ply>40))return qs(pos,alpha,beta,ply,ctx);
  const moves=pos.legal();
  if(!moves.length)return chk?-MATE+ply:0;
  order(pos,moves);
  let best=-INF;
  for(const m of moves){
    pos.make(m);const sc=-search(pos,depth-1,-beta,-alpha,ply+1,ctx);pos.unmake(m);
    if(ctx.stop)return 0;
    if(sc>best){best=sc;if(sc>alpha){alpha=sc;if(alpha>=beta)break;}}
  }
  return best;
}
function go(fen,maxDepth,movetime,multipv){
  const pos=Pos.fromFEN(fen);const moves=pos.legal();
  const ctx={nodes:0,stop:false,deadline:Date.now()+(movetime||2000)};
  multipv=Math.max(1,Math.min(multipv||1,moves.length));
  let result=[];let reached=0;
  order(pos,moves);
  for(let d=1;d<=maxDepth;d++){
    const scored=[];let nth=-INF;
    for(const m of moves){
      pos.make(m);
      const sc=-search(pos,d-1,-INF,-(nth-1),1,ctx);
      pos.unmake(m);
      if(ctx.stop)break;
      scored.push({m,sc});
      if(scored.length>=multipv){const arr=scored.map(x=>x.sc).sort((a,b)=>b-a);nth=arr[multipv-1];}
    }
    if(ctx.stop&&d>1)break;
    scored.sort((a,b)=>b.sc-a.sc);
    result=scored.slice(0,multipv);reached=d;
    moves.sort((a,b)=>{const x=scored.find(s=>s.m===a),y=scored.find(s=>s.m===b);return (y?y.sc:-INF)-(x?x.sc:-INF);});
    if(ctx.stop)break;
    if(Math.abs(result[0].sc)>MATE-200)break;
  }
  return {depth:reached,lines:result.map((r,i)=>{
    const o={move:pos.uci(r.m),depth:reached,multipv:i+1,pv:[pos.uci(r.m)]};
    if(Math.abs(r.sc)>MATE-200){const n=Math.ceil((MATE-Math.abs(r.sc)+1)/2);o.mate=r.sc>0?n:-n;o.cp=r.sc>0?10000-n:-10000+n;}else o.cp=Math.round(r.sc);
    return o;})};
}
self.onmessage=function(e){
  const d=e.data;
  if(d.type==='go'){
    let res;try{res=go(d.fen,d.depth||4,d.movetime||1500,d.multipv||1);}catch(err){res={depth:0,lines:[],error:String(err)};}
    self.postMessage({type:'result',id:d.id,depth:res.depth,lines:res.lines,error:res.error});
  }else if(d.type==='ping'){self.postMessage({type:'pong'});}
};
self.postMessage({type:'ready'});
})();
