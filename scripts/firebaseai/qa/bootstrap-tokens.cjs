#!/usr/bin/env node
'use strict';

/**
 * Bootstraps QA_TOKEN env var como token administrador en minute_qa_tokens.
 *
 *   node scripts/firebaseai/qa/bootstrap-tokens.cjs
 *
 * Si la tabla esta vacia y QA_TOKEN (o MINUTE_QA_PORTAL_TOKEN) esta definido,
 * inserta ese token como admin=true para que los despliegues existentes no se
 * queden bloqueados al pasar a multi-token. Si ya hay filas, no hace nada.
 *
 * Requiere SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en .env.
 */

const path = require('path');
const { createClient } = require('@supabase/supabase-js');
const { ROOT, env } = require('./lib/config.cjs');

const TOKEN_ENV = process.env.QA_TOKEN || process.env.MINUTE_QA_PORTAL_TOKEN || '';

function loadEnvFile(file) {
  if (!require('fs').existsSync(file)) return {};
  const out = {};
  for (const raw of require('fs').readFileSync(file, 'utf8').split(/\r?\n/)) {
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

const e = { ...loadEnvFile(path.join(ROOT, '.env')), ...process.env };
const url = e.SUPABASE_URL || e.VITE_SUPABASE_URL;
const key = e.SUPABASE_SERVICE_ROLE_KEY || e.SUPABASE_SECRET_KEY;

if (!url || !key) {
  console.error('Faltan SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY en .env.');
  process.exit(1);
}

const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

(async () => {
  if (!TOKEN_ENV) {
    console.log('No hay QA_TOKEN ni MINUTE_QA_PORTAL_TOKEN definido. Nada que bootstrapear.');
    process.exit(0);
  }

  const { data: existing, error: err } = await sb
    .from('minute_qa_tokens')
    .select('id, token, is_admin, active')
    .limit(1);

  if (err) {
    console.error('Error consultando minute_qa_tokens: ' + err.message);
    process.exit(1);
  }

  if (existing && existing.length > 0) {
    console.log('La tabla minute_qa_tokens ya tiene ' + existing.length + ' fila(s). No se hace nada.');
    process.exit(0);
  }

  const { error: insErr } = await sb.from('minute_qa_tokens').insert({
    token: TOKEN_ENV,
    name: 'bootstrap QA_TOKEN',
    is_admin: true,
    active: true,
  });

  if (insErr) {
    console.error('Error insertando token bootstrap: ' + insErr.message);
    process.exit(1);
  }

  console.log('Token QA_TOKEN insertado como administrador en minute_qa_tokens.');
})();
