/* ===== Chess rules (0x88) – dùng chung cho UI, worker dự phòng, test ===== */
(function(root){
'use strict';
const P=1,N=2,B=3,R=4,Q=5,K=6;
const VAL=[0,1,3,3,5,9,0];
const FILES='abcdefgh';
const sqName=s=>FILES[s&7]+((s>>4)+1);
const sqIdx=n=>(n.charCodeAt(1)-49)*16+(n.charCodeAt(0)-97);
const OFF_N=[-33,-31,-18,-14,14,18,31,33],OFF_K=[-17,-16,-15,-1,1,15,16,17],OFF_B=[-17,-15,15,17],OFF_R=[-16,-1,1,16];
const CM=new Uint8Array(128).fill(15);
CM[0]=13;CM[4]=12;CM[7]=14;CM[112]=7;CM[116]=3;CM[119]=11;
const PL=['','n','b','r','q'];
function mk(f,t,p,c,pr,fl){return {f,t,p,c,pr,fl};}
const START='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

class Pos{
  constructor(){this.b=new Int8Array(128);this.turn=0;this.cast=0;this.ep=-1;this.half=0;this.full=1;this.ks=[4,116];this.st=[];}
  static start(){return Pos.fromFEN(START);}
  static fromFEN(fen){
    const p=new Pos();const parts=fen.trim().split(/\s+/);const rows=parts[0].split('/');
    for(let r=0;r<8;r++){let f=0;for(const ch of rows[r]){
      if(ch>='1'&&ch<='8')f+=+ch;else{const lo=ch.toLowerCase();const t='pnbrqk'.indexOf(lo)+1;const col=ch===lo?1:0;const sq=(7-r)*16+f;p.b[sq]=t|(col<<3);if(t===K)p.ks[col]=sq;f++;}}}
    p.turn=parts[1]==='b'?1:0;const c=parts[2]||'-';
    p.cast=(c.includes('K')?1:0)|(c.includes('Q')?2:0)|(c.includes('k')?4:0)|(c.includes('q')?8:0);
    p.ep=(parts[3]&&parts[3]!=='-')?sqIdx(parts[3]):-1;p.half=+parts[4]||0;p.full=+parts[5]||1;return p;
  }
  toFEN(){
    let s='';
    for(let r=7;r>=0;r--){let e=0;for(let f=0;f<8;f++){const v=this.b[r*16+f];if(!v){e++;continue;}if(e){s+=e;e=0;}const ch='pnbrqk'[(v&7)-1];s+=(v&8)?ch:ch.toUpperCase();}if(e)s+=e;if(r)s+='/';}
    const c=(this.cast&1?'K':'')+(this.cast&2?'Q':'')+(this.cast&4?'k':'')+(this.cast&8?'q':'');
    return s+' '+(this.turn?'b':'w')+' '+(c||'-')+' '+(this.ep>=0?sqName(this.ep):'-')+' '+this.half+' '+this.full;
  }
  key(){return this.toFEN().split(' ').slice(0,4).join(' ');}
  clone(){const p=new Pos();p.b.set(this.b);p.turn=this.turn;p.cast=this.cast;p.ep=this.ep;p.half=this.half;p.full=this.full;p.ks=[this.ks[0],this.ks[1]];return p;}
  attacked(sq,by){
    const b=this.b,cb=by<<3;let s;
    if(by===0){s=sq-15;if(!(s&0x88)&&b[s]===P)return true;s=sq-17;if(!(s&0x88)&&b[s]===P)return true;}
    else{s=sq+15;if(!(s&0x88)&&b[s]===(P|8))return true;s=sq+17;if(!(s&0x88)&&b[s]===(P|8))return true;}
    for(let i=0;i<8;i++){s=sq+OFF_N[i];if(!(s&0x88)&&b[s]===(N|cb))return true;}
    for(let i=0;i<8;i++){s=sq+OFF_K[i];if(!(s&0x88)&&b[s]===(K|cb))return true;}
    for(let i=0;i<4;i++){const o=OFF_B[i];s=sq+o;while(!(s&0x88)){const v=b[s];if(v){if(v===(B|cb)||v===(Q|cb))return true;break;}s+=o;}}
    for(let i=0;i<4;i++){const o=OFF_R[i];s=sq+o;while(!(s&0x88)){const v=b[s];if(v){if(v===(R|cb)||v===(Q|cb))return true;break;}s+=o;}}
    return false;
  }
  inCheck(){return this.attacked(this.ks[this.turn],1-this.turn);}
  pseudo(caps){
    const out=[],b=this.b,us=this.turn,cb=us<<3;
    for(let s=0;s<128;s++){
      if(s&0x88){s+=7;continue;}
      const v=b[s];if(!v||(v&8)!==cb)continue;const t=v&7;
      if(t===P){
        const dir=us?-16:16,startR=us?6:1,promoR=us?1:6,r=s>>4;let to=s+dir;
        if(!b[to]&&!(caps&&r!==promoR)){
          if(r===promoR){for(const pr of [Q,R,B,N])out.push(mk(s,to,v,0,pr,0));}
          else{out.push(mk(s,to,v,0,0,0));if(r===startR&&!b[to+dir])out.push(mk(s,to+dir,v,0,0,8));}
        }
        for(const d of [dir-1,dir+1]){
          to=s+d;if(to&0x88)continue;const c=b[to];
          if(c&&(c&8)!==cb){if(r===promoR){for(const pr of [Q,R,B,N])out.push(mk(s,to,v,c,pr,0));}else out.push(mk(s,to,v,c,0,0));}
          else if(!c&&to===this.ep)out.push(mk(s,to,v,P|((1-us)<<3),0,1));
        }
      }else if(t===N||t===K){
        const offs=t===N?OFF_N:OFF_K;
        for(let i=0;i<8;i++){const to=s+offs[i];if(to&0x88)continue;const c=b[to];if(!c){if(!caps)out.push(mk(s,to,v,0,0,0));}else if((c&8)!==cb)out.push(mk(s,to,v,c,0,0));}
        if(t===K&&!caps){
          if(us===0&&s===4){
            if((this.cast&1)&&!b[5]&&!b[6]&&b[7]===R&&!this.attacked(4,1)&&!this.attacked(5,1))out.push(mk(4,6,v,0,0,2));
            if((this.cast&2)&&!b[3]&&!b[2]&&!b[1]&&b[0]===R&&!this.attacked(4,1)&&!this.attacked(3,1))out.push(mk(4,2,v,0,0,4));
          }else if(us===1&&s===116){
            if((this.cast&4)&&!b[117]&&!b[118]&&b[119]===(R|8)&&!this.attacked(116,0)&&!this.attacked(117,0))out.push(mk(116,118,v,0,0,2));
            if((this.cast&8)&&!b[115]&&!b[114]&&!b[113]&&b[112]===(R|8)&&!this.attacked(116,0)&&!this.attacked(115,0))out.push(mk(116,114,v,0,0,4));
          }
        }
      }else{
        const bi=t===B||t===Q,ri=t===R||t===Q;
        if(bi)for(let i=0;i<4;i++){const o=OFF_B[i];let to=s+o;while(!(to&0x88)){const c=b[to];if(!c){if(!caps)out.push(mk(s,to,v,0,0,0));}else{if((c&8)!==cb)out.push(mk(s,to,v,c,0,0));break;}to+=o;}}
        if(ri)for(let i=0;i<4;i++){const o=OFF_R[i];let to=s+o;while(!(to&0x88)){const c=b[to];if(!c){if(!caps)out.push(mk(s,to,v,0,0,0));}else{if((c&8)!==cb)out.push(mk(s,to,v,c,0,0));break;}to+=o;}}
      }
    }
    return out;
  }
  make(m){
    const b=this.b,us=this.turn;
    this.st.push({cast:this.cast,ep:this.ep,half:this.half,k0:this.ks[0],k1:this.ks[1]});
    b[m.t]=m.pr?(m.pr|(us<<3)):m.p;b[m.f]=0;
    if(m.fl&1)b[m.t+(us===0?-16:16)]=0;
    if(m.fl&2){b[m.f+1]=b[m.f+3];b[m.f+3]=0;}
    if(m.fl&4){b[m.f-1]=b[m.f-4];b[m.f-4]=0;}
    if((m.p&7)===K)this.ks[us]=m.t;
    this.cast&=CM[m.f]&CM[m.t];
    this.ep=-1;
    if(m.fl&8){const ep=(m.f+m.t)>>1,en=P|((1-us)<<3);
      if((!((m.t-1)&0x88)&&b[m.t-1]===en)||(!((m.t+1)&0x88)&&b[m.t+1]===en))this.ep=ep;}
    if((m.p&7)===P||m.c)this.half=0;else this.half++;
    if(us===1)this.full++;
    this.turn^=1;
  }
  unmake(m){
    const b=this.b,s=this.st.pop();this.turn^=1;const us=this.turn;
    this.cast=s.cast;this.ep=s.ep;this.half=s.half;this.ks[0]=s.k0;this.ks[1]=s.k1;
    b[m.f]=m.p;
    if(m.fl&1){b[m.t]=0;b[m.t+(us===0?-16:16)]=m.c;}else b[m.t]=m.c;
    if(m.fl&2){b[m.f+3]=b[m.f+1];b[m.f+1]=0;}
    if(m.fl&4){b[m.f-4]=b[m.f-1];b[m.f-1]=0;}
    if(us===1)this.full--;
  }
  legal(caps){
    const ps=this.pseudo(caps),out=[],us=this.turn;
    for(const m of ps){this.make(m);if(!this.attacked(this.ks[us],1-us))out.push(m);this.unmake(m);}
    return out;
  }
  uci(m){return sqName(m.f)+sqName(m.t)+(m.pr?PL[m.pr-1]:'');}
  fromUci(u){return this.legal().find(m=>this.uci(m)===u)||null;}
  san(m,suffix=true,legal){
    const t=m.p&7;let s;
    if(m.fl&2)s='O-O';else if(m.fl&4)s='O-O-O';
    else{
      if(t===P){s=m.c?FILES[m.f&7]+'x'+sqName(m.t):sqName(m.t);if(m.pr)s+='='+'NBRQ'[m.pr-2];}
      else{
        s='NBRQK'[t-2];
        const lg=legal||this.legal();let amb=false,sf=false,sr=false;
        for(const o of lg){if(o!==m&&o.t===m.t&&o.p===m.p&&o.f!==m.f){amb=true;if((o.f&7)===(m.f&7))sf=true;if((o.f>>4)===(m.f>>4))sr=true;}}
        if(amb){if(!sf)s+=FILES[m.f&7];else if(!sr)s+=(m.f>>4)+1;else s+=sqName(m.f);}
        if(m.c)s+='x';s+=sqName(m.t);
      }
    }
    if(suffix){this.make(m);if(this.inCheck()){s+=this.legal().length?'+':'#';}this.unmake(m);}
    return s;
  }
  fromSan(str){
    const clean=str.replace(/[+#!?]/g,'').replace(/0/g,'O');
    const lg=this.legal();
    for(const m of lg)if(this.san(m,false,lg)===clean)return m;
    return null;
  }
  perft(d){
    if(d===0)return 1;let n=0;
    for(const m of this.legal()){this.make(m);n+=d===1?1:this.perft(d-1);this.unmake(m);}
    return n;
  }
  matDiff(){ // vật chất (nhìn từ bên đang đi)
    let s=0;for(let i=0;i<128;i++){if(i&0x88){i+=7;continue;}const v=this.b[i];if(v){const x=VAL[v&7];s+=((v&8)>>3)===this.turn?x:-x;}}return s;
  }
  material(color){let s=0;for(let i=0;i<128;i++){if(i&0x88){i+=7;continue;}const v=this.b[i];if(v&&((v&8)>>3)===color)s+=VAL[v&7];}return s;}
  nonPawnMat(){let s=0;for(let i=0;i<128;i++){if(i&0x88){i+=7;continue;}const v=this.b[i];if(v){const t=v&7;if(t!==P&&t!==K)s+=VAL[t];}}return s;}
  /* Thế cờ chết: chỉ còn Vua + Tốt, mọi Tốt bị chặn, Vua không thể chạm tới Tốt nào của đối thủ */
  dead(){
    const pawns=[];
    for(let i=0;i<128;i++){if(i&0x88){i+=7;continue;}const v=this.b[i];if(!v)continue;const t=v&7;if(t===K)continue;if(t!==P)return false;pawns.push(i);}
    if(!pawns.length)return false;
    for(const s of pawns){const v=this.b[s],c=(v&8)>>3,to=s+(c?-16:16);if(to&0x88||this.b[to]===0)return false;
      for(const d of [c?-15:15,c?-17:17]){const x=s+d;if(!(x&0x88)&&this.b[x]&&((this.b[x]&8)>>3)!==c)return false;}}
    const pAtt=(sq,by)=>{for(const d of [by?15:-15,by?17:-17]){const x=sq+d;if(!(x&0x88)&&this.b[x]===(P|(by<<3)))return true;}return false;};
    for(let c=0;c<2;c++){
      const seen=new Set([this.ks[c]]),q=[this.ks[c]];
      while(q.length){const s=q.pop();for(const o of OFF_K){const x=s+o;if(x&0x88)continue;const v=this.b[x];
        if(v&&(v&7)===P&&((v&8)>>3)!==c)return false;
        if(v||seen.has(x)||pAtt(x,1-c))continue;seen.add(x);q.push(x);}}
    }
    return true;
  }
  insufficient(){
    const mins=[];let bishopsSq=[];
    for(let i=0;i<128;i++){if(i&0x88){i+=7;continue;}const v=this.b[i];if(!v)continue;const t=v&7;
      if(t===P||t===R||t===Q)return false;
      if(t===N||t===B){mins.push(v);if(t===B)bishopsSq.push(((i>>4)+(i&7))&1);}}
    if(mins.length<=1)return true;
    if(mins.every(v=>(v&7)===B)&&bishopsSq.every(c=>c===bishopsSq[0]))return true;
    return false;
  }
}
// Quiescence chỉ tính vật chất: giá trị (theo bên đang đi) sau khi chuỗi ăn quân kết thúc
function qMat(pos,alpha,beta,depth){
  alpha=alpha===undefined?-100:alpha;beta=beta===undefined?100:beta;depth=depth||0;
  const stand=pos.matDiff();
  if(depth>=10)return stand;
  if(stand>=beta)return stand;
  if(stand>alpha)alpha=stand;
  const caps=pos.pseudo(true).filter(m=>m.c&&(m.c&7)!==K);
  caps.sort((a,b)=>(VAL[b.c&7]*10-VAL[b.p&7])-(VAL[a.c&7]*10-VAL[a.p&7]));
  for(const m of caps){
    pos.make(m);
    const sc=-qMat(pos,-beta,-alpha,depth+1);
    pos.unmake(m);
    if(sc>=beta)return sc;
    if(sc>alpha)alpha=sc;
  }
  return alpha;
}
const api={Pos,qMat,sqName,sqIdx,VAL,START,P,N,B,R,Q,K,FILES};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Chess=api;
})(typeof self!=='undefined'?self:this);
