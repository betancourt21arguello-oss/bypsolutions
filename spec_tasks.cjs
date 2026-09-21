const fs = require('fs');
const spec = JSON.parse(fs.readFileSync('d:/crm byp solutions/openapi.json', 'utf8'));
const S = spec.components.schemas;
const TS = S['UserVisibleTask'];
console.log('=== UserVisibleTask schema ===');
for (const [k, v] of Object.entries(TS?.properties || {})) {
  console.log(`  ${k}: ${JSON.stringify(v.type || v.$ref || v.anyOf?.map(x=>x.type||x.$ref).join('|'))} :: ${(v.description||'').slice(0,200)}`);
}
console.log('\n=== tasks endpoints ===');
for (const p of Object.keys(spec.paths)) {
  if (/tasks/i.test(p)) {
    for (const [m, op] of Object.entries(spec.paths[p])) {
      console.log(`${m.toUpperCase()} ${p}`);
      if (op.summary) console.log('  summary:', op.summary);
      if (op.description) console.log('  desc:', op.description.slice(0,250));
      console.log('  security:', JSON.stringify(op.security));
    }
  }
}
console.log('\n=== check other org_task endpoints ===');
for (const p of Object.keys(spec.paths)) {
  if (/orgs.*tasks|task.*org/i.test(p)) {
    console.log(p);
    for (const [m, op] of Object.entries(spec.paths[p])) console.log('  '+m.toUpperCase(), op.summary||'');
  }
}