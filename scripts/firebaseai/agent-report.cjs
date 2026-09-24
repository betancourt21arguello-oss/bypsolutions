#!/usr/bin/env node
/**
 * Informe de rendimiento de agentes Minute -> Excel.
 *
 * Para cada cuenta: login en Firebase Authentication, organizaciones del usuario,
 * catalogo de tareas (categorias), sesiones de grabacion HISTORICAS completas,
 * detalle de cada archivo .mp4 (calidad por factor, tamano, ruta en Azure Blob)
 * y detalle de cada upload (/api/v1/uploads/{id}: duracion exacta, estado, tarea).
 * El motivo de rechazo viene del campo flag de la sesion (veredicto + razones).
 *
 * Salida (en la raiz del proyecto):
 *   informe_rendimiento_agentes_<fecha>.xlsx   (6 hojas)
 *   informe_rendimiento_agentes_<fecha>.json   (datos crudos para auditoria)
 *
 * Uso: node scripts/firebaseai/agent-report.cjs [--pass=ByP2026$]
 */
const fs = require('fs');
const path = require('path');

const API_KEY = 'AIzaSyD1wdhw0mNPRIWA7ZALPnbZu4Lg7Lax5uE';
const IDENTITY = 'https://identitytoolkit.googleapis.com';
const BASE = 'https://minute-api-production.nicebush-c949d8c8.eastus2.azurecontainerapps.io';
const ROOT = path.resolve(__dirname, '..', '..');
const STAMP = new Date().toISOString().slice(0, 10);
const XLSX_PATH = path.join(ROOT, 'informe_rendimiento_agentes_' + STAMP + '.xlsx');
const JSON_PATH = path.join(ROOT, 'informe_rendimiento_agentes_' + STAMP + '.json');

const argVal = (n, d) => {
  const h = process.argv.slice(2).find(a => a.startsWith('--' + n + '='));
  return h ? h.split('=').slice(1).join('=') : d;
};
const PASS = argVal('pass', 'ByP2026$');

const ACCOUNTS = [
  'asesor.comercial6@empowerlinkbpo.com',
  'asesor.comercial3@empowerlinkbpo.com',
  'asesor.comercial4@empowerlinkbpo.com',
  'asesor.comercial5@empowerlinkbpo.com',
  'asesor.comercial7@empowerlinkbpo.com',
  'asesor.comercial8@empowerlinkbpo.com',
  'asesor.comercial9@empowerlinkbpo.net',
  'asesor.comercial10@empowerlinkbpo.com',
];

// ------------------------------------------------------------------ helpers
const variants = (email) => {
  const list = [email];
  if (email.endsWith('.com')) list.push(email.slice(0, -4) + '.net');
  if (email.endsWith('.net')) list.push(email.slice(0, -4) + '.com');
  return list;
};
const blobPath = (u) => (typeof u === 'string' ? u.split('?')[0] : null);
const msMin = (ms) => (ms == null ? null : Math.round((ms / 60000) * 100) / 100);
const msToH = (ms) => (ms == null ? null : Math.round((ms / 3600000) * 100) / 100);
const labelOf = (email) => String(email).split('@')[0].replace(/^asesor\.comercial/i, 'asesor.comercial');

let token = null;
async function api(pathname) {
  const res = await fetch(BASE + pathname, { headers: { Authorization: 'Bearer ' + token } });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, ok: res.ok, data };
}
async function safe(pathname) {
  try {
    const r = await api(pathname);
    if (!r.ok) return { status: r.status, error: r.data && r.data.detail ? r.data.detail : 'HTTP ' + r.status };
    return { status: r.status, data: r.data };
  } catch (e) {
    return { status: 0, error: e.message };
  }
}

/** Login probando .com/.net; devuelve el correo que funciono. */
async function login(email, pass) {
  const tried = [];
  const list = variants(email);
  for (const v of list) {
    const res = await fetch(IDENTITY + '/v1/accounts:signInWithPassword?key=' + API_KEY, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: v, password: pass, returnSecureToken: true }),
    });
    const json = await res.json();
    if (json.idToken) return { email: v, idToken: json.idToken, uid: json.localId };
    tried.push(v.split('@')[1] + ': ' + (json.error && json.error.message ? json.error.message : 'HTTP ' + res.status));
  }
  return { email: null, error: tried.join(' | ') };
}

/** Motivo de rechazo consolidado: veredicto + razones del flag. */
function rejectReason(listFlag, detailFlag) {
  const parts = [];
  const verdict = (listFlag && listFlag.verdict) || (detailFlag && detailFlag.verdict) || null;
  const count = (listFlag && listFlag.flaggedVideoCount) || (detailFlag && detailFlag.flaggedVideoCount) || 0;
  const reasons = (detailFlag && Array.isArray(detailFlag.reasons)) ? detailFlag.reasons : [];
  if (verdict) parts.push('veredicto: ' + verdict);
  if (count) parts.push('videos marcados: ' + count);
  for (const r of reasons) {
    parts.push((r.title || r.key || 'motivo') + (r.description ? ' — ' + r.description : ''));
  }
  return { flagged: !!(listFlag || detailFlag), verdict, count, reasons, text: parts.join(' | ') || null };
}

/** Recolecta una organizacion completa: catalogo, sesiones y cada video. */
async function collectOrg(org, progress) {
  const k = org.resourceKey;
  const out = { name: org.name, resourceKey: k, role: org.role || null, orgType: org.orgType || null };

  const tasksRes = await safe('/api/v1/orgs/' + k + '/tasks');
  const taskMap = {};
  for (const t of ((tasksRes.data && tasksRes.data.tasks) || [])) {
    taskMap[t.id] = {
      name: t.name,
      categories: (t.categories || []).map(c => c.label || c.slug || c).join(' | '),
      priority: t.priority,
      isBonusRate: !!t.isBonusRate,
      limitHours: msToH(t.limitMs),
    };
  }
  out.tasksCatalog = taskMap;

  const quota = await safe('/api/v1/orgs/' + k + '/quota');
  out.quota = quota.data || null;
  const qs = await safe('/api/v1/organizations/' + k + '/quality-summary');
  out.qualitySummary = qs.data || null;

  const sess = await safe('/api/v1/organizations/' + k + '/sessions');
  const sessions = (sess.data && sess.data.sessions) || [];
  out.sessionsApi = { status: sess.status, count: sessions.length, totalDurationMs: sess.data ? sess.data.totalDurationMs : null };

  out.sessions = [];
  out.videos = [];
  for (const s of sessions) {
    const detail = await safe('/api/v1/organizations/' + k + '/sessions/' + s.sessionId);
    const d = detail.data || {};
    const files = d.files || [];
    const cat = s.taskId && taskMap[s.taskId] ? taskMap[s.taskId].categories : null;
    const rej = rejectReason(s.flag, d.flag);

    const sRow = {
      cuenta: progress.email,
      organizacion: org.name,
      sessionId: s.sessionId,
      taskId: s.taskId || null,
      tarea: s.taskName || (taskMap[s.taskId] ? taskMap[s.taskId].name : null),
      categoria: cat,
      minutos: msMin(s.totalDurationMs),
      archivos: s.fileCount != null ? s.fileCount : files.length,
      grabado: s.recordedAt || null,
      subido: s.uploadedAt || null,
      ultimaModif: s.lastModified || null,
      bonus: !!s.bonusRate,
      deviceType: s.deviceType || null,
      phoneModel: s.phoneModel || null,
      pais: s.countryFromIp || null,
      estado: rej.flagged ? 'MARCADO / RECHAZADO' : 'APROBADO',
      flagVeredicto: rej.verdict,
      flagVideosMarcados: rej.count,
      motivoRechazo: rej.text,
      sinProcesar: (d.unprocessedFiles || []).length,
      detalleStatus: detail.status,
    };
    out.sessions.push(sRow);

    if (!files.length) {
      out.videos.push({ ...sRow, uploadId: null, logId: null, archivo: null, rutaBlob: null, urlFirmada: null, urlValidaHasta: null, uploadStatus: null, minutosVideo: null, sizeMB: null, contentType: null, calidadGeneral: null, claridad: null, variedad: null, calidadTarea: null, createdAt: null });
      continue;
    }
    for (const f of files) {
      const up = await safe('/api/v1/uploads/' + f.uploadId);
      const u = up.data || {};
      const scores = {};
      for (const sc of ((f.quality && f.quality.scores) || [])) scores[sc.category] = sc.label || sc.value;
      out.videos.push({
        cuenta: progress.email,
        organizacion: org.name,
        sessionId: s.sessionId,
        uploadId: f.uploadId,
        logId: u.logId || null,
        archivo: f.filename,
        rutaBlob: blobPath(f.url),
        urlFirmada: f.url,
        urlValidaHasta: f.expiresAt || null,
        uploadStatus: u.status || null,
        minutosVideo: u.durationMs != null ? msMin(u.durationMs) : null,
        minutosSesion: sRow.minutos,
        sizeMB: f.size != null ? Math.round((f.size / 1048576) * 100) / 100 : null,
        contentType: f.contentType || null,
        tarea: s.taskName || (taskMap[s.taskId] ? taskMap[s.taskId].name : null),
        categoria: cat,
        taskId: s.taskId || null,
        bonus: !!(s.bonusRate || u.taskWasBonusRate),
        grabado: f.recordedAt || s.recordedAt || null,
        createdAt: u.createdAt || null,
        subido: s.uploadedAt || null,
        calidadGeneral: f.quality && f.quality.overall ? f.quality.overall.label : null,
        claridad: scores.clarity || null,
        variedad: scores.variety || null,
        calidadTarea: scores.task || null,
        estado: rej.flagged ? 'MARCADO / RECHAZADO' : 'APROBADO',
        flagVeredicto: rej.verdict,
        flagVideosMarcados: rej.count,
        motivoRechazo: rej.text,
      });
    }
    progress.done++;
    if (progress.done % 10 === 0) console.log('   ... ' + progress.done + ' sesiones procesadas');
  }

  const sum = (arr, f) => arr.reduce((a, x) => a + (f(x) || 0), 0);
  out.summary = {
    videos: out.videos.length,
    sesiones: out.sessions.length,
    minutos: Math.round(sum(out.sessions, s => s.minutos) * 100) / 100,
    horas: msToH(sum(out.sessions, s => (s.minutos || 0) * 60000)),
    aprobados: out.videos.filter(v => v.estado === 'APROBADO').length,
    marcados: out.videos.filter(v => v.estado !== 'APROBADO').length,
    tareasDistintas: new Set(out.sessions.map(s => s.tarea || '(sin tarea)')).size,
    sizeMB: Math.round(sum(out.videos, v => v.sizeMB) * 100) / 100,
    primera: out.sessions.reduce((a, s) => (s.grabado && (!a || s.grabado < a) ? s.grabado : a), null),
    ultima: out.sessions.reduce((a, s) => (s.grabado && (!a || s.grabado > a) ? s.grabado : a), null),
    recordingAuthorization: out.quota ? out.quota.recordingAuthorization : null,
    qualityOverall: out.qualitySummary ? out.qualitySummary.overall : null,
    motivosRechazo: Array.from(new Set(out.sessions.filter(s => s.motivoRechazo).map(s => s.motivoRechazo))),
  };
  return out;
}

// ------------------------------------------------------------------ excel
let ExcelJS = null;
try { ExcelJS = require('exceljs'); } catch (e) { ExcelJS = null; }

const HEADER_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF6366F1' } };
const HEADER_FONT = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
const TITLE_FONT = { bold: true, size: 12, color: { argb: 'FF172033' } };
const RED_FONT = { bold: true, color: { argb: 'FFBE123C' } };
const GREEN_FONT = { bold: true, color: { argb: 'FF15803D' } };

const C = (h, k, w, num) => ({ h, k, w: w || 18, num });

function addSheet(wb, name, columns, rows, note) {
  const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = columns.map(c => ({ header: c.h, key: c.k, width: c.w }));
  const head = ws.getRow(1);
  head.eachCell(cell => { cell.fill = HEADER_FILL; cell.font = HEADER_FONT; cell.alignment = { vertical: 'middle', wrapText: true }; });
  head.height = 26;
  for (const r of rows) ws.addRow(r);
  if (rows.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  if (note) {
    const last = ws.addRow([]);
    const cell = ws.getCell('A' + last.number);
    cell.value = note;
    cell.font = { italic: true, size: 9, color: { argb: 'FF6B7A99' } };
  }
  return ws;
}

function paintEstado(ws, rows) {
  const colIdx = ws.getColumn('estado').number;
  rows.forEach((r, i) => {
    const cell = ws.getCell(i + 2, colIdx);
    if (r.estado && r.estado !== 'APROBADO') cell.font = RED_FONT;
    else if (r.estado) cell.font = GREEN_FONT;
  });
}

function buildCover(wb, report, rowsVideos, rowsSessions) {
  const ws = wb.addWorksheet('Portada');
  ws.columns = [{ width: 34 }, { width: 110 }];
  const mins = rowsSessions.reduce((a, r) => a + (r.minutos || 0), 0);
  const rows = [
    ['Informe', 'Rendimiento de agentes — videos subidos a Minute'],
    ['Generado', new Date().toLocaleString('es-VE')],
    ['Cuentas solicitadas', ACCOUNTS.length],
    ['Cuentas con acceso', report.accounts.filter(a => a.ok).length],
    ['Cuentas sin acceso', report.accounts.filter(a => !a.ok).map(a => a.emailSolicitado).join(', ') || '—'],
    ['Videos (.mp4)', rowsVideos.filter(r => r.uploadId).length],
    ['Sesiones de grabacion', rowsSessions.length],
    ['Minutos totales', mins.toFixed(2)],
    ['Horas totales', (mins / 60).toFixed(2)],
    ['Videos aprobados', rowsVideos.filter(r => r.estado === 'APROBADO' && r.uploadId).length],
    ['Videos marcados / rechazados', rowsVideos.filter(r => r.estado !== 'APROBADO' && r.uploadId).length],
    ['Fuentes', 'Firebase Authentication (signInWithPassword) + API Minute: /orgs/{org}/tasks, /organizations/{org}/sessions, /sessions/{id}, /uploads/{id}, /orgs/{org}/quota, /quality-summary'],
    ['Motivo de rechazo', 'Viene del campo flag de la sesion (veredicto + razones del catalogo de video-flag-reasons). El reporte de organizacion (/uploads/report, /users) exige rol admin (403 con member), por eso el informe arma el detalle con los endpoints de sesion y upload, que si responden 200.'],
    ['URLs de video', 'La URL firmada de Azure Blob caduca (~1 h). "rutaBlob" es la ruta permanente; "urlFirmada" abre el video justo tras generar el informe.'],
    ['Tareas sin categoria', (() => {
      const sin = Array.from(new Set(rowsVideos.filter(r => r.categoria === SIN_CAT).map(r => r.tarea || '(sin tarea)')));
      return sin.length
        ? sin.join(', ') + ' — la tarea sigue existiendo en la plataforma pero ya no aparece en el catalogo que la API expone al agente (GET /orgs/{org}/tasks la omite al alcanzar el limite de horas) y los endpoints con la categoria (/tasks/{id}, /tasks/categories) exigen rol admin: devuelven 403 con rol member. El nombre, minutos, calidad y archivo de esos videos SI estan completos.'
        : '—';
    })()],
  ];
  for (const r of rows) ws.addRow(r);
  ws.getRow(1).eachCell(c => { c.font = TITLE_FONT; });
  for (let i = 2; i <= rows.length; i++) ws.getCell('A' + i).font = { bold: true, size: 10 };
  return ws;
}

function buildSheets(wb, report, data) {
  const cover = buildCover(wb, report, data.rowsVideos, data.rowsSessions);

  addSheet(wb, 'Resumen', [
    C('Cuenta', 'cuenta', 30), C('Organizacion', 'organizacion', 28), C('Rol', 'rol', 10),
    C('Videos', 'videos', 9, '0'), C('Sesiones', 'sesiones', 10, '0'),
    C('Minutos', 'minutos', 11, '0.00'), C('Horas', 'horas', 10, '0.00'),
    C('Aprobados', 'aprobados', 11, '0'), C('Marcados', 'marcados', 10, '0'),
    C('Tareas distintas', 'tareasDistintas', 15, '0'), C('MB grabados', 'sizeMB', 13, '0.00'),
    C('Primera grabacion', 'primera', 24), C('Ultima grabacion', 'ultima', 24),
    C('Autorizacion', 'recordingAuthorization', 14), C('Calidad general', 'qualityOverall', 14),
    C('Motivos de rechazo', 'motivosRechazo', 60),
  ], data.rowsSummary);

  const wsV = addSheet(wb, 'Videos', [
    C('Cuenta', 'cuenta', 30), C('Organizacion', 'organizacion', 26),
    C('Estado revision', 'estado', 20), C('Motivo rechazo', 'motivoRechazo', 60),
    C('Flag veredicto', 'flagVeredicto', 14), C('Videos marcados', 'flagVideosMarcados', 14, '0'),
    C('Archivo', 'archivo', 46), C('Upload ID', 'uploadId', 38), C('Session ID', 'sessionId', 38),
    C('Log ID', 'logId', 34), C('Estado upload', 'uploadStatus', 14),
    C('Tarea', 'tarea', 34), C('Categoria', 'categoria', 34), C('Task ID', 'taskId', 38),
    C('Min video', 'minutosVideo', 11, '0.00'), C('Min sesion', 'minutosSesion', 11, '0.00'),
    C('Tamano (MB)', 'sizeMB', 12, '0.00'), C('Content type', 'contentType', 12),
    C('Bonus', 'bonus', 8),
    C('Calidad general', 'calidadGeneral', 14), C('Claridad', 'claridad', 12),
    C('Variedad', 'variedad', 12), C('Calidad tarea', 'calidadTarea', 13),
    C('Grabado', 'grabado', 24), C('Creado', 'createdAt', 24), C('Subido', 'subido', 24),
    C('Ruta blob (permanente)', 'rutaBlob', 90), C('URL firmada', 'urlFirmada', 90),
    C('URL valida hasta', 'urlValidaHasta', 24),
  ], data.rowsVideos);
  paintEstado(wsV, data.rowsVideos);

  const wsS = addSheet(wb, 'Sesiones', [
    C('Cuenta', 'cuenta', 30), C('Organizacion', 'organizacion', 26),
    C('Estado', 'estado', 20), C('Motivo rechazo', 'motivoRechazo', 60),
    C('Session ID', 'sessionId', 38), C('Task ID', 'taskId', 38),
    C('Tarea', 'tarea', 34), C('Categoria', 'categoria', 34),
    C('Minutos', 'minutos', 11, '0.00'), C('Archivos', 'archivos', 10, '0'),
    C('Sin procesar', 'sinProcesar', 12, '0'), C('Bonus', 'bonus', 8),
    C('Grabado', 'grabado', 24), C('Subido', 'subido', 24),
    C('Ultima modificacion', 'ultimaModif', 24),
    C('Device type', 'deviceType', 14), C('Modelo telefono', 'phoneModel', 16), C('Pais (IP)', 'pais', 12),
  ], data.rowsSessions);
  paintEstado(wsS, data.rowsSessions);

  addSheet(wb, 'Rechazados', [
    C('Cuenta', 'cuenta', 30), C('Organizacion', 'organizacion', 26),
    C('Session ID', 'sessionId', 38), C('Upload ID', 'uploadId', 38),
    C('Archivo', 'archivo', 46), C('Tarea', 'tarea', 34), C('Categoria', 'categoria', 34),
    C('Min video', 'minutosVideo', 11, '0.00'), C('Grabado', 'grabado', 24),
    C('Motivo de rechazo', 'motivoRechazo', 90), C('Veredicto', 'flagVeredicto', 16),
    C('Videos marcados', 'flagVideosMarcados', 15, '0'),
  ], data.rowsRejected,
  data.rowsRejected.length ? null : 'Sin videos rechazados: ninguna de las sesiones de estas cuentas tiene flag de revision, por lo que el backend no informa motivo de rechazo.');

  addSheet(wb, 'Por tarea', [
    C('Cuenta', 'cuenta', 30), C('Organizacion', 'organizacion', 26),
    C('Tarea', 'tarea', 36), C('Categoria', 'categoria', 34),
    C('Videos', 'videos', 9, '0'), C('Sesiones', 'sesiones', 10, '0'),
    C('Minutos', 'minutos', 11, '0.00'), C('Aprobados', 'aprobados', 11, '0'),
    C('Marcados', 'marcados', 10, '0'), C('Primera', 'primera', 24), C('Ultima', 'ultima', 24),
  ], data.rowsTask);

  addSheet(wb, 'Accesos', [
    C('Cuenta solicitada', 'emailSolicitado', 36), C('Correo que funciono', 'emailUsado', 36),
    C('Resultado', 'resultado', 14), C('UID Firebase', 'uid', 30),
    C('Organizaciones', 'organizaciones', 60), C('Detalle', 'detalle', 80),
  ], data.rowsAccess,
  'Modelo de telefono y pais por IP solo existen en el reporte de organizacion (/uploads/report), que exige rol admin (403 con member).');
  return cover;
}

// ------------------------------------------------------------------ rows
const SIN_CAT = '(categoria no expuesta por la API: requiere rol admin)';

function buildRows(report) {
  const rowsVideos = [], rowsSessions = [], rowsTask = [], rowsSummary = [], rowsAccess = [];
  for (const acc of report.accounts) {
    rowsAccess.push({
      emailSolicitado: acc.emailSolicitado,
      emailUsado: acc.ok ? acc.email : '—',
      resultado: acc.ok ? 'OK' : 'SIN ACCESO',
      uid: acc.uid || '—',
      organizaciones: acc.ok ? (acc.orgs || []).map(o => o.name).join(' | ') : '—',
      detalle: acc.ok
        ? 'rol member: /uploads/report y /users devuelven 403; se usaron /sessions, /sessions/{id} y /uploads/{id} (200).'
        : (acc.error || 'login rechazado por el backend'),
    });
    for (const o of (acc.orgs || [])) {
      rowsVideos.push(...o.videos);
      rowsSessions.push(...o.sessions);
      const s = o.summary;
      rowsSummary.push({
        cuenta: acc.email, organizacion: o.name, rol: o.role,
        videos: s.videos, sesiones: s.sesiones, minutos: s.minutos, horas: s.horas,
        aprobados: s.aprobados, marcados: s.marcados, tareasDistintas: s.tareasDistintas,
        sizeMB: s.sizeMB, primera: s.primera, ultima: s.ultima,
        recordingAuthorization: s.recordingAuthorization, qualityOverall: s.qualityOverall,
        motivosRechazo: s.motivosRechazo.length ? s.motivosRechazo.join(' | ') : 'sin rechazos',
      });
      const byTask = {};
      for (const se of o.sessions) {
        const key = se.tarea || '(sin tarea)';
        byTask[key] = byTask[key] || { cuenta: acc.email, organizacion: o.name, tarea: key, categoria: se.categoria, videos: 0, sesiones: 0, minutos: 0, aprobados: 0, marcados: 0, primera: null, ultima: null };
        byTask[key].sesiones++;
        byTask[key].minutos = Math.round((byTask[key].minutos + (se.minutos || 0)) * 100) / 100;
        if (se.estado === 'APROBADO') byTask[key].aprobados++; else byTask[key].marcados++;
        if (se.grabado && (!byTask[key].primera || se.grabado < byTask[key].primera)) byTask[key].primera = se.grabado;
        if (se.grabado && (!byTask[key].ultima || se.grabado > byTask[key].ultima)) byTask[key].ultima = se.grabado;
      }
      for (const v of o.videos) if (v.uploadId) {
        const key = v.tarea || '(sin tarea)';
        byTask[key] = byTask[key] || { cuenta: acc.email, organizacion: o.name, tarea: key, categoria: v.categoria, videos: 0, sesiones: 0, minutos: 0, aprobados: 0, marcados: 0, primera: null, ultima: null };
        byTask[key].videos++;
      }
      rowsTask.push(...Object.values(byTask));
    }
  }
  const rowsRejected = rowsVideos.filter(v => v.estado !== 'APROBADO');
  for (const r of rowsVideos) if (!r.categoria) r.categoria = SIN_CAT;
  for (const r of rowsSessions) if (!r.categoria) r.categoria = SIN_CAT;
  return { rowsVideos, rowsSessions, rowsRejected, rowsTask, rowsSummary, rowsAccess };
}

// ------------------------------------------------------------------ main
async function main() {
  const started = Date.now();
  const FROM = argVal('from-json', null);
  let report;
  if (FROM) {
    const prev = JSON.parse(fs.readFileSync(FROM, 'utf8'));
    report = { generatedAt: prev.generatedAt, accounts: prev.accounts };
    console.log('reconstruyendo desde ' + FROM + ' (sin reconsultar la API)');
  } else {
    report = { generatedAt: new Date().toISOString(), passwordUsed: '***', accounts: [] };
  }

  if (!FROM) for (const email of ACCOUNTS) {
    console.log('• ' + email);
    const progress = { email: null, done: 0 };
    const l = await login(email, PASS);
    if (!l.email) {
      console.log('   SIN ACCESO: ' + l.error);
      report.accounts.push({ emailSolicitado: email, ok: false, error: l.error });
      continue;
    }
    token = l.idToken;
    progress.email = l.email;
    const me = await safe('/api/v1/users/me');
    const acc = { emailSolicitado: email, email: l.email, uid: l.uid, ok: true, me: me.data || null, orgs: [] };
    const orgs = (me.data && me.data.organizations) || [];
    console.log('   login OK (uid ' + l.uid + ') -> ' + orgs.map(o => o.name).join(' | '));
    for (const org of orgs) {
      const o = await collectOrg(org, progress);
      acc.orgs.push(o);
      console.log('   ' + o.name + ': ' + o.summary.videos + ' videos / ' + o.summary.sesiones +
        ' sesiones / ' + o.summary.minutos + ' min / aprobados ' + o.summary.aprobados +
        ' / marcados ' + o.summary.marcados);
    }
    report.accounts.push(acc);
  }

  const data = buildRows(report);
  fs.writeFileSync(JSON_PATH, JSON.stringify({ generatedAt: report.generatedAt, accounts: report.accounts, rows: data }, null, 1), 'utf8');

  if (!ExcelJS) throw new Error('exceljs no esta disponible: npm install exceljs --no-save');
  const wb = new ExcelJS.Workbook();
  wb.creator = 'FirebaseAI / ByP Solutions';
  wb.created = new Date();
  buildSheets(wb, report, data);
  await wb.xlsx.writeFile(XLSX_PATH);

  const totalMin = data.rowsSessions.reduce((a, r) => a + (r.minutos || 0), 0);
  console.log('\n==================== INFORME ====================');
  console.log('cuentas con acceso: ' + report.accounts.filter(a => a.ok).length + '/' + ACCOUNTS.length);
  console.log('videos: ' + data.rowsVideos.filter(r => r.uploadId).length + ' | sesiones: ' + data.rowsSessions.length);
  console.log('minutos: ' + totalMin.toFixed(2) + '  (' + (totalMin / 60).toFixed(2) + ' h)');
  console.log('aprobados: ' + data.rowsVideos.filter(r => r.uploadId && r.estado === 'APROBADO').length +
    ' | marcados/rechazados: ' + data.rowsRejected.filter(r => r.uploadId).length);
  console.log('excel: ' + XLSX_PATH);
  console.log('json:  ' + JSON_PATH);
  console.log('tiempo: ' + ((Date.now() - started) / 1000).toFixed(1) + ' s');
}

main().catch(e => { console.error('ERROR FATAL: ' + e.message); process.exitCode = 1; });





