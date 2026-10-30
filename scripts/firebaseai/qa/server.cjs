#!/usr/bin/env node
'use strict';

/**
 * Portal QA de Minute: servidor local con API + interfaz web.
 *
 *   node scripts/firebaseai/qa/server.cjs [--port=5178] [--host=127.0.0.1]
 *
 * Rutas:
 *   GET  /                      -> interfaz (public/firebaseai/qa)
 *   POST /api/session           -> {email,password} : login + scrape de esa cuenta
 *   POST /api/accounts          -> guarda la lista de cuentas en Supabase
 *   POST /api/run               -> lanza la corrida de la lista guardada
 *   GET  /api/run/current       -> progreso de la corrida en curso
 *   GET  /api/runs              -> ultimas corridas
 *   GET  /api/videos            -> videos (filtros: email, approval, flagged, limit)
 *   GET  /api/sessions          -> sesiones
 *   GET  /api/accounts          -> cuentas guardadas (sin password)
 *   GET  /api/stats             -> KPIs
 *
 * Seguridad por defecto: escucha solo en 127.0.0.1. Si se define
 * MINUTE_QA_PORTAL_TOKEN, todas las rutas /api exigen ese token
 * (cabecera `x-qa-token` o ?token=) para poder exponerlo en red.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const { MinuteClient, Pacer } = require('./lib/minute-client.cjs');
const { collectAccount } = require('./lib/collector.cjs');
const { scrapeAccounts } = require('./lib/runner.cjs');
const { createStore } = require('./lib/store.cjs');
const { toAccounts, loadFromStore, saveToStore } = require('./lib/accounts.cjs');
const { env, PACING } = require('./lib/config.cjs');

const DIR = __dirname;
const PUBLIC_DIR = path.resolve(DIR, '..', '..', '..', 'public', 'qa');

const argv = process.argv.slice(2);
const argVal = (n, d) => {
  const hit = argv.find((a) => a.startsWith('--' + n + '='));
  return hit ? hit.split('=').slice(1).join('=') : d;
};
const PORT = Number(argVal('port', process.env.MINUTE_QA_PORTAL_PORT || 5178));
const HOST = argVal('host', process.env.MINUTE_QA_PORTAL_HOST || '127.0.0.1');
const ENV_TOKEN = process.env.MINUTE_QA_PORTAL_TOKEN || '';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
};

/** Estado de la corrida en curso (en memoria). */
let currentJob = null;

function log(...a) {
  const line = '[' + new Date().toISOString() + '] ' + a.join(' ');
  console.log(line);
  try {
    fs.appendFileSync(path.join(DIR, 'portal.log'), line + '\n', 'utf8');
  } catch (_) { /* noop */ }
}

function send(res, status, body, headers = {}) {
  const payload = typeof body === 'string' ? body : JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Requests-Total': String(getRequestCount()),
    ...headers,
  });
  res.end(payload);
}

function readBody(req, limitBytes = 4 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limitBytes) { reject(new Error('cuerpo demasiado grande')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch (e) { reject(new Error('JSON invalido: ' + e.message)); }
    });
    req.on('error', reject);
  });
}

/* ---- tokens multi (paridad con el Worker) -------------------------------- */
const tokenCache = new Map();
const requestCount = { n: 0 };
function incRequestCount() { requestCount.n++; }
function getRequestCount() { return requestCount.n; }

function cacheGet(token) {
  const entry = tokenCache.get(token);
  if (!entry) return null;
  if (Date.now() > entry.expiry) { tokenCache.delete(token); return null; }
  return entry.value;
}
function cacheSet(token, value, ttlMs) {
  tokenCache.set(token, { value, expiry: Date.now() + ttlMs });
}
function cacheDel(token) { tokenCache.delete(token); }

async function lookupToken(token) {
  if (!token) return null;
  const cached = cacheGet(token);
  if (cached !== null) return cached;
  try {
    const store = createStore();
    const { data, error } = await store.sb
      .from('minute_qa_tokens')
      .select('id,token,name,is_admin,active,last_used_at,last_used_ip,use_count')
      .eq('token', token)
      .limit(1);
    if (error) return null;
    const rows = data || [];
    const entry = rows.length ? rows[0] : null;
    if (entry && entry.active) cacheSet(token, entry, 300000);
    else if (entry && !entry.active) cacheSet(token, null, 300000);
    return entry;
  } catch { return null; }
}

function trackTokenUse(token, tokenEntry, ip) {
  if (!tokenEntry) return;
  const store = createStore();
  store.sb
    .from('minute_qa_tokens')
    .update({
      last_used_at: new Date().toISOString(),
      last_used_ip: ip || null,
      use_count: Number(tokenEntry.use_count || 0) + 1,
    })
    .eq('id', tokenEntry.id)
    .then(() => cacheDel(token))
    .catch(() => {});
}

/** true si el token es valido (DB o fallback a MINUTE_QA_PORTAL_TOKEN). */
async function authorizedToken(token, ip) {
  if (!token) return { ok: false, admin: false };
  const entry = await lookupToken(token);
  if (entry) { trackTokenUse(token, entry, ip); return { ok: true, admin: !!entry.is_admin }; }
  if (ENV_TOKEN && token === ENV_TOKEN) {
    return { ok: true, admin: true };
  }
  return { ok: false, admin: false };
}

function requireAdmin(admin) {
  return admin;
}

async function authorized(url, req) {
  const header = req.headers['x-qa-token'];
  const token = header || url.searchParams.get('token') || '';
  const ip = req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || '';
  if (!ENV_TOKEN) {
    // Sin token configurado: API abierta (comportamiento original).
    return { ok: true, admin: false };
  }
  const res = await authorizedToken(token, ip);
  return res;
}

function serveStatic(url, res) {
  let rel = decodeURIComponent(url.pathname);
  // La UI vive en /qa/ (mismo path que en el dominio). Tambien sirve en /.
  rel = rel.replace(/^\/qa(?=\/|$)/, '');
  if (rel === '/' || rel === '') rel = '/index.html';
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(PUBLIC_DIR, path.normalize(rel).replace(/^([/\\])+/, ''));
  if (!file.startsWith(PUBLIC_DIR)) return send(res, 403, { error: 'ruta invalida' });
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('No encontrado');
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  });
}

/** Scrape puntual de una cuenta (el caso "me pido correo y clave y me da datos"). */
async function scrapeSingle(email, password, label) {
  const store = createStore();
  const client = new MinuteClient({ email, password, log });
  const auth = await client.login();
  if (!auth.ok) {
    return {
      ok: false,
      status: auth.disabled ? 'disabled' : 'login_failed',
      error: auth.error,
      attempts: auth.tried,
    };
  }
  const res = await collectAccount(client, { mode: 'full', log });
  const stamped = {
    run_id: 'live_' + new Date().toISOString().replace(/[:.]/g, '-'),
    user_email: res.email,
    user_label: label || null,
    user_uid: res.uid,
    user_resource_key: res.resourceKey,
  };
  if (res.ok) {
    await store.saveSessions(res.sessions.map((s) => ({ ...s, ...stamped })));
    await store.saveVideos(res.videos.map((s) => ({ ...s, ...stamped })));
    await store.saveAccounts([{
      email: res.email.toLowerCase(),
      password: password || null,
      label: label || null,
      last_run_id: stamped.run_id,
      last_status: 'ok',
      last_login_at: new Date().toISOString(),
      last_seen_at: new Date().toISOString(),
      user_uid: res.uid,
      user_resource_key: res.resourceKey,
      sessions_count: res.sessions.length,
      videos_count: res.videos.length,
      flagged_count: res.summary.flaggedVideos,
      minutes_total: res.summary.minutes,
    }]);
  }
  return {
    ok: res.ok,
    email: res.email,
    uid: res.uid,
    error: res.error,
    warnings: res.warnings,
    summary: res.summary,
    orgs: (res.orgs || []).map((o) => ({
      name: o.name, role: o.role, tasks: o.tasks.length,
      users: o.users.length, report: o.report.length, quota: o.quota || null,
    })),
    sessions: res.sessions,
    videos: res.videos,
  };
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  // La API se monta en /qa/api/... (igual que en el dominio) y tambien en
  // /api/... para no romper consumidores viejos.
  let p = url.pathname.replace(/^\/qa(?=\/api)/, '');
  if (!p.startsWith('/api/')) return serveStatic(url, res);
  const auth = await authorized(url, req);
  if (!auth.ok) return send(res, 401, { error: 'token invalido o ausente', code: 'token_required' });
  const admin = auth.admin;
  incRequestCount();

  try {
    if (p === '/api/capabilities' && req.method === 'GET') {
      return send(res, 200, {
        bulk: true,
        bulkHint: '',
        maxSessions: 0,
        tokenRequired: !!ENV_TOKEN,
        site: 'local',
        tokens: true,
        admin,
      });
    }

    if (p === '/api/tokens' && req.method === 'GET') {
      if (!admin) return send(res, 403, { error: 'se requiere token de administrador' });
      const store = createStore();
      const { data, error } = await store.sb
        .from('minute_qa_tokens')
        .select('id,name,is_admin,active,last_used_at,last_used_ip,use_count,created_at')
        .order('created_at', { ascending: false });
      if (error) return send(res, 500, { error: error.message });
      return send(res, 200, { tokens: (data || []).map((t) => ({ ...t, token: null })) });
    }

    if (p === '/api/tokens' && req.method === 'POST') {
      if (!admin) return send(res, 403, { error: 'se requiere token de administrador' });
      const body = await readBody(req);
      const newToken = String(body.token || '').trim();
      if (newToken.length < 24) return send(res, 400, { error: 'el token debe tener al menos 24 caracteres' });
      const store = createStore();
      const { data: exists } = await store.sb.from('minute_qa_tokens').select('id').eq('token', newToken).limit(1);
      if ((exists || []).length) return send(res, 409, { error: 'el token ya existe' });
      const { error: insErr } = await store.sb.from('minute_qa_tokens').insert({
        token: newToken, name: body.name || null, is_admin: !!body.is_admin, active: true,
      });
      if (insErr) return send(res, 500, { error: insErr.message });
      cacheDel(newToken);
      return send(res, 200, { ok: true, token: newToken, name: body.name || null, is_admin: !!body.is_admin });
    }

    if (p.startsWith('/api/tokens/') && req.method === 'DELETE') {
      if (!admin) return send(res, 403, { error: 'se requiere token de administrador' });
      const id = p.split('/').pop();
      if (!id) return send(res, 400, { error: 'id invalido' });
      const store = createStore();
      const { error: delErr } = await store.sb.from('minute_qa_tokens').delete().eq('id', id);
      if (delErr) return send(res, 500, { error: delErr.message });
      return send(res, 200, { ok: true });
    }

    if (p === '/api/session' && req.method === 'POST') {
      const body = await readBody(req);
      if (!body.email || !body.password) return send(res, 400, { error: 'email y password son obligatorios' });
      const out = await scrapeSingle(String(body.email).trim(), String(body.password), body.label || null);
      // 401 queda reservado al gate del portal; el login fallido de Minute es 422.
      if (!out.ok) return send(res, 422, { ...out, code: out.status || 'login_failed' });
      return send(res, 200, out);
    }

    if (p === '/api/accounts' && req.method === 'POST') {
      const body = await readBody(req);
      const list = toAccounts(body.accounts || body.list || []);
      if (!list.length) return send(res, 400, { error: 'lista vacia o invalida' });
      const store = createStore();
      const saved = await saveToStore(store, list);
      return send(res, 200, { ok: true, saved, accounts: list.map((a) => ({ email: a.email, label: a.label })) });
    }

    if (p === '/api/accounts' && req.method === 'GET') {
      const store = createStore();
      const rows = await store.listAccounts();
      return send(res, 200, {
        accounts: rows.map((r) => ({
          email: r.email, label: r.label, enabled: r.enabled,
          last_status: r.last_status, last_error: r.last_error,
          last_login_at: r.last_login_at, last_seen_at: r.last_seen_at,
          sessions_count: r.sessions_count, videos_count: r.videos_count,
          flagged_count: r.flagged_count, minutes_total: r.minutes_total,
          has_password: !!r.password,
        })),
      });
    }

    if (p === '/api/run' && req.method === 'POST') {
      if (currentJob && currentJob.status === 'running') {
        return send(res, 409, { error: 'ya hay una corrida en curso' });
      }
      const body = await readBody(req);
      const store = createStore();
      const accounts = await loadFromStore(store);
      if (!accounts.length) return send(res, 400, { error: 'no hay cuentas guardadas' });
      const job = {
        status: 'running',
        startedAt: new Date().toISOString(),
        total: accounts.length,
        done: 0,
        ok: 0,
        failed: 0,
        videos: 0,
        flagged: 0,
        current: null,
        events: [],
        mode: body.mode || 'full',
        workers: Number(body.workers || 2),
      };
      currentJob = job;
      const log2 = (m) => log('[run] ' + m);
      scrapeAccounts({
        accounts, store, source: 'supabase',
        mode: job.mode, workers: job.workers,
        maxSessions: body.maxSessions || undefined,
        startDate: body.startDate || undefined,
        endDate: body.endDate || undefined,
        includeAdmin: body.includeAdmin !== false,
        log: log2,
        onEvent: (ev) => {
          if (ev.type === 'account-start') { job.current = ev.email; job.done = ev.index; }
          if (ev.type === 'account-done') {
            job.done = ev.index;
            if (ev.ok) job.ok++; else job.failed++;
            if (ev.summary) { job.videos += ev.summary.videos; job.flagged += ev.summary.flaggedVideos; }
            job.events.push({
              email: ev.email, ok: ev.ok, error: ev.error,
              videos: ev.summary ? ev.summary.videos : 0,
              flagged: ev.summary ? ev.summary.flaggedVideos : 0,
              minutes: ev.summary ? ev.summary.minutes : 0,
            });
            if (job.events.length > 500) job.events.shift();
          }
        },
      }).then((out) => {
        job.status = 'done';
        job.finishedAt = new Date().toISOString();
        job.runId = out.runId;
        job.totals = out.totals;
        log('[run] fin ' + out.runId + ' videos=' + out.totals.videos_total);
      }).catch((e) => {
        job.status = 'failed';
        job.error = e.message;
        log('[run] fallo: ' + e.message);
      });
      return send(res, 202, { ok: true, job: { status: job.status, total: job.total } });
    }

    if (p === '/api/run/current' && req.method === 'GET') {
      return send(res, 200, currentJob || { status: 'idle' });
    }

    if (p === '/api/runs' && req.method === 'GET') {
      const store = createStore();
      const stats = await store.stats();
      return send(res, 200, { lastRun: stats.lastRun });
    }

    if (p === '/api/videos' && req.method === 'GET') {
      const store = createStore();
      const limit = Math.min(Number(url.searchParams.get('limit') || 500), 2000);
      const rows = await store.listVideos({
        email: url.searchParams.get('email') || undefined,
        approval: url.searchParams.get('approval') || undefined,
        flagged: url.searchParams.get('flagged') || undefined,
      });
      return send(res, 200, { videos: rows.slice(0, limit), total: rows.length });
    }

    if (p === '/api/sessions' && req.method === 'GET') {
      const store = createStore();
      const rows = await store.listSessions({
        email: url.searchParams.get('email') || undefined,
        approval: url.searchParams.get('approval') || undefined,
      });
      return send(res, 200, { sessions: rows, total: rows.length });
    }

    if (p === '/api/stats' && req.method === 'GET') {
      const store = createStore();
      const stats = await store.stats();
      return send(res, 200, stats);
    }

    if (p === '/api/flag-reasons' && req.method === 'GET') {
      // Catalogo de motivos de revision: lo expone el admin (internal endpoint).
      const store = createStore();
      const acc = (await store.listAccounts()).find((a) => a.password);
      if (!acc) return send(res, 200, { reasons: [], note: 'sin credenciales guardadas' });
      const client = new MinuteClient({ email: acc.email, password: acc.password, log });
      const auth = await client.login();
      if (!auth.ok) return send(res, 200, { reasons: [], error: auth.error });
      const me = await client.get('/api/v1/users/me');
      const org = (me.data && me.data.organizations && me.data.organizations[0]) || null;
      if (!org) return send(res, 200, { reasons: [] });
      const res = await client.get('/api/v1/internal/video-flag-reasons');
      return send(res, 200, { status: res.status, reasons: res.data || null, note: res.ok ? '' : res.error });
    }

    return send(res, 404, { error: 'ruta no encontrada' });
  } catch (e) {
    log('ERROR ' + p + ': ' + (e && e.stack ? e.stack : e));
    return send(res, 500, { error: e.message });
  }
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((e) => {
    try { send(res, 500, { error: e.message }); } catch (_) { /* noop */ }
  });
});

server.listen(PORT, HOST, () => {
  log('Portal QA de Minute en http://' + HOST + ':' + PORT);
  log('   ritmo: ' + PACING.minIntervalMs + '+' + PACING.jitterMs + ' ms, max ' + PACING.maxConcurrent + ' concurrentes');
  if (!ENV_TOKEN) log('   sin token: la API queda abierta para quien tenga acceso a ' + HOST + ':' + PORT);
  else log('   token requerido en la cabecera x-qa-token');
});

module.exports = { server };
