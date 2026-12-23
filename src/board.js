/* ===== BoardView: bàn cờ kiểu chess.com (render, kéo thả, chấm nước đi, mũi tên) ===== */
(function(root){
'use strict';
const TN='?PNBRQK';
const code=v=>(v&8?'b':'w')+TN[v&7];
const ARROW_COLORS=['#ff5d5d','#ffb020','#37c871','#2d9cff','#b45cff','#18d0c8','#ff6fae','#f2e03a','#ff8a3d','#9bd23c'];
const BADGES={
  brilliant:{t:'!!',c:'#1baca6',n:'Brilliant'},great:{t:'!',c:'#5c8bb0',n:'Great'},best:{t:'★',c:'#81b64c',n:'Best'},
  excellent:{t:'✓',c:'#81b64c',n:'Excellent'},good:{t:'✓',c:'#96af8b',n:'Good'},book:{t:'♗',c:'#a88865',n:'Book'},
  inaccuracy:{t:'?!',c:'#f7c631',n:'Inaccuracy'},mistake:{t:'?',c:'#ffa459',n:'Mistake'},miss:{t:'✕',c:'#ff7769',n:'Miss'},blunder:{t:'??',c:'#fa412d',n:'Blunder'}
};
class BoardView{
  constructor(el,opts){
    this.el=el;this.o=Object.assign({canSelect:()=>false,targets:()=>[],onMove:()=>{},disabled:()=>false,moverColor:()=>0},opts||{});
    this.flip=false;this.b=new Int8Array(128);this.pcs=new Map();this.sel=null;this.tg=[];this.drag=null;this.drawMode=false;
    this.arrows=[];this.ghosts={};this.arrowDrag=null;this.hl={last:null,check:null};this.badge=null;
    el.classList.add('bv');
    el.innerHTML='<div class="bv-sq"></div><div class="bv-pieces"></div><div class="bv-fx"></div><svg class="bv-arrows" viewBox="0 0 800 800"></svg><div class="bv-promo" hidden></div>';
    this.sqL=el.querySelector('.bv-sq');this.pL=el.querySelector('.bv-pieces');this.fxL=el.querySelector('.bv-fx');this.aL=el.querySelector('.bv-arrows');this.promoL=el.querySelector('.bv-promo');
    this._buildSquares();
    el.addEventListener('pointerdown',e=>this._down(e));
    el.addEventListener('pointermove',e=>this._move(e));
    el.addEventListener('pointerup',e=>this._up(e));
    el.addEventListener('pointercancel',e=>this._up(e,true));
    el.addEventListener('contextmenu',e=>e.preventDefault());
  }
  /* --- toạ độ --- */
  disp(sq){const f=sq&7,r=sq>>4;return {c:this.flip?7-f:f,r:this.flip?r:7-r};}
  fromDisp(c,r){const f=this.flip?7-c:c,rk=this.flip?r:7-r;return rk*16+f;}
  _buildSquares(){
    this.sqL.innerHTML='';this.sqEls={};
    for(let r=0;r<8;r++)for(let c=0;c<8;c++){
      const sq=this.fromDisp(c,r);const d=document.createElement('div');
      d.className='s '+(((sq&7)+(sq>>4))&1?'l':'d');d.dataset.sq=sq;
      if(c===0){const n=document.createElement('i');n.className='rk';n.textContent=(sq>>4)+1;d.appendChild(n);}
      if(r===7){const n=document.createElement('i');n.className='fl';n.textContent='abcdefgh'[sq&7];d.appendChild(n);}
      this.sqL.appendChild(d);this.sqEls[sq]=d;
    }
    this._applyHL();
  }
  setFlip(f){
    if(this.flip===f)return;this.flip=f;this._buildSquares();
    for(const [sq,p] of this.pcs)this._place(p.el,sq,true);
    this._renderBadge();this._renderTargets();this.renderArrows();
  }
  /* --- quân --- */
  _place(el,sq,instant){
    const d=this.disp(sq);
    if(instant)el.classList.add('noanim');
    el.style.transform='translate('+d.c*100+'%,'+d.r*100+'%)';
    if(instant){void el.offsetWidth;el.classList.remove('noanim');}
  }
  _mkPiece(v,sq){
    const el=document.createElement('div');el.className='p';el.innerHTML=root.Pieces.svg(code(v));
    this.pL.appendChild(el);this._place(el,sq,true);return el;
  }
  set(pos,hl){
    this.pL.innerHTML='';this.pcs.clear();this.b.set(pos.b);
    for(let s=0;s<128;s++){if(s&0x88){s+=7;continue;}const v=pos.b[s];if(v)this.pcs.set(s,{el:this._mkPiece(v,s),v});}
    this.sel=null;this.tg=[];this.hl=Object.assign({last:null,check:null},hl||{});
    this._applyHL();this._renderTargets();this.hidePromo();
  }
  pieceAt(sq){return this.b[sq];}
  /* animate: m = move object (rules.js) ; posAfter = Pos sau nước đi */
  animate(m,posAfter,hl,instant){
    const p=this.pcs.get(m.f);
    if(!p){this.set(posAfter,hl);return;}
    const out=[];
    // quân bị ăn
    let capSq=m.t;if(m.fl&1)capSq=(m.p&8)?m.t+16:m.t-16;
    const cp=this.pcs.get(capSq);
    if(cp&&capSq!==m.f){this.pcs.delete(capSq);cp.el.classList.add('cap-out');out.push(cp.el);}
    this.pcs.delete(m.f);
    p.el.classList.remove('dragging');p.el.style.zIndex=5;
    if(instant)p.el.classList.add('noanim');
    this._place(p.el,m.t,false);
    if(instant){void p.el.offsetWidth;p.el.classList.remove('noanim');}
    if(m.pr){p.el.innerHTML=root.Pieces.svg(code(m.pr|(m.p&8)));p.v=m.pr|(m.p&8);}
    this.pcs.set(m.t,p);
    if(m.fl&2){const r=this.pcs.get(m.f+3);if(r){this.pcs.delete(m.f+3);this._place(r.el,m.f+1,false);this.pcs.set(m.f+1,r);}}
    if(m.fl&4){const r=this.pcs.get(m.f-4);if(r){this.pcs.delete(m.f-4);this._place(r.el,m.f-1,false);this.pcs.set(m.f-1,r);}}
    this.b.set(posAfter.b);
    setTimeout(()=>{out.forEach(e=>e.remove());if(p.el)p.el.style.zIndex='';},260);
    this.sel=null;this.tg=[];this.hl=Object.assign({last:null,check:null},hl||{});this._applyHL();this._renderTargets();this.hidePromo();
  }
  /* --- highlight --- */
  setMarks(m){this.marks=m||{};this._applyHL();}
  setHL(hl){this.hl=Object.assign({last:null,check:null},hl||{});this._applyHL();}
  _applyHL(){
    for(const k in this.sqEls){const s=+k,e=this.sqEls[k];
      e.classList.toggle('last',!!(this.hl.last&&(this.hl.last[0]===s||this.hl.last[1]===s)));
      e.classList.toggle('sel',this.sel===s);
      e.classList.toggle('chk',this.hl.check===s);
      e.classList.toggle('mate',this.hl.mate===s);
      e.classList.toggle('win',this.hl.win===s);
      const mk=(this.marks||{})[s]||'';for(const c of ['risk','loose','gain','prs'])e.classList.toggle('mk-'+c,mk===c);
    }
  }
  _renderTargets(){
    for(const k in this.sqEls){const e=this.sqEls[k];e.classList.remove('tg','tgc');}
    for(const t of this.tg){const e=this.sqEls[t.to];if(e)e.classList.add(t.cap?'tgc':'tg');}
    this._applyHL();
  }
  _select(sq){this.sel=sq;this.tg=this.o.targets(sq)||[];this._renderTargets();}
  _deselect(){this.sel=null;this.tg=[];this._renderTargets();}
  clearSel(){this._deselect();}
  /* --- badge phân loại nước đi --- */
  showBadge(sq,cls){this.badge=sq==null||!cls?null:{sq,cls};this._renderBadge();}
  _renderBadge(){
    this.fxL.querySelectorAll('.bdg').forEach(n=>n.remove());
    if(!this.badge)return;const B=BADGES[this.badge.cls];if(!B)return;const d=this.disp(this.badge.sq);
    const n=document.createElement('div');n.className='bdg '+this.badge.cls;n.textContent=B.t;n.style.background=B.c;
    n.style.left=(d.c*12.5+8.2)+'%';n.style.top=(d.r*12.5-1.2)+'%';this.fxL.appendChild(n);
  }
  burst(sq,kind){
    const d=this.disp(sq);const n=document.createElement('div');n.className='burst '+kind;
    n.style.left=(d.c*12.5)+'%';n.style.top=(d.r*12.5)+'%';this.fxL.appendChild(n);setTimeout(()=>n.remove(),1100);
  }
  shake(){this.el.classList.remove('shake');void this.el.offsetWidth;this.el.classList.add('shake');setTimeout(()=>this.el.classList.remove('shake'),700);}
  /* --- nhập liệu --- */
  _sqAt(e){
    const r=this.el.getBoundingClientRect();const x=(e.clientX-r.left)/r.width*8,y=(e.clientY-r.top)/r.height*8;
    if(x<0||y<0||x>=8||y>=8)return -1;return this.fromDisp(Math.floor(x),Math.floor(y));
  }
  _down(e){
    if(this.promoOpen){if(!e.target.closest('.bv-promo'))this.hidePromo();return;}
    const sq=this._sqAt(e);if(sq<0)return;
    if(e.button===2||(this.drawMode&&e.button===0)){this._arrowStart(e,sq);return;}
    if(e.button===0&&!this.drawMode)this.clearUserArrows();
    if(e.button!==0)return;
    if(!this.drawMode&&this.o.onLongPress&&e.pointerType==='touch'){   // giữ 0.4s không di chuyển → bật chế độ vẽ mũi tên, ô này là điểm đầu
      clearTimeout(this.lpT);this.lp={sx:e.clientX,sy:e.clientY,id:e.pointerId};
      this.lpT=setTimeout(()=>{if(!this.lp)return;this.lp=null;
        if(this.drag){const p=this.pcs.get(this.drag.sq);if(p){p.el.classList.remove('dragging');this._place(p.el,this.drag.sq,false);}try{this.el.releasePointerCapture(this.drag.id);}catch(_){}this.drag=null;}
        this._deselect();this.o.onLongPress(sq);},400);
    }
    if(this.o.disabled())return;
    if(this.sel!==null){
      const t=this.tg.find(x=>x.to===sq);
      if(t){this._tryMove(this.sel,t);return;}
    }
    if(this.o.canSelect(sq)){
      const wasSel=this.sel===sq;this._select(sq);
      this.drag={sq,id:e.pointerId,sx:e.clientX,sy:e.clientY,moved:false,wasSel};
      try{this.el.setPointerCapture(e.pointerId);}catch(_){}
    }else this._deselect();
  }
  _move(e){
    if(this.lp&&Math.hypot(e.clientX-this.lp.sx,e.clientY-this.lp.sy)>8){clearTimeout(this.lpT);this.lp=null;}
    if(this.arrowDrag){this._arrowMove(e);return;}
    const d=this.drag;if(!d||d.id!==e.pointerId)return;
    if(!d.moved&&Math.hypot(e.clientX-d.sx,e.clientY-d.sy)<5)return;
    const p=this.pcs.get(d.sq);if(!p)return;
    if(!d.moved){d.moved=true;p.el.classList.add('dragging');}
    const r=this.el.getBoundingClientRect(),sz=r.width/8;
    p.el.style.transform='translate('+(e.clientX-r.left-sz/2)+'px,'+(e.clientY-r.top-sz/2)+'px)';
  }
  _up(e,cancel){
    clearTimeout(this.lpT);this.lp=null;
    if(this.arrowDrag){this._arrowEnd(e,cancel);return;}
    const d=this.drag;if(!d||d.id!==e.pointerId)return;this.drag=null;
    try{this.el.releasePointerCapture(e.pointerId);}catch(_){}
    const p=this.pcs.get(d.sq);
    if(d.moved&&p){
      p.el.classList.remove('dragging');
      const tsq=cancel?-1:this._sqAt(e);const t=this.tg.find(x=>x.to===tsq);
      if(t){this._tryMove(d.sq,t);}
      else{this._place(p.el,d.sq,false);}
    }else if(d.wasSel){this._deselect();}
  }
  _tryMove(from,t){
    if(t.promo){this.showPromo(from,t.to);return;}
    this.sel=null;this.tg=[];this._renderTargets();
    this.o.onMove(from,t.to,0);
  }
  showPromo(from,to){
    const col=this.o.moverColor();const d=this.disp(to);const top=d.r===0;
    this.promoOpen={from,to};const t0=performance.now();this.promoL.hidden=false;this.promoL.innerHTML='';
    const order=[5,4,3,2]; // Q R B N
    order.forEach((t,i)=>{
      const b=document.createElement('button');b.className='pc-opt';b.type='button';
      const row=top?i:7-i;
      b.style.left=d.c*12.5+'%';b.style.top=row*12.5+'%';
      b.innerHTML=root.Pieces.svg((col?'b':'w')+TN[t]);
      b.onclick=ev=>{ev.stopPropagation();if(performance.now()-t0<450)return;this.hidePromo();this.sel=null;this.tg=[];this._renderTargets();this.o.onMove(from,to,t);};
      this.promoL.appendChild(b);
    });
    const x=document.createElement('button');x.type='button';x.className='pc-x';x.textContent='×';
    x.style.left=d.c*12.5+'%';x.style.top=(top?4:3)*12.5+'%';x.onclick=ev=>{ev.stopPropagation();if(performance.now()-t0<450)return;this.hidePromo();this._place(this.pcs.get(from).el,from,false);};
    this.promoL.appendChild(x);
  }
  hidePromo(){this.promoOpen=null;this.promoL.hidden=true;this.promoL.innerHTML='';}
  /* --- mũi tên --- */
  setDrawMode(on){this.pendArrow=null;this.drawMode=!!on;this.el.classList.toggle('drawmode',!!on);if(on){this._deselect();}}
  _center(sq){const d=this.disp(sq);return {x:d.c*100+50,y:d.r*100+50};}
  _commitArrow(from,to,type,color){
    if(to===from||to<0)return;
    color=color||this._newColor();
    const arrow={f:from,t:to,color,type};
    const i=this.arrows.findIndex(x=>x.f===arrow.f&&x.t===arrow.t);
    if(i>=0)this.arrows.splice(i,1);else this.arrows.push(arrow);
    this._rebuildGhosts();
    if(this.o.onArrowsChange)this.o.onArrowsChange(this.arrows.length);
  }
  _typeColorAt(sq){const g=this.ghosts[sq];if(g)return {type:g.type,color:g.color};const v=this.b[sq];return v?{type:TN[v&7],color:this._newColor()}:{type:null,color:null};}
  _arrowStart(e,sq){
    e.preventDefault();
    if(this.drawMode&&e.button===0&&this.pendArrow!=null){   // chế độ chạm-chạm: đã chọn ô đầu, giờ chạm ô đích
      const from=this.pendArrow;this.pendArrow=null;
      if(sq!==from){const tc=this._typeColorAt(from);this._commitArrow(from,sq,tc.type,tc.color);}
      this.renderArrows();return;
    }
    let type=null,color=null;
    const g=this.ghosts[sq];
    if(g){type=g.type;color=g.color;}
    else{const v=this.b[sq];if(v){type=TN[v&7];color=this._newColor();}}
    this.arrowDrag={from:sq,id:e.pointerId,type,color,to:sq,touch:e.pointerType==='touch',sx:e.clientX,sy:e.clientY,moved:false};
    try{this.el.setPointerCapture(e.pointerId);}catch(_){}
  }
  _newColor(){
    const used=new Set(this.arrows.map(a=>a.color));
    const free=ARROW_COLORS.filter(c=>!used.has(c));
    const src=free.length?free:ARROW_COLORS;return src[Math.floor(Math.random()*src.length)];
  }
  _sqAtArrow(e){   // ngón tay che ô đích → trên cảm ứng lấy điểm nằm cao hơn ngón ~0.6 ô (có mũi tên xem trước)
    const a=this.arrowDrag;
    if(a&&a.touch&&a.moved){const r=this.el.getBoundingClientRect();return this._sqAt({clientX:e.clientX,clientY:e.clientY-r.width/8*0.6});}
    return this._sqAt(e);
  }
  _arrowMove(e){
    const a=this.arrowDrag;if(!a)return;
    if(!a.moved&&Math.hypot(e.clientX-a.sx,e.clientY-a.sy)>8)a.moved=true;
    const sq=this._sqAtArrow(e);if(sq<0||sq===a.to)return;a.to=sq;this.renderArrows();
  }
  _arrowEnd(e,cancel){
    const a=this.arrowDrag;this.arrowDrag=null;
    try{this.el.releasePointerCapture(e.pointerId);}catch(_){}
    if(!a||cancel){this.renderArrows();return;}
    if(this.drawMode&&!a.moved&&a.to===a.from){   // chạm 1 lần = chọn ô đầu, chạm tiếp ô đích để vẽ
      this.pendArrow=this.pendArrow===a.from?null:a.from;this.renderArrows();return;
    }
    const sq=this._sqAtArrow(e);const to=sq<0?a.to:sq;
    if(to!==a.from&&to>=0){
      const color=a.color||this._newColor();
      const arrow={f:a.from,t:to,color,type:a.type};
      // nếu đã có đúng mũi tên này → bỏ (toggle)
      const i=this.arrows.findIndex(x=>x.f===arrow.f&&x.t===arrow.t);
      if(i>=0)this.arrows.splice(i,1);else this.arrows.push(arrow);
      this._rebuildGhosts();
      if(this.o.onArrowsChange)this.o.onArrowsChange(this.arrows.length);
    }
    this.renderArrows();
  }
  _rebuildGhosts(){this.ghosts={};for(const a of this.arrows)if(a.type)this.ghosts[a.t]={type:a.type,color:a.color};}
  undoArrow(){this.arrows.pop();this._rebuildGhosts();this.renderArrows();if(this.o.onArrowsChange)this.o.onArrowsChange(this.arrows.length);}
  clearUserArrows(){if(!this.arrows.some(a=>!a.sys))return;this.arrows=this.arrows.filter(a=>a.sys);this._rebuildGhosts();this.renderArrows();if(this.o.onArrowsChange)this.o.onArrowsChange(this.arrows.length);}
  clearArrows(){this.pendArrow=null;if(!this.arrows.length&&!this.arrowDrag)return;this.arrows=[];this.ghosts={};this.renderArrows();if(this.o.onArrowsChange)this.o.onArrowsChange(0);}
  addArrow(f,t,color,type){this.arrows.push({f,t,color,type:type||null,sys:true});this.renderArrows();}
  removeSysArrows(){this.arrows=this.arrows.filter(a=>!a.sys);this.renderArrows();}
  _arrowPts(a){
    const A=this._center(a.f),B=this._center(a.t);
    const df=Math.abs((a.t&7)-(a.f&7)),dr=Math.abs((a.t>>4)-(a.f>>4));
    if(a.type==='N'&&((df===1&&dr===2)||(df===2&&dr===1))){
      const C=df>dr?{x:B.x,y:A.y}:{x:A.x,y:B.y};
      return [A,C,B];
    }
    return [A,B];
  }
  _arrowSVG(a,alpha){
    const pts=this._arrowPts(a);const n=pts.length;
    const last=pts[n-1],prev=pts[n-2];let ux=last.x-prev.x,uy=last.y-prev.y;const L=Math.hypot(ux,uy)||1;ux/=L;uy/=L;
    const fx=pts[1].x-pts[0].x,fy=pts[1].y-pts[0].y,FL=Math.hypot(fx,fy)||1;
    const hl=36,hw=27,sw=15;
    const tip={x:last.x-ux*4,y:last.y-uy*4};
    const base={x:tip.x-ux*hl,y:tip.y-uy*hl};
    const start={x:pts[0].x+fx/FL*18,y:pts[0].y+fy/FL*18};
    const sp=[start].concat(pts.slice(1,n-1),[{x:base.x+ux*6,y:base.y+uy*6}]);
    const d='M'+sp.map(p=>p.x.toFixed(1)+' '+p.y.toFixed(1)).join(' L');
    const nx=-uy,ny=ux;
    const head=[tip,{x:base.x+nx*hw,y:base.y+ny*hw},{x:base.x-nx*hw,y:base.y-ny*hw}].map(p=>p.x.toFixed(1)+','+p.y.toFixed(1)).join(' ');
    return '<g opacity="'+alpha+'">'+
      '<path d="'+d+'" fill="none" stroke="#0a0a0a" stroke-opacity=".6" stroke-width="'+(sw+8)+'" stroke-linejoin="round" stroke-linecap="round"/>'+
      '<polygon points="'+head+'" fill="#0a0a0a" fill-opacity=".6" stroke="#0a0a0a" stroke-opacity=".6" stroke-width="8" stroke-linejoin="round"/>'+
      '<path d="'+d+'" fill="none" stroke="'+a.color+'" stroke-width="'+sw+'" stroke-linejoin="round" stroke-linecap="round"/>'+
      '<polygon points="'+head+'" fill="'+a.color+'" stroke="'+a.color+'" stroke-width="2" stroke-linejoin="round"/></g>';
  }
  renderArrows(){
    let s='';for(const a of this.arrows)s+=this._arrowSVG(a,.92);
    const d=this.arrowDrag;
    if(d&&d.to!==d.from)s+=this._arrowSVG({f:d.from,t:d.to,type:d.type,color:d.color||'#9aa0a6'},.6);
    if(this.pendArrow!=null){const c=this._center(this.pendArrow);s+='<circle cx="'+c.x+'" cy="'+c.y+'" r="44" fill="#ffb02033" stroke="#ffb020" stroke-width="7"/>';}
    this.aL.innerHTML=s;
  }
}
root.BoardView=BoardView;root.BADGES=BADGES;root.pieceCode=code;
})(typeof self!=='undefined'?self:this);
