#!/usr/bin/env node
/**
 * FirebaseAI / Minute collector.
 *
 * Pulls the real Minute backend data for every configured account and writes a
 * static snapshot consumed by the /firebaseai portal.
 *
 * Sources (all verified against the live API, see openapi.json):
 *   - Firebase Authentication  -> identitytoolkit signInWithPassword (idToken)
 *   - Minute REST API          -> https://minute-api-production.*.azurecontainerapps.io
 *
 * What Firebase actually hosts for this app (probed, not assumed):
 *   - Authentication: YES
 *   - Realtime Database: DOES NOT EXIST (404 on every region format)
 *   - Cloud Firestore: DOES NOT EXIST ("database (default) does not exist")
 *   - Cloud Storage: DOES NOT EXIST ("bucket does not exist")
 *   Recording media lives on Azure Blob Storage (minutepreview.blob.core.windows.net).
 *
 * Usage:
 *   node scripts/firebaseai/collect.cjs [--files=25] [--accounts=email1,email2]
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT_PUBLIC = path.join(ROOT, 'public', 'firebaseai', 'data');
const OUT_DIST = path.join(ROOT, 'dist', 'firebaseai', 'data');
const CREDS_FILE = path.join(__dirname, 'credentials.json');

const IDENTITY_HOST = 'https://identitytoolkit.googleapis.com';
const API_HOST = 'https://minute-api-production.nicebush-c949d8c8.eastus2.azurecontainerapps.io';

/** Firebase projects associated with this app (API key owner first). */
const FIREBASE_PROJECTS = ['d8amobile', 'zehaboid'];

// ---------------------------------------------------------------- args / io
const argv = process.argv.slice(2);
const argVal = (name, dflt) => {
  const hit = argv.find((a) => a.startsWith('--' + name + '='));
  return hit ? hit.split('=').slice(1).join('=') : dflt;
};
const MAX_FILES = Math.max(0, parseInt(argVal('files', '25'), 10) || 0);
const ONLY = (argVal('accounts', '') || '').split(',').map((s) => s.trim()).filter(Boolean);

const loadCreds = () => {
  if (!fs.existsSync(CREDS_FILE)) {
    throw new Error(
      'Missing ' + CREDS_FILE + '. Copy credentials.example.json to credentials.json ' +
      'and fill in the account passwords.'
    );
  }
  const raw = JSON.parse(fs.readFileSync(CREDS_FILE, 'utf8'));
  if (!raw.apiKey || !Array.isArray(raw.accounts)) {
    throw new Error('credentials.json must contain "apiKey" and an "accounts" array.');
  }
  return raw;
};

// ---------------------------------------------------------------- helpers
const msToMinutes = (ms) => (ms == null ? null : Math.round((ms / 60000) * 100) / 100);
const msToHours = (ms) => (ms == null ? null : Math.round((ms / 3600000) * 100) / 100);

/** Strip the SAS query string so only the durable blob path is stored. */
const blobPath = (url) => (typeof url === 'string' ? url.split('?')[0] : null);
const blobContainer = (url) => {
  if (typeof url !== 'string') return null;
  const m = /^https?:\/\/([^/]+)\/([^/]+)\//.exec(url);
  return m ? m[1] + '/' + m[2] : null;
};

const csvCell = (v) => {
  if (v == null) return '';
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
const toCsv = (rows, columns) => {
  const head = columns.join(',');
  const body = rows.map((r) => columns.map((c) => csvCell(r[c])).join(',')).join('\n');
  return head + '\n' + body + '\n';
};

let token = null;
async function api(pathname, opts) {
  const res = await fetch(API_HOST + pathname, {
    ...(opts || {}),
    headers: { Authorization: 'Bearer ' + token, ...((opts && opts.headers) || {}) },
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, ok: res.ok, data };
}
/** Never throw on a single endpoint: record the failure instead. */
async function safeApi(pathname) {
  try {
    const r = await api(pathname);
    if (!r.ok) {
      return { status: r.status, error: r.data && r.data.detail ? r.data.detail : 'HTTP ' + r.status };
    }
    return { status: r.status, data: r.data };
  } catch (e) {
    return { status: 0, error: e.message };
  }
}

// ---------------------------------------------------------------- firebase probes
async function probeUrl(url, bearer) {
  try {
    const res = await fetch(url, bearer ? { headers: { Authorization: 'Bearer ' + bearer } } : {});
    const text = await res.text();
    return { status: res.status, ok: res.ok, body: text.replace(/\s+/g, ' ').slice(0, 300) };
  } catch (e) {
    return { status: 0, ok: false, body: e.message };
  }
}

const RTDB_REGIONS = ['us-central1', 'europe-west1', 'asia-southeast1'];

/**
 * Realtime Database, Firestore and Cloud Storage are probed for real so the
 * portal can state the truth instead of displaying a mocked "active" badge.
 * A 404 means the resource was never provisioned for that project.
 */
async function probeFirebaseProducts(idToken) {
  const out = { projects: {}, realtimeDatabase: { available: false, attempts: [] }, firestore: { available: false, attempts: [] }, cloudStorage: { available: false, attempts: [] } };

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
        try { out.realtimeDatabase.data = JSON.parse(res.body); } catch { out.realtimeDatabase.data = res.body; }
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

  // Auth project identity is the only Firebase product that answers with the API key.
  const projects = await probeUrl(IDENTITY_HOST + '/v1/projects?key=' + (CURRENT_API_KEY || ''));
  out.projects = { status: projects.status, body: projects.body };
  return out;
}

let CURRENT_API_KEY = null;

// ---------------------------------------------------------------- collection
async function login(email, password, apiKey) {
  const res = await fetch(IDENTITY_HOST + '/v1/accounts:signInWithPassword?key=' + apiKey, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  const json = await res.json();
  if (!json.idToken) {
    throw new Error('Login failed for ' + email + ': ' + (json.error && json.error.message ? json.error.message : JSON.stringify(json)));
  }
  return json;
}

/** Normalise a session row and attach approval status + flag reasons. */
function normaliseSession(s) {
  const flagged = !!s.flag;
  return {
    sessionId: s.sessionId,
    fileCount: s.fileCount,
    totalDurationMs: s.totalDurationMs,
    minutes: msToMinutes(s.totalDurationMs),
    recordedAt: s.recordedAt || null,
    uploadedAt: s.uploadedAt || null,
    lastModified: s.lastModified || null,
    taskId: s.taskId || null,
    taskName: s.taskName || null,
    taskCategory: s.taskCategory || null,
    deviceType: s.deviceType || null,
    phoneModel: s.phoneModel || null,
    countryFromIp: s.countryFromIp || null,
    bonusRate: !!s.bonusRate,
    approval: flagged ? 'flagged' : 'approved',
    flag: s.flag || null,
    flagReason: flagged && s.flag
      ? [s.flag.verdict ? 'veredicto: ' + s.flag.verdict : null,
         s.flag.flaggedVideoCount ? 'videos marcados: ' + s.flag.flaggedVideoCount : null,
         ...(Array.isArray(s.flag.reasons) ? s.flag.reasons.map((r) => (r.title || r.key || '') + (r.description ? ' — ' + r.description : '')) : [])]
        .filter(Boolean).join(' | ')
      : null,
    quality: s.quality || null,
    files: [],
  };
}

/** Enrich the newest N sessions with their media files (signed URLs included). */
async function attachFiles(orgKey, sessions) {
  const targets = sessions.slice(0, MAX_FILES);
  for (const s of targets) {
    const r = await safeApi('/api/v1/organizations/' + orgKey + '/sessions/' + s.sessionId);
    if (!r.data) { s.filesError = r.error || ('HTTP ' + r.status); continue; }
    s.flag = r.data.flag || s.flag;
    s.files = (r.data.files || []).map((f) => ({
      uploadId: f.uploadId,
      filename: f.filename,
      container: blobContainer(f.url),
      blobPath: blobPath(f.url),
      contentType: f.contentType || null,
      sizeBytes: f.size != null ? f.size : null,
      sizeMB: f.size != null ? Math.round((f.size / 1048576) * 100) / 100 : null,
      recordedAt: f.recordedAt || null,
      quality: f.quality || null,
      signedUrl: f.url,
      signedUrlExpiresAt: f.expiresAt || null,
      signedUrlEphemeral: true,
    }));
    s.unprocessedFiles = (r.data.unprocessedFiles || []).length;
  }
  return targets.length;
}

/** Collect everything the caller's role allows for one organization. */
async function collectOrg(org) {
  const k = org.resourceKey;
  const orgOut = {
    name: org.name,
    resourceKey: k,
    role: org.role || null,
    orgType: org.orgType || null,
    disabled: !!org.disabled,
    collectionTypes: org.collectionTypes || [],
    cameraSources: org.cameraSources || [],
    collectedAt: new Date().toISOString(),
  };

  // ---- tasks (full metadata) + per-task recording progress
  const tasksRes = await safeApi('/api/v1/orgs/' + k + '/tasks');
  const tasks = (tasksRes.data && tasksRes.data.tasks) || [];
  const progressRes = await safeApi('/api/v1/orgs/' + k + '/tasks/progress');
  const progress = (progressRes.data && progressRes.data.tasks) || {};

  orgOut.tasks = tasks.map((t) => {
    const p = progress[t.id] || {};
    const limitMs = t.limitMs != null ? t.limitMs : (p.limitMs != null ? p.limitMs : null);
    return {
      id: t.id,
      name: t.name,
      description: t.description || null,
      categories: (t.categories || []).map((c) => c.label || c.slug || c),
      categorySlugs: (t.categories || []).map((c) => c.slug || c),
      titleImage: t.titleImage || null,
      instructionsText: t.instructions && t.instructions.text ? t.instructions.text : null,
      instructionsVideoUrl: t.instructions && t.instructions.videoUrl ? t.instructions.videoUrl : null,
      priority: t.priority != null ? t.priority : null,
      isUserRestricted: !!t.isUserRestricted,
      isBonusRate: !!t.isBonusRate,
      limitMs: limitMs,
      limitHours: msToHours(limitMs),
      recordedMs: p.recordedMs != null ? p.recordedMs : 0,
      recordedMinutes: msToMinutes(p.recordedMs != null ? p.recordedMs : 0),
      percentage: p.percentage != null ? p.percentage : null,
    };
  }).sort((a, b) => String(a.name).localeCompare(String(b.name)));

  orgOut.tasksStatus = { status: tasksRes.status, error: tasksRes.error || null, count: orgOut.tasks.length };
  orgOut.progressStatus = { status: progressRes.status, error: progressRes.error || null };

  // ---- quota / recording authorization
  const quota = await safeApi('/api/v1/orgs/' + k + '/quota');
  orgOut.quota = quota.data || null;
  orgOut.quotaStatus = { status: quota.status, error: quota.error || null };
  if (orgOut.quota) {
    orgOut.quota.usedHours = msToHours(orgOut.quota.usedMs);
    orgOut.quota.lifetimeUsedHours = msToHours(orgOut.quota.lifetimeUsedMs);
    orgOut.quota.todayUsedMinutes = msToMinutes(orgOut.quota.todayUsedMs);
  }

  // ---- quality
  const qs = await safeApi('/api/v1/organizations/' + k + '/quality-summary');
  orgOut.qualitySummary = qs.data || null;
  const qsc = await safeApi('/api/v1/organizations/' + k + '/quality-screen');
  orgOut.qualityScreen = qsc.data || null;
  orgOut.qualityStatus = { status: qs.status, error: qs.error || null };

  // ---- recording sessions (uploads) for the calling user
  const sessRes = await safeApi('/api/v1/organizations/' + k + '/sessions');
  const rawSessions = (sessRes.data && sessRes.data.sessions) || [];
  const sessions = rawSessions.map(normaliseSession);
  const enriched = await attachFiles(k, sessions);

  const sumMs = (arr) => arr.reduce((a, s) => a + (s.totalDurationMs || 0), 0);
  const approved = sessions.filter((s) => s.approval === 'approved');
  const flagged = sessions.filter((s) => s.approval === 'flagged');

  orgOut.sessionsStatus = { status: sessRes.status, error: sessRes.error || null };
  orgOut.sessions = {
    count: sessions.length,
    serverCount: sessRes.data ? sessRes.data.sessionCount : null,
    totalDurationMs: sumMs(sessions),
    totalMinutes: msToMinutes(sumMs(sessions)),
    totalHours: msToHours(sumMs(sessions)),
    approvedCount: approved.length,
    approvedMinutes: msToMinutes(sumMs(approved)),
    flaggedCount: flagged.length,
    flaggedMinutes: msToMinutes(sumMs(flagged)),
    filesEnriched: enriched,
    bonusRateCount: sessions.filter((s) => s.bonusRate).length,
    rows: sessions,
    byTask: (() => {
      const m = {};
      for (const s of sessions) {
        const key = s.taskName || '(sin tarea)';
        m[key] = m[key] || { task: key, sessions: 0, minutes: 0, approved: 0, flagged: 0 };
        m[key].sessions++;
        m[key].minutes = Math.round((m[key].minutes + s.minutes) * 100) / 100;
        m[key][s.approval === 'flagged' ? 'flagged' : 'approved']++;
      }
      return Object.values(m).sort((a, b) => b.minutes - a.minutes);
    })(),
  };

  // ---- hourly activity for the calling user
  const hourly = await safeApi('/api/v1/organizations/' + k + '/me/stats/hourly');
  orgOut.hourly = hourly.data || null;
  orgOut.hourlyStatus = { status: hourly.status, error: hourly.error || null };

  // ---- admin-only endpoints: probed and reported, never faked
  const adminProbes = {
    users: '/api/v1/organizations/' + k + '/users?limit=1&include_upload_stats=true&include_quality=true&include_feedback=true',
    usersStats: '/api/v1/organizations/' + k + '/users/stats',
    stats: '/api/v1/organizations/' + k + '/stats',
    statsHourly: '/api/v1/organizations/' + k + '/stats/hourly',
    activity: '/api/v1/organizations/' + k + '/activity/sessions',
    uploadsReport: '/api/v1/organizations/' + k + '/uploads/report?limit=1&include_quality=true&include_flags=true',
    quotaSummary: '/api/v1/orgs/' + k + '/quota/summary',
  };
  orgOut.admin = {};
  for (const [name, p] of Object.entries(adminProbes)) {
    const r = await safeApi(p);
    orgOut.admin[name] = {
      endpoint: p,
      status: r.status,
      available: r.status === 200,
      error: r.error || null,
    };
  }

  // ---- full org member list + uploads report when the caller is an org admin
  if (orgOut.admin.users.available) {
    const users = await safeApi('/api/v1/organizations/' + k + '/users?sort=last_upload&include_upload_stats=true&include_quality=true&include_feedback=true');
    orgOut.users = (users.data && users.data.users) || [];
  }
  if (orgOut.admin.uploadsReport.available) {
    const rows = [];
    for (let offset = 0; offset < 4000; offset += 200) {
      const r = await safeApi('/api/v1/organizations/' + k + '/uploads/report?limit=200&offset=' + offset + '&include_quality=true&include_flags=true');
      const page = (r.data && r.data.rows) || [];
      rows.push(...page);
      if (!r.data || !r.data.hasMore || page.length === 0) break;
    }
    orgOut.uploadsReport = rows;
  }

  return orgOut;
}

/** Log in one account and collect every organization it can see. */
async function collectAccount(cfg, apiKey) {
  const out = { label: cfg.label || cfg.email, email: cfg.email, collectedAt: new Date().toISOString() };
  let session;
  try {
    session = await login(cfg.email, cfg.password, apiKey);
  } catch (e) {
    out.ok = false;
    out.error = e.message;
    return out;
  }
  token = session.idToken;
  out.ok = true;
  out.uid = session.localId;

  const me = await safeApi('/api/v1/users/me');
  out.me = me.data || null;
  out.meStatus = { status: me.status, error: me.error || null };
  if (out.me) out.userKey = out.me.resourceKey;

  const policy = await safeApi('/api/v1/devices/native-camera-policy');
  out.cameraPolicy = policy.data || null;

  // Global endpoints that only privileged roles may reach.
  out.globalAccess = {};
  for (const [name, p] of Object.entries({
    users: '/api/v1/users?limit=1',
    usersSearch: '/api/v1/users/search?q=@',
    uploads: '/api/v1/uploads?limit=1',
    softDeletedUploads: '/api/v1/uploads/soft-deleted',
    tasks: '/api/v1/tasks',
    taskCategories: '/api/v1/tasks/categories',
    vendorTasks: '/api/v1/vendor/tasks',
    vendorUsersStats: '/api/v1/vendor/users/stats',
    organizations: '/api/v1/organizations',
  })) {
    const r = await safeApi(p);
    out.globalAccess[name] = { endpoint: p, status: r.status, available: r.status === 200, error: r.error || null };
  }

  out.orgs = [];
  for (const org of (out.me && out.me.organizations) || []) {
    try {
      out.orgs.push(await collectOrg(org));
    } catch (e) {
      out.orgs.push({ name: org.name, resourceKey: org.resourceKey, role: org.role, error: e.message });
    }
  }
  return out;
}

/** Roll the snapshot up into the numbers the portal shows in its header. */
function buildSummary(snapshot) {
  const s = {
    generatedAt: snapshot.generatedAt,
    accounts: snapshot.accounts.length,
    accountsOk: snapshot.accounts.filter((a) => a.ok).length,
    orgs: 0,
    totalTasks: 0,
    totalSessions: 0,
    totalMinutes: 0,
    totalHours: 0,
    approvedSessions: 0,
    flaggedSessions: 0,
    flaggedReasons: [],
    tasksWithRecordings: 0,
    firebase: {
      auth: true,
      realtimeDatabase: snapshot.firebase.realtimeDatabase.available,
      firestore: snapshot.firebase.firestore.available,
      cloudStorage: snapshot.firebase.cloudStorage.available,
    },
    access: { adminEndpointsAvailable: 0, adminEndpointsBlocked: 0 },
  };
  for (const a of snapshot.accounts) {
    for (const o of a.orgs || []) {
      if (!o.sessions) continue;
      s.orgs++;
      s.totalTasks += (o.tasks || []).length;
      s.totalSessions += o.sessions.count;
      s.totalMinutes += o.sessions.totalMinutes;
      s.totalHours = Math.round((s.totalHours + o.sessions.totalHours) * 100) / 100;
      s.approvedSessions += o.sessions.approvedCount;
      s.flaggedSessions += o.sessions.flaggedCount;
      s.tasksWithRecordings += (o.tasks || []).filter((t) => t.recordedMs > 0).length;
      for (const r of o.sessions.rows) {
        if (r.approval === 'flagged') {
          s.flaggedReasons.push({ sessionId: r.sessionId, task: r.taskName, reason: r.flagReason || 'sin motivo informado' });
        }
      }
      for (const v of Object.values(o.admin || {})) {
        if (v.available) s.access.adminEndpointsAvailable++;
        else s.access.adminEndpointsBlocked++;
      }
    }
  }
  s.totalMinutes = Math.round(s.totalMinutes * 100) / 100;
  return s;
}

// ---------------------------------------------------------------- writers
function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

/**
 * Writes the snapshot to public/ (source of truth, deployed on the next build)
 * and mirrors it into dist/ so an already-built folder serves it immediately.
 */
function writeOutputs(snapshot) {
  const summary = buildSummary(snapshot);
  const tasks = [];
  const sessions = [];
  const users = [];
  const uploads = [];

  for (const a of snapshot.accounts) {
    for (const o of a.orgs || []) {
      for (const t of o.tasks || []) {
        tasks.push({
          account: a.email, org: o.name, orgKey: o.resourceKey,
          categories: (t.categories || []).join(' | '),
          id: t.id, name: t.name, description: t.description,
          priority: t.priority, isUserRestricted: t.isUserRestricted, isBonusRate: t.isBonusRate,
          limitMs: t.limitMs, limitHours: t.limitHours,
          recordedMs: t.recordedMs, recordedMinutes: t.recordedMinutes, percentage: t.percentage,
          instructionsVideoUrl: t.instructionsVideoUrl, titleImage: t.titleImage,
        });
      }
      for (const s of (o.sessions && o.sessions.rows) || []) {
        const base = {
          account: a.email, org: o.name, orgKey: o.resourceKey,
          sessionId: s.sessionId, taskName: s.taskName, taskCategory: s.taskCategory,
          recordedAt: s.recordedAt, uploadedAt: s.uploadedAt,
          minutes: s.minutes, totalDurationMs: s.totalDurationMs, fileCount: s.fileCount,
          approval: s.approval, flagReason: s.flagReason,
          quality: s.quality ? JSON.stringify(s.quality) : null,
          bonusRate: s.bonusRate, deviceType: s.deviceType, phoneModel: s.phoneModel,
          countryFromIp: s.countryFromIp,
        };
        sessions.push(base);
        if (s.files && s.files.length) {
          for (const f of s.files) {
            uploads.push({
              ...base,
              uploadId: f.uploadId, filename: f.filename, container: f.container,
              blobPath: f.blobPath, contentType: f.contentType,
              sizeBytes: f.sizeBytes, sizeMB: f.sizeMB,
              qualityOverall: f.quality && f.quality.overall ? f.quality.overall.label : null,
              signedUrl: f.signedUrl, signedUrlExpiresAt: f.signedUrlExpiresAt,
            });
          }
        } else {
          uploads.push({ ...base, uploadId: null, filename: null, container: null, blobPath: null });
        }
      }
      for (const u of o.users || []) {
        users.push({
          account: a.email, org: o.name, orgKey: o.resourceKey,
          email: u.email, resourceKey: u.resourceKey,
          uploadCount: u.uploadCount, totalDurationMs: u.totalDurationMs,
          totalMinutes: msToMinutes(u.totalDurationMs),
          lastUploadCreatedAt: u.lastUploadCreatedAt,
          joinedAt: u.joinedAt, createdAt: u.createdAt,
          disabled: u.disabled, disabledReason: u.disabledReason || null,
          quotaLimitMs: u.quotaLimitMs, quotaWindowDays: u.quotaWindowDays,
          quality: u.quality ? JSON.stringify(u.quality) : null,
          feedback: u.feedback ? JSON.stringify(u.feedback) : null,
        });
      }
    }
  }

  const realtimeDb = {
    generatedAt: snapshot.generatedAt,
    verdict: snapshot.firebase.realtimeDatabase.available
      ? 'Realtime Database PROVISIONED — data mirrored below.'
      : 'Realtime Database NOT PROVISIONED for this project. Every REST endpoint returned 404, so there are no realtime records to mirror.',
    project: snapshot.firebase.realtimeDatabase.project || null,
    data: snapshot.firebase.realtimeDatabase.data || null,
    attempts: snapshot.firebase.realtimeDatabase.attempts,
    firestore: snapshot.firebase.firestore,
    cloudStorage: snapshot.firebase.cloudStorage,
    authProject: snapshot.firebase.projects,
  };

  const files = {
    'snapshot.json': JSON.stringify(snapshot, null, 1),
    'summary.json': JSON.stringify(summary, null, 1),
    'tasks.json': JSON.stringify(tasks, null, 1),
    'sessions.json': JSON.stringify(sessions, null, 1),
    'users.json': JSON.stringify(users, null, 1),
    'uploads.json': JSON.stringify(uploads, null, 1),
    'realtime-db.json': JSON.stringify(realtimeDb, null, 1),
    'camera-policy.json': JSON.stringify(snapshot.cameraPolicy || null, null, 1),
    'tasks.csv': toCsv(tasks, ['account', 'org', 'name', 'categories', 'id', 'limitHours', 'recordedMinutes', 'percentage', 'priority', 'isUserRestricted', 'isBonusRate', 'description']),
    'sessions.csv': toCsv(sessions, ['account', 'org', 'sessionId', 'taskName', 'recordedAt', 'uploadedAt', 'minutes', 'fileCount', 'approval', 'flagReason', 'quality', 'bonusRate', 'deviceType', 'phoneModel', 'countryFromIp']),
    'uploads.csv': toCsv(uploads, ['account', 'org', 'sessionId', 'uploadId', 'filename', 'container', 'blobPath', 'sizeMB', 'minutes', 'approval', 'flagReason', 'qualityOverall', 'taskName', 'recordedAt']),
    'users.csv': toCsv(users, ['account', 'org', 'email', 'resourceKey', 'uploadCount', 'totalMinutes', 'lastUploadCreatedAt', 'joinedAt', 'disabled', 'quality', 'feedback']),
  };

  ensureDir(OUT_PUBLIC);
  for (const [name, body] of Object.entries(files)) {
    fs.writeFileSync(path.join(OUT_PUBLIC, name), body, 'utf8');
  }
  if (fs.existsSync(path.join(ROOT, 'dist'))) {
    ensureDir(OUT_DIST);
    for (const [name, body] of Object.entries(files)) {
      try { fs.writeFileSync(path.join(OUT_DIST, name), body, 'utf8'); } catch { /* dist readonly */ }
    }
  }
  return { summary, files, counts: { tasks: tasks.length, sessions: sessions.length, uploads: uploads.length, users: users.length } };
}

// ---------------------------------------------------------------- main
async function main() {
  const cfg = loadCreds();
  CURRENT_API_KEY = cfg.apiKey;

  let accounts = cfg.accounts;
  if (ONLY.length) {
    accounts = accounts.filter((a) => ONLY.some((o) => o.toLowerCase() === String(a.email).toLowerCase()));
  }
  if (!accounts.length) throw new Error('No accounts selected to collect.');

  const startedAt = Date.now();
  const snapshot = {
    generatedAt: new Date().toISOString(),
    portal: { id: 'firebaseai', title: 'FirebaseAI — Minute data portal', route: '/firebaseai/' },
    sources: {
      authentication: 'Firebase Authentication (identitytoolkit REST, signInWithPassword)',
      dataApi: API_HOST,
      mediaStorage: 'Azure Blob Storage (minutepreview.blob.core.windows.net)',
      firebaseProductsProbedForReal: ['Realtime Database', 'Cloud Firestore', 'Cloud Storage'],
    },
    config: { maxSessionsEnrichedWithFiles: MAX_FILES },
    accounts: [],
    firebase: null,
    cameraPolicy: null,
  };

  let probeToken = null;
  for (const a of accounts) {
    process.stdout.write('• ' + a.email + ' ... ');
    const acc = await collectAccount(a, cfg.apiKey);
    if (!acc.ok) {
      console.log('FALLO: ' + acc.error);
    } else {
      const orgs = acc.orgs.map((o) => o.name + ' [' + o.role + '] ' +
        (o.sessions ? o.sessions.count + ' videos / ' + o.sessions.totalHours + ' h' : 'sin acceso')).join('  |  ');
      console.log('OK  uid=' + acc.uid + '  -> ' + orgs);
      probeToken = token;
      if (acc.cameraPolicy) snapshot.cameraPolicy = acc.cameraPolicy;
    }
    snapshot.accounts.push(acc);
  }

  console.log('• sondeando productos Firebase (Realtime DB / Firestore / Storage) ...');
  token = probeToken;
  snapshot.firebase = await probeFirebaseProducts(probeToken);
  console.log('  Realtime Database: ' + (snapshot.firebase.realtimeDatabase.available ? 'DISPONIBLE' : 'NO EXISTE (404)'));
  console.log('  Cloud Firestore:   ' + (snapshot.firebase.firestore.available ? 'DISPONIBLE' : 'NO EXISTE'));

  const res = writeOutputs(snapshot);
  console.log('   Cloud Storage:     ' + (snapshot.firebase.cloudStorage.available ? 'DISPONIBLE' : 'NO EXISTE'));

  console.log('\n==================== RESUMEN ====================');
  console.log('cuentas: ' + res.summary.accountsOk + '/' + res.summary.accounts + ' con login OK');
  console.log('organizaciones: ' + res.summary.orgs);
  console.log('tareas catalogadas: ' + res.counts.tasks + '  (con grabaciones: ' + res.summary.tasksWithRecordings + ')');
  console.log('sesiones de video: ' + res.counts.sessions + '  ->  aprobadas: ' + res.summary.approvedSessions + ' | marcadas: ' + res.summary.flaggedSessions);
  console.log('horas grabadas: ' + res.summary.totalHours + ' h (' + res.summary.totalMinutes + ' min)');
  console.log('archivos/videos con metadatos: ' + res.counts.uploads);
  console.log('usuarios de organizacion listados: ' + res.counts.users + (res.counts.users === 0 ? '  (requiere rol admin de la organizacion)' : ''));
  console.log('endpoints admin: ' + res.summary.access.adminEndpointsAvailable + ' disponibles, ' + res.summary.access.adminEndpointsBlocked + ' bloqueados por rol');
  console.log('\nsalida: ' + OUT_PUBLIC + '  (+ espejo en ' + OUT_DIST + ')');
  console.log('tiempo: ' + ((Date.now() - startedAt) / 1000).toFixed(1) + ' s');
}

main().catch((e) => {
  console.error('\nERROR FATAL: ' + e.message);
  process.exitCode = 1;
});






