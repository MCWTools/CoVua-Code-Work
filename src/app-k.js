/* ===================== APP – phần K: Chat trong ván Multiplayer ===================== */
const CHAT_KEY='covua_chat_v1',CHAT_MAX=200;
const CH={gid:null,msgs:[],seen:new Set(),peer:''};
function chatLoad(gid){try{const all=JSON.parse(localStorage.getItem(CHAT_KEY)||'{}');return all[gid]||[];}catch(e){return [];}}
function chatSave(){
  if(!CH.gid)return;
  try{
    const all=JSON.parse(localStorage.getItem(CHAT_KEY)||'{}');
    all[CH.gid]=CH.msgs.slice(-CHAT_MAX);
    const keys=Object.keys(all);if(keys.length>8)for(const k of keys.slice(0,keys.length-8))delete all[k];
    localStorage.setItem(CHAT_KEY,JSON.stringify(all));
  }catch(e){}
}
const chatTime=ts=>{const d=new Date(ts);return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');};
function chatRender(){
  const log=$('#chatLog');if(!log)return;
  const stick=log.scrollHeight-log.scrollTop-log.clientHeight<40;
  log.innerHTML=CH.msgs.length?CH.msgs.map(m=>m.sys?'<div class="chat-sys">'+esc(m.text)+'</div>':
    '<div class="chat-msg '+(m.me?'me':'them')+'">'+esc(m.text)+'<small>'+chatTime(m.ts)+'</small></div>').join(''):
    '<div class="chat-empty">'+T('Chưa có tin nhắn. Nói gì đó với đối thủ nhé!','No messages yet. Say hi to your opponent!')+'</div>';
  if(stick||CH.forceStick){log.scrollTop=log.scrollHeight;CH.forceStick=false;}
}
function chatOpen(gid,oppName,oppElo){
  const col=$('#chatCol');if(!col)return;
  CH.gid=gid;CH.msgs=chatLoad(gid);CH.seen=new Set(CH.msgs.map(m=>m.id));
  CH.peer=(oppName||'')+(oppElo?' · '+Math.round(oppElo):'');
  $('#chatPeer').textContent=CH.peer;col.hidden=false;CH.forceStick=true;chatRender();
  $('#chatInput').placeholder=T('Nhập tin nhắn…','Type a message…');
}
function chatClose(){const col=$('#chatCol');if(col)col.hidden=true;CH.gid=null;CH.msgs=[];CH.seen=new Set();}
function chatAdd(m){
  if(m.id&&CH.seen.has(m.id))return;if(m.id)CH.seen.add(m.id);
  CH.msgs.push(m);if(CH.msgs.length>CHAT_MAX)CH.msgs.shift();chatSave();chatRender();
}
function chatRecv(j){
  if(!CH.gid||!G||G.cfg.mode!=='mp'||typeof j.text!=='string')return;
  const text=j.text.slice(0,300);if(!text.trim())return;
  chatAdd({id:String(j.id||uid()),me:false,text,ts:Date.now()});
  if(document.hidden||$('#chatInput')!==document.activeElement)try{Sound.play('tick');}catch(e){}
}
function chatSend(){
  const inp=$('#chatInput');const text=(inp.value||'').trim().slice(0,300);if(!text||!CH.gid)return;
  const id=uid();
  if(!MP.ws||MP.ws.readyState!==1){toast(T('Mất kết nối — chưa gửi được','Offline — message not sent'));return;}
  mpSend({t:'chat',id,text,ts:Date.now()});
  CH.forceStick=true;chatAdd({id,me:true,text,ts:Date.now()});inp.value='';
}
function chatInit(){
  const f=$('#chatForm');if(!f)return;
  f.addEventListener('submit',e=>{e.preventDefault();chatSend();});
  // phím tắt của bàn cờ (F, H, U, D, E, mũi tên…) không được ăn phím khi đang gõ chat
  $('#chatInput').addEventListener('keydown',e=>e.stopPropagation());
}
