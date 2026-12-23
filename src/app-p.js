/* ===================== APP – phần P: Preset / Setup bàn cờ ===================== */
const PS_PRE='covua_preset_';
function psList(){
  const out=[];try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&k.startsWith(PS_PRE)){try{const p=JSON.parse(localStorage.getItem(k));if(p&&p.fen)out.push(p);}catch(e){}}}}catch(e){}
  return out.sort((a,b)=>(b.t||0)-(a.t||0));
}
const psGet=id=>{try{return JSON.parse(localStorage.getItem(PS_PRE+id));}catch(e){return null;}};
const psPut=p=>{try{localStorage.setItem(PS_PRE+p.id,JSON.stringify(p));}catch(e){toast('Không lưu được preset');}};
const psDel=id=>{try{localStorage.removeItem(PS_PRE+id);}catch(e){}};
/* hình bàn cờ thu nhỏ từ FEN; flip=true: đen ở dưới */
function miniBoard(fen,flip,px){
  const rows=fen.split(' ')[0].split('/');const grid=[];
  rows.forEach(r=>{const row=[];for(const ch of r){if(/\d/.test(ch))for(let i=0;i<+ch;i++)row.push(null);else row.push((ch===ch.toUpperCase()?'w':'b')+ch.toUpperCase());}grid.push(row);});
  let h='<div class="mini" style="--ms:'+(px||150)+'px">';
  for(let r=0;r<8;r++)for(let f=0;f<8;f++){const rr=flip?7-r:r,ff=flip?7-f:f;const p=(grid[rr]||[])[ff];h+='<i class="'+((rr+ff)%2?'d':'l')+'">'+(p?Pieces.svg(p):'')+'</i>';}
  return h+'</div>';
}
/* ---------- Chọn preset (dùng cho chơi bot và phòng online) ---------- */
function psPicker(opts){ // opts:{extra:[{id,title,sub,fen,flip,pick}],onPick(p),allowEdit}
  const list=psList();
  const m=modal('<h2 style="font-size:20px">Preset</h2><div class="ps-list" id="psL"></div><div class="btns"><button class="gbtn" id="psClose">Đóng</button></div>',{sticky:false});
  const L=$('#psL',m.el);
  const items=[].concat(opts.extra||[],list.map(p=>({id:p.id,title:p.name,sub:'Preset',fen:p.fen,preset:p})));
  const draw=()=>{
    L.innerHTML=items.length?items.map((it,i)=>'<div class="ps-it" data-i="'+i+'">'+miniBoard(it.fen,!!it.flip,96)+'<div class="ps-tx"><b>'+esc(it.title)+'</b><small>'+esc(it.sub||'')+'</small></div><div class="ps-act">'+
      '<button class="gbtn green" data-a="pick">Chọn</button>'+(it.preset&&opts.allowEdit?'<button class="gbtn" data-a="edit">Sửa</button><button class="gbtn red" data-a="del">Xóa</button>':'')+'</div></div>').join(''):'<div class="mp-empty">Chưa có preset nào. Bấm ➕ Setup để tạo.</div>';
    $$('.ps-it',L).forEach(el=>{const it=items[+el.dataset.i];
      $('[data-a=pick]',el).onclick=()=>{m.close();opts.onPick(it.preset||it);};
      const e=$('[data-a=edit]',el);if(e)e.onclick=()=>{m.close();psOpenEditor(it.preset);};
      const d=$('[data-a=del]',el);if(d)d.onclick=async()=>{if(await ask('Xóa preset "'+it.title+'"?','Xóa','Giữ lại')){psDel(it.id);items.splice(+el.dataset.i,1);if(opts.onDeleted)opts.onDeleted(it.id);draw();}};});
  };
  draw();$('#psClose',m.el).onclick=m.close;return m;
}
/* ---------- Trình soạn thế cờ ---------- */
const ED={sq:{},turn:'w',flip:false,tab:'w',name:'',id:null,drag:null};
const edKey=(f,r)=>f+r*8;
function edFen(turn){
  const rows=[];for(let r=7;r>=0;r--){let s='',e=0;for(let f=0;f<8;f++){const p=ED.sq[edKey(f,r)];if(!p){e++;continue;}if(e){s+=e;e=0;}s+=p[0]==='w'?p[1]:p[1].toLowerCase();}if(e)s+=e;rows.push(s);}
  let c='';const g=(sq,p)=>ED.sq[sq]===p;
  if(g(edKey(4,0),'wK')){if(g(edKey(7,0),'wR'))c+='K';if(g(edKey(0,0),'wR'))c+='Q';}
  if(g(edKey(4,7),'bK')){if(g(edKey(7,7),'bR'))c+='k';if(g(edKey(0,7),'bR'))c+='q';}
  return rows.join('/')+' '+(turn||ED.turn)+' '+(c||'-')+' - 0 1';
}
function edCheckLegal(){ // trả về lỗi (chuỗi) hoặc ''
  let wk=-1,bk=-1,wp=0,bp=0,wn=0,bn=0;
  for(const k in ED.sq){const p=ED.sq[k];if(p==='wK')wk=+k;else if(p==='bK')bk=+k;if(p==='wP')wp++;if(p==='bP')bp++;if(p[0]==='w')wn++;else bn++;
    if(p[1]==='P'&&(Math.floor(+k/8)===0||Math.floor(+k/8)===7))return 'Tốt không được đứng hàng 1 hoặc hàng 8.';}
  if(wk<0||bk<0)return 'Thiếu vua.';
  if(Math.abs((wk&7)-(bk&7))<=1&&Math.abs((wk>>3)-(bk>>3))<=1)return 'Hai vua không được đứng kề nhau.';
  if(wp>8||bp>8)return 'Mỗi bên tối đa 8 tốt.';if(wn>16||bn>16)return 'Mỗi bên tối đa 16 quân.';
  try{for(const t of ['w','b']){const p=Pos.fromFEN(edFen(t));if(p.inCheck())return 'Không được đặt quân khiến vua bị chiếu (thế cờ phải hợp lệ).';}}catch(e){return 'Thế cờ không hợp lệ.';}
  return '';
}
function psOpenEditor(preset){
  ED.sq={};ED.turn='w';ED.flip=false;ED.tab='w';ED.name=preset?preset.name:'';ED.id=preset?preset.id:null;
  if(preset){const rows=preset.fen.split(' ')[0].split('/');rows.forEach((r,i)=>{let f=0;for(const ch of r){if(/\d/.test(ch))f+=+ch;else{ED.sq[edKey(f,7-i)]=(ch===ch.toUpperCase()?'w':'b')+ch.toUpperCase();f++;}}});ED.turn=preset.fen.split(' ')[1]||'w';}
  else{ED.sq[edKey(4,0)]='wK';ED.sq[edKey(4,7)]='bK';}
  ['setup','game','learn'].forEach(i=>{const e=$('#'+i);if(e)e.hidden=true;});$('#editor').hidden=false;
  edRender();
}
function psCloseEditor(){$('#editor').hidden=true;$('#setup').hidden=false;if(typeof renderPresetRow==='function')renderPresetRow();}
function edRender(){
  const E=$('#editor');
  let bd='<div class="ed-board" id="edBoard">';
  for(let r=0;r<8;r++)for(let f=0;f<8;f++){const rr=ED.flip?r:7-r,ff=ED.flip?7-f:f;const k=edKey(ff,rr);const p=ED.sq[k];
    bd+='<div class="ed-sq '+((rr+ff)%2?'l':'d')+'" data-k="'+k+'">'+(p?'<span class="ed-pc" data-p="'+p+'" data-k="'+k+'">'+Pieces.svg(p)+'</span>':'')+'</div>';}
  bd+='</div>';
  const pal=['Q','R','B','N','P'].map(t=>'<div class="ed-pal" data-p="'+ED.tab+t+'">'+Pieces.svg(ED.tab+t)+'</div>').join('');
  E.innerHTML='<div class="ed-top"><button class="ibtn" id="edBack">◀ Quay lại</button><div class="ed-title">Setup thế cờ'+(ED.id?' · đang sửa':'')+'</div></div>'+
   '<div class="ed-wrap"><div class="ed-bcol">'+bd+'<div class="ed-msg" id="edMsg">Kéo 2 vua đi đâu cũng được. Kéo quân từ bảng bên phải vào bàn cờ; kéo quân ra ngoài để xóa.</div></div>'+
   '<aside class="ed-side card"><div class="ed-tabs"><button data-t="w" class="'+(ED.tab==='w'?'on':'')+'">Trắng</button><button data-t="b" class="'+(ED.tab==='b'?'on':'')+'">Đen</button></div>'+
   '<div class="ed-pals" id="edPals">'+pal+'</div>'+
   '<label class="lb">Lượt đi trước</label><div class="seg"><button data-turn="w" class="'+(ED.turn==='w'?'on':'')+'">Trắng</button><button data-turn="b" class="'+(ED.turn==='b'?'on':'')+'">Đen</button></div>'+
   '<div class="ed-btns"><button class="gbtn" id="edFlip">⇅ Lật bàn</button><button class="gbtn" id="edClear">🗑 Xóa hết (giữ vua)</button><button class="gbtn" id="edStd">↻ Thế ban đầu</button></div>'+
   '<button class="gbtn green big" id="edSave">💾 Save preset</button></div></div>';
  $('#edBack').onclick=()=>{psCloseEditor();};
  $$('.ed-tabs button',E).forEach(b=>b.onclick=()=>{ED.tab=b.dataset.t;edRender();});
  $$('[data-turn]',E).forEach(b=>b.onclick=()=>{ED.turn=b.dataset.turn;edRender();});
  $('#edFlip').onclick=()=>{ED.flip=!ED.flip;edRender();};
  $('#edClear').onclick=()=>{const wk=Object.keys(ED.sq).find(k=>ED.sq[k]==='wK'),bk=Object.keys(ED.sq).find(k=>ED.sq[k]==='bK');ED.sq={};if(wk)ED.sq[wk]='wK';if(bk)ED.sq[bk]='bK';edRender();};
  $('#edStd').onclick=()=>{const p=Pos.start().toFEN();ED.sq={};p.split(' ')[0].split('/').forEach((r,i)=>{let f=0;for(const ch of r){if(/\d/.test(ch))f+=+ch;else{ED.sq[edKey(f,7-i)]=(ch===ch.toUpperCase()?'w':'b')+ch.toUpperCase();f++;}}});edRender();};
  $('#edSave').onclick=edSave;
  edBind();
}
function edMsg(t,bad){const m=$('#edMsg');if(m){m.textContent=t;m.classList.toggle('bad',!!bad);}}
function edBind(){
  const E=$('#editor');
  const down=e=>{
    const t=e.target.closest('.ed-pc,.ed-pal');if(!t||e.button>0)return;e.preventDefault();
    const from=t.classList.contains('ed-pc')?+t.dataset.k:null;
    const g=document.createElement('div');g.className='ed-ghost';g.innerHTML=Pieces.svg(t.dataset.p);document.body.appendChild(g);
    const sz=$('.ed-sq',E).offsetWidth;g.style.width=g.style.height=sz+'px';
    ED.drag={p:t.dataset.p,from,g,sz};move(e);
    if(from!=null)t.style.opacity=.25;
  };
  const move=e=>{const d=ED.drag;if(!d)return;d.g.style.left=(e.clientX-d.sz/2)+'px';d.g.style.top=(e.clientY-d.sz/2)+'px';};
  const up=e=>{
    const d=ED.drag;if(!d)return;ED.drag=null;d.g.remove();
    const el=document.elementFromPoint(e.clientX,e.clientY);const sq=el&&el.closest('.ed-sq');
    const prev=JSON.stringify(ED.sq);
    if(!sq){ // kéo ra ngoài: xóa (trừ vua)
      if(d.from!=null){if(d.p[1]==='K'){edMsg('Không thể xóa vua — hãy kéo vua vào bàn cờ.',true);}else delete ED.sq[d.from];}
    }else{
      const k=+sq.dataset.k;if(d.from===k){edRender();return;}
      if(d.from!=null)delete ED.sq[d.from];
      const old=ED.sq[k];
      if(old&&old[1]==='K'){ED.sq=JSON.parse(prev);edMsg('Không đặt quân đè lên vua.',true);edRender();return;}
      ED.sq[k]=d.p;
    }
    const err=edCheckLegal();let txt,bad;
    if(err&&sq){ED.sq=JSON.parse(prev);txt='⛔ '+err;bad=true;}else{txt=err?('⚠ '+err):'OK — thế cờ hợp lệ.';bad=!!err;}
    edRender();edMsg(txt,bad);
  };
  $('#editor').onpointerdown=down;
  if(!edBind._on){edBind._on=true;window.addEventListener('pointermove',move);window.addEventListener('pointerup',up);}
}
function edSave(){
  const err=edCheckLegal();if(err)return edMsg('⛔ '+err,true);
  const m=modal('<h2 style="font-size:20px">Tên preset</h2><input id="psName" class="mp-pin" style="letter-spacing:0;text-align:left" maxlength="40" placeholder="VD: Chỉ còn Vua + Hậu" value="'+esc(ED.name||'')+'"><div class="btns"><button class="gbtn" id="pnX">Hủy</button><button class="gbtn green" id="pnOk">Lưu</button></div>',{sticky:true});
  $('#pnX',m.el).onclick=m.close;setTimeout(()=>{const i=$('#psName',m.el);i&&i.focus();},50);
  const ok=()=>{const nm=($('#psName',m.el).value||'').trim();if(!nm)return toast('Hãy đặt tên preset');
    const p={id:ED.id||(Date.now().toString(36)+Math.random().toString(36).slice(2,5)),name:nm,fen:edFen(),t:Date.now()};psPut(p);ED.id=p.id;ED.name=nm;m.close();toast('Đã lưu preset "'+esc(nm)+'"');if(cfg.preset&&cfg.preset.id===p.id)cfg.preset=p;};
  $('#pnOk',m.el).onclick=ok;$('#psName',m.el).onkeydown=e=>{if(e.key==='Enter')ok();};
}
/* ---------- Hàng Preset trong màn hình chơi với máy ---------- */
function renderPresetRow(){
  const r=$('#presetRow');if(!r)return;
  r.innerHTML='<button class="gbtn" id="btnPreset">📋 Preset'+(cfg.preset?': <b>'+esc(cfg.preset.name)+'</b>':'')+'</button>'+(cfg.preset?'<button class="gbtn red" id="btnPresetX" title="Không dùng preset">✕</button>':'')+'<button class="gbtn" id="btnSetupNew">➕ Setup</button>'+(cfg.preset?'<div class="ps-prev">'+miniBoard(cfg.preset.fen,cfg.color==='b',92)+'<small>Ván preset không tính Elo</small></div>':'');
  $('#btnPreset').onclick=()=>psPicker({allowEdit:true,onPick:p=>{cfg.preset=p;renderPresetRow();},onDeleted:id=>{if(cfg.preset&&cfg.preset.id===id){cfg.preset=null;renderPresetRow();}}});
  const x=$('#btnPresetX');if(x)x.onclick=()=>{cfg.preset=null;renderPresetRow();};
  $('#btnSetupNew').onclick=()=>psOpenEditor(null);
}
function psInit(){
  const ed=document.createElement('section');ed.id='editor';ed.hidden=true;document.body.insertBefore(ed,$('#toast'));
  const row=document.createElement('div');row.id='presetRow';row.className='preset-row';const r2=$('.setup-card .row2');r2.parentNode.insertBefore(row,r2);
  renderPresetRow();
  $$('#colors button').forEach(b=>b.addEventListener('click',()=>{if(cfg.preset)renderPresetRow();}));
}
