const fs = require('fs');
const path = 'd:/crm byp solutions/apk_extract/assets/index.android.bundle';
const str = fs.readFileSync(path).toString('utf8');
function show(kw, before=40, after=110, max=6){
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
for (const kw of ['estMinutes','targetMinutes','estSec','durationSec','timeSec','maxMin','minutesLimit','limMinutes','minSeconds','timeLimitSec','estimatedTimeSec','targetDuration','desiredSec','recDur','durSeconds','expectedMinutes']){
  show(kw, 30, 100);
}