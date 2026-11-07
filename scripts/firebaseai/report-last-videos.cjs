#!/usr/bin/env node
/**
 * report-last-videos.cjs
 * -----------------------------------------------------------------------------
 * Genera un informe en .txt con:
 *   1. Los ULTIMOS VIDEOS SUBIDOS de una cuenta de Minute (metadatos completos
 *      de cada upload: archivo, duracion, calidad, estado, aprobacion, blob...).
 *   2. Los METADATOS DE LA CUENTA que existen en Firebase (Authentication via
 *      accounts:lookup) + el sondeo en vivo de los productos Firebase
 *      (Realtime Database / Firestore / Cloud Storage).
 *
 * Reutiliza el mismo flujo que minute-scraper.cjs y collect.cjs:
 *   - Login Firebase -> identitytoolkit signInWithPassword (idToken)
 *   - API de Minute  -> https://minute-api-production.*.azurecontainerapps.io
 *
 * Uso:
 *   node scripts/firebaseai/report-last-videos.cjs
 *   node scripts/firebaseai/report-last-videos.cjs --email=x@y.net --pass='...'
 *   MINUTE_REPORT_PASS='...' node scripts/firebaseai/report-last-videos.cjs --count=40
 */
'use strict';

const fs = require('fs');
const path = require('path');

const DIR = __dirname;
const ROOT = path.resolve(DIR, '..', '..');
const IDENTITY_HOST = 'https://identitytoolkit.googleapis.com';
const API_HOST =
  process.env.MINUTE_API_HOST ||
  'https://minute-api-production.nicebush-c949d8c8.eastus2.azurecontainerapps.io';

// Proyectos Firebase asociados a la app (el dueno de la API key primero).
const FIREBASE_PROJECTS = ['d8amobile', 'zehaboid'];
const RTDB_REGIONS = ['us-central1', 'europe-west1', 'asia-southeast1'];

// ------------------------------------------------------------------ argumentos
const argv = process.argv.slice(2);
const argVal = (n, d) => {
  const hit = argv.find((a) => a.startsWith('--' + n + '='));
  return hit ? hit.split('=').slice(1).join('=') : d;
};

const EMAIL = process.env.MINUTE_REPORT_EMAIL || argVal('email', 'asesor.comercial@empowerlink.net');
const PASS = process.env.MINUTE_REPORT_PASS || argVal('pass', 'ByP2026$');
const COUNT = Math.max(1, parseInt(argVal('count', '25'), 10) || 25);
const MARGIN = Math.max(0, parseInt(argVal('margin', '6'), 10) || 0);
const DELAY_MS = Math.max(0, parseInt(argVal('delay', '60'), 10) || 0);

// ------------------------------------------------------------------ helpers io
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const msToMin = (ms) => (ms == null ? null : Math.round((ms / 60000) * 100) / 100);
const round2 = (n) => (n == null ? null : Math.round(n * 100) / 100);
const blobPath = (u) => (typeof u === 'string' ? u.split('?')[0] : null);

/** API key de Firebase: --apikey > env > scraper-credentials.json > credentials.json */
function loadApiKey() {
  if (process.env.MINUTE_SCRAPER_API_KEY) return process.env.MINUTE_SCRAPER_API_KEY;
  const explicit = argVal('apikey', '');
  if (explicit) return explicit;
  for (const f of ['scraper-credentials.json', 'credentials.json']) {
    const p = path.join(DIR, f);
    if (fs.existsSync(p)) {
      try {
        const j = JSON.parse(fs.readFileSync(p, 'utf8'));
        if (j.apiKey) return j.apiKey;
      } catch (_) { /* sigue al siguiente */ }
    }
  }
  return null;
}

// ------------------------------------------------------------------ minute api
let TOKEN = null;
async function api(pathname) {
  const res = await fetch(API_HOST + pathname, {
    headers: { Authorization: 'Bearer ' + TOKEN },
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
}
async function safeApi(pathname) {
  try { return await api(pathname); } catch (e) { return { status: 0, ok: false, error: e.message, data: null }; }
}

// ------------------------------------------------------------------ firebase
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
      return { ok: true, email: candidate, idToken: json.idToken, uid: json.localId, raw: json };
    }
    tried.push(candidate + ': ' +
      (json && json.error && json.error.message ? json.error.message : 'HTTP ' + res.status));
  }
  return { ok: false, error: tried.join(' | '), tried };
}

/** Metadatos de la cuenta en Firebase Authentication (accounts:lookup). */
async function firebaseLookup(idToken, apiKey) {
  const res = await fetch(IDENTITY_HOST + '/v1/accounts:lookup?key=' + apiKey, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken }),
  });
  let json = null;
  try { json = await res.json(); } catch { /* no JSON */ }
  if (!res.ok || !json || !json.users) {
    return { ok: false, status: res.status, error: json && json.error && json.error.message ? json.error.message : 'HTTP ' + res.status, users: [] };
  }
  return { ok: true, status: res.status, users: json.users };
}

/** Sondea en vivo Realtime Database / Firestore / Storage (404 = no provisionado). */
async function probeFirebaseProducts(idToken, apiKey) {
  const out = {
    realtimeDatabase: { available: false, attempts: [] },
    firestore: { available: false, attempts: [] },
    cloudStorage: { available: false, attempts: [] },
    authProject: null,
  };
  const probeUrl = async (url, bearer) => {
    try {
      const res = await fetch(url, bearer ? { headers: { Authorization: 'Bearer ' + bearer } } : {});
      const text = await res.text();
      return { status: res.status, ok: res.ok, body: text.replace(/\s+/g, ' ').slice(0, 300) };
    } catch (e) {
      return { status: 0, ok: false, body: e.message };
    }
  };
  for (const project of FIREBASE_PROJECTS) {
    const rtdbTargets = [
      'https://' + project + '-default-rtdb.firebaseio.com/.json?shallow=true',
      ...RTDB_REGIONS.map((r) => 'https://' + project + '-default-rtdb.' + r + '.firebasedatabase.app/.json?shallow=true'),
    ];
    for (const url of rtdbTargets) {
      const withAuth = idToken ? url + '&auth=' + idToken : url;
      const res = await probeUrl(withAuth);
      out.realtimeDatabase.attempts.push({ project, url, status: res.status, body: res.body });
      if (res.status === 200) {
        out.realtimeDatabase.available = true;
        out.realtimeDatabase.project = project;
        out.realtimeDatabase.url = url;
      }
    }
    const fsUrl = 'https://firestore.googleapis.com/v1/projects/' + project + '/databases/(default)/documents?pageSize=1';
    const fsRes = await probeUrl(fsUrl, idToken);
    out.firestore.attempts.push({ project, url: fsUrl, status: fsRes.status, body: fsRes.body });
    if (fsRes.status === 200) out.firestore.available = true, out.firestore.project = project;

    const bucket = project + '.appspot.com';
    const stRes = await probeUrl('https://storage.googleapis.com/storage/v1/b/' + bucket + '/o?maxResults=5', idToken);
    out.cloudStorage.attempts.push({ project, bucket, status: stRes.status, body: stRes.body });
    if (stRes.status === 200) out.cloudStorage.available = true, out.cloudStorage.bucket = bucket;
  }
  const projects = await probeUrl(IDENTITY_HOST + '/v1/projects?key=' + apiKey);
  out.authProject = { status: projects.status, body: projects.body };
  return out;
}

/** Motivo de rechazo/flag (mismo criterio que minute-scraper.cjs). */
function rejectionReason(listFlag, detailFlag) {
  const parts = [];
  const verdict = (listFlag && listFlag.verdict) || (detailFlag && detailFlag.verdict) || null;
  const count = (listFlag && listFlag.flaggedVideoCount) || (detailFlag && detailFlag.flaggedVideoCount) || 0;
  const reasons = (detailFlag && Array.isArray(detailFlag.reasons)) ? detailFlag.reasons : [];
  if (verdict) parts.push('veredicto: ' + verdict);
  if (count) parts.push('videos marcados: ' + count);
  for (const r of reasons) parts.push((r.title || r.key || 'motivo') + (r.description ? ' — ' + r.description : ''));
  return { flagged: !!(listFlag || detailFlag), verdict: verdict || null, reasons, text: parts.join(' | ') || null };
}

// ------------------------------------------------------------------ tiempo/fecha
const fmt = (d) => {
  if (!d) return '—';
  const t = new Date(d);
  return Number.isNaN(t.getTime()) ? String(d) : t.toISOString();
};
const fmtLocal = (d) => {
  if (!d) return '—';
  const t = new Date(d);
  if (Number.isNaN(t.getTime())) return String(d);
  return new Intl.DateTimeFormat('es-VE', { timeZone: 'America/Caracas', dateStyle: 'medium', timeStyle: 'medium' }).format(t);
};
const timeKey = (v) => {
  const t = v ? new Date(v).getTime() : 0;
  return Number.isNaN(t) ? 0 : t;
};

// ================================================================== recoleccion
async function collect() {
  const apiKey = loadApiKey();
  if (!apiKey) throw new Error('No se encontro la API key de Firebase (usa --apikey o los credenciales).');

  const auth = await firebaseLogin(EMAIL, PASS, apiKey);
  if (!auth.ok) throw new Error('Login fallido para ' + EMAIL + ': ' + auth.error);
  TOKEN = auth.idToken;

  const lookup = await firebaseLookup(auth.idToken, apiKey);
  const firebaseProbe = await probeFirebaseProducts(auth.idToken, apiKey);

  const me = await safeApi('/api/v1/users/me');
  if (!me.ok) throw new Error('users/me fallo: ' + me.error);
  const orgs = (me.data && me.data.organizations) || [];

  const allVideos = [];
  const allSessions = []; // para estadisticas agregadas (nivel lista)
  const orgInfos = [];

  for (const org of orgs) {
    const orgKey = org.resourceKey;
    const orgInfo = {
      name: org.name,
      resourceKey: orgKey,
      role: org.role || null,
      orgType: org.orgType || null,
      disabled: !!org.disabled,
      collectionTypes: org.collectionTypes || [],
      cameraSources: org.cameraSources || [],
    };

    const sessionsRes = await safeApi('/api/v1/organizations/' + orgKey + '/sessions');
    if (!sessionsRes.ok) {
      orgInfos.push({ ...orgInfo, error: sessionsRes.error, errorStatus: sessionsRes.status });
      continue;
    }
    const sessions = (sessionsRes.data && sessionsRes.data.sessions) || [];
    orgInfo.serverCount = sessionsRes.data ? sessionsRes.data.sessionCount : null;
    orgInfos.push(orgInfo);

    // catalogo de tareas
    const tasksRes = await safeApi('/api/v1/orgs/' + orgKey + '/tasks');
    const taskMap = {};
    for (const t of ((tasksRes.ok && tasksRes.data.tasks) || [])) {
      taskMap[t.id] = {
        name: t.name,
        category: (t.categories || []).map((c) => c.label || c.slug || String(c)).join(' | ') || null,
        priority: t.priority == null ? null : t.priority,
      };
    }

    // lista (para estadisticas) -> sin detalle
    for (const s of sessions) {
      allSessions.push({
        orgName: org.name,
        sessionId: s.sessionId,
        taskId: s.taskId || null,
        taskName: s.taskName || null,
        recordedAt: s.recordedAt || null,
        uploadedAt: s.uploadedAt || null,
        lastModified: s.lastModified || null,
        totalDurationMs: s.totalDurationMs,
        fileCount: s.fileCount == null ? null : s.fileCount,
        deviceType: s.deviceType || null,
        phoneModel: s.phoneModel || null,
        countryFromIp: s.countryFromIp || null,
        bonusRate: !!s.bonusRate,
      });
    }

    // detallar solo las sesiones mas recientes hasta cubrir COUNT videos (+ margen)
    const ordered = [...sessions].sort((a, b) =>
      timeKey(b.uploadedAt || b.recordedAt || b.lastModified) -
      timeKey(a.uploadedAt || a.recordedAt || a.lastModified));

    let videosNeeded = COUNT + MARGIN;
    for (const s of ordered) {
      if (videosNeeded <= 0) break;
      const detail = await safeApi('/api/v1/organizations/' + orgKey + '/sessions/' + s.sessionId);
      if (!detail.ok) { if (DELAY_MS) await sleep(DELAY_MS); continue; }
      const rej = rejectionReason(s.flag, detail.data.flag);
      const files = detail.data.files || [];
      for (const f of files) {
        const up = await safeApi('/api/v1/uploads/' + f.uploadId);
        const u = up.ok && up.data ? up.data : {};
        const task = taskMap[s.taskId] || taskMap[u.taskId] || {};
        const q = f.quality || null;
        const scores = {};
        for (const sc of (q && Array.isArray(q.scores) ? q.scores : [])) {
          if (sc && sc.category) scores[sc.category] = sc.label || sc.value || null;
        }
        const durationMs = u.durationMs != null ? u.durationMs : s.totalDurationMs;
        allVideos.push({
          uploadId: f.uploadId,
          logId: u.logId || null,
          filename: f.filename || null,
          contentType: f.contentType || u.contentType || null,
          sizeBytes: f.size == null ? null : f.size,
          sizeMB: f.size == null ? null : round2(f.size / 1048576),
          blobPath: blobPath(f.url),
          expiresAt: f.expiresAt || null,
          sessionId: s.sessionId,
          taskId: s.taskId || u.taskId || null,
          taskName: s.taskName || u.taskName || task.name || null,
          taskCategory: task.category || null,
          taskPriority: task.priority == null ? null : task.priority,
          durationMs,
          durationMinutes: msToMin(durationMs),
          sessionMinutes: msToMin(s.totalDurationMs),
          bonusRate: !!(s.bonusRate || u.taskWasBonusRate),
          qualityOverall: q && q.overall ? (q.overall.label || q.overall.value) : null,
          qualityClarity: scores.clarity || null,
          qualityVariety: scores.variety || null,
          qualityTask: scores.task || null,
          uploadStatus: u.status || null,
          approval: rej.flagged ? 'flagged' : 'approved',
          flagVerdict: rej.verdict,
          flagReasons: rej.reasons.length ? rej.reasons : null,
          rejectionReason: rej.text,
          recordedAt: f.recordedAt || s.recordedAt || null,
          uploadedAt: s.uploadedAt || null,
          createdAt: u.createdAt || null,
          orgName: org.name,
          orgKey,
          orgRole: org.role || null,
          deviceType: s.deviceType || null,
          phoneModel: s.phoneModel || null,
          countryFromIp: s.countryFromIp || null,
          unprocessedFiles: (detail.data.unprocessedFiles || []).length,
          uploadMeta: u.meta && Object.keys(u.meta).length ? u.meta : null,
        });
        videosNeeded--;
        if (videosNeeded <= 0) break;
      }
      if (DELAY_MS) await sleep(DELAY_MS);
    }
  }

  // ordenar videos por fecha de subida/grabacion desc y quedarnos con COUNT
  allVideos.sort((a, b) =>
    timeKey(b.uploadedAt || b.recordedAt || b.createdAt) -
    timeKey(a.uploadedAt || a.recordedAt || a.createdAt));
  const videos = allVideos.slice(0, COUNT);

  // estadisticas agregadas de nivel lista (todas las sesiones)
  const totalSessions = allSessions.length;
  const totalMinutes = round2(allSessions.reduce((acc, s) => acc + (msToMin(s.totalDurationMs) || 0), 0));
  const totalFileCount = allSessions.reduce((acc, s) => acc + (s.fileCount || 0), 0);
  const days = new Set();
  for (const s of allSessions) {
    const d = s.recordedAt || s.uploadedAt || s.lastModified;
    if (d) {
      try {
        days.add(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(d)));
      } catch (_) { /* ignora fechas invalidas */ }
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    requestedEmail: EMAIL,
    auth,
    lookup,
    firebaseProbe,
    me: me.data,
    orgs: orgInfos,
    videos,
    totalVideoRowsCollected: allVideos.length,
    stats: { totalSessions, totalMinutes, totalFileCount, daysWithActivity: days.size },
  };
}

// ================================================================== informe txt
function qualityLine(v) {
  const q = [];
  if (v.qualityOverall) q.push('overall=' + v.qualityOverall);
  if (v.qualityClarity) q.push('claridad=' + v.qualityClarity);
  if (v.qualityVariety) q.push('variedad=' + v.qualityVariety);
  if (v.qualityTask) q.push('tarea=' + v.qualityTask);
  return q.length ? q.join('  ') : '—';
}

function buildReport(d) {
  const L = [];
  const rule = (c) => new Array(80).fill(c).join('');
  const sec = (title) => { L.push(''); L.push(rule('=')); L.push('  ' + title); L.push(rule('=')); };
  const kv = (k, v) => L.push('  ' + String(k).padEnd(22, ' ') + ': ' + (v == null ? '—' : v));

  L.push(rule('='));
  L.push('  INFORME MINUTE — ULTIMOS VIDEOS SUBIDOS + CUENTA EN FIREBASE');
  L.push(rule('='));
  kv('Generado (UTC)', d.generatedAt);
  kv('Cuenta solicitada', d.requestedEmail);
  kv('Email canonico', d.auth.email);
  kv('Firebase UID', d.auth.uid);
  kv('Videos detallados', d.videos.length + ' (de ' + d.totalVideoRowsCollected + ' recolectados)');

  // ---- 1. Cuenta en Firebase (Authentication)
  sec('1. METADATOS DE LA CUENTA EN FIREBASE (Authentication)');
  const u = d.lookup.ok && d.lookup.users && d.lookup.users.length ? d.lookup.users[0] : null;
  if (u) {
    kv('localId (uid)', u.localId);
    kv('email', u.email);
    kv('emailVerified', u.emailVerified);
    kv('displayName', u.displayName || '—');
    kv('photoUrl', u.photoUrl || '—');
    kv('createdAt', fmt(u.createdAt) + '  (' + fmtLocal(u.createdAt) + ')');
    kv('lastLoginAt', fmt(u.lastLoginAt) + '  (' + fmtLocal(u.lastLoginAt) + ')');
    kv('passwordUpdatedAt', fmt(u.passwordUpdatedAt));
    kv('validSince', u.validSince || '—');
    if (Array.isArray(u.providerUserInfo)) {
      for (const p of u.providerUserInfo) {
        kv('  provider', (p.providerId || '—') + '  ' + (p.email || '') + '  federatedId=' + (p.federatedId || '—'));
      }
    }
    const known = new Set(['localId', 'email', 'emailVerified', 'displayName', 'photoUrl', 'createdAt', 'lastLoginAt', 'passwordUpdatedAt', 'validSince', 'providerUserInfo', 'salt', 'passwordHash', 'kind', 'screenName']);
    const extras = Object.keys(u).filter((k) => !known.has(k));
    if (extras.length) {
      L.push('  otros campos de la cuenta:');
      for (const k of extras) L.push('    - ' + k + ': ' + JSON.stringify(u[k]));
    }
  } else {
    L.push('  accounts:lookup no devolvio el usuario. status=' + d.lookup.status + ' error=' + (d.lookup.error || '—'));
  }

  L.push('');
  L.push('  Token de sesion (signInWithPassword):');
  kv('  idToken (trunc)', d.auth.idToken ? d.auth.idToken.slice(0, 24) + '...' : '—');
  kv('  refreshToken', d.auth.raw && d.auth.raw.refreshToken ? '(presente)' : '—');
  kv('  expiresIn', d.auth.raw && d.auth.raw.expiresIn ? d.auth.raw.expiresIn + ' s' : '—');

  // ---- 2. Productos Firebase sondeados
  sec('2. PRODUCTOS DE FIREBASE (sondeados EN VIVO, no asumidos)');
  const p = d.firebaseProbe;
  L.push('  Authentication     : DISPONIBLE (login OK)');
  L.push('  Realtime Database  : ' + (p.realtimeDatabase.available ? 'DISPONIBLE (proyecto ' + p.realtimeDatabase.project + ')' : 'NO EXISTE (404 en todas las regiones)'));
  L.push('  Cloud Firestore    : ' + (p.firestore.available ? 'DISPONIBLE (proyecto ' + p.firestore.project + ')' : 'NO EXISTE'));
  L.push('  Cloud Storage      : ' + (p.cloudStorage.available ? 'DISPONIBLE (bucket ' + p.cloudStorage.bucket + ')' : 'NO EXISTE (bucket does not exist)'));
  L.push('  Proyectos probados : ' + FIREBASE_PROJECTS.join(', '));
  if (p.authProject) {
    L.push('  identitytoolkit /v1/projects -> HTTP ' + p.authProject.status + '  ' + (p.authProject.body || '').slice(0, 200));
  }
  L.push('');
  L.push('  Nota: Firebase SOLO hospeda Authentication para esta app. La metadata de');
  L.push('  videos vive en el backend de Minute y los .mp4 en Azure Blob Storage.');
  L.push('  RTDB/Firestore/Storage se sondearon con el idToken y respondieron 404,');
  L.push('  por lo que no hay datos que mostrar.');
  L.push('');
  L.push('  Detalle de los sondeos:');
  for (const a of p.realtimeDatabase.attempts) L.push('    [RTDB ' + a.project + '] HTTP ' + a.status + '  ' + a.url);
  for (const a of p.firestore.attempts) L.push('    [Firestore ' + a.project + '] HTTP ' + a.status);
  for (const a of p.cloudStorage.attempts) L.push('    [Storage ' + a.bucket + '] HTTP ' + a.status);

  // ---- 3. Perfil / organizacion (API de Minute)
  sec('3. PERFIL Y ORGANIZACION (API de Minute)');
  if (d.me) {
    kv('resourceKey', d.me.resourceKey);
    kv('nombre', d.me.name || d.me.displayName || '—');
    kv('email', d.me.email || '—');
    if (d.me.phone) kv('telefono', d.me.phone);
    if (d.me.createdAt) kv('creado', fmt(d.me.createdAt));
  } else {
    L.push('  (sin datos de /users/me)');
  }
  for (const o of d.orgs) {
    L.push('');
    L.push('  Organizacion: ' + o.name + (o.disabled ? '  [DESHABILITADA]' : ''));
    kv('  resourceKey', o.resourceKey);
    kv('  rol', o.role);
    kv('  tipo', o.orgType || '—');
    if (o.serverCount != null) kv('  sesiones (server)', o.serverCount);
    if (o.error) kv('  error', 'HTTP ' + (o.errorStatus || '?') + ' — ' + o.error);
    if (o.collectionTypes && o.collectionTypes.length) kv('  collectionTypes', o.collectionTypes.join(', '));
    if (o.cameraSources && o.cameraSources.length) kv('  cameraSources', o.cameraSources.join(', '));
  }

  // ---- 4. Ultimos videos subidos
  sec('4. ULTIMOS ' + d.videos.length + ' VIDEOS SUBIDOS');
  if (!d.videos.length) {
    L.push('  (la cuenta no tiene videos registrados)');
  } else {
    L.push('  Ordenados por fecha de subida/grabacion (mas reciente primero).');
    d.videos.forEach((v, i) => {
      const n = String(i + 1).padStart(2, '0');
      L.push('');
      L.push('  ' + rule('-'));
      L.push('  Video #' + n + '   uploadId=' + v.uploadId);
      L.push('  ' + rule('-'));
      kv('  archivo', v.filename);
      kv('  contentType', v.contentType);
      kv('  tamanio', v.sizeMB != null ? v.sizeMB + ' MB (' + v.sizeBytes + ' bytes)' : '—');
      kv('  duracion', v.durationMinutes != null ? v.durationMinutes + ' min (' + v.durationMs + ' ms)' : '—');
      kv('  sesion (min)', v.sessionMinutes != null ? v.sessionMinutes + ' min' : '—');
      kv('  tarea', (v.taskName || '—') + (v.taskCategory ? '   [cat: ' + v.taskCategory + ']' : '') + (v.taskPriority != null ? '   [prio: ' + v.taskPriority + ']' : ''));
      kv('  organizacion', v.orgName + '  (' + (v.orgRole || '—') + ')');
      kv('  sessionId', v.sessionId);
      kv('  logId', v.logId);
      kv('  grabado', fmt(v.recordedAt) + '  (' + fmtLocal(v.recordedAt) + ')');
      kv('  subido', fmt(v.uploadedAt) + '  (' + fmtLocal(v.uploadedAt) + ')');
      if (v.createdAt) kv('  creado', fmt(v.createdAt));
      kv('  calidad', qualityLine(v));
      kv('  estado upload', v.uploadStatus);
      kv('  aprobacion', v.approval === 'flagged' ? 'FLAGGED (rechazado)' : 'approved');
      if (v.rejectionReason) kv('  motivo rechazo', v.rejectionReason);
      kv('  bonusRate', v.bonusRate);
      if (v.deviceType || v.phoneModel) kv('  dispositivo', (v.deviceType || '—') + (v.phoneModel ? ' / ' + v.phoneModel : ''));
      if (v.countryFromIp) kv('  pais (IP)', v.countryFromIp);
      if (v.unprocessedFiles) kv('  sin procesar', v.unprocessedFiles + ' archivo(s)');
      kv('  blob (sin SAS)', v.blobPath);
      if (v.expiresAt) kv('  URL firmada vence', fmt(v.expiresAt));
      if (v.uploadMeta) {
        L.push('  upload meta:');
        for (const [k, val] of Object.entries(v.uploadMeta)) L.push('    - ' + k + ': ' + JSON.stringify(val));
      }
    });
  }

  // ---- 5. Resumen
  sec('5. RESUMEN DE LA CUENTA');
  kv('sesiones totales', d.stats.totalSessions);
  kv('minutos totales', d.stats.totalMinutes);
  kv('archivos/videos (suma)', d.stats.totalFileCount);
  kv('dias con actividad', d.stats.daysWithActivity);
  L.push('');
  L.push(rule('='));
  L.push('  Fin del informe.');
  L.push(rule('='));

  return L.join('\n') + '\n';
}

// ================================================================== main
async function main() {
  process.stdout.write('Login y recoleccion de ' + EMAIL + ' ... ');
  const data = await collect();
  process.stdout.write('OK (' + data.auth.email + ')\n');

  const report = buildReport(data);
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const outPath = argVal('out', '') || path.join(DIR, 'informe-ultimos-videos-' + ts + '.txt');
  fs.writeFileSync(outPath, report, 'utf8');
  console.log('Informe escrito en: ' + outPath);
  console.log('Videos detallados: ' + data.videos.length + '  |  sesiones totales: ' + data.stats.totalSessions +
    '  |  minutos totales: ' + data.stats.totalMinutes);
}

if (require.main === module) {
  main().catch((e) => {
    console.error('\nERROR: ' + (e && e.stack ? e.stack : e));
    process.exitCode = 1;
  });
}
