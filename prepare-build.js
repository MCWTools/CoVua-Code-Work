const fs = require('fs');
require('child_process').execFileSync(process.execPath, ['build.js'], {stdio:'inherit'});
for (const dest of ['exe/app.html','apk/proj/app/src/main/assets/index.html']) {
  fs.mkdirSync(require('path').dirname(dest), {recursive:true});
  fs.copyFileSync('dist/chess.html',dest);
}
