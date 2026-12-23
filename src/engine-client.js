/* ===== EngineClient: Stockfish (wasm, Blob worker) + fallback JS ===== */
(function(root){
'use strict';
function b64ToBytes(b64){const bin=atob(b64);const u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return u;}
class EngineClient{
  constructor(name){this.name=name;this.kind=null;this.w=null;this.queue=[];this.cur=null;this.seq=0;this.opts={};this.ready=false;this.epoch=0;}
  async start(assets){
    this._assets=assets;
    // thử Stockfish wasm
    if(assets&&assets.sfJs&&assets.sfWasm&&typeof WebAssembly==='object'){
      try{ await this._startSF(assets); this.kind='stockfish'; this.ready=true; return 'stockfish'; }
      catch(e){ console.warn('[engine] Stockfish lỗi, dùng engine dự phòng:',e); try{this.w&&this.w.terminate();}catch(_){} this.w=null; }
    }
    await this._startFallback(assets);this.kind='fallback';this.ready=true;return 'fallback';
  }
  _startSF(assets){
    return new Promise((resolve,reject)=>{
      const wasmUrl='https://sf.local/stockfish.wasm';
      const shim='(function(){var W=__WASM__;var of=self.fetch;self.fetch=function(u,o){if(String(u).indexOf("sf.local")>=0)return Promise.resolve(new Response(W,{status:200,headers:{"Content-Type":"application/wasm"}}));return of.apply(self,arguments)};})();\n';
      // wasm bytes được nhúng dưới dạng chuỗi base64 trong worker
      let bin='';const u8=assets.sfWasm;for(let i=0;i<u8.length;i+=32768)bin+=String.fromCharCode.apply(null,u8.subarray(i,i+32768));
      const b64=btoa(bin);
      const pre='var __b=atob("'+b64+'"),__u=new Uint8Array(__b.length);for(var __i=0;__i<__b.length;__i++)__u[__i]=__b.charCodeAt(__i);\n';
      const jsUrl=URL.createObjectURL(new Blob([pre,shim.replace('__WASM__','new Blob([__u],{type:"application/wasm"})'),assets.sfJs],{type:'text/javascript'}));
      const w=new Worker(jsUrl+'#'+encodeURIComponent(wasmUrl));
      this.w=w;let stage=0;
      const timer=setTimeout(()=>reject(new Error('timeout khởi động Stockfish')),15000);
      w.onerror=e=>{clearTimeout(timer);reject(new Error(e.message||'worker error'));};
      w.onmessage=e=>{
        const line=typeof e.data==='string'?e.data:'';
        if(stage===0&&line.indexOf('uciok')>=0){stage=1;w.postMessage('setoption name UCI_ShowWDL value true');w.postMessage('setoption name Hash value '+((typeof navigator!=='undefined'&&/Android|Mobile/i.test(navigator.userAgent))?8:16));w.postMessage('isready');}
        else if(stage===1&&line.indexOf('readyok')>=0){stage=2;clearTimeout(timer);w.onmessage=ev=>this._onSF(ev.data);resolve();}
      };
      w.postMessage('uci');
    });
  }
  _startFallback(assets){
    return new Promise((resolve,reject)=>{
      const src=assets.fallbackSrc;const url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
      const w=new Worker(url);this.w=w;
      const timer=setTimeout(()=>reject(new Error('fallback timeout')),8000);
      w.onmessage=e=>{if(e.data&&e.data.type==='ready'){clearTimeout(timer);w.onmessage=ev=>this._onFB(ev.data);resolve();}};
      w.onerror=e=>{clearTimeout(timer);reject(new Error(e.message));};
    });
  }
  /* req: {fen, depth, movetime, multipv, skill, elo} -> Promise<{lines, best, depth}> */
  analyze(req){
    return new Promise(resolve=>{
      const job={req,resolve,id:++this.seq,epoch:this.epoch};
      this.queue.push(job);this._pump();
    });
  }
  cancelAll(){
    this.epoch++;
    const q=this.queue;this.queue=[];
    for(const j of q)j.resolve({lines:[],best:null,cancelled:true,depth:0});
    if(this.cur){this.cur.cancelled=true;if(this.kind==='stockfish')this.w.postMessage('stop');else{this._restartFallback();}}
  }
  _restartFallback(){ // fallback không có lệnh stop → khởi động lại worker
    const cur=this.cur;this.cur=null;
    try{this.w.terminate();}catch(_){}
    if(cur)cur.resolve({lines:[],best:null,cancelled:true,depth:0});
    this._startFallback(this._assets||{fallbackSrc:this._fbSrc}).then(()=>this._pump());
  }
  _pump(){
    if(this.cur||!this.queue.length||!this.ready)return;
    const job=this.queue.shift();this.cur=job;job.lines={};
    const r=job.req;
    if(this.kind==='stockfish'){
      const w=this.w,o=this.opts;
      const want={MultiPV:Math.max(1,r.multipv||1),'Skill Level':r.skill===undefined?20:r.skill};
      for(const k in want){if(o[k]!==want[k]){w.postMessage('setoption name '+k+' value '+want[k]);o[k]=want[k];}}
      w.postMessage('position fen '+r.fen);
      let go='go';if(r.depth)go+=' depth '+r.depth;if(r.movetime)go+=' movetime '+r.movetime;if(!r.depth&&!r.movetime)go+=' depth 10';
      w.postMessage(go);
    }else{
      this.w.postMessage({type:'go',id:job.id,fen:r.fen,depth:Math.min(r.depth||4,5),movetime:Math.min(r.movetime||1500,4000),multipv:r.multipv||1});
    }
  }
  _onSF(line){
    if(typeof line!=='string')return;const job=this.cur;if(!job)return;
    if(line.startsWith('info')&&line.indexOf(' pv ')>0&&line.indexOf('score')>0){
      const m=/depth (\d+).*?multipv (\d+) score (cp|mate) (-?\d+).*? pv (.+)$/.exec(line);
      if(!m)return;
      const d=+m[1],k=+m[2],pv=m[5].trim().split(/\s+/);
      const o={move:pv[0],pv,depth:d,multipv:k};
      if(m[3]==='cp')o.cp=+m[4];else{o.mate=+m[4];o.cp=(o.mate>0?10000-o.mate:-10000-o.mate);}
      const wm=/ wdl (\d+) (\d+) (\d+)/.exec(line);if(wm)o.wdl=[+wm[1],+wm[2],+wm[3]];
      const prev=job.lines[k];if(!prev||d>=prev.depth)job.lines[k]=o;
    }else if(line.startsWith('bestmove')){
      const best=line.split(/\s+/)[1];
      const lines=Object.keys(job.lines).map(Number).sort((a,b)=>a-b).map(k=>job.lines[k]);
      this.cur=null;
      job.resolve({lines,best:best==='(none)'?null:best,depth:lines.length?lines[0].depth:0,cancelled:!!job.cancelled});
      this._pump();
    }
  }
  _onFB(d){
    if(d.type!=='result')return;const job=this.cur;if(!job||job.id!==d.id)return;
    this.cur=null;job.resolve({lines:d.lines||[],best:d.lines&&d.lines[0]?d.lines[0].move:null,depth:d.depth,cancelled:false});this._pump();
  }
}
root.EngineClient=EngineClient;root.b64ToBytes=b64ToBytes;
})(typeof self!=='undefined'?self:this);
