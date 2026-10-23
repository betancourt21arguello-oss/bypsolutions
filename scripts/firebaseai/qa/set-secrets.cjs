#!/usr/bin/env node
'use strict';

/**
 * Pone los secretos del portal QA en el proyecto de Cloudflare Pages.
 *
 *   node scripts/firebaseai/qa/set-secrets.cjs
 *   node scripts/firebaseai/qa/set-secrets.cjs --token=mi-token
 *   node scripts/firebaseai/qa/set-secrets.cjs --project=otro-proyecto
 *
 * Que pone:
 *   QA_TOKEN                    -> el candado de la API (ver abajo)
 *   SUPABASE_URL                -> proyecto de Supabase
 *   SUPABASE_SERVICE_ROLE_KEY   -> la llave que escribe en minute_qa_*
 *
 * De donde sale QA_TOKEN
 * ---------------------
 * No viene de ningun servicio: es un texto aleatorio que inventamos nosotros
 * y que actua como llave compartida entre el navegador y el Worker. El
 * navegador lo pide la primera vez (dialogo) y lo guarda en sessionStorage.
 *
 *   - El que lo tenga, puede usar el portal.
 *   - Sin el, /qa/api/* responde 401.
 *   - No se puede adivinar: es aleatorio y largo.
 *
 * El token se genera aqui (crypto), se guarda en un archivo local ignorado por
 * git (scripts/firebaseai/qa/.qa-token) y se imprime, para que puedas
 * pegarlo en el navegador. Si ya existe ese archivo, se reutiliza el token.
 *
 * Requiere CLOUDFLARE_API_TOKEN en .env (o en el entorno).
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const DIR = __dirname;
const ROOT = path.resolve(DIR, '..', '..', '..');
const TOKEN_FILE = path.join(DIR, '.qa-token');

const argv = process.argv.slice(2);
const argVal = (n, d) => {
  const hit = argv.find((a) => a.startsWith('--' + n + '='));
  return hit ? hit.split('=').slice(1).join('=') : d;
};
const PROJECT = argVal('project', 'byp-solutions');
const BOOTSTRAP = argVal('bootstrap', '').toLowerCase() === 'true';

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

const env = { ...loadEnvFile(path.join(ROOT, '.env')), ...process.env };
if (!env.CLOUDFLARE_API_TOKEN) {
  console.error('Falta CLOUDFLARE_API_TOKEN (esta en .env).');
  process.exit(1);
}

const supabaseUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY;
if (!supabaseUrl || !serviceKey) {
  console.error('Faltan SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY en .env.');
  process.exit(1);
}

// --- token ------------------------------------------------------------------
let token = argVal('token', '');
if (!token) {
  if (fs.existsSync(TOKEN_FILE)) {
    token = fs.readFileSync(TOKEN_FILE, 'utf8').trim();
    console.log('Reutilizando el token de ' + path.relative(ROOT, TOKEN_FILE));
  } else {
    token = crypto.randomBytes(24).toString('base64url');
    fs.writeFileSync(TOKEN_FILE, token + '\n', 'utf8');
    console.log('Token nuevo generado en ' + path.relative(ROOT, TOKEN_FILE));
  }
}
if (token.length < 24) {
  console.error('El token es demasiado corto (minimo 24 caracteres).');
  process.exit(1);
}

// --- subir ------------------------------------------------------------------
const secrets = [
  ['QA_TOKEN', token],
  ['SUPABASE_URL', supabaseUrl],
  ['SUPABASE_SERVICE_ROLE_KEY', serviceKey],
  ['MINUTE_QA_MAX_SESSIONS', env.MINUTE_QA_MAX_SESSIONS || '40'],
];

for (const [key, value] of secrets) {
  process.stdout.write('  -> ' + key + ' ... ');
  const res = spawnSync(
    process.platform === 'win32' ? 'npx.cmd' : 'npx',
    ['wrangler', 'pages', 'secret', 'put', key, '--project-name', PROJECT],
    { cwd: ROOT, input: value + '\n', encoding: 'utf8' }
  );
  const out = ((res.stdout || '') + (res.stderr || '')).trim();
  if (res.status !== 0) {
    console.log('FALLO');
    console.error(out.split('\n').slice(-6).join('\n'));
    process.exitCode = 1;
    continue;
  }
  console.log('ok');
}

console.log('');
console.log('Proyecto: ' + PROJECT);
console.log('QA_TOKEN (pégalo en el navegador cuando lo pida):');
console.log('  ' + token);
console.log('');

// --- bootstrap ---------------------------------------------------------------
if (BOOTSTRAP) {
  console.log('Ejecutando bootstrap de tokens en Supabase…');
  const bs = spawnSync('node', [
    path.join(DIR, 'bootstrap-tokens.cjs'),
  ], { cwd: ROOT, encoding: 'utf8', stdio: 'inherit' });
  if (bs.status !== 0) {
    console.error('El bootstrap de tokens fallo (codigo ' + bs.status + ').');
    process.exitCode = 1;
  }
}

console.log('Prueba: curl -H "x-qa-token: ' + token + '" https://' + PROJECT + '.pages.dev/qa/api/stats');
console.log('o en tu dominio: https://bypsolutionsbpo.com/qa/');
