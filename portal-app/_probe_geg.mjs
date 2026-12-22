import fs from 'fs';

const env = {};
for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m) env[m[1]] = m[2];
}
const PORTAL = fs.readFileSync('portal-app/.env', 'utf8');
const portalEnv = {};
for (const line of PORTAL.split(/\r?\n/)) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m) portalEnv[m[1]] = m[2];
}

const SUP = portalEnv.VITE_SUPABASE_URL || env.VITE_SUPABASE_URL;
const ANON = portalEnv.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY;
const SROLE = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY;
const TOKEN = env.SUPABASE_ACCESS_TOKEN;
const REF = (SUP.match(/https?:\/\/([a-z0-9]+)\.supabase\.co/i) || [])[1];

const anonHeaders = { apikey: ANON, Authorization: `Bearer ${ANON}` };
const srHeaders = { apikey: SROLE, Authorization: `Bearer ${SROLE}` };

async function callRpc(headers) {
  const r = await fetch(`${SUP}/rest/v1/rpc/get_equipo_global`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: '{}' });
  const txt = await r.text();
  return { status: r.status, body: txt.slice(0, 800) };
}

console.log('=== 1) RPC get_equipo_global with ANON key (portal-app) ===');
console.log(await callRpc(anonHeaders));
console.log('\n=== 2) RPC get_equipo_global with SERVICE ROLE ===');
console.log(await callRpc(srHeaders));

console.log('\n=== 3) pg_proc existence + acl (Management API) ===');
try {
  const r = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: `SELECT p.proname, p.prosecdef AS security_definer, p.proacl AS acl, pg_get_function_identity_arguments(p.oid) AS args FROM pg_proc p WHERE p.proname='get_equipo_global'` }),
  });
  console.log('status', r.status, (await r.text()).slice(0, 1200));
} catch (e) {
  console.log('err', e.message);
}

console.log('\n=== 4) applied migrations ===');
try {
  const r = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: `SELECT version, name FROM supabase_migrations.schema_migrations WHERE name ILIKE '%equipo_global%' ORDER BY version` }),
  });
  console.log('status', r.status, (await r.text()).slice(0, 1200));
} catch (e) {
  console.log('err', e.message);
}
