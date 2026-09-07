const fs = require('fs');
const path = 'd:/crm byp solutions/apk_extract/assets/index.android.bundle';
const buf = fs.readFileSync(path);
// Extract readable ASCII/UTF8 strings (substrings of printable chars)
const str = buf.toString('utf8');
const words = ['duration','Duration','maxDuration','minutes','Minutes','MINUT','minute','recording','recordingLength','RecordingLength','estimate','estimado','limitSeconds','seconds','SECONDS','targetTime','estTime','mins','>=','<=','900','1800'];
for (const w of words) {
  let idx = str.indexOf(w);
  const hits = [];
  while (idx !== -1 && hits.length < 4) { hits.push(idx); idx = str.indexOf(w, idx + 1); }
  console.log(`### ${w} (${hits.length} shown of search)`);
}