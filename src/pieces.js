/* ===== Bộ quân cờ SVG tự vẽ (không dùng ảnh ngoài) ===== */
(function(root){
'use strict';
const S='stroke="var(--s)" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round"';
const F='fill="var(--f)"';
const D='stroke="var(--d)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"';
const base='<rect x="31" y="77" width="38" height="7" '+F+' '+S+'/><rect x="24" y="84" width="52" height="8" '+F+' '+S+'/>';
const SH={
 P:'<circle cx="50" cy="27" r="11" '+F+' '+S+'/>'+
   '<path d="M41 41 H59 M45 41 L40 62 L33 77 H67 L60 62 L55 41" '+F+' '+S+'/>'+
   '<rect x="38" y="39" width="24" height="7" '+F+' '+S+'/>'+base,
 R:'<path d="M29 16 H40 V24 H45 V16 H55 V24 H60 V16 H71 V38 H64 V66 L68 77 H32 L36 66 V38 H29Z" '+F+' '+S+'/>'+
   '<path d="M36 38 H64" '+D+'/>'+base,
 B:'<circle cx="50" cy="12" r="5" '+F+' '+S+'/>'+
   '<path d="M50 17 C60 26 67 36 63 47 C62 51 59 54 58 58 H42 C41 54 38 51 37 47 C33 36 40 26 50 17Z" '+F+' '+S+'/>'+
   '<rect x="35" y="58" width="30" height="8" '+F+' '+S+'/>'+
   '<path d="M42 66 L38 77 H62 L58 66" '+F+' '+S+'/>'+
   '<path d="M50 27 V41 M43.5 34 H56.5" '+D+'/>'+base,
 N:'<path d="M31 77 C31 64 33 55 41 47 C45 43 47 40 45 37 L37 42 L27 45 C25 40 31 33 39 28 L41 17 L49 23 C52 22 55 22 58 23 C71 27 73 42 71 56 C70 64 69 70 69 77Z" '+F+' '+S+'/>'+
   '<circle cx="52" cy="32" r="2.8" fill="var(--d)"/>'+
   '<path d="M59 27 C65 31 68 40 67 50" '+D+'/>'+
   '<path d="M33 44 l4 1.5" '+D+'/>'+base,
 Q:'<path d="M31 70 L26 36 L38 57 L39 29 L46 55 L50 22 L54 55 L61 29 L62 57 L74 36 L69 70Z" '+F+' '+S+'/>'+
   '<circle cx="26" cy="32" r="3.8" '+F+' '+S+'/><circle cx="39" cy="25" r="3.8" '+F+' '+S+'/><circle cx="50" cy="17.5" r="4" '+F+' '+S+'/><circle cx="61" cy="25" r="3.8" '+F+' '+S+'/><circle cx="74" cy="32" r="3.8" '+F+' '+S+'/>'+
   '<rect x="31" y="69" width="38" height="8" '+F+' '+S+'/>'+
   '<rect x="24" y="84" width="52" height="8" '+F+' '+S+'/>',
 K:'<path d="M50 33 C44 24 27 26 27 41 C27 49 33 53 39 55 H61 C67 53 73 49 73 41 C73 26 56 24 50 33Z" '+F+' '+S+'/>'+
   '<path d="M46.5 6 H53.5 V12 H59 V18.5 H53.5 V27 H46.5 V18.5 H41 V12 H46.5Z" '+F+' '+S+'/>'+
   '<rect x="35" y="55" width="30" height="8" '+F+' '+S+'/>'+
   '<path d="M41 63 L36 77 H64 L59 63" '+F+' '+S+'/>'+base
};
function symbols(){
  let s='<svg xmlns="http://www.w3.org/2000/svg" style="position:absolute;width:0;height:0" aria-hidden="true"><defs>';
  for(const k in SH)s+='<symbol id="pc-'+k+'" viewBox="0 0 100 100">'+SH[k]+'</symbol>';
  return s+'</defs></svg>';
}
// piece: 'wP','bK'...
function svg(piece,cls){
  return '<svg class="pc '+(piece[0]==='w'?'w':'b')+(cls?' '+cls:'')+'" viewBox="0 0 100 100"><use href="#pc-'+piece[1]+'"/></svg>';
}
const CSS='.pc{display:block;width:100%;height:100%;overflow:visible}.pc.w{--f:#fdfdfd;--s:#262522;--d:#262522}.pc.b{--f:#3a3835;--s:#151413;--d:#f2f2f2}';
root.Pieces={symbols,svg,CSS,SH};
})(typeof self!=='undefined'?self:this);
