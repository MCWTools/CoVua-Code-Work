/* ===================== APP – phần A: tiện ích, hồ sơ, setup, engine ===================== */
const {Pos,qMat}=Chess;
const {wp,clamp,rnd,pick,Sound}=Core;
const $=(s,r)=>(r||document).querySelector(s);
const $$=(s,r)=>Array.from((r||document).querySelectorAll(s));
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const PN='PNBRQK';
const book=BookBuild.buildBook(Chess,BookData.BOOK_LINES);
let profile=Core.Store.load();
const LOWPOW=/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)||!!(window.Lan&&window.Lan.start);
document.body.classList.toggle('lowpow',LOWPOW);
const ENG={bot:new EngineClient('bot'),an:new EngineClient('an'),kind:null};
let assets=null;
const cfg={mode:'bot',elo:1200,level:4,color:'w',time:0,inc:0,coach:'balanced',customPersonality:false,personality:null};
const SF_ELO=[500,750,1000,1600,1900,2300,2700,3200];
let G=null,board=null,drawing=false;

function toast(msg,ms){const t=$('#toast');t.innerHTML=msg;t.classList.add('show');clearTimeout(toast._t);toast._t=setTimeout(()=>t.classList.remove('show'),ms||2400);}
function saveProfile(){if(profile)Core.Store.save(profile);}
function modal(html,opts){
  const o=document.createElement('div');o.className='modal';o.innerHTML='<div class="mbox">'+html+'</div>';document.body.appendChild(o);
  const api={el:o,close(){o.remove();}};
  if(!(opts&&opts.sticky))o.addEventListener('pointerdown',e=>{if(e.target===o)api.close();});
  return api;
}
function ask(text,yes,no){
  return new Promise(res=>{
    const m=modal('<div class="ico">❓</div><h2 style="font-size:20px">'+esc(text)+'</h2><div class="btns"><button class="gbtn" id="aNo">'+esc(no||'Hủy')+'</button><button class="gbtn green" id="aYes">'+esc(yes||'Đồng ý')+'</button></div>',{sticky:true});
    $('#aNo',m.el).onclick=()=>{m.close();res(false);};$('#aYes',m.el).onclick=()=>{m.close();res(true);};
  });
}
function fmtTime(ms,infinite){
  if(infinite)return '∞';
  ms=Math.max(0,ms);const s=ms/1000;
  if(s<10)return s.toFixed(1);
  const m=Math.floor(s/60),r=Math.floor(s%60);return m+':'+String(r).padStart(2,'0');
}
/* ---------- Header / hồ sơ ---------- */
function renderHeader(){
  const p=profile;
  $('#hdrRank').innerHTML=p?('Elo <b>'+Math.round(p.elo)+'</b> · '+esc(Core.rankName(p.elo))):'Chưa có Elo';
  $('#btnSound').innerHTML=Sound.on?'🔊':'🔇';
}
function drawHistory(canvas,hist,base){
  const c=canvas,ctx=c.getContext('2d');const w=c.width=c.clientWidth*2,h=c.height=c.clientHeight*2;ctx.clearRect(0,0,w,h);
  const pts=[base].concat(hist.map(x=>x.after));if(pts.length<2){ctx.fillStyle='#8b8985';ctx.font='24px sans-serif';ctx.fillText('Chơi vài ván để xem biểu đồ Elo',16,h/2);return;}
  const mn=Math.min.apply(null,pts)-20,mx=Math.max.apply(null,pts)+20;
  ctx.strokeStyle='#81b64c';ctx.lineWidth=4;ctx.beginPath();
  pts.forEach((v,i)=>{const x=10+(w-20)*i/(pts.length-1),y=h-10-(h-20)*(v-mn)/(mx-mn||1);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();
}
function renderProfile(){
  const p=profile;const box=$('#profBox');if(!p){box.innerHTML='';return;}
  const hist=p.history.slice(-30);
  box.innerHTML='<h3>Hồ sơ của bạn</h3><div class="elo">'+Math.round(p.elo)+'</div><div class="rk">'+esc(Core.rankName(p.elo))+' · <span style="color:var(--tx3)">'+esc(Core.rankBand(p.elo))+'</span></div>'+
   '<div class="st"><span><b>'+p.games+'</b>ván</span><span><b class="W">'+p.w+'</b>thắng</span><span><b class="D">'+p.d+'</b>hòa</span><span><b class="L">'+p.l+'</b>thua</span></div>'+
   '<canvas class="hist" id="histC"></canvas>'+
   '<div class="hlist">'+(p.history.slice(-8).reverse().map(h=>'<div><span class="'+h.result+'">'+({W:'Thắng',L:'Thua',D:'Hòa'})[h.result]+'</span><span>'+esc(h.opp)+'</span><span>'+(h.delta>=0?'+':'')+h.delta+'</span></div>').join('')||'<div><span>Chưa có ván nào</span></div>')+'</div>'+
   '<div style="margin-top:10px;display:flex;gap:6px"><button class="ibtn" id="btnEditElo">✎ Đổi Elo ước tính</button><button class="ibtn" id="btnBackup">Sao lưu</button><button class="ibtn" id="btnRestore">Khôi phục</button></div>'+
   '<p style="color:var(--tx3);font-size:12px;margin:10px 0 0">Elo được cập nhật <b>từ từ</b>: mỗi ván chỉ tăng/giảm vài điểm, đối thủ quá mạnh/yếu bị giới hạn nên không thể "lên 1000 Elo nhờ may".</p>';
  drawHistory($('#histC'),hist,p.base);
  $('#btnEditElo').onclick=()=>askEstimatedElo(true);
  $('#btnBackup').onclick=backupData;$('#btnRestore').onclick=restoreData;
}
function backupData(){
  const code=btoa(unescape(encodeURIComponent(JSON.stringify(profile))));
  const m=modal('<h2 style="font-size:20px">Sao lưu dữ liệu</h2><div class="sub">Copy đoạn mã này và lưu vào ghi chú / tin nhắn cho chính mình. Sau khi cài lại app, bấm <b>Khôi phục</b> và dán vào.</div><textarea id="bkTx" readonly style="width:100%;height:130px;background:#1f1d1b;color:#ddd;border:1px solid #444;border-radius:8px;padding:8px;font:11px monospace"></textarea><div class="btns"><button class="gbtn green" id="bkCopy">Copy mã</button><button class="gbtn" id="bkClose">Đóng</button></div>');
  const tx=$('#bkTx',m.el);tx.value=code;
  $('#bkCopy',m.el).onclick=async()=>{try{await navigator.clipboard.writeText(code);}catch(e){tx.select();document.execCommand('copy');}toast('Đã copy mã sao lưu');};
  $('#bkClose',m.el).onclick=()=>m.close();
}
function restoreData(){
  const m=modal('<h2 style="font-size:20px">Khôi phục dữ liệu</h2><div class="sub">Dán mã sao lưu vào đây. Dữ liệu hiện tại sẽ bị thay thế.</div><textarea id="rsTx" style="width:100%;height:130px;background:#1f1d1b;color:#ddd;border:1px solid #444;border-radius:8px;padding:8px;font:11px monospace"></textarea><div class="btns"><button class="gbtn green" id="rsOk">Khôi phục</button><button class="gbtn" id="rsNo">Hủy</button></div>');
  $('#rsNo',m.el).onclick=()=>m.close();
  $('#rsOk',m.el).onclick=()=>{
    try{const j=JSON.parse(decodeURIComponent(escape(atob($('#rsTx',m.el).value.trim()))));
      if(!j||typeof j.elo!=='number'||!Array.isArray(j.history))throw 0;
      profile=j;saveProfile();m.close();renderHeader();renderProfile();toast('Đã khôi phục dữ liệu');
    }catch(e){toast('Mã không hợp lệ');}
  };
}
function askEstimatedElo(edit){
  return new Promise(res=>{
    const cur=profile?Math.round(profile.elo):800;
    const m=modal('<div class="ico">♟</div><h2 style="font-size:22px">'+(edit?'Đổi Elo ước tính':'Chào mừng! Bạn chơi cờ cỡ nào?')+'</h2>'+
      '<div class="sub">Nhập <b>Elo ước tính (Estimated ELO)</b> của bạn. Đây là Elo gốc, hệ thống sẽ điều chỉnh dần sau mỗi ván.</div>'+
      '<input class="num" id="estElo" type="number" inputmode="numeric" min="100" max="3000" value="'+cur+'">'+
      '<div class="pres" id="estPres"></div><div id="estLab" class="sub"></div>'+
      '<div class="btns">'+(edit?'<button class="gbtn" id="estCancel">Hủy</button>':'')+'<button class="gbtn green" id="estOk">Xác nhận</button></div>',{sticky:true});
    const inp=$('#estElo',m.el);
    [['Mới chơi',400],['Người mới',700],['Nghiệp dư',1000],['Trung cấp',1400],['Khá giỏi',1800],['Chuyên gia',2200]].forEach(([n,v])=>{
      const b=document.createElement('button');b.textContent=n+' · '+v;b.onclick=()=>{inp.value=v;lab();};$('#estPres',m.el).appendChild(b);});
    const lab=()=>{const v=clamp(+inp.value||800,100,3000);$('#estLab',m.el).innerHTML='→ Bạn được xếp hạng: <b style="color:var(--green)">'+esc(Core.rankBand(v))+'</b> ('+esc(Core.rankName(v))+')';};
    inp.oninput=lab;lab();
    $('#estOk',m.el).onclick=()=>{
      const v=clamp(Math.round(+inp.value||800),100,3000);
      if(!profile)profile=Core.Store.fresh(v);else{profile.base=v;profile.elo=v;profile.rd=140;profile.lastT=Date.now();}
      saveProfile();m.close();renderHeader();renderProfile();res(true);};
    if(edit)$('#estCancel',m.el).onclick=()=>{m.close();res(false);};
  });
}
/* ---------- Setup UI ---------- */
function renderTier(){
  const e=cfg.elo,t=Core.tierFor(e),P=Core.botParams(e);
  const bl=Math.round(P.pBlunder*100);
  const bookTxt=P.pBook<=0?'chưa biết khai cuộc':(P.bookPlies>=30?'thuộc gần hết khai cuộc & mọi gambit':'thuộc khoảng '+Math.max(2,Math.round(P.bookPlies/2))+' nước khai cuộc'+(e>=1500?' (gồm các gambit phổ biến)':''));
  const speed=e<1200?'khi nhanh khi chậm: có lúc đi rất nhanh nhưng đi bậy, có lúc nghĩ lâu vẫn dở':e<2000?'nghĩ vừa phải':'tính toán đều tay';
  $('#tierCard').innerHTML='<div class="tn">'+e+' Elo · '+esc(t.name)+'</div><div class="tl">🧠 Có thể tính trước: '+esc(t.look)+'</div><div class="tt">'+esc(t.txt)+'</div>'+
    '<div class="chips"><span class="chip">Blunder ≈ '+(bl>=1?bl+'%':(P.pBlunder>0?'<1%':'0%'))+' số nước</span><span class="chip">📖 '+esc(bookTxt)+'</span><span class="chip">⏱ '+esc(speed)+'</span></div>';
}
function setElo(v){
  v=clamp(Math.round(+v||1200),100,3500);cfg.elo=v;$('#botElo').value=v;$('#botEloRange').value=Math.min(v,3200);renderTier();
}
function renderSF(){
  const g=$('#sfLevels');g.innerHTML='';
  Core.SF_LEVELS.forEach(L=>{const b=document.createElement('button');b.innerHTML=L.lv+'<small>'+L.elo+(L.tag?'*':'')+'</small>';if(L.lv===cfg.level)b.classList.add('on');
    b.onclick=()=>{cfg.level=L.lv;renderSF();};g.appendChild(b);});
  const L=Core.SF_LEVELS[cfg.level-1];
  $('#sfDesc').innerHTML='<div class="tn">Cấp '+L.lv+' · ước tính '+L.elo+' Elo'+(L.tag?' · <span style="color:var(--gold)">Stockfish (hạ cấp)</span>':'')+'</div><div class="tt">'+esc(L.txt)+'</div>'+(L.tag?'<div class="tt" style="margin-top:6px;color:var(--tx3)">Cấp 1–3: Stockfish chỉ đưa ra nước ứng viên, việc chọn nước/sai lầm do mô hình ChessBot. Cấp 4–8 là Stockfish thuần.</div>':'');
}
function setupUI(){
  window.__segClick=b=>{cfg.mode=b.dataset.mode;$$('#segMode button').forEach(x=>x.classList.toggle('on',x===b));$('#botPane').hidden=cfg.mode!=='bot'&&cfg.mode!=='hl';$('#hlPane').hidden=cfg.mode!=='hl';if(cfg.mode==='hl')HLH.pane();$('#sfPane').hidden=cfg.mode!=='sf';$('#tpPane').hidden=cfg.mode!=='2p';const mp=cfg.mode==='mp';const tp=cfg.mode==='2p';{const cw=$('#colors').parentNode;cw.hidden=tp;}$('#mpPane').hidden=!mp;$('.setup-card .row2').hidden=mp;$('#presetRow').hidden=mp;$('#btnStart').hidden=mp;$('#coachPick').hidden=mp||tp||cfg.mode==='hl';{const r2=$('.setup-card .row2');if(r2&&r2.children[1])r2.children[1].hidden=cfg.mode==='hl';}if(mp){mpRenderPane();mpStartScan();}else mpStopScan();};$$('#segMode button').forEach(b=>b.onclick=()=>window.__segClick(b));
  $('#botElo').oninput=e=>{const v=+e.target.value;if(v>=100){cfg.elo=clamp(v,100,3500);$('#botEloRange').value=Math.min(cfg.elo,3200);renderTier();}};
  $('#botElo').onchange=e=>setElo(e.target.value);
  $('#botEloRange').oninput=e=>setElo(e.target.value);
  $('#eloMinus').onclick=()=>setElo(cfg.elo-(cfg.elo>1000?100:50));$('#eloPlus').onclick=()=>setElo(cfg.elo+(cfg.elo>=1000?100:50));
  $('#colors').innerHTML='<button data-c="w" class="on" title="Trắng">'+Pieces.svg('wK')+'</button><button data-c="r" title="Ngẫu nhiên" style="font-size:26px">🎲</button><button data-c="b" title="Đen">'+Pieces.svg('bK')+'</button>';
  $$('#colors button').forEach(b=>b.onclick=()=>{cfg.color=b.dataset.c;$$('#colors button').forEach(x=>x.classList.toggle('on',x===b));});
  [['∞',0,0],['Bullet 1|0',60,0],['Bullet 2|1',120,1],['Blitz 3|0',180,0],['Blitz 3|2',180,2],['Blitz 5|0',300,0],['Rapid 10|0',600,0],['Rapid 15|10',900,10],['30 phút',1800,0]].forEach(([n,t,i])=>{
    const b=document.createElement('button');b.textContent=n;b.onclick=()=>{$('#timeSec').value=t;$('#incSec').value=i;};$('#tchips').appendChild(b);});
  const os=$('#openingSelect');
  if(os){BookData.BOOK_LINES.filter(x=>/Caro-Kann|Sicilian|French|King's Indian|Queen's Gambit|London System/.test(x[0])).forEach(x=>{const o=document.createElement('option');o.value=x[0];o.textContent=x[0];os.appendChild(o);});os.onchange=e=>cfg.opening=e.target.value;}
  renderSF();setElo(cfg.elo);coachPickUI();
  $('#btnMoreOptions').onclick=()=>{$('#personalityPane').hidden=!$('#personalityPane').hidden;};
  $('#customPersonality').onchange=e=>{cfg.customPersonality=e.target.checked;};
  [['Aggression','aggression'],['Risk','risk'],['Patience','patience'],['Tactics','tactics'],['Trap','trap'],['Blunder','blunder'],['Think','think']].forEach(([id,key])=>$('#p'+id).oninput=e=>{if(!cfg.personality)cfg.personality={};cfg.personality[key]=+e.target.value;});
  $('#btnStart').onclick=()=>{
    Sound.unlock();
    cfg.time=clamp(Math.round(+$('#timeSec').value||0),0,36000);cfg.inc=clamp(Math.round(+$('#incSec').value||0),0,60);
    const c={...cfg,personality:cfg.customPersonality?{...(cfg.personality||{})}:null,coach:(cfg.mode==='mp'||cfg.mode==='2p')?'off':cfg.coach};if(cfg.preset){c.fen=cfg.preset.fen;c.presetName=cfg.preset.name;}delete c.preset;if(cfg.mode==='hl'){delete c.fen;delete c.presetName;Object.assign(c,HLH.cfg(cfg.elo));}startGame(c);
  };
  $('#btnNewTop').onclick=async()=>{
    if(G&&!G.over&&G.plies.length>=2){if(!(await ask('Bỏ ván đang chơi? (Tính là thua nếu đã đi ≥ 2 nước)','Bỏ ván','Tiếp tục')))return;resignQuiet();}
    showSetup();
  };
  $('#btnSound').onclick=()=>{Sound.on=!Sound.on;if(profile){profile.settings.sound=Sound.on;saveProfile();}renderHeader();Sound.unlock();Sound.play('move');};
}
function showSetup(){
  $('#setup').hidden=false;$('#game').hidden=true;$('#learn').hidden=true;closeReview&&closeReview();renderProfile();renderHeader();
}
/* ---------- Engines ---------- */
function loadAssets(){
  const g=id=>{const e=document.getElementById(id);return e?e.textContent:null;};
  const a={fallbackSrc:g('src-rules')+'\n'+g('src-fallback')};
  const js=(g('sf-js')||'').trim(),wb=(g('sf-wasm')||'').trim();
  if(js&&wb&&!js.startsWith('/*')){a.sfJs=new TextDecoder().decode(b64ToBytes(js));a.sfWasm=b64ToBytes(wb);}
  return a;
}
async function startEngines(){
  const st=$('#engineStatus');
  try{
    assets=loadAssets();
    const [k1,k2]=await Promise.all([ENG.bot.start(assets),ENG.an.start(assets)]);
    ENG.kind=k1;
    st.innerHTML=k1==='stockfish'?'✅ Stockfish 19 đã sẵn sàng (chạy offline trong trình duyệt)':'⚠ Không tải được Stockfish – đang dùng engine JS dự phòng (yếu hơn)';
  }catch(e){console.error(e);st.innerHTML='❌ Lỗi khởi động engine: '+esc(e.message);}
  $('#btnStart').disabled=false;
}

/* ---------- Coach picker on the setup card ---------- */
function coachPickUI(){
  cfg.coach=CO.level;
  const D={off:'Không coach: chơi thuần với bot.',learn:'Coach nhẹ nhàng: bình luận mọi nước, cảnh báo quân bị hở / chiếu / hòa pat, bot chơi mềm hơn khi bạn thua thế.',balanced:'Cân bằng: nhận xét khi có chuyện đáng nói, bot bám sát Elo của bạn.',tryhard:'Tryhard: ít nói, không gợi ý, bot chơi hết sức (≥ Elo của bạn + 150).'};
  const draw=()=>{
    $('#cpkBtns').innerHTML=['off','learn','balanced','tryhard'].map(l=>'<button data-l="'+l+'" class="'+(cfg.coach===l?'on':'')+'">'+(l==='off'?'Tắt':l[0].toUpperCase()+l.slice(1))+'</button>').join('');
    $$('#cpkBtns button').forEach(b=>b.onclick=()=>{cfg.coach=b.dataset.l;CO.level=cfg.coach;coSave();draw();});
    $('#cpkDesc').textContent=D[cfg.coach];
  };
  draw();
}
