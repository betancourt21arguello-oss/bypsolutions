const fs = require('fs');
const path = 'd:/crm byp solutions/apk_extract/assets/index.android.bundle';
const str = fs.readFileSync(path).toString('utf8');
// Look for UI template pieces that would render a duration on task cards
const patterns = [' min',' minutes',' min.',' min)','{{minutes}}','{min}',' min.','hrs',' hrs','h ',' duración estimada','Est.','approx','~','rondamte','aprox','around'];
for (const p of patterns){
  const idx = str.indexOf(p);
  console.log(`${p} -> ${idx}`);
}