/* Chuyển BOOK_LINES thành cây: Map key -> [{uci,san,w,x}], names Map */
(function(root){
'use strict';
function buildBook(Chess,lines,log){
  const moves=new Map(),names=new Map();let bad=0,count=0;
  for(const [name,mv,flag] of lines){
    const pos=Chess.Pos.start();const toks=mv.split(/\s+/);let ok=0;
    for(const t of toks){
      const m=pos.fromSan(t);
      if(!m){bad++;if(log)log('Book: nước không hợp lệ "'+t+'" trong "'+name+'" (sau '+ok+' nước)');break;}
      const key=pos.key(),uci=pos.uci(m);
      let arr=moves.get(key);if(!arr){arr=[];moves.set(key,arr);}
      let e=arr.find(x=>x.uci===uci);
      if(!e){e={uci,san:pos.san(m,false),w:0,x:true};arr.push(e);}
      e.w++;if(!flag)e.x=false;
      pos.make(m);ok++;
    }
    if(ok>0){names.set(pos.key(),name);count++;
      // đặt tên cho vị trí nếu chưa có tên (để các nhánh trung gian vẫn hiện tên khai cuộc)
    }
  }
  // ---- tên chung cho các nước mở đầu phổ biến + tên 'họ' khai cuộc cho các vị trí trung gian ----
  const GEN=[["King's Pawn Opening","e4"],["Open Game","e4 e5"],["King's Knight Opening","e4 e5 Nf3"],["Open Game – Knight Defence","e4 e5 Nf3 Nc6"],["Sicilian Defence","e4 c5"],["French Defence","e4 e6"],["Caro-Kann Defence","e4 c6"],["Scandinavian Defence","e4 d5"],["Alekhine's Defence","e4 Nf6"],["Pirc / Modern Defence","e4 d6"],["Queen's Pawn Opening","d4"],["Closed Game (Queen's Pawn)","d4 d5"],["Queen's Gambit","d4 d5 c4"],["Indian Defence","d4 Nf6"],["Dutch Defence","d4 f5"],["English Opening","c4"],["Réti Opening","Nf3"],["Bird's Opening","f4"],["Larsen's Opening","b3"],["King's Fianchetto Opening","g3"],["Van't Kruijs Opening","e3"],["Grob Opening","g4"],["Sokolsky (Polish) Opening","b4"]];
  const fam=new Map(),explicit=new Set();
  const fam0=n=>n.split(/\s+[–-]\s+/)[0].replace(/\s*\(.*\)\s*$/,'');
  for(const [name,mv] of lines){const p=Chess.Pos.start();const F=fam0(name);for(const t of mv.split(/\s+/)){const m=p.fromSan(t);if(!m)break;p.make(m);const k=p.key();let st=fam.get(k);if(!st){st=new Set();fam.set(k,st);}st.add(F);}}
  const own=new Map(names);names.clear();
  for(const [k,st] of fam)if(st.size===1)names.set(k,[...st][0]);
  for(const [name,mv] of GEN){const p=Chess.Pos.start();let ok=true;for(const t of mv.split(/\s+/)){const m=p.fromSan(t);if(!m){ok=false;break;}p.make(m);}if(ok)names.set(p.key(),name);}
  for(const [k,n] of own)names.set(k,n);
  return {moves,names,lines:count,bad};
}
const api={buildBook};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.BookBuild=api;
})(typeof self!=='undefined'?self:this);
