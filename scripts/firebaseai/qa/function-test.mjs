// Prueba del handler de la Pages Function sin desplegar: se simula el contexto
// de Cloudflare Pages (request + env) y se verifican las rutas y el gate.
import fs from 'fs';

const envRaw = fs.readFileSync('.env', 'utf8').replace(/^\uFEFF/, '');
const env = {};
for (const line of envRaw.split(/\r?\n/)) {
  const t = line.trim();
  if (!t || t.startsWith('#')) continue;
  const i = t.indexOf('=');
  if (i < 1) continue;
  let v = t.slice(i + 1).trim().replace(/^["']|["']$/g, '');
  env[t.slice(0, i).trim()] = v;
}
env.SUPABASE_URL = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
env.SUPABASE_SERVICE_ROLE_KEY = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY;
env.QA_TOKEN = 'test-token';

const { onRequest } = await import('../../../functions/qa/api/[[path]].js');

async function call(pathname, init = {}) {
  const req = new Request('https://bypsolutionsbpo.com' + pathname, init);
  const res = await onRequest({ request: req, env, params: {}, data: {} });
  const text = await res.text();
  let body; try { body = JSON.parse(text); } catch { body = text.slice(0, 200); }
  return { status: res.status, body };
}

const show = (label, r) => {
  const b = typeof r.body === 'string' ? r.body : JSON.stringify(r.body);
  console.log(label.padEnd(34), r.status, b.slice(0, 220));
};

show('sin token -> 401', await call('/qa/api/stats'));
show('con token -> stats', await call('/qa/api/stats', { headers: { 'x-qa-token': 'test-token' } }));
show('capacities', await call('/qa/api/capabilities', { headers: { 'x-qa-token': 'test-token' } }));
show('videos', await call('/qa/api/videos?limit=2', { headers: { 'x-qa-token': 'test-token' } }));
show('sessions', await call('/qa/api/sessions?limit=2', { headers: { 'x-qa-token': 'test-token' } }));
show('accounts', await call('/qa/api/accounts', { headers: { 'x-qa-token': 'test-token' } }));
show('ruta inexistente', await call('/qa/api/nada', { headers: { 'x-qa-token': 'test-token' } }));

if (process.argv.includes('--live')) {
  env.MINUTE_QA_MAX_SESSIONS = '3';
  const ai = process.argv.indexOf('--live');
  const r = await call('/qa/api/session', {
    method: 'POST',
    headers: { 'x-qa-token': 'test-token', 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: process.argv[ai + 1], password: process.argv[ai + 2] }),
  });
  console.log('POST /session ->', r.status);
  const b = r.body || {};
  console.log('  ok=', b.ok, 'email=', b.email, 'summary=', JSON.stringify(b.summary));
  console.log('  warnings=', JSON.stringify(b.warnings));
  console.log('  video0=', JSON.stringify(b.videos && b.videos[0]
    ? { task: b.videos[0].task_name, approval: b.videos[0].approval, quality: b.videos[0].quality_overall, blob: !!b.videos[0].blob_path }
    : null));
}

