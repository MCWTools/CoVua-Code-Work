/* Dữ liệu bài học nằm trong lessons.json (build nhúng vào LessonData); lời thoại trong dialogue.json */
(function(root){
const D=root.LessonData||{cats:[],lessons:[]};
const byId={};D.lessons.forEach(x=>byId[x.id]=x);
root.Lessons={CATS:D.cats,LIST:D.lessons,byId};
/* chọn ngẫu nhiên 1 câu trong nhóm lời thoại, thay {biến} */
root.say=function(key,vars){const p=(root.DialogueData||{})[key];if(p==null)return '';const s=Array.isArray(p)?p[Math.floor(Math.random()*p.length)]:p;return s.replace(/\{(\w+)\}/g,(m,k)=>vars&&vars[k]!=null?vars[k]:m);};
})(typeof self!=='undefined'?self:this);
