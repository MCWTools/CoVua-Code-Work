const fs=require('fs'),path=require('path');
const MAP={'🤖':'bot','🐟':'chip','🔊':'vol','🔇':'mute','❓':'help','🧠':'brain','✅':'check','⚠':'warn','❌':'xcircle','📖':'book','🏆':'trophy','💀':'skull','🤝':'handshake','📊':'chart','🏳':'flag','✏':'pencil','✎':'pencil','↶':'undo','↻':'rematch','⚙':'gear','🎉':'party','🙂':'user','🛡':'shield','🔥':'flame','🏁':'flag','🎯':'target','⚡':'bolt','🔄':'swap','🔁':'swap','📉':'trend','🐢':'turtle','✕':'x','✔':'tick','⚔':'swords','⏳':'hourglass','⏱':'timer','🎲':'swap','💡':'bolt','🗑':'x','📋':'clip','➕':'plus','🌐':'globe','📶':'wifi','🔒':'lock','💾':'save','⏸':'pause','⏮':'rew','🚩':'flagr','👁':'eye'};
const PCM={'♔':'K','♟':'P','♛':'Q','♜':'R','♚':'K','♗':'B','♞':'N','🏰':'R','🐴':'N'};
const iz=t=>{t=t.replace(/\uFE0F/g,'');for(const k in MAP)t=t.split(k).join('<svg class="ic"><use href="#i-'+MAP[k]+'"/></svg>');for(const k in PCM)t=t.split(k).join('<svg class="ic pcI" viewBox="0 0 100 100"><use href="#pc-'+PCM[k]+'"/></svg>');return t;};
const S=p=>{const t=fs.readFileSync(path.join(__dirname,'src',p),'utf8');return /^(app-|analysis|template)/.test(p)?iz(t):t;};
const sfDir=[path.join(__dirname,'node_modules/stockfish/bin'),path.join(__dirname,'sf/node_modules/stockfish/bin')].find(d=>fs.existsSync(d))||path.join(__dirname,'node_modules/stockfish/bin');
const useSF=process.argv.indexOf('--nosf')<0;
let sfJs='',sfWasm='';
if(useSF){
  sfJs=fs.readFileSync(path.join(sfDir,'stockfish-19-lite-single.js')).toString('base64');
  sfWasm=fs.readFileSync(path.join(sfDir,'stockfish-19-lite-single.wasm')).toString('base64');
}
const jsonData='self.LessonData='+fs.readFileSync(path.join(__dirname,'src/lessons.json'),'utf8')+';self.DialogueData='+fs.readFileSync(path.join(__dirname,'src/dialogue.json'),'utf8')+';\n';
const libs=jsonData+['book.js','build_book.js','systems.js','hl-logic.js','core.js','pieces.js','board.js','analysis.js','insight.js','moveinfo.js','coach-face.js','coach-lines.js','engine-client.js','icons.js','lessons.js'].map(S).join('\n');
const app='(function(){\n"use strict";\n'+['app-a.js','app-b.js','app-d.js','app-s.js','app-m.js','app-k.js','app-l.js','app-hl.js','app-o.js','app-x.js','app-p.js','app-h.js','app-c.js'].map(S).join('\n')+'\n})();';
const css=S('style.css')+'\n'+require('./src/pieces.js_css.js');
let html=S('template.html');
const rep=(k,v)=>{html=html.split(k).join('\u0000'+k+'\u0000').split('\u0000'+k+'\u0000').join('');};
const parts={'/*CSS*/':css,'/*RULES*/':S('rules.js'),'/*LIBS*/':libs,'/*FALLBACK*/':S('engine-fallback.js'),'/*SFJS*/':sfJs,'/*SFWASM*/':sfWasm,'/*APP*/':app,'/*HOSTPY*/':fs.readFileSync(path.join(__dirname,'pc/covua_host.py'),'utf8')};
for(const k in parts){
  const v=parts[k];
  if(/<\/script/i.test(v)&&k!=='/*CSS*/')throw new Error('chứa </script trong '+k);
  const i=html.indexOf(k);if(i<0)throw new Error('thiếu '+k);
  html=html.slice(0,i)+v+html.slice(i+k.length);
}
const out=path.join(__dirname,'dist',useSF?'chess.html':'chess-nosf.html');
fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,html);
console.log('built',out,(html.length/1048576).toFixed(2)+' MB');
