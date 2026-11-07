#!/usr/bin/env node
/**
 * minute-scraper.cjs -> tabla Supabase `minute_scrapper`
 *
 * Por cada cuenta configurada:
 *   1. Login en Firebase Authentication (identitytoolkit signInWithPassword).
 *   2. Lee las organizaciones del usuario (/api/v1/users/me).
 *   3. Descarga las sesiones (/api/v1/organizations/{org}/sessions), que ya
 *      vienen filtradas por el usuario autenticado.
 *   4. Por cada sesion pide el detalle (archivos .mp4 + calidad) y el detalle de
 *      cada upload (duracion exacta, estado, metadatos, motivo de rechazo).
 *   5. Calcula por dia (America/Caracas): minutos totales, cantidad de sesiones,
 *      cantidad de videos y si el usuario tiene actividad hoy.
 *   6. Upsert en Supabase sobre `minute_scrapper` (idempotente por dedupe_key):
 *      una fila por video + una daily_summary por usuario/dia.
 *
 * Uso:
 *   node scripts/firebaseai/minute-scraper.cjs [--dry-run] [--accounts=a@b.com,c@d.com]
 *
 * Variables de entorno:
 *   MINUTE_SCRAPER_PASS  password de las cuentas de Minute (obligatoria)
 *   SUPABASE_URL / VITE_SUPABASE_URL          project url (por defecto .env)
 *   SUPABASE_SERVICE_ROLE_KEY / SUPABASE_SECRET_KEY  service role (obligatoria)
 *   MINUTE_SCRAPER_LOG  ruta del log (por defecto scripts/firebaseai/scraper.log)
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const DIR = __dirname;
const ROOT = path.resolve(DIR, '..', '..');
const CREDS_FILE = path.join(DIR, 'scraper-credentials.json');
const LOG_FILE = process.env.MINUTE_SCRAPER_LOG || path.join(DIR, 'scraper.log');
const TABLE = 'minute_scrapper';
const TIMEZONE = 'America/Caracas';
const IDENTITY_HOST = 'https://identitytoolkit.googleapis.com';
const API_HOST =
  process.env.MINUTE_API_HOST ||
  'https://minute-api-production.nicebush-c949d8c8.eastus2.azurecontainerapps.io';

// ------------------------------------------------------------------ argumentos
const argv = process.argv.slice(2);
const argVal = (n, d) => {
  const hit = argv.find((a) => a.startsWith('--' + n + '='));
  return hit ? hit.split('=').slice(1).join('=') : d;
};
const DRY_RUN = argv.includes('--dry-run');
const ONLY_ACCOUNTS = (argVal('accounts', '') || '')
  .split(',').map((s) => s.trim()).filter(Boolean);

// ---------------------------------------------------------------------- helpers
const log = (msg) => {
  const line = '[' + new Date().toISOString() + '] ' + msg;
  console.log(line);
  try {
    fs.appendFileSync(LOG_FILE, line + '\n', 'utf8');
  } catch (_) { /* el log nunca debe tumbar el scrape */ }
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const msToMin = (ms) => (ms == null ? null : Math.round((ms / 60000) * 100) / 100);
const blobPath = (u) => (typeof u === 'string' ? u.split('?')[0] : null);
const round2 = (n) => (n == null ? null : Math.round(n * 100) / 100);

/** Fecha YYYY-MM-DD de un instante en la zona horaria de Venezuela. */
function dayKey(dateLike) {
  const d = dateLike ? new Date(dateLike) : new Date();
  if (Number.isNaN(d.getTime())) return null;
  // en-CA devuelve YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(d);
}

function loadEnvFile(file) {
  if (!fs.existsSync(file)) return {};
  const out = {};
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const i = line.indexOf('=');
    if (i < 1) continue;
    const k = line.slice(0, i).trim();
    let v = line.slice(i + 1).trim();
    if (/^".*"$/.test(v) || /^'.*'$/.test(v)) v = v.slice(1, -1);
    out[k] = v;
  }
  return out;
}

/** Motivo de rechazo: veredicto + razones del flag (sesion y detalle). */
function rejectionReason(listFlag, detailFlag) {
  const parts = [];
  const verdict = (listFlag && listFlag.verdict) || (detailFlag && detailFlag.verdict) || null;
  const count = (listFlag && listFlag.flaggedVideoCount) ||
    (detailFlag && detailFlag.flaggedVideoCount) || 0;
  const reasons = (detailFlag && Array.isArray(detailFlag.reasons)) ? detailFlag.reasons : [];
  if (verdict) parts.push('veredicto: ' + verdict);
  if (count) parts.push('videos marcados: ' + count);
  for (const r of reasons) {
    parts.push((r.title || r.key || 'motivo') + (r.description ? ' — ' + r.description : ''));
  }
  return {
    flagged: !!(listFlag || detailFlag),
    verdict: verdict || null,
    reasons,
    text: parts.join(' | ') || null,
  };
}

// ------------------------------------------------------------------- firebase
function loginVariants(email) {
  const local = email.split('@')[0];
  const domains = [...new Set([
    email.split('@')[1],
    'empowerlinkbpo.com',
    'empowerlinkbpo.net',
    'empowerlinkbpo.co',
  ].filter(Boolean))];
  return domains.map((d) => local + '@' + d);
}

async function firebaseLogin(email, pass, apiKey) {
  const tried = [];
  for (const candidate of loginVariants(email)) {
    const res = await fetch(IDENTITY_HOST + '/v1/accounts:signInWithPassword?key=' + apiKey, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: candidate, password: pass, returnSecureToken: true }),
    });
    let json = null;
    try { json = await res.json(); } catch { /* respuesta no JSON */ }
    if (json && json.idToken) {
      return { ok: true, email: candidate, idToken: json.idToken, uid: json.localId };
    }
    tried.push(candidate + ': ' +
      (json && json.error && json.error.message ? json.error.message : 'HTTP ' + res.status));
  }
  return { ok: false, error: tried.join(' | ') };
}

// ------------------------------------------------------------------ minute api
function makeApiClient(getToken) {
  return async function api(pathname) {
    const res = await fetch(API_HOST + pathname, {
      headers: { Authorization: 'Bearer ' + getToken() },
    });
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch { data = text; }
    return {
      status: res.status,
      ok: res.ok,
      data,
      error: res.ok ? null : (data && data.detail ? data.detail : 'HTTP ' + res.status),
    };
  };
}

// ------------------------------------------------------------------ coleccion
/** Convierte la respuesta de la API en filas para `minute_scrapper`. */
async function scrapeAccount(account, pass, apiKey, options) {
  const api = options.api;
  const result = {
    requestedEmail: account.email,
    label: account.label || null,
    login: false,
    error: null,
    rows: [],
    summary: {},
  };

  const auth = await firebaseLogin(account.email, pass, apiKey);
  if (!auth.ok) {
    result.error = 'login: ' + auth.error;
    return result;
  }
  result.login = true;
  result.email = auth.email;
  result.uid = auth.uid;
  options.setToken(auth.idToken);

  const me = await api('/api/v1/users/me');
  if (!me.ok) {
    result.error = 'users/me: ' + me.error;
    return result;
  }
  result.resourceKey = me.data.resourceKey || null;

  let videoRows = 0;
  for (const org of me.data.organizations || []) {
    const orgKey = org.resourceKey;
    const sessionsRes = await api('/api/v1/organizations/' + orgKey + '/sessions');
    if (!sessionsRes.ok) {
      log('   ! sessions ' + org.name + ': ' + sessionsRes.error);
      continue;
    }
    const sessions = sessionsRes.data.sessions || [];

    // catalogo de tareas -> nombre, categoria y prioridad
    const tasksRes = await api('/api/v1/orgs/' + orgKey + '/tasks');
    const taskMap = {};
    for (const t of ((tasksRes.ok && tasksRes.data.tasks) || [])) {
      taskMap[t.id] = {
        name: t.name,
        category: (t.categories || []).map((c) => c.label || c.slug || String(c)).join(' | ') || null,
        priority: t.priority == null ? null : t.priority,
      };
    }

    const dayAgg = new Map(); // day -> {minutes, sessions:Set, videos}
    const orgVideoRows = [];

    for (const s of sessions) {
      const day = dayKey(s.recordedAt || s.uploadedAt || s.lastModified);
      if (day) {
        if (!dayAgg.has(day)) dayAgg.set(day, { minutes: 0, sessions: new Set(), videos: 0 });
        const agg = dayAgg.get(day);
        agg.sessions.add(s.sessionId);
        agg.minutes += msToMin(s.totalDurationMs) || 0;
      }

      const detail = await api('/api/v1/organizations/' + orgKey + '/sessions/' + s.sessionId);
      if (!detail.ok) {
        log('   ! session ' + s.sessionId + ': ' + detail.error);
        continue;
      }
      const rej = rejectionReason(s.flag, detail.data.flag);
      const files = detail.data.files || [];

      for (const f of files) {
        // detalle del upload: duracion exacta, estado, meta
        const up = await api('/api/v1/uploads/' + f.uploadId);
        const u = up.ok && up.data ? up.data : {};
        const task = taskMap[s.taskId] || taskMap[u.taskId] || {};
        const q = f.quality || null;
        const scores = {};
        for (const sc of (q && Array.isArray(q.scores) ? q.scores : [])) {
          if (sc && sc.category) scores[sc.category] = sc.label || sc.value || null;
        }
        const durationMs = u.durationMs != null ? u.durationMs : s.totalDurationMs;
        orgVideoRows.push({
          dedupe_key: 'video:' + f.uploadId,
          row_type: 'video',
          run_id: options.runId,
          user_email: auth.email,
          user_label: result.label,
          user_uid: auth.uid,
          user_resource_key: result.resourceKey,
          organization_name: org.name,
          organization_key: orgKey,
          organization_role: org.role || null,
          session_id: s.sessionId,
          upload_id: f.uploadId,
          log_id: u.logId || null,
          file_name: f.filename || null,
          content_type: f.contentType || u.contentType || null,
          size_bytes: f.size == null ? null : f.size,
          size_mb: f.size == null ? null : round2(f.size / 1048576),
          blob_path: blobPath(f.url),
          signed_url_expires_at: f.expiresAt || null,
          task_id: s.taskId || u.taskId || null,
          task_name: s.taskName || u.taskName || task.name || null,
          task_category: task.category || null,
          task_priority: task.priority == null ? null : task.priority,
          duration_ms: durationMs,
          duration_minutes: msToMin(durationMs),
          session_minutes: msToMin(s.totalDurationMs),
          bonus_rate: !!(s.bonusRate || u.taskWasBonusRate),
          quality_overall: q && q.overall ? (q.overall.label || q.overall.value) : null,
          quality_clarity: scores.clarity || null,
          quality_variety: scores.variety || null,
          quality_task: scores.task || null,
          quality_json: q,
          upload_status: u.status || null,
          approval: rej.flagged ? 'flagged' : 'approved',
          flag_verdict: rej.verdict,
          flag_reasons: rej.reasons.length ? rej.reasons : null,
          rejection_reason: rej.text,
          recorded_at: f.recordedAt || s.recordedAt || null,
          uploaded_at: s.uploadedAt || null,
          created_at: u.createdAt || null,
          video_date: day,
          session_meta: {
            bonusRate: !!s.bonusRate,
            fileCount: s.fileCount == null ? files.length : s.fileCount,
            unprocessedFiles: (detail.data.unprocessedFiles || []).length,
            lastModified: s.lastModified || null,
          },
          upload_meta: u.meta && Object.keys(u.meta).length ? u.meta : null,
        });
        if (dayAgg.has(day)) dayAgg.get(day).videos += 1;
      }
      if (options.delayMs) await sleep(options.delayMs);
    }

    // una daily_summary por cada dia con actividad (incluye el dia actual)
    const todayKey = dayKey(new Date());
    let lastActivity = null;
    for (const s of sessions) {
      const t = s.recordedAt || s.uploadedAt || s.lastModified || null;
      if (t && (!lastActivity || t > lastActivity)) lastActivity = t;
    }
    for (const [day, agg] of dayAgg) {
      result.rows.push({
        dedupe_key: 'daily:' + auth.email + ':' + day,
        row_type: 'daily_summary',
        run_id: options.runId,
        user_email: auth.email,
        user_label: result.label,
        user_uid: auth.uid,
        user_resource_key: result.resourceKey,
        organization_name: org.name,
        organization_key: orgKey,
        organization_role: org.role || null,
        video_date: day,
        day_total_minutes: round2(agg.minutes),
        day_session_count: agg.sessions.size,
        day_video_count: agg.videos,
        logged_in_today: day === todayKey ? agg.sessions.size > 0 : false,
        last_activity_at: lastActivity,
      });
    }
    result.rows.push(...orgVideoRows);
    videoRows += orgVideoRows.length;
    log('   ' + org.name + ': ' + sessions.length + ' sesiones, ' +
      orgVideoRows.length + ' videos, ' + dayAgg.size + ' dias con actividad');
  }

  const todayKey = dayKey(new Date());
  const todayRow = result.rows.find(
    (r) => r.row_type === 'daily_summary' && r.video_date === todayKey);
  result.summary = {
    email: auth.email,
    videos: videoRows,
    sessionsToday: todayRow ? todayRow.day_session_count : 0,
    minutesToday: todayRow ? todayRow.day_total_minutes : 0,
    loggedInToday: todayRow ? todayRow.logged_in_today : false,
    daysTracked: result.rows.filter((r) => r.row_type === 'daily_summary').length,
  };
  return result;
}

// ------------------------------------------------------------------- supabase
function createSupabase() {
  const env = { ...loadEnvFile(path.join(ROOT, '.env')), ...process.env };
  const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY;
  if (!url) throw new Error('Falta SUPABASE_URL (no esta en .env ni en el entorno)');
  if (!key) throw new Error('Falta SUPABASE_SERVICE_ROLE_KEY / SUPABASE_SECRET_KEY');
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function upsertRows(supabase, rows) {
  if (!rows.length) return { inserted: 0, error: null };
  // PostgREST acepta lotes; 500 filas por llamada evita limites de payload.
  const CHUNK = 500;
  let inserted = 0;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const chunk = rows.slice(i, i + CHUNK);
    const { error } = await supabase
      .from(TABLE)
      .upsert(chunk, { onConflict: 'dedupe_key', ignoreDuplicates: false });
    // PostgREST no devuelve las filas en un upsert salvo que se pida
    // return=representation, por eso se cuentan las filas enviadas.
    if (error) return { inserted, error: error.message };
    inserted += chunk.length;
  }
  return { inserted, error: null };
}

// ----------------------------------------------------------------------- main
async function main() {
  const startedAt = new Date();
  const runId = 'run_' + startedAt.toISOString().replace(/[:.]/g, '-');
  log('=== minute-scraper ' + runId + (DRY_RUN ? ' (DRY-RUN)' : '') + ' ===');

  let creds = {};
  try {
    const rawCreds = fs.readFileSync(CREDS_FILE, 'utf8');
    if (rawCreds.trim()) {
      creds = JSON.parse(rawCreds);
    }
  } catch (e) {
    if (e.code === 'ENOENT') {
      // Archivo no existe, se usaran variables de entorno si estan disponibles
    } else {
      throw new Error('No se pudo leer ' + CREDS_FILE + ': ' + e.message);
    }
  }

  const passEnvName = creds.passwordEnv || 'MINUTE_SCRAPER_PASS';
  const pass = process.env[passEnvName];
  if (!pass) throw new Error('Falta la variable de entorno ' + passEnvName);

  const apiKey = process.env.MINUTE_SCRAPER_API_KEY || creds.apiKey;
  if (!apiKey) throw new Error('Falta la API key. Define MINUTE_SCRAPER_API_KEY o incluye apiKey en ' + CREDS_FILE);

  const envAccounts = process.env.MINUTE_SCRAPER_ACCOUNTS;
  let accounts;
  if (envAccounts) {
    accounts = envAccounts.split(',').map(e => e.trim()).filter(Boolean).map(email => ({ email, label: email }));
  } else {
    accounts = (creds.accounts || []).filter(
      (a) => !ONLY_ACCOUNTS.length || ONLY_ACCOUNTS.includes(a.email));
  }
  if (!accounts.length) throw new Error('No hay cuentas. Define MINUTE_SCRAPER_ACCOUNTS o incluye accounts en ' + CREDS_FILE);

  const supabase = DRY_RUN ? null : createSupabase();

  let token = null;
  const options = {
    api: makeApiClient(() => token),
    runId,
    delayMs: 60,
    setToken: (t) => { token = t; },
  };

  const report = [];
  let totalRows = 0;
  for (const account of accounts) {
    log('-> ' + account.email);
    let r;
    try {
      r = await scrapeAccount(account, pass, apiKey, options);
    } catch (e) {
      log('   ERROR: ' + e.message);
      report.push({ email: account.email, login: false, error: e.message });
      continue;
    }
    if (!r.login) {
      log('   LOGIN FALLIDO: ' + r.error);
      report.push({ email: account.email, login: false, error: r.error });
      continue;
    }
    log('   OK ' + r.email + ': ' + r.summary.videos + ' videos | hoy ' +
      r.summary.minutesToday + ' min / ' + r.summary.sessionsToday +
      ' sesiones | logged_in_today=' + r.summary.loggedInToday);
    totalRows += r.rows.length;

    if (!DRY_RUN) {
      const res = await upsertRows(supabase, r.rows);
      if (res.error) {
        log('   ! SUPABASE ERROR: ' + res.error);
        report.push({ email: r.email, login: true, supabaseError: res.error });
      } else {
        log('   -> upsert ' + res.inserted + ' filas en ' + TABLE);
        report.push({ email: r.email, login: true, upserted: res.inserted });
      }
    } else {
      report.push({ email: r.email, login: true, rows: r.rows.length, summary: r.summary });
    }
  }

  fs.writeFileSync(path.join(DIR, 'last-run.json'), JSON.stringify({
    runId, dryRun: DRY_RUN, generatedAt: startedAt.toISOString(), report,
  }, null, 2), 'utf8');
  log(DRY_RUN
    ? 'dry-run: ' + totalRows + ' filas generadas; no se escribio en Supabase'
    : 'fin. filas procesadas: ' + totalRows);
}

if (require.main === module) {
  main().catch((e) => {
    log('FATAL: ' + (e && e.stack ? e.stack : e));
    process.exit(1);
  });
}

module.exports = {
  dayKey, msToMin, rejectionReason, loginVariants, scrapeAccount, TIMEZONE, TABLE,
};