/* ===================== APP – phần M: Multiplayer LAN (duel) ===================== */
const MP_PORT=47600,MP_KEY='chessmaster_mp_saves';
const MPL={lang:(()=>{try{return localStorage.getItem('mp_lang')||((navigator.language||'vi').toLowerCase().startsWith('vi')?'vi':'en');}catch(e){return 'vi';}})()};
const T=(vi,en)=>MPL.lang==='vi'?vi:en;
const MP={ws:null,rooms:new Map(),prefixes:[],found:new Set(),timer:null,full:0,scanning:false,wait:null,joinM:null,host:false,replaying:false,peerGone:false};
const isApk=()=>!!(window.Lan&&window.Lan.start);
let mpPcIp='';
const mpMyIp=()=>{try{return isApk()?window.Lan.ip():mpPcIp;}catch(e){return '';}};
function mpFetchIp(){if(isApk())return;fetch('http://127.0.0.1:'+MP_PORT+'/info').then(r=>r.json()).then(j=>{if(j&&j.ip&&j.ip!=='127.0.0.1'){mpPcIp=j.ip;document.querySelectorAll('.mp-ip').forEach(e=>e.textContent=j.ip);}}).catch(()=>{});}
const mpName=()=>{try{return isApk()?window.Lan.name():(T('Người chơi PC','PC player'));}catch(e){return 'Player';}};
const uid=()=>Math.random().toString(36).slice(2,8)+Date.now().toString(36).slice(-3);
/* ---------- Lưu ván dở dang ---------- */
function mpSaves(){try{let a=JSON.parse(localStorage.getItem(MP_KEY)||'[]');const lim=Date.now()-14*864e5;a=a.filter(s=>s&&s.t>lim&&s.moves).sort((x,y)=>y.t-x.t).slice(0,5);return a;}catch(e){return [];}}
function mpWrite(a){try{localStorage.setItem(MP_KEY,JSON.stringify(a.slice(0,5)));}catch(e){}}
function mpSaveNow(){
  const g=G;if(!g||g.cfg.mode!=='mp'||g.over||!g.cfg.gid)return;
  tickClockNow&&0;
  const s={gid:g.cfg.gid,color:g.me===0?'w':'b',oppName:g.cfg.oppName,oppElo:g.cfg.oppElo,time:g.cfg.time,inc:g.cfg.inc,fen0:g.cfg.fen||null,pname:g.cfg.presetName||null,moves:g.plies.map(p=>p.uci),clk:[g.clock.ms[0],g.clock.ms[1]],t:Date.now()};
  const a=mpSaves().filter(x=>x.gid!==s.gid);a.unshift(s);mpWrite(a);
}
function mpSaveFen(sv){try{const p=sv.fen0?Pos.fromFEN(sv.fen0):Pos.start();for(const u of sv.moves){const m=p.legal().find(x=>p.uci(x)===u);if(!m)break;p.make(m);}return p.toFEN();}catch(e){return sv.fen0||Chess.START;}}
function mpDropSave(gid){mpWrite(mpSaves().filter(x=>x.gid!==gid));}
document.addEventListener('visibilitychange',()=>{if(document.hidden)mpSaveNow();});
window.addEventListener('pagehide',mpSaveNow);
/* ---------- Phiên (để tự nối lại khi tải lại trang / rớt mạng ngắn) ---------- */
const MPS_KEY='covua_mp_session';
function mpSessGet(){try{return JSON.parse(localStorage.getItem(MPS_KEY));}catch(e){return null;}}
function mpSessSet(o){MP.sess=Object.assign(MP.sess||{},o);try{localStorage.setItem(MPS_KEY,JSON.stringify(MP.sess));}catch(e){}}
function mpSessClear(){MP.sess=null;try{localStorage.removeItem(MPS_KEY);}catch(e){}}
function mpBanner(txt){let b=$('#mpBanner');if(!txt){if(b)b.remove();return;}if(!b){b=document.createElement('div');b.id='mpBanner';b.className='mp-banner';document.body.appendChild(b);}b.innerHTML=txt;}
function mpPauseClock(on){const g=G;if(!g||g.cfg.mode!=='mp'||g.over)return;if(on){if(g.clock.active!=null){tickClockNow();g.clock.paused=g.clock.active;g.clock.active=null;}}else if(g.clock.paused!=null){g.clock.active=g.pos.turn;g.clock.last=performance.now();g.clock.paused=null;}updateClocks();}
let mpRetry=null;
function mpReconnect(){
  if(mpRetry||!MP.sess)return;const t0=Date.now();mpPauseClock(true);
  mpBanner('<span class="mp-spin">⏳</span> '+T('Mất kết nối — đang kết nối lại…','Connection lost — reconnecting…'));
  const tick=async()=>{
    if(!G||G.over||!MP.sess){mpRetry=null;mpBanner('');return;}
    if(Date.now()-t0>90000){mpRetry=null;mpBanner('');mpPeerLost('conn');return;}
    try{const ws=await mpConnect(MP.sess.ip);mpAttach(ws);mpSend({t:'resume',room:MP.sess.room,token:MP.sess.token,role:MP.sess.role});}catch(e){}
    mpRetry=setTimeout(tick,2000);
  };
  mpRetry=setTimeout(tick,500);
}
function mpResumed(){clearTimeout(mpRetry);mpRetry=null;mpBanner('');mpPauseClock(false);if(G&&G.cfg.mode==='mp')mpSend({t:'sync',moves:G.plies.map(p=>p.uci)});}
/* ---------- Kết nối WebSocket ---------- */
function mpConnect(ip){
  return new Promise((res,rej)=>{let ws;try{ws=new WebSocket('ws://'+ip+':'+MP_PORT+'/ws');}catch(e){rej(e);return;}
    const to=setTimeout(()=>{try{ws.close();}catch(e){}rej(new Error('timeout'));},3000);
    ws.onopen=()=>{clearTimeout(to);res(ws);};ws.onerror=()=>{clearTimeout(to);rej(new Error('err'));};});
}
const mpSend=o=>{try{if(MP.ws&&MP.ws.readyState===1)MP.ws.send(JSON.stringify(o));}catch(e){}};
function mpAttach(ws){
  MP.ws=ws;
  ws.onmessage=e=>{let j;try{j=JSON.parse(e.data);}catch(x){return;}mpOnMsg(j);};
  ws.onclose=()=>{if(MP.ws===ws){MP.ws=null;if(G&&G.cfg.mode==='mp'&&!G.over&&MP.sess)mpReconnect();else mpPeerLost('conn');}};
}
/* ---------- Quét mạng ---------- */
function mpBases(){
  const ip=mpMyIp();if(ip)return [ip.split('.').slice(0,3).join('.')];
  const b=MP.prefixes.slice();for(const p of ['192.168.1','192.168.0','192.168.2','192.168.100','192.168.43','192.168.137','10.0.0','10.0.1','172.20.10'])if(!b.includes(p))b.push(p);return b;
}
async function mpProbe(ip,ms){
  if(/^127\./.test(ip)&&ip!=='127.0.0.1')return false; // cả dải 127.x.x.x đều trả lời về cùng máy: chỉ dùng 127.0.0.1
  const ac=new AbortController(),t=setTimeout(()=>ac.abort(),ms||700);
  try{const r=await fetch('http://'+ip+':'+MP_PORT+'/info',{signal:ac.signal,cache:'no-store'});const j=await r.json();clearTimeout(t);if(j&&j.app==='covua'){MP.rooms.set(ip,{info:j,t:Date.now()});MP.found.add(ip);const pre=ip.split('.').slice(0,3).join('.');if(!ip.startsWith('127.')&&!MP.prefixes.includes(pre))MP.prefixes.unshift(pre);return true;}}
  catch(e){clearTimeout(t);}
  if(MP.rooms.has(ip)){MP.rooms.delete(ip);}return false;
}
async function mpSweep(bases){
  if(MP.scanning)return;MP.scanning=true;mpRenderList();
  const mine=mpMyIp();const ips=isApk()?[]:['127.0.0.1'];for(const b of bases)for(let i=1;i<255;i++){const ip=b+'.'+i;if(ip!==mine)ips.push(ip);}
  let k=0;const worker=async()=>{while(k<ips.length&&MP.timer){const ip=ips[k++];await mpProbe(ip,600);if(k%16===0)mpRenderList();}};
  await Promise.all(Array.from({length:48},worker));MP.scanning=false;MP.full=Date.now();mpRenderList();
}
function mpStartScan(){
  if(MP.timer)return;MP.timer=setInterval(async()=>{
    if(!$('#mpPane')||$('#mpPane').hidden||$('#setup').hidden){return;}
    const known=[...MP.found];await Promise.all(known.map(ip=>mpProbe(ip,800)));
    for(const ip of known)if(!MP.rooms.has(ip))MP.found.delete(ip);
    mpRenderList();mpCheckJoinAlive();
    if(!MP.scanning&&Date.now()-MP.full>(MP.found.size?15000:6000))mpSweep(MP.found.size?MP.prefixes.slice(0,1):mpBases());
  },1500);
  mpSweep(mpBases());
}
function mpStopScan(){clearInterval(MP.timer);MP.timer=null;}
/* ---------- Giao diện tab Multiplayer ---------- */
function mpTeam(c){return c==='w'?T('Trắng','White'):c==='b'?T('Đen','Black'):T('Ngẫu nhiên','Random');}
function mpTimeTxt(t,i){return t>0?(Math.round(t/60*10)/10+(i?'+'+i:'')+' '+T('phút','min')):'∞';}
function mpRenderPane(){
  const p=$('#mpPane');if(!p)return;
  p.innerHTML='<div class="mp-top"><b>📶 LAN</b><span class="mp-ip">'+esc(mpMyIp()||T('Tự quét mạng','Auto scan'))+'</span><button class="mp-lang" id="mpLang">🌐 '+MPL.lang.toUpperCase()+'</button></div>'+
   '<div class="mp-list" id="mpList"></div>'+
   '<button class="gbtn green mp-q" id="mpQueue">➕ Queue · '+T('Tạo phòng','Create room')+'</button>'+
   (isApk()?'':'<div class="mp-note">'+T('Muốn tạo phòng trên PC cần chạy file covua_host.py (nút Queue sẽ hướng dẫn). Vào phòng của người khác thì không cần.','Hosting from PC needs covua_host.py (Queue explains). Joining needs nothing.')+'</div>')+
   '<div class="mp-manual"><input id="mpManual" placeholder="'+T('Không thấy? nhập IP (vd 192.168.1.5)','Not listed? enter IP (e.g. 192.168.1.5)')+'" inputmode="decimal"><button class="gbtn" id="mpAdd">'+T('Thêm','Add')+'</button></div>';
  $('#mpLang').onclick=()=>{MPL.lang=MPL.lang==='vi'?'en':'vi';try{localStorage.setItem('mp_lang',MPL.lang);}catch(e){}mpRenderPane();};
  $('#mpQueue').onclick=mpQueue;
  $('#mpAdd').onclick=async()=>{const v=($('#mpManual').value||'').trim();if(!/^\d+\.\d+\.\d+\.\d+$/.test(v))return toast(T('IP không hợp lệ','Invalid IP'));if(await mpProbe(v,1500)){$('#mpManual').value='';mpRenderList();}else toast(T('Không thấy máy chủ ở IP đó','No host at that IP'));};
  mpRenderList();
}
function mpAllRooms(){const out=[];for(const [ip,v] of MP.rooms)for(const r of (v.info.rooms||[]))out.push({ip,host:v.info.name,r});return out;}
function mpRenderList(){
  const L=$('#mpList');if(!L)return;const rs=mpAllRooms();
  L.innerHTML=(rs.length?rs.map((x,i)=>{const r=x.r,sv=r.resume&&mpSaves().some(s=>s.gid===r.resume);
    return '<button class="mp-room" data-i="'+i+'">'+(r.fen?'<span class="mp-th">'+miniBoard(r.fen,r.color==='w',56)+'</span>':'')+'<span class="mp-txt"><div><b>'+esc(x.host||'?')+'</b> <span class="mp-ipc">'+esc(x.ip)+'</span>'+(r.pin?' 🔒':'')+(r.resume?' <span class="mp-tag">⏸ '+T('Tiếp tục','Resume')+'</span>':'')+'</div><div class="mp-meta">Elo '+Math.round(r.elo)+' · Team: '+mpTeam(r.color)+' · '+mpTimeTxt(r.time,r.inc)+(r.resume&&!sv?' · '+T('bạn không có ván này','you lack this game'):'')+'</div></span></button>';}).join(''):
   '<div class="mp-empty">'+(MP.scanning?'⏳ '+T('Đang quét mạng…','Scanning network…'):T('Chưa thấy phòng nào cùng mạng. Hãy bật Queue trên máy kia.','No rooms on this network yet. Ask the other device to Queue.'))+'</div>')+(rs.length&&MP.scanning?'<div class="mp-empty">⏳</div>':'');
  $$('.mp-room',L).forEach(b=>b.onclick=()=>mpOpenJoin(rs[+b.dataset.i]));
}
/* ---------- Vào phòng (Join) ---------- */
function mpOpenJoin(x){
  const r=x.r;const sv=r.resume?mpSaves().find(s=>s.gid===r.resume):null;
  const m=modal('<h2 style="font-size:20px">'+esc(x.host||'')+' <small style="color:var(--tx3)">'+esc(x.ip)+'</small></h2>'+
   (r.fen?'<div class="mp-prev">'+miniBoard(r.fen,r.color==='w',220)+'<small>'+(r.resume?'⏸ ':'📋 ')+esc(r.pname||'')+' · '+T('Ván preset — không tính Elo','Preset game — no Elo')+'</small></div>':'')+'<div class="mp-info">Elo: <b>'+Math.round(r.elo)+'</b><br>Team: <b>'+mpTeam(r.color)+'</b><br>'+T('Thời gian','Time')+': <b>'+mpTimeTxt(r.time,r.inc)+'</b>'+(r.resume?'<br>⏸ '+T('Tiếp tục ván dở dang','Resuming a saved game'):'')+'</div>'+
   (r.pin?'<input id="mpPin" class="mp-pin" type="password" inputmode="numeric" maxlength="4" placeholder="PIN ••••">':'')+'<div class="mp-err" id="mpErr"></div>'+
   '<div class="btns"><button class="gbtn" id="mpX">✕</button><button class="gbtn green" id="mpJoin" '+(r.resume&&!sv?'disabled':'')+'>Join</button></div>',{sticky:true});
  MP.joinM={m,x,id:r.id};
  const close=()=>{m.close();MP.joinM=null;};
  $('#mpX',m.el).onclick=close;
  const pin=$('#mpPin',m.el);if(pin){pin.oninput=()=>{pin.value=pin.value.replace(/\D/g,'').slice(0,4);};}
  let cool=false;
  $('#mpJoin',m.el).onclick=async()=>{
    if(cool)return;const pv=pin?pin.value:'';if(r.pin&&pv.length!==4){$('#mpErr',m.el).textContent=T('PIN gồm 4 chữ số','PIN is 4 digits');return;}
    cool=true;$('#mpErr',m.el).textContent='';
    try{const ws=await mpConnect(x.ip);mpAttach(ws);MP.joining={x,sv};mpSend({t:'join',room:r.id,pin:pv,name:mpName(),elo:Math.round(profile.elo)});}
    catch(e){$('#mpErr',m.el).textContent=T('Không kết nối được','Cannot connect');setTimeout(()=>cool=false,1000);return;}
    MP.joinErr=c=>{ $('#mpErr',m.el).textContent=c==='badpin'?T('Sai PIN','Wrong PIN'):c==='gone'||c==='busy'?T('Phòng không còn','Room unavailable'):T('Đợi 1 giây rồi thử lại','Wait 1s');try{MP.ws&&MP.ws.close();}catch(e){}MP.ws=null;if(c==='gone'||c==='busy'){close();return;}setTimeout(()=>{cool=false;},1000);};
  };
}
function mpCheckJoinAlive(){const j=MP.joinM;if(!j)return;if(!mpAllRooms().some(x=>x.r.id===j.id&&x.ip===j.x.ip)&&!MP.ws){j.m.close();MP.joinM=null;toast(T('Phòng đã đóng','Room closed'));}}
/* ---------- Tạo phòng (Queue) ---------- */
let mpQ={color:'r',time:300,inc:0,save:null};
async function mpQueue(){
  if(MP.wait||MP.ws)return;
  const m0=modal('<div class="ico">⏳</div><h2 style="font-size:18px">'+T('Đang kiểm tra máy chủ LAN…','Checking LAN host…')+'</h2>',{sticky:true});
  let ok=false;
  if(isApk()){try{window.Lan.start();}catch(e){}}
  for(let i=0;i<8&&!ok;i++){try{const ws=await mpConnect('127.0.0.1');ws.close();ok=true;}catch(e){await new Promise(r=>setTimeout(r,250));}}
  m0.close();
  if(!ok){mpHostHelp();return;}
  mpCreateForm();
}
function mpHostHelp(){mpFetchIp();
  const m=modal('<h2 style="font-size:19px">'+T('Cần chạy máy chủ LAN trên PC','LAN host required on PC')+'</h2><div class="mp-info">'+T('Trình duyệt không mở được cổng mạng. Tải file nhỏ này, chạy bằng Python (không cần cài thêm gì):<br><code>python covua_host.py</code><br>rồi bấm Queue lại. Người khác vẫn thấy phòng của bạn như bình thường.','Browsers cannot open network ports. Download this small file and run it with Python (nothing else to install):<br><code>python covua_host.py</code><br>then press Queue again.')+'</div><div class="btns"><button class="gbtn" id="hX">'+T('Đóng','Close')+'</button><button class="gbtn green" id="hDl">⬇ covua_host.py</button></div>');
  $('#hX',m.el).onclick=m.close;
  $('#hDl',m.el).onclick=()=>{const b=new Blob([document.getElementById('src-host').textContent],{type:'text/x-python'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='covua_host.py';a.click();};
}
function mpCreateForm(){
  mpQ.save=null;mpQ.preset=null;
  const m=modal('<h2 style="font-size:20px">'+T('Tạo phòng','Create room')+'</h2><div class="mp-info">IP: <b>'+esc(mpMyIp()||'—')+'</b> · Elo <b>'+Math.round(profile.elo)+'</b></div>'+
   '<div class="preset-row"><button class="gbtn" id="mpUsePre">📋 Use preset</button><button class="gbtn red" id="mpPreX" hidden>✕</button><div class="ps-prev" id="mpPrePrev"></div></div>'+
   '<div id="mpOpts"><label class="lb">Team</label><div class="colors" id="mpCol"><button data-c="w" title="Trắng"></button><button data-c="r" class="on">🎲</button><button data-c="b" title="Đen"></button></div>'+
   '<label class="lb">'+T('Thời gian mỗi bên (giây) + cộng','Time per side (s) + increment')+'</label><div class="time-row"><div class="f"><input id="mpT" type="number" min="0" step="10" value="'+mpQ.time+'"></div><div class="f"><input id="mpI" type="number" min="0" step="1" value="'+mpQ.inc+'"></div></div><div class="tchips" id="mpTch"></div></div>'+
   '<label class="lb">PIN (4 '+T('số, tuỳ chọn','digits, optional')+')</label><input id="mpPinSet" class="mp-pin" inputmode="numeric" maxlength="4" placeholder="••••">'+
   '<div class="btns"><button class="gbtn" id="cX">'+T('Hủy','Cancel')+'</button><button class="gbtn green" id="cOk">Confirm</button></div>',{sticky:true});
  const el=m.el;const opts=$('#mpOpts',el);
  $('#mpCol',el).querySelectorAll('button').forEach(b=>{if(b.dataset.c!=='r')b.innerHTML=Pieces.svg(b.dataset.c==='w'?'wK':'bK');});
  [['∞',0,0],['Bullet 1|0',60,0],['Blitz 3|0',180,0],['Blitz 3|2',180,2],['Blitz 5|0',300,0],['Rapid 10|0',600,0],['Rapid 15|10',900,10]].forEach(([n,t,i])=>{const b=document.createElement('button');b.textContent=n;b.onclick=()=>{if(mpQ.save)return;$('#mpT',el).value=t;$('#mpI',el).value=i;};$('#mpTch',el).appendChild(b);});
  $$('#mpCol button',el).forEach(b=>b.onclick=()=>{if(mpQ.save)return;mpQ.color=b.dataset.c;$$('#mpCol button',el).forEach(x=>x.classList.toggle('on',x===b));});
  $('#mpPinSet',el).oninput=e=>{e.target.value=e.target.value.replace(/\D/g,'').slice(0,4);};
  const refresh=()=>{
    const sv=mpQ.save,pr=mpQ.preset;opts.classList.toggle('mp-dis',!!sv);$('#mpT',el).disabled=$('#mpI',el).disabled=!!sv;$('#mpPreX',el).hidden=!(sv||pr);
    if(sv){$$('#mpCol button',el).forEach(x=>x.classList.toggle('on',x.dataset.c===sv.color));$('#mpT',el).value=sv.time;$('#mpI',el).value=sv.inc;}
    $('#mpUsePre',el).innerHTML='📋 Use preset'+(sv?': <b>'+T('Ván dở dang','Saved round')+'</b>':pr?': <b>'+esc(pr.name)+'</b>':'');
    $('#mpPrePrev',el).innerHTML=sv?miniBoard(mpSaveFen(sv),sv.color==='b',84):pr?miniBoard(pr.fen,false,84):'';
  };
  const lastSaves=mpSaves();
  $('#mpUsePre',el).onclick=()=>{
    psPicker({allowEdit:false,extra:lastSaves.map((s,i)=>({id:'sv'+s.gid,title:(i===0?'Last disconnected round':T('Ván dở dang','Saved round'))+' · vs '+(s.oppName||'?'),sub:(s.color==='w'?T('Bạn cầm Trắng','You: White'):T('Bạn cầm Đen','You: Black'))+' · '+Math.ceil(s.moves.length/2)+' '+T('nước','moves')+' · '+mpTimeTxt(s.time,s.inc)+' · '+new Date(s.t).toLocaleString(),fen:mpSaveFen(s),flip:s.color==='b',save:s})),
      onPick:it=>{if(it.save){mpQ.save=it.save;mpQ.preset=null;}else{mpQ.preset=it;mpQ.save=null;}refresh();}});
  };
  $('#mpPreX',el).onclick=()=>{mpQ.save=null;mpQ.preset=null;refresh();};
  $('#cX',el).onclick=()=>{m.close();if(isApk()&&!MP.wait)try{window.Lan.stop();}catch(e){}};
  $('#cOk',el).onclick=async()=>{
    const pin=$('#mpPinSet',el).value;if(pin&&pin.length!==4)return toast(T('PIN phải đủ 4 số','PIN needs 4 digits'));
    let sv=mpQ.save,color=sv?sv.color:mpQ.color,time=sv?sv.time:Math.max(0,+$('#mpT',el).value||0),inc=sv?sv.inc:Math.max(0,+$('#mpI',el).value||0);
    if(!sv){mpQ.time=time;mpQ.inc=inc;mpQ.color=color;}
    m.close();await mpHost({color,time,inc,pin,save:sv,preset:mpQ.preset});
  };
  refresh();
}
async function mpHost(o){
  let ws;try{ws=await mpConnect('127.0.0.1');}catch(e){return mpHostHelp();}
  mpAttach(ws);MP.host=true;
  const meta={id:uid(),elo:Math.round(profile.elo),color:o.color,time:o.time,inc:o.inc,resume:o.save?o.save.gid:null,moves:o.save?o.save.moves.length:0,fen:o.save?mpSaveFen(o.save):(o.preset?o.preset.fen:null),pname:o.save?(o.save.pname||null):(o.preset?o.preset.name:null)};
  MP.hostCfg={...o,meta};
  mpSend({t:'host',room:meta,pin:o.pin||''});
  mpWaitOverlay();
}
function mpWaitOverlay(){mpFetchIp();
  if(MP.wait)MP.wait.close();const c=MP.hostCfg;
  const m=modal('<div class="ico mp-spin">⏳</div><h2 style="font-size:20px">Waiting for player…<br><small style="color:var(--tx2)">'+T('Đang chờ đối thủ…','')+'</small></h2><div class="mp-info">IP: <b>'+esc(mpMyIp()||'—')+'</b><br>'+T('Máy','Device')+': <b>'+esc(mpName())+'</b><br>Team: <b>'+mpTeam(c.color)+'</b> · '+mpTimeTxt(c.time,c.inc)+'<br>PIN: <b>'+(c.pin?esc(c.pin):T('không','none'))+'</b>'+(c.save?'<br>⏸ '+T('Tiếp tục ván dở dang','Resuming a saved game'):'')+'</div><div class="btns"><button class="gbtn red" id="wC">Cancel</button></div>',{sticky:true});
  MP.wait=m;$('#wC',m.el).onclick=mpCancelHost;
}
function mpCancelHost(){
  mpSend({t:'cancel'});try{MP.ws&&MP.ws.close();}catch(e){}MP.ws=null;MP.host=false;
  if(MP.wait){MP.wait.close();MP.wait=null;}
  if(isApk()&&!(G&&G.cfg.mode==='mp'&&!G.over))try{window.Lan.stop();}catch(e){}
}
/* ---------- Tin nhắn ---------- */
function mpOnMsg(j){
  const t=j.t;
  if(t==='err'){if(j.c==='gone'&&mpRetry){clearTimeout(mpRetry);mpRetry=null;mpBanner('');mpPeerLost('conn');return;}if(MP.joinErr)MP.joinErr(j.c);return;}
  if(t==='hosted'){if(j.ip&&j.ip!=='127.0.0.1'){mpPcIp=j.ip;document.querySelectorAll('.mp-info b').forEach((e,i)=>{if(i===0&&/^[—\d.]*$/.test(e.textContent))e.textContent=j.ip;});}mpSessSet({room:MP.hostCfg.meta.id,token:j.token,role:'host',ip:'127.0.0.1',gid:null});return;}
  if(t==='resumed'){mpResumed();return;}
  if(t==='peer_off'){mpPauseClock(true);mpBanner('⏳ '+T('Đối thủ mất kết nối — đang chờ họ quay lại…','Opponent disconnected — waiting for them…'));return;}
  if(t==='peer_on'){mpBanner('');mpPauseClock(false);if(G&&G.cfg.mode==='mp')mpSend({t:'sync',moves:G.plies.map(p=>p.uci)});return;}
  if(t==='sync'){if(G&&G.cfg.mode==='mp'&&!G.over){const mine=G.plies.length,rm=j.moves||[];if(rm.length>mine){MP.replaying=true;for(let i=mine;i<rm.length;i++){const m=G.pos.legal().find(x=>G.pos.uci(x)===rm[i]);if(!m)break;playMove(m,true);}MP.replaying=false;mpSaveNow();}}return;}
  if(t==='joined'){ // phía khách
    if(MP.joinM){MP.joinM.m.close();MP.joinM=null;}
    const r=j.room;MP.room=r;MP.host=false;mpSessSet({room:r.id,token:j.token,role:'guest',ip:MP.joining.x.ip,gid:null});
    MP.waitStart=modal('<div class="ico mp-spin">⏳</div><h2 style="font-size:19px">'+T('Đã vào phòng, chờ chủ phòng bắt đầu…','Joined, waiting for host to start…')+'</h2>',{sticky:true});return;
  }
  if(t==='guest'){ // phía chủ: có người vào
    const c=MP.hostCfg;if(MP.wait){MP.wait.close();MP.wait=null;}
    let hostColor=c.color==='r'?(Math.random()<.5?'w':'b'):c.color;
    const gid=c.save?c.save.gid:uid();const fen0=c.save?c.save.fen0:(c.preset?c.preset.fen:null);
    MP.peer={name:j.name,elo:j.elo};
    MP.pending={gid,hostColor,time:c.time,inc:c.inc,save:c.save,fen:fen0};
    mpSend({t:'start',fen:fen0,pname:c.save?(c.save.pname||null):(c.preset?c.preset.name:null),gid,hostColor,time:c.time,inc:c.inc,name:mpName(),elo:Math.round(profile.elo),moves:c.save?c.save.moves:[],clk:c.save?c.save.clk:null,resume:!!c.save});
    if(!c.save)mpBegin({gid,color:hostColor,time:c.time,inc:c.inc,oppName:j.name,oppElo:j.elo,moves:[],clk:null,resume:false,fen:fen0,pname:c.preset?c.preset.name:null});
    return;
  }
  if(t==='start'){ // phía khách
    if(MP.waitStart){MP.waitStart.close();MP.waitStart=null;}
    const myColor=j.hostColor==='w'?'b':'w';let moves=j.moves||[],clk=j.clk;
    if(j.resume){const s=mpSaves().find(x=>x.gid===j.gid);if(!s){toast(T('Bạn không có ván này','You lack this game'));mpLeaveSock();return;}if(s.moves.length>moves.length){moves=s.moves;clk=s.clk;}}
    mpSend({t:'adopt',moves,clk});
    mpBegin({gid:j.gid,color:myColor,time:j.time,inc:j.inc,oppName:j.name,oppElo:j.elo,moves,clk,resume:!!j.resume,fen:j.fen||null,pname:j.pname||null});return;
  }
  if(t==='adopt'){ // chủ nhận bản cuối (ván tiếp tục)
    const p=MP.pending;if(!p||!p.save)return;
    mpBegin({gid:p.gid,color:p.hostColor,time:p.time,inc:p.inc,oppName:MP.peer.name,oppElo:MP.peer.elo,moves:j.moves||[],clk:j.clk,resume:true,fen:p.fen,pname:p.save&&p.save.pname||null});return;
  }
  if(t==='chat'){if(typeof chatRecv==='function')chatRecv(j);return;}
  if(!G||G.cfg.mode!=='mp'||G.over)return;
  if(t==='flag'){if(G)G.secret=true;return;}
  if(t==='tp'){if(G&&!G.over)sxApplyTp(G,j.f,j.t2);return;}
  if(t==='move'&&j.raw&&G){MP.replaying=false;playMove(sxRaw(j.uci),true);if(j.ms!=null&&G.timed)G.clock.ms[1-G.me]=j.ms;return;}
  if(t==='move'){const m=G.pos.legal().find(x=>G.pos.uci(x)===j.uci);if(m){MP.replaying=false;playMove(m,true);if(j.ms!=null&&G.timed)G.clock.ms[1-G.me]=j.ms;}return;}
  if(t==='resign'){endGame(G,{winner:G.me,reason:'resign'});return;}
  if(t==='drawReq'){ask(T('Đối thủ xin hòa. Chấp nhận?','Opponent offers a draw. Accept?'),T('Chấp nhận','Accept'),T('Từ chối','Decline')).then(y=>{if(!G||G.over)return;mpSend({t:y?'drawAcc':'drawDec'});if(y)endGame(G,{winner:null,reason:'agreement'});});return;}
  if(t==='drawAcc'){endGame(G,{winner:null,reason:'agreement'});return;}
  if(t==='drawDec'){toast(T('Đối thủ từ chối hòa','Draw declined'));return;}
  if(t==='undoReq'){ask(T('Đối thủ xin hoàn tác nước đi. Đồng ý?','Opponent asks to take back a move. Allow?'),T('Đồng ý','Allow'),T('Từ chối','Decline')).then(y=>{if(!G||G.over)return;const ok=y&&G.plies.length===j.n;mpSend({t:ok?'undoAcc':'undoDec',k:j.k,n:j.n});if(ok)undo(j.k);});return;}
  if(t==='undoAcc'){if(G.plies.length===j.n)undo(j.k);return;}
  if(t==='undoDec'){toast(T('Đối thủ không đồng ý hoàn tác','Undo declined'));return;}
  if(t==='left'){mpSessClear();mpBanner('');mpPeerLost('peer');return;}
}
function mpLeaveSock(){try{MP.ws&&MP.ws.close();}catch(e){}MP.ws=null;}
/* ---------- Bắt đầu ván ---------- */
function mpBegin(o){
  if(MP.waitStart){MP.waitStart.close();MP.waitStart=null;}
  MP.peerGone=false;mpSessSet({gid:o.gid});
  startGame({mode:'mp',color:o.color,time:o.time,inc:o.inc,oppName:o.oppName,oppElo:o.oppElo,gid:o.gid,fen:o.fen||undefined,presetName:o.pname||undefined});
  MP.replaying=true;
  for(const u of o.moves){const m=G.pos.legal().find(x=>G.pos.uci(x)===u);if(!m)break;playMove(m,true);}
  MP.replaying=false;
  $('#btnHelp').hidden=true;
  if(o.resume&&o.clk&&G.timed){G.clock.ms=[o.clk[0],o.clk[1]];}
  if(o.resume){ // 5 giây đọc lại bàn cờ, đồng hồ chưa chạy
    G.hold=true;G.clock.active=null;updateClocks();let n=5;
    const box=document.createElement('div');box.className='mp-hold';$('#board').parentNode.appendChild(box);
    const tk=()=>{if(!G||G.over){box.remove();return;}if(n<=0){box.remove();G.hold=false;if(G.timed&&G.plies.length>=2){G.clock.active=G.pos.turn;G.clock.last=performance.now();}G.turnStart=performance.now();updateClocks();return;}
      box.innerHTML='⏸ '+T('Ván tiếp tục sau','Game resumes in')+' <b>'+n+'</b>s';n--;setTimeout(tk,1000);};tk();
  }
  if(typeof chatOpen==='function')chatOpen(o.gid,o.oppName,o.oppElo);
  mpSaveNow();
}
/* ---------- Hook từ ván cờ ---------- */
const MPH={
  onPlayed(g,rec,remote){if(g.cfg.mode!=='mp')return;if(!remote&&!MP.replaying)mpSend({t:'move',uci:rec.uci,raw:rec.m&&rec.m.raw?1:0,ms:g.timed?g.clock.ms[rec.color]:null});if(!MP.replaying)mpSaveNow();},
  onEnd(g){if(g.cfg.mode!=='mp')return;mpDropSave(g.cfg.gid);mpSend({t:'bye'});mpSessClear();mpBanner('');clearTimeout(mpRetry);mpRetry=null;mpLeaveSock();MP.host=false;if(isApk())try{window.Lan.stop();}catch(e){}},
  async resign(){const g=G;if(!g||g.over)return;if(await ask(T('Bạn chắc chắn muốn đầu hàng?','Resign this game?'),T('Đầu hàng','Resign'),T('Chơi tiếp','Keep playing'))){mpSend({t:'resign'});endGame(g,{winner:1-g.me,reason:'resign'});}},
  offerDraw(){const g=G;if(!g||g.over)return;if(MP.peerGone)return toast(T('Đối thủ đã rời','Opponent is gone'));mpSend({t:'drawReq'});toast(T('Đã gửi lời xin hòa','Draw offer sent'));},
  reqUndo(){const g=G;if(!g||g.over)return;if(MP.peerGone)return toast(T('Đối thủ đã rời','Opponent is gone'));const k=g.pos.turn===g.me?(g.plies.length>=2?2:0):(g.plies.length>=1?1:0);if(!k)return;mpSend({t:'undoReq',k,n:g.plies.length});toast(T('Đã gửi yêu cầu hoàn tác','Undo request sent'));}
};
function mpPeerLost(why){
  const g=G;if(!g||g.cfg.mode!=='mp'||g.over||MP.peerGone)return;
  MP.peerGone=true;g.clock.active=null;mpSaveNow();updateClocks();const w=MP.ws;MP.ws=null;MP.host=false;mpSessClear();try{w&&w.close();}catch(e){}
  if(isApk())try{window.Lan.stop();}catch(e){}
  $('#feedback').innerHTML='⚠ '+(why==='conn'?T('Mất kết nối.','Connection lost.'):T('Đối thủ đã rời phòng.','Opponent left.'))+' '+T('Ván đã được lưu — vào Multiplayer → Queue để tiếp tục.','Game saved — open Multiplayer → Queue to resume.');
  toast(T('Ván đã lưu, có thể tiếp tục sau','Game saved, resume later'));
}
function mpInit(){
  const seg=$('#segMode');if(!seg)return;
  const b=document.createElement('button');b.dataset.mode='mp';b.innerHTML='🌐 Multiplayer';b.onclick=()=>window.__segClick(b);seg.appendChild(b);
  const pane=document.createElement('div');pane.id='mpPane';pane.hidden=true;$('#sfPane').after(pane);
}

/* Tải lại trang giữa ván: tự khôi phục ván từ bản lưu và nối lại phòng */
function mpAutoResume(){
  const ss=mpSessGet();if(!ss||!ss.gid||!profile)return;
  const sv=mpSaves().find(x=>x.gid===ss.gid);if(!sv){mpSessClear();return;}
  MP.sess=ss;
  const peerName=sv.oppName,peerElo=sv.oppElo;
  startGame({mode:'mp',color:sv.color,time:sv.time,inc:sv.inc,oppName:peerName,oppElo:peerElo,gid:sv.gid,fen:sv.fen0||undefined,presetName:sv.pname||undefined});
  MP.replaying=true;for(const u of sv.moves){const m=G.pos.legal().find(x=>G.pos.uci(x)===u);if(!m)break;playMove(m,true);}MP.replaying=false;
  $('#btnHelp').hidden=true;if(sv.clk&&G.timed)G.clock.ms=[sv.clk[0],sv.clk[1]];
  G.clock.paused=(G.timed&&G.plies.length>=2)?G.pos.turn:null;G.clock.active=null;updateClocks();
  if(typeof chatOpen==='function')chatOpen(sv.gid,peerName,peerElo);
  mpReconnect();
}
