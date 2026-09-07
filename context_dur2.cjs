const fs = require('fs');
const path = 'd:/crm byp solutions/apk_extract/assets/index.android.bundle';
const str = fs.readFileSync(path).toString('utf8');
function show(kw, before=120, after=200, max=8){
  console.log(`\n================= ${kw} =================`);
  let idx = str.indexOf(kw);
  let c=0;
  while(idx!==-1 && c<max){
    const s = Math.max(0, idx-before);
    const e = Math.min(str.length, idx+kw.length+after);
    console.log('...'+str.substring(s,e).replace(/\n/g,' ')+'...');
    console.log('---');
    idx = str.indexOf(kw, idx+1);
    c++;
  }
}
for (const kw of ['recordingTips','minDuration','maxDuration','MIN_RECORDING','MAX_RECORDING','minRecording','maxRecording','minSeconds','maxSeconds','minSec','maxSec','recordingMin','recordingMax','clipMin','clipMax','minClip','maxClip']){
  show(kw, 100, 180);
}