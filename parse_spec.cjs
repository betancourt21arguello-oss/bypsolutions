const fs = require('fs');
const spec = JSON.parse(fs.readFileSync('d:/crm byp solutions/openapi.json', 'utf8'));
console.log('TITLE:', spec.info?.title, spec.info?.version);
console.log('\n=== ENDPOINTS (paths) ===');
for (const [p, methods] of Object.entries(spec.paths)) {
  console.log(Object.keys(methods).map(m => m.toUpperCase()).join(',') + ' ' + p);
}
console.log('\n=== SCHEMAS ===');
console.log(Object.keys(spec.components?.schemas || {}).join('\n'));
console.log('\n=== DURATION-ish fields across schemas ===');
for (const [name, sch] of Object.entries(spec.components?.schemas || {})) {
  const props = sch.properties || {};
  for (const [k, v] of Object.entries(props)) {
    if (/dur|min|max|limit|second|length|time/i.test(k) || /dur|minute|second/i.test(v?.description || '') || /dur|minute|second/i.test(v?.title || '')) {
      console.log(`${name}.${k} [${v.type || v.$ref}] = ${JSON.stringify(v.default ?? '')} :: ${(v.description||v.title||'').slice(0,140)}`);
    }
  }
}