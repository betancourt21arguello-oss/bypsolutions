#!/usr/bin/env node
import process from 'node:process';
import fs from 'node:fs';
import path from 'node:path';

function loadEnvFile(file) {
  if (!fs.existsSync(file)) return {};
  const out = {};
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const i = line.indexOf('=');
    if (i < 1) continue;
    let v = line.slice(i + 1).trim();
    if (/^".*"$/.test(v) || /^'.*'$/.test(v)) v = v.slice(1, -1);
    out[line.slice(0, i).trim()] = v;
  }
  return out;
}

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const envVars = { ...loadEnvFile(path.join(ROOT, '.env')), ...loadEnvFile(path.join(ROOT, 'scripts', '.env')), ...process.env };

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) { out[key] = next; i++; }
      else out[key] = true;
    }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));

function resolveBase() {
  if (args.base) return args.base;
  if (envVars.MINUTE_API_BASE) return envVars.MINUTE_API_BASE;
  if (envVars.MINUTE_API_HOST) return envVars.MINUTE_API_HOST;
  return 'https://minute-api-production.nicebush-c949d8c8.eastus2.azurecontainerapps.io';
}

function normalizeBase(b) {
  let u = b.trim().replace(/\/+$/, '');
  if (u.endsWith('/api/v1')) u = u.slice(0, -7);
  return u;
}

const base = normalizeBase(resolveBase());
const email = args.email;
const password = args.password;
const code = args.code || 'PE8EAR5V';

function unwrap(err) {
  let c = err;
  const chain = [];
  while (c) { chain.push(c); c = c.cause; }
  return chain;
}

async function health() {
  const url = `${base}/api/v1/auth/web-register`;
  console.log('BASE:', base);
  console.log('URL:', url);
  try {
    const res = await fetch(`${base}/`, { method: 'GET' });
    console.log('HTTP', res.status, res.statusText);
    const text = await res.text();
    console.log(text.slice(0, 500));
  } catch (e) {
    for (const c of unwrap(e)) {
      console.error(c.code || c.name, '-', c.message);
      if (c.code === 'ENOTFOUND') console.error('DNS NO RESUELVE:', c.hostname);
      if (c.code === 'ECONNRESET') console.error('PROBLEMA DE TLS/SSL: ECONNRESET');
      if (c.code === 'ECONNREFUSED') console.error('NO SE PUDO CONECTAR: ECONNREFUSED');
    }
    process.exit(1);
  }
}

if (args.health) { await health(); process.exit(0); }

if (!email || !password) {
  console.error('Usage: node scripts/minute-web-register-smoke.mjs --email <email> --password <password> [--code <code>] [--base <url>] [--confirm] [--health]');
  process.exit(1);
}

if (!args.confirm) {
  console.log('Dry run (pass --confirm to execute). Payload:', { email, password: '***', code, base });
  process.exit(0);
}

const url = `${base}/api/v1/auth/web-register`;
console.log('POST', url);
try {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, code }),
  });
  const text = await res.text();
  let body;
  try { body = JSON.parse(text); } catch { body = text; }
  console.log('Status:', res.status);
  console.log('Response:', typeof body === 'string' ? body : JSON.stringify(body, null, 2));
  process.exit(res.ok ? 0 : 1);
} catch (e) {
  for (const c of unwrap(e)) console.error(c.code || c.name, '-', c.message);
  process.exit(1);
}
