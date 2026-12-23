/* ===== CoachFace: ONE professional coach portrait, drawn from scratch =====
   Smooth bezier silhouette (no jagged edges) + soft gradient lighting + a faint low-poly facet layer clipped inside.
   Coach Anton Petrov: silver hair, gold glasses, charcoal blazer, burgundy tie, knight pin. Expressions swap the feature layer only. */
(function(root){
'use strict';
const W=200,H=230;
function rng(seed){return function(){seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
function circum(a,b,c){
  const ax=a[0],ay=a[1],bx=b[0],by=b[1],cx=c[0],cy=c[1];
  const d=2*(ax*(by-cy)+bx*(cy-ay)+cx*(ay-by));if(!d)return {x:0,y:0,r2:Infinity};
  const a2=ax*ax+ay*ay,b2=bx*bx+by*by,c2=cx*cx+cy*cy;
  const ux=(a2*(by-cy)+b2*(cy-ay)+c2*(ay-by))/d,uy=(a2*(cx-bx)+b2*(ax-cx)+c2*(bx-ax))/d;
  return {x:ux,y:uy,r2:(ax-ux)*(ax-ux)+(ay-uy)*(ay-uy)};
}
function delaunay(pts){
  const n=pts.length,P=pts.concat([[-1e5,-1e5],[1e5,-1e5],[0,1e5]]);
  let tris=[{v:[n,n+1,n+2],c:circum(P[n],P[n+1],P[n+2])}];
  for(let i=0;i<n;i++){
    const p=P[i],bad=[],keep=[];
    for(const t of tris){const dx=p[0]-t.c.x,dy=p[1]-t.c.y;(dx*dx+dy*dy<t.c.r2-1e-9?bad:keep).push(t);}
    const edges=new Map();
    for(const t of bad)for(let e=0;e<3;e++){const a=t.v[e],b=t.v[(e+1)%3],k=a<b?a+','+b:b+','+a;const o=edges.get(k);if(o)o.n++;else edges.set(k,{a,b,n:1});}
    for(const e of edges.values())if(e.n===1)keep.push({v:[e.a,e.b,i],c:circum(P[e.a],P[e.b],p)});
    tris=keep;
  }
  return tris.filter(t=>t.v.every(v=>v<n)).map(t=>t.v);
}
/* ---- silhouette shapes (smooth) ---- */
const D={
  blazer:'M2 230C4 198 32 178 76 166L100 190L124 166C168 178 196 198 198 230Z',
  neck:'M84 134Q84 158 86 166L100 180L114 166Q116 158 116 134Z',
  head:'M100 34C128 34 146 54 146 84C146 112 138 134 122 147C112 154 88 154 78 147C62 134 54 112 54 84C54 54 72 34 100 34Z',
  hair:'M52 98C45 72 51 48 67 37C77 22 100 15 123 19C145 23 157 44 153 72C152 82 151 90 149 98C148 84 143 73 135 66C125 58 112 59 100 56C87 55 74 60 67 70C59 78 55 87 52 98Z',
  earL:'M55 90C47 88 46 102 51 110C54 114 57 110 57 106Z',earR:'M145 90C153 88 154 102 149 110C146 114 143 110 143 106Z'
};
const CLIP='<clipPath id="cfclip"><path d="'+D.blazer+'"/><path d="'+D.neck+'"/><path d="'+D.head+'"/><path d="'+D.hair+'"/></clipPath>';
const PERSONAS={coach:{key:'coach',name:'Coach Anton',full:'Anton Petrov',title:{en:'Tournament coach · 30 years over the board',vi:'Huấn luyện viên · 30 năm thi đấu'}}};
const EXPR={
  neutral:{o:1,brow:[0,0],mouth:'neutral',look:0},
  happy:{o:.9,brow:[-1,1],mouth:'smile',blush:1},
  grin:{o:.8,brow:[-3,1.5],mouth:'grin',blush:1},
  worried:{o:1.15,brow:[-3,4],mouth:'frownS',sweat:1},
  shocked:{o:1.3,brow:[-6,0],mouth:'o'},
  smug:{o:.62,brow:[1,-2.5],mouth:'smirk',look:2},
  sad:{o:.85,brow:[1,5],mouth:'frown'},
  think:{o:.95,brow:[-2,-1],mouth:'think',look:4},
  wow:{o:1.25,brow:[-5,1],mouth:'grin',blush:1,stars:1}
};
let meshSvg=null;
function buildMesh(){
  const rnd=rng(7),pts=[];
  for(let y=-6;y<=H+6;y+=15)for(let x=-6;x<=W+6;x+=15)pts.push([x+(rnd()-.5)*9,y+(rnd()-.5)*9]);
  [[78,92],[122,92],[100,108],[100,122],[70,112],[130,112]].forEach(c=>{for(let a=0;a<6;a++)pts.push([c[0]+Math.cos(a*1.05)*9,c[1]+Math.sin(a*1.05)*7]);});
  const tris=delaunay(pts);let s='';
  for(const t of tris){
    const a=pts[t[0]],b=pts[t[1]],c=pts[t[2]],cx=(a[0]+b[0]+c[0])/3,cy=(a[1]+b[1]+c[1])/3;
    // light from upper-left: facets facing it are lighter
    let k=((cx+cy*.8)/(W+H*.8)-.5)*-1.1+(rnd()-.5)*.55;
    const op=Math.min(.16,Math.abs(k)*.2);
    if(op<.012)continue;
    s+='<polygon points="'+a[0].toFixed(1)+','+a[1].toFixed(1)+' '+b[0].toFixed(1)+','+b[1].toFixed(1)+' '+c[0].toFixed(1)+','+c[1].toFixed(1)+'" fill="'+(k>0?'#fff':'#000')+'" fill-opacity="'+op.toFixed(3)+'"/>';
  }
  meshSvg=s;return s;
}
const f1=n=>n.toFixed(1);
function mouth(type){
  const lip='#a4474c',dark='#5a1f27',teeth='#f7f3ec';
  const st=(d)=>'<path d="'+d+'" fill="none" stroke="'+lip+'" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>';
  switch(type){
    case 'smile':return st('M90 122Q100 131 110 122');
    case 'grin':return '<path d="M87 118Q100 135 113 118Q100 123 87 118Z" fill="'+dark+'"/><path d="M89.5 119.2Q100 123.5 110.5 119.2Q100 128.5 89.5 119.2Z" fill="'+teeth+'"/>';
    case 'frown':return st('M90 127Q100 118 110 127');
    case 'frownS':return st('M91 126Q100 120 109 126');
    case 'o':return '<ellipse cx="100" cy="124" rx="4.6" ry="6.2" fill="'+dark+'"/><ellipse cx="100" cy="122" rx="2.8" ry="1.6" fill="#7b3a40"/>';
    case 'smirk':return st('M90 124Q101 125 112 117');
    case 'think':return st('M92 124L108 121.5');
    case 'talkA':return '<path d="M91 118Q100 115.5 109 118Q108 131 100 131Q92 131 91 118Z" fill="'+dark+'"/><path d="M93 118.4Q100 116.4 107 118.4L106.6 121Q100 119.6 93.4 121Z" fill="'+teeth+'"/>';
    case 'talkB':return '<path d="M92 119Q100 117 108 119Q107 126 100 126Q93 126 92 119Z" fill="'+dark+'"/>';
    default:return st('M91 124Q100 126 109 124');
  }
}
function features(expr,talk){
  const E=EXPR[expr]||EXPR.neutral;let s='';
  // nose
  s+='<path d="M100 100Q94 111 96 115Q100 118 105 115Q106 111 100 100Z" fill="rgba(120,60,30,.13)"/><path d="M96.5 115.5Q100 117.5 104.5 115.5" stroke="rgba(90,40,20,.35)" stroke-width="1.6" fill="none" stroke-linecap="round"/><path d="M101.5 103Q104 109 103 112" stroke="rgba(255,255,255,.28)" stroke-width="1.6" fill="none" stroke-linecap="round"/>';
  if(E.blush)s+='<ellipse cx="68" cy="115" rx="9" ry="5.5" fill="rgba(235,110,100,.24)"/><ellipse cx="132" cy="115" rx="9" ry="5.5" fill="rgba(235,110,100,.24)"/>';
  // eyes (inside round glasses)
  const o=E.o,lk=E.look||0;let eyes='';
  [78,122].forEach(cx=>{
    const cy=92,up=7.5*o,dn=5*Math.min(o,1.1);
    const shape='M'+(cx-9.5)+' '+cy+'Q'+cx+' '+f1(cy-up)+' '+(cx+9.5)+' '+cy+'Q'+cx+' '+f1(cy+dn)+' '+(cx-9.5)+' '+cy+'Z';
    eyes+='<g class="eye"><path d="'+shape+'" fill="#f8f5f1"/><clipPath id="ce'+cx+'"><path d="'+shape+'"/></clipPath><g clip-path="url(#ce'+cx+')"><circle cx="'+(cx+lk)+'" cy="'+(cy-.4)+'" r="4.6" fill="#4b88b3"/><circle cx="'+(cx+lk)+'" cy="'+(cy-.4)+'" r="2.2" fill="#0f1620"/><circle cx="'+(cx+lk+1.6)+'" cy="'+(cy-2.2)+'" r="1.2" fill="#fff"/></g>'+
      '<path d="M'+(cx-10)+' '+cy+'Q'+cx+' '+f1(cy-up-1.6)+' '+(cx+10)+' '+cy+'" fill="none" stroke="#2a2233" stroke-width="1.9" stroke-linecap="round"/></g>';
  });
  s+='<g class="eyes">'+eyes+'</g>';
  // brows (dark, above the frames)
  const [dy,tilt]=E.brow;
  [[78,-1],[122,1]].forEach(([cx,side])=>{
    const by=74+dy,ox=cx+side*14,ix=cx-side*11;
    const oy=by+tilt*.5*((expr==='smug'&&side===1)?-2:1),iy=by-tilt*.7;
    s+='<path d="M'+f1(ox)+' '+f1(oy+1)+'Q'+f1((ox+ix)/2)+' '+f1(Math.min(oy,iy)-4.5+dy*.2)+' '+f1(ix)+' '+f1(iy)+'" fill="none" stroke="#2a2124" stroke-width="4.2" stroke-linecap="round"/>';
  });
  // round glasses
  s+='<g fill="rgba(190,225,255,.12)" stroke="#1f2430" stroke-width="2.4"><circle cx="78" cy="92" r="14"/><circle cx="122" cy="92" r="14"/></g>'+
     '<path d="M92 90Q100 85 108 90M64 88L53 84M136 88L147 84" fill="none" stroke="#1f2430" stroke-width="2.4" stroke-linecap="round"/>'+
     '<path d="M69 84Q73 81 78 80.5M113 84Q117 81 122 80.5" stroke="rgba(255,255,255,.6)" stroke-width="1.6" fill="none" stroke-linecap="round"/>';
  // goatee (static, behind the mouth)
  s+='<path d="M84 117Q92 111 100 114.5Q108 111 116 117Q108 119.5 100 118Q92 119.5 84 117Z" fill="#2a2124"/>'+
     '<path d="M89 135Q100 130 111 135Q112 147 100 153Q88 147 89 135Z" fill="#2a2124"/><path d="M95 135Q100 133 105 135" stroke="rgba(255,255,255,.12)" stroke-width="1.4" fill="none"/>';
  s+=mouth(talk||E.mouth);
  if(E.sweat)s+='<path d="M149 68Q154 78 149 84Q144 78 149 68Z" fill="rgba(140,200,255,.9)" stroke="#fff" stroke-width=".6"/>';
  if(E.stars){const st=(x,y,r)=>'<path d="M'+x+' '+(y-r)+'L'+(x+r*.3)+' '+(y-r*.3)+'L'+(x+r)+' '+y+'L'+(x+r*.3)+' '+(y+r*.3)+'L'+x+' '+(y+r)+'L'+(x-r*.3)+' '+(y+r*.3)+'L'+(x-r)+' '+y+'L'+(x-r*.3)+' '+(y-r*.3)+'Z" fill="#ffd84a"/>';s+=st(32,48,9)+st(170,38,11)+st(166,112,7)+st(26,100,6);}
  return s;
}
function svg(pk,expr,talk){
  const mesh=meshSvg||buildMesh();
  return '<svg class="cface" viewBox="0 0 '+W+' '+H+'" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Coach Anton">'+
   '<defs><radialGradient id="cfbg" cx="50%" cy="34%" r="80%"><stop offset="0" stop-color="#3b6f73"/><stop offset="1" stop-color="#16282f"/></radialGradient>'+
   '<linearGradient id="cfskin" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbdcc3"/><stop offset=".55" stop-color="#f0c3a3"/><stop offset="1" stop-color="#d9a07f"/></linearGradient>'+
   '<linearGradient id="cfhair" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5a4742"/><stop offset=".55" stop-color="#33282a"/><stop offset="1" stop-color="#1c1517"/></linearGradient>'+
   '<linearGradient id="cfsuit" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3b5aa8"/><stop offset=".6" stop-color="#4a3f94"/><stop offset="1" stop-color="#2a2466"/></linearGradient><linearGradient id="cftee" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1fb0b8"/><stop offset="1" stop-color="#13757f"/></linearGradient>'+
   '<radialGradient id="cfhl" cx="35%" cy="30%" r="55%"><stop offset="0" stop-color="#fff" stop-opacity=".30"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>'+
   '<radialGradient id="cfsh" cx="80%" cy="62%" r="55%"><stop offset="0" stop-color="#3a1a10" stop-opacity=".30"/><stop offset="1" stop-color="#3a1a10" stop-opacity="0"/></radialGradient>'+CLIP+'</defs>'+
   '<rect width="'+W+'" height="'+H+'" fill="url(#cfbg)"/>'+
   '<g opacity=".07" fill="#fff"><rect x="0" y="150" width="40" height="40"/><rect x="80" y="150" width="40" height="40"/><rect x="160" y="150" width="40" height="40"/><rect x="40" y="190" width="40" height="40"/><rect x="120" y="190" width="40" height="40"/></g>'+
   // body
   '<g class="cfig">'+
   '<path d="'+D.blazer+'" fill="url(#cfsuit)"/>'+
   '<path d="M76 166L100 206L124 166L100 190Z" fill="url(#cftee)"/><path d="M76 166Q92 192 100 206L84 222Q60 200 50 178Z" fill="#2e3f80"/><path d="M124 166Q108 192 100 206L116 222Q140 200 150 178Z" fill="#232f66"/>'+
   '<path d="M118 196L132 214" stroke="rgba(255,255,255,.12)" stroke-width="2"/>'+
   // neck + ears + head
   '<path d="'+D.neck+'" fill="#dca883"/><path d="M84 140Q100 160 116 140L116 130L84 130Z" fill="rgba(60,25,10,.25)"/>'+
   '<path d="'+D.earL+'" fill="#e7b995"/><path d="'+D.earR+'" fill="#d2a07c"/>'+
   '<path d="'+D.head+'" fill="url(#cfskin)"/><path d="'+D.head+'" fill="url(#cfhl)"/><path d="'+D.head+'" fill="url(#cfsh)"/>'+
   '<path d="'+D.hair+'" fill="url(#cfhair)"/>'+
   '<path d="M68 44C68 30 84 20 104 20C93 27 86 35 83 46Z" fill="#8a7068" fill-opacity=".45"/>'+
   '<path d="M66 50Q92 26 128 24M62 62Q96 40 144 46M58 77Q92 56 149 62" fill="none" stroke="#a08a82" stroke-opacity=".45" stroke-width="2.2" stroke-linecap="round"/>'+
   '<path d="M54 96L56 110L61 102L60 86Z" fill="#2a2124"/><path d="M150 96L148 110L143 102L144 86Z" fill="#201a1c"/>'+
   // faint low-poly facets clipped inside the smooth silhouette
   '<g clip-path="url(#cfclip)">'+mesh+'</g>'+
   '<g class="cfeat">'+features(expr||'neutral',talk)+'</g></g></svg>';
}
function setExpr(el,pk,expr,talk){const g=el&&el.querySelector('.cfeat');if(g)g.innerHTML=features(expr||'neutral',talk);}
root.CoachFace={svg,setExpr,PERSONAS,EXPR};
})(typeof self!=='undefined'?self:this);
