const fs = require('fs');
const path = 'd:/crm byp solutions/apk_extract/assets/index.android.bundle';
const str = fs.readFileSync(path).toString('utf8');
const names = ['Armado de muebles','Jardinería','Compras','Cambio de Focos','Panadería','Cargar el lavavajillas','Limpieza del interior del auto'];
for (const n of names){
  const idx = str.indexOf(n);
  if(idx===-1){ console.log(`NOT FOUND: ${n}`); continue; }
  const s = Math.max(0, idx-200);
  const e = Math.min(str.length, idx+n.length+300);
  console.log(`\n================= ${n} =================`);
  console.log(str.substring(s,e));
}