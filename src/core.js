/* ===== Core: helpers, tier Elo, thông số bot, rating, âm thanh ===== */
(function(root){
'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const rnd=(a,b)=>a+Math.random()*(b-a);
const pick=a=>a[Math.floor(Math.random()*a.length)];
function interp(tbl,x){
  if(x<=tbl[0][0])return tbl[0][1];
  for(let i=1;i<tbl.length;i++){if(x<=tbl[i][0]){const [x0,y0]=tbl[i-1],[x1,y1]=tbl[i];return y0+(y1-y0)*(x-x0)/(x1-x0);}}
  return tbl[tbl.length-1][1];
}
const wp=cp=>50+50*(2/(1+Math.exp(-0.00368208*clamp(cp,-1500,1500)))-1);   // win% theo centipawn (công thức lichess)
const accOfLoss=l=>clamp(103.1668*Math.exp(-0.04354*l)-3.1669,0,100);
const PERF=[[10,150],[30,350],[45,600],[55,800],[65,1050],[75,1400],[82,1750],[88,2050],[92,2400],[95,2750],[98,3100],[100,3300]];
const perfElo=acc=>Math.round(interp(PERF,acc)/10)*10;

/* ---------- mô tả từng mức Elo của ChessBot ---------- */
const TIERS=[
 {lo:0,   hi:300, name:'Mới biết luật', look:'chỉ nhìn 1 nước (gần như không nhìn)', txt:'Đi gần như ngẫu nhiên. Hay bỏ quân cho ăn không, quên cả việc bị chiếu, thấy quân là ăn liền. Chưa biết khai cuộc.'},
 {lo:300, hi:500, name:'Người mới tập', look:'1 nước', txt:'Biết cách đi quân nhưng không để ý đe dọa. Blunder gần như mỗi vài nước, có thể bỏ cả Hậu. Hay đem Hậu ra sớm, dễ dính Scholar\'s Mate.'},
 {lo:500, hi:700, name:'Tập sự', look:'1–2 nước', txt:'Biết phát triển quân và nhập thành đôi khi. Vẫn bỏ quân thường xuyên, không thấy chiến thuật 2 nước (ghim, đòn đôi).'},
 {lo:700, hi:900, name:'Sơ cấp', look:'2 nước', txt:'Thấy được đe dọa đơn giản và cố chơi theo nguyên tắc. Còn hay hớ 1 nước, yếu tàn cuộc, hay đổi quân vô ích.'},
 {lo:900, hi:1100,name:'Nghiệp dư', look:'2–3 nước', txt:'Biết ghim, đòn đôi cơ bản nhưng bỏ sót nhiều. Có lúc blunder khi bị áp lực. Khai cuộc còn lung tung.'},
 {lo:1100,hi:1300,name:'Nghiệp dư khá', look:'3 nước', txt:'Ít bỏ quân hơn, biết vài khai cuộc và chiếu hết cơ bản. Vẫn trượt đòn chiến thuật 2–3 nước.'},
 {lo:1300,hi:1500,name:'Trung cấp', look:'3–4 nước', txt:'Chơi có kế hoạch, thấy được đòn đôi/ghim/khám phá. Lâu lâu mới blunder, tàn cuộc còn kém chính xác.'},
 {lo:1500,hi:1700,name:'Khá (cấp câu lạc bộ)', look:'4 nước', txt:'Chắc chiến thuật, biết nhiều khai cuộc và vài gambit. Hiểu cấu trúc tốt/xấu nhưng chưa sâu.'},
 {lo:1700,hi:1900,name:'Giỏi', look:'4–5 nước', txt:'Hiếm khi bỏ quân. Biết tàn cuộc cơ bản, biết hy sinh nhỏ để đổi lấy thế trận. Nắm khai cuộc khá sâu.'},
 {lo:1900,hi:2100,name:'Rất giỏi', look:'5–6 nước', txt:'Tính chiến thuật sâu, chơi thế trận chắc, thuộc nhiều biến khai cuộc và các gambit phổ biến.'},
 {lo:2100,hi:2300,name:'Chuyên gia (Expert)', look:'6–8 nước', txt:'Rất ít sai lầm, tính toán mạnh, tàn cuộc tốt. Biết lý thuyết khai cuộc sâu và cách đối phó mọi gambit.'},
 {lo:2300,hi:2500,name:'Kiện tướng', look:'8–10 nước', txt:'Chuẩn bị khai cuộc kỹ, tính biến dài, phát hiện hy sinh quân để tấn công. Gần như không bao giờ blunder.'},
 {lo:2500,hi:2700,name:'Đại kiện tướng (GM)', look:'10–12 nước', txt:'Đại kiện tướng: nhìn thấu thế trận, chiến thuật cực sâu, tàn cuộc gần như hoàn hảo. Biết hầu hết mọi gambit và biến khai cuộc.'},
 {lo:2700,hi:2900,name:'Siêu đại kiện tướng', look:'12–14 nước', txt:'Đẳng cấp vô địch thế giới. Tính cực sâu, hiểu thế trận như máy, hầu như không sai lầm.'},
 {lo:2900,hi:3100,name:'Đỉnh cao tuyệt đối', look:'khoảng 15 nước', txt:'Có thể tính trước tới 15 nước. Đại kiện tướng, rất thông minh: biết mọi gambit, tính mọi nước đi có thể và chọn nước tốt nhất.'},
 {lo:3100,hi:99999,name:'Máy tính (Engine)', look:'20+ nước', txt:'Sức mạnh của engine hàng đầu: tính mọi nước đi, không bao giờ blunder. Gần như không thể thắng.'}
];
const tierFor=e=>TIERS.find(t=>e>=t.lo&&e<t.hi)||TIERS[TIERS.length-1];

const BP={
  look:[[100,1],[400,1],[800,2],[1200,3],[1600,4],[2000,6],[2400,9],[2800,13],[3000,15],[3200,20]],
  blunder:[[100,.45],[400,.24],[800,.11],[1200,.07],[1600,.045],[2000,.018],[2400,.006],[2800,.001],[3000,0]],
  temp:[[100,35],[400,20],[800,8],[1200,5],[1600,3],[2000,1.5],[2400,.6],[2800,.15],[3000,0]],
  capture:[[100,.3],[600,.12],[1000,.03],[1200,0]],
  book:[[100,0],[600,0],[800,.25],[1200,.6],[1600,.85],[2000,.95],[2400,1]],
  bookPlies:[[800,4],[1200,8],[1600,12],[2000,18],[2400,26],[3200,60]],
  fast:[[100,.5],[800,.35],[1200,.18],[1600,.08],[2000,.02],[2400,0]]
};
/* Hiệu chỉnh đo bằng ván thật (ChessBot vs ChessBot + Stockfish UCI_Elo 1320/1600/1900/2100/2400, thang UCI_Elo).
   nhãn hiển thị -> mức tham số nội bộ để sức chơi đo được ≈ nhãn. Sàn thấp nhất đo được ≈ 520. */
/* v1.8: nhãn thấp mạnh hơn nhiều so với 1.7 (nhãn 500 ≈ sức chơi thật ~1500, nhãn 900 ≈ ~1900).
   Muốn chỉnh độ khó: sửa bảng này [nhãn hiển thị, Elo thật]. */
const CAL=[[100,100],[150,400],[200,800],[300,1150],[400,1350],[500,1500],[600,1620],[800,1800],[1000,1950],[1200,2100],[1500,2300],[1800,2500],[2200,2750],[2600,2950],[3000,3150],[3500,3500]];
const realElo=label=>clamp(Math.round(interp(CAL,clamp(Math.round(label),100,3500))),100,3500);
function botParams(label){
  label=clamp(Math.round(label),100,3500);
  const elo=clamp(Math.round(interp(CAL,label)),100,3500);
  const look=interp(BP.look,elo);
  return {
    elo,label,look,
    depth:clamp(Math.round(look*1.4),1,19),
    pBlunder:interp(BP.blunder,elo),
    temp:interp(BP.temp,elo),
    pCapture:interp(BP.capture,elo),
    pTunnel:elo<500?.4:elo<900?.26:elo<1300?.18:elo<1700?.09:elo<2000?.03:0,
    pBook:interp(BP.book,elo),
    bookPlies:Math.round(interp(BP.bookPlies,elo)),
    pFast:interp(BP.fast,elo),
    multipv:elo<1500?10:elo<2200?8:elo<2800?5:4,
    qualityBook:elo>=1100
  };
}
const SF_LEVELS=[
  {lv:1,skill:0, depth:1, ms:60,  human:450, elo:'~500',  tag:'hạ cấp', txt:'Hạ cấp (Stockfish bị làm yếu bằng mô hình lỗi ChessBot 450): đi như người mới, hay bỏ quân và quên phòng thủ.'},
  {lv:2,skill:3, depth:2, ms:80,  human:700, elo:'~750', tag:'hạ cấp', txt:'Hạ cấp (mô hình lỗi ChessBot 700): thấy đe dọa 1–2 nước, vẫn blunder nhiều.'},
  {lv:3,skill:6, depth:4, ms:120, human:1000, elo:'~1000', tag:'hạ cấp', txt:'Hạ cấp (mô hình lỗi ChessBot 1000): biết chiến thuật cơ bản, đôi khi sai.'},
  {lv:4,skill:9, depth:6, ms:200, elo:'~1600', txt:'Trung cấp: chắc chiến thuật 3 nước.'},
  {lv:5,skill:12,depth:8, ms:350, elo:'~1900', txt:'Khá mạnh: ít khi bỏ quân, tính khá sâu.'},
  {lv:6,skill:15,depth:11,ms:600, elo:'~2300', txt:'Mạnh: cỡ kiện tướng, chiến thuật sâu.'},
  {lv:7,skill:18,depth:14,ms:1000,elo:'~2700', txt:'Rất mạnh: cỡ đại kiện tướng.'},
  {lv:8,skill:20,depth:0, ms:1800,elo:'3200+', txt:'Tối đa: Stockfish hết công suất, không sai lầm.'}
];

/* ---------- Elo / hạng ---------- */
const RANKS=[[0,'Mới tập chơi'],[400,'Người mới'],[800,'Nghiệp dư'],[1200,'Trung cấp'],[1600,'Khá giỏi'],[2000,'Chuyên gia'],[2200,'Ứng viên Kiện tướng'],[2400,'Kiện tướng'],[2500,'Đại kiện tướng'],[2700,'Siêu đại kiện tướng']];
function rankName(e){let r=RANKS[0][1];for(const [lo,n] of RANKS)if(e>=lo)r=n;return r;}
function rankBand(e){ // beginner/pro/master..
  if(e<800)return 'Beginner (Người mới)';if(e<1200)return 'Nghiệp dư';if(e<1600)return 'Trung cấp';
  if(e<2000)return 'Cao cấp (Advanced)';if(e<2400)return 'Chuyên gia (Expert)';if(e<2700)return 'Master';return 'Grandmaster';
}
const LS_KEY='chessmaster_vn_v1';
const Store={
  load(){try{const j=JSON.parse(localStorage.getItem(LS_KEY));if(j&&typeof j.elo==='number')return j;}catch(e){}return null;},
  save(p){try{localStorage.setItem(LS_KEY,JSON.stringify(p));}catch(e){}},
  fresh(elo){return {elo:elo,base:elo,games:0,w:0,l:0,d:0,history:[],settings:{},created:Date.now()};}
};
/* Glicko (như chess.com): thay đổi phụ thuộc chênh lệch Elo VÀ độ tin cậy RD của bạn.
   RD cao (tài khoản mới / lâu không chơi) → biến động lớn; RD thấp → biến động nhỏ. Bot coi như đối thủ RD=0. */
const GL={Q:Math.LN10/400,RD0:140,RD_MIN:80,RD_MAX:350,C:20,SHRINK:.96};
function glickoRD(profile,now){
  let rd=profile.rd||(profile.games>=30?90:profile.games>=10?110:GL.RD0);const last=profile.lastT||now;
  const days=Math.max(0,(now-last)/864e5);
  rd=Math.sqrt(rd*rd+GL.C*GL.C*days);
  return clamp(rd,GL.RD_MIN,GL.RD_MAX);
}
function glicko(profile,oppElo,score,oppRD,now){
  const q=GL.Q,rd=glickoRD(profile,now||Date.now()),ro=oppRD||0;
  const g=1/Math.sqrt(1+3*q*q*ro*ro/(Math.PI*Math.PI));
  const E=1/(1+Math.pow(10,-g*(profile.elo-oppElo)/400));
  const d2=1/(q*q*g*g*E*(1-E));
  const pre=1/(rd*rd)+1/d2;
  const delta=q/pre*g*(score-E);
  const newRD=clamp(Math.max(Math.sqrt(1/pre),rd*GL.SHRINK),GL.RD_MIN,GL.RD_MAX);
  return {delta:Math.round(delta*10)/10,rd:newRD,rdBefore:rd,E};
}
function ratingChange(profile,oppElo,score,oppRD){return glicko(profile,oppElo,score,oppRD).delta;}

/* ---------- Âm thanh (WebAudio tổng hợp, không cần file) ---------- */
const Sound={ctx:null,on:true,
  unlock(){try{if(!this.ctx){const AC=window.AudioContext||window.webkitAudioContext;if(AC)this.ctx=new AC();}if(this.ctx&&this.ctx.state==='suspended')this.ctx.resume();}catch(e){}},
  _tone(f,t0,dur,type,vol,f2){
    const c=this.ctx;const o=c.createOscillator(),g=c.createGain();o.type=type||'sine';o.frequency.setValueAtTime(f,t0);
    if(f2)o.frequency.exponentialRampToValueAtTime(f2,t0+dur);
    g.gain.setValueAtTime(0.0001,t0);g.gain.exponentialRampToValueAtTime(vol,t0+0.005);g.gain.exponentialRampToValueAtTime(0.0001,t0+dur);
    o.connect(g);g.connect(c.destination);o.start(t0);o.stop(t0+dur+0.02);
  },
  _noise(t0,dur,freq,vol,q){
    const c=this.ctx;const n=Math.floor(c.sampleRate*dur);const buf=c.createBuffer(1,n,c.sampleRate);const d=buf.getChannelData(0);
    for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/n,2);
    const s=c.createBufferSource();s.buffer=buf;const f=c.createBiquadFilter();f.type='bandpass';f.frequency.value=freq;f.Q.value=q||1;
    const g=c.createGain();g.gain.value=vol;s.connect(f);f.connect(g);g.connect(c.destination);s.start(t0);
  },
  play(n){
    if(!this.on)return;this.unlock();const c=this.ctx;if(!c)return;const t=c.currentTime;
    try{switch(n){
      case 'move':this._noise(t,.05,1400,.9,1.2);this._tone(190,t,.07,'sine',.35,120);break;
      case 'capture':this._noise(t,.09,900,1.2,.9);this._tone(140,t,.11,'triangle',.5,70);break;
      case 'castle':this._noise(t,.05,1400,.8);this._tone(190,t,.06,'sine',.3);this._noise(t+.09,.05,1200,.8);this._tone(220,t+.09,.06,'sine',.3);break;
      case 'check':this._noise(t,.07,1000,1);this._tone(880,t+.02,.16,'square',.12);this._tone(660,t+.12,.2,'square',.1);break;
      case 'promote':this._tone(523,t,.12,'triangle',.25);this._tone(784,t+.08,.12,'triangle',.25);this._tone(1046,t+.16,.22,'triangle',.25);break;
      case 'win':[523,659,784,1046].forEach((f,i)=>this._tone(f,t+i*.11,.3,'triangle',.28));break;
      case 'lose':[392,330,262,196].forEach((f,i)=>this._tone(f,t+i*.16,.38,'sawtooth',.14));break;
      case 'draw':[440,440,392].forEach((f,i)=>this._tone(f,t+i*.14,.3,'triangle',.22));break;
      case 'mate':this._noise(t,.12,700,1.3);this._tone(110,t,.5,'sawtooth',.28,55);this._tone(880,t+.05,.35,'square',.1);break;
      case 'brilliant':[784,988,1175,1568].forEach((f,i)=>this._tone(f,t+i*.07,.35,'sine',.22));break;
      case 'great':this._tone(740,t,.12,'sine',.22);this._tone(988,t+.09,.25,'sine',.22);break;
      case 'mistake':this._tone(300,t,.22,'triangle',.25,220);break;
      case 'blunder':this._tone(260,t,.3,'sawtooth',.2,90);this._tone(130,t+.05,.35,'square',.12,60);break;
      case 'start':this._tone(440,t,.1,'triangle',.2);this._tone(660,t+.1,.16,'triangle',.2);break;
      case 'tick':this._tone(1200,t,.03,'square',.06);break;
      case 'illegal':this._tone(180,t,.12,'square',.12);break;
    }}catch(e){}
  }
};
/* Elo ước tính của ván: không thể vượt xa trình đối thủ (thắng bot yếu ≠ siêu mạnh), và co về Elo đối thủ khi ván ngắn */
function perfVsOpp(p,opp,n){if(p==null)return null;const w=n/(n+14);let v=opp+(p-opp)*w;return Math.round(clamp(v,opp-450,opp+350));}
root.Core={realElo,perfVsOpp,clamp,rnd,pick,interp,wp,accOfLoss,perfElo,TIERS,tierFor,botParams,SF_LEVELS,rankName,rankBand,Store,ratingChange,glicko,glickoRD,Sound};
})(typeof self!=='undefined'?self:this);
