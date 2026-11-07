'use strict';

/**
 * Colector: recorre la API de Minute de una cuenta y devuelve la metadata de
 * QA lista para persistir.
 *
 * Por cuenta:
 *   GET /api/v1/users/me                          -> orgs, resourceKey, rol
 *   GET /api/v1/orgs/{org}/tasks                  -> catalogo de tareas (nombre, categoria, prioridad)
 *   GET /api/v1/orgs/{org}/quota                  -> autorizacion de grabacion
 *   GET /api/v1/organizations/{org}/sessions      -> sesiones (con `flag` de revision)
 *   GET /api/v1/organizations/{org}/sessions/{id} -> archivos, calidad y motivos del flag
 *   GET /api/v1/uploads/{uploadId}                -> estado y metadata exacta del upload
 *   (solo admins)
 *   GET /api/v1/organizations/{org}/users         -> usuarios de la org
 *   GET /api/v1/organizations/{org}/uploads/report-> reporte con veredicto de revision
 *
 * Lo que la API NO expone: el timestamp de revision de un video limpio. Por eso
 * `approved` significa "sin flag de revision" y no "revisado y aprobado".
 */

const { dayKey } = require('./minute-client.cjs');

const msToMin = (ms) => (ms == null ? null : Math.round((ms / 60000) * 100) / 100);
const round2 = (n) => (n == null ? null : Math.round(n * 100) / 100);
const stripQuery = (u) => (typeof u === 'string' ? u.split('?')[0] : null);

/** Motivos del flag, tal como los devuelve la API. */
function normalizeReasons(flag) {
  if (!flag) return [];
  const out = [];
  const push = (r) => {
    if (!r) return;
    if (typeof r === 'string') { out.push({ key: r, title: r, description: '' }); return; }
    out.push({
      key: r.key || null,
      title: r.title || r.key || null,
      description: r.description || '',
    });
  };
  if (Array.isArray(flag.reasons)) flag.reasons.forEach(push);
  if (flag.key) push(flag);
  return out;
}

/**
 * Estado de revision de una sesion.
 * `flag` llega en dos formas:
 *   - vista dueno (member): { flaggedVideoCount, reasons[] }
 *   - vista admin:          { verdict, flaggedVideoCount }
 */
function reviewState(flag) {
  const reasons = normalizeReasons(flag);
  const count = flag && typeof flag.flaggedVideoCount === 'number' ? flag.flaggedVideoCount : null;
  const verdict = flag && flag.verdict ? flag.verdict : null;
  const flagged = !!(count && count > 0) || reasons.length > 0 || !!verdict;
  const text = [
    verdict ? 'veredicto: ' + verdict : null,
    count ? 'videos marcados: ' + count : null,
    ...reasons.map((r) => (r.title || r.key || 'motivo') + (r.description ? ' — ' + r.description : '')),
  ].filter(Boolean).join(' | ') || null;
  return {
    flagged,
    approval: flagged ? 'rejected' : 'approved',
    reviewVerdict: verdict,
    flaggedVideoCount: count,
    reasons,
    rejectionReason: text,
  };
}

/** Calidad de un chunk: { overall: {value,label}, scores: [{value,label,category}] } */
function normalizeQuality(q) {
  if (!q) return { value: null, label: null, clarity: null, variety: null, task: null, json: null };
  const scores = {};
  for (const s of (Array.isArray(q.scores) ? q.scores : [])) {
    if (s && s.category) scores[s.category] = { value: s.value || null, label: s.label || null };
  }
  return {
    value: (q.overall && (q.overall.value || q.overall.label)) || null,
    label: (q.overall && (q.overall.label || q.overall.value)) || null,
    clarity: scores.clarity ? (scores.clarity.label || scores.clarity.value) : null,
    variety: scores.variety ? (scores.variety.label || scores.variety.value) : null,
    task: scores.task ? (scores.task.label || scores.task.value) : null,
    clarity_value: scores.clarity ? scores.clarity.value : null,
    variety_value: scores.variety ? scores.variety.value : null,
    task_value: scores.task ? scores.task.value : null,
    json: q,
  };
}

const isAdminRole = (role) => /admin|owner|super/i.test(String(role || ''));

/**
 * Recolecta toda la metadata de una cuenta.
 *
 * @param {import('./minute-client.cjs').MinuteClient} client
 * @param {object} opts
 * @param {string} [opts.mode] 'full' | 'quick'  (quick no pide el detalle de cada upload)
 * @param {number} [opts.maxSessions] limite de sesiones por cuenta
 * @param {string} [opts.startDate] YYYY-MM-DD
 * @param {string} [opts.endDate] YYYY-MM-DD
 * @param {boolean} [opts.includeAdmin] intentar endpoints de admin
 */
async function collectAccount(client, opts = {}) {
  const mode = opts.mode || 'full';
  const log = opts.log || (() => {});
  const warnings = [];

  const me = await client.get('/api/v1/users/me');
  if (!me.ok) {
    return { ok: false, error: 'users/me ' + me.error, warnings, sessions: [], videos: [] };
  }
  const profile = me.data || {};
  const orgs = Array.isArray(profile.organizations) ? profile.organizations : [];

  const result = {
    ok: true,
    email: client.loggedEmail || profile.email || client.email,
    requestedEmail: client.email,
    label: opts.label || null,
    uid: client.uid || null,
    resourceKey: profile.resourceKey || null,
    disabled: !!profile.disabled,
    orgs: [],
    sessions: [],
    videos: [],
    warnings,
  };

  for (const org of orgs) {
    const orgKey = org.resourceKey;
    const orgInfo = {
      name: org.name,
      resourceKey: orgKey,
      role: org.role || null,
      orgType: org.orgType || null,
      collectionTypes: org.collectionTypes || null,
      cameraSources: org.cameraSources || null,
      quota: null,
      tasks: [],
      users: [],
      report: [],
      reportTotalDurationMs: null,
      reportSessionCount: null,
    };

    // --- catalogo de tareas -------------------------------------------------
    const tasksRes = await client.get('/api/v1/orgs/' + orgKey + '/tasks');
    const taskMap = new Map();
    if (tasksRes.ok) {
      for (const t of (tasksRes.data.tasks || [])) {
        const cat = (t.categories || []).map((c) => (c && (c.label || c.slug)) || String(c)).join(' | ') || null;
        const entry = {
          id: t.id,
          name: t.name || null,
          category: cat,
          priority: t.priority == null ? null : t.priority,
          limitMs: t.limitMs == null ? null : t.limitMs,
          isUserRestricted: !!t.isUserRestricted,
          isBonusRate: !!t.isBonusRate,
          percentage: t.percentage == null ? null : t.percentage,
        };
        taskMap.set(t.id, entry);
        orgInfo.tasks.push(entry);
      }
    } else {
      warnings.push('tasks ' + org.name + ': ' + tasksRes.error);
    }

    // --- cuota / autorizacion de grabacion ---------------------------------
    const quotaRes = await client.get('/api/v1/orgs/' + orgKey + '/quota');
    if (quotaRes.ok) orgInfo.quota = quotaRes.data;

    // --- sesiones -----------------------------------------------------------
    const sessRes = await client.get('/api/v1/organizations/' + orgKey + '/sessions', {
      start_date: opts.startDate,
      end_date: opts.endDate,
    });
    if (!sessRes.ok) {
      warnings.push('sessions ' + org.name + ': ' + sessRes.error);
      if (/account is disabled|user_disabled/i.test(sessRes.error || '')) {
        result.accountDisabled = true;
      }
      result.orgs.push(orgInfo);
      continue;
    }
    let sessions = sessRes.data.sessions || [];
    if (opts.maxSessions && sessions.length > opts.maxSessions) {
      sessions = sessions.slice(0, opts.maxSessions);
    }

    for (const s of sessions) {
      const detail = await client.get('/api/v1/organizations/' + orgKey + '/sessions/' + s.sessionId);
      if (!detail.ok) {
        warnings.push('session ' + s.sessionId + ': ' + detail.error);
        continue;
      }
      const d = detail.data || {};
      const files = d.files || [];
      const listFlag = s.flag || null;
      const detailFlag = d.flag || null;
      // La sesion lleva el veredicto (admin) y/o los motivos (dueno).
      const state = reviewState(detailFlag || listFlag);
      const verdict = (listFlag && listFlag.verdict) || (detailFlag && detailFlag.verdict) || null;
      if (verdict) state.reviewVerdict = verdict;

      const task = taskMap.get(s.taskId) || {};
      const quality = normalizeQuality(files[0] && files[0].quality);
      const durationMs = s.totalDurationMs != null ? s.totalDurationMs : null;
      const sessionDate = dayKey(s.recordedAt || s.uploadedAt || s.createdAt);

      const sessionRow = {
        dedupe_key: 'session:' + s.sessionId,
        session_id: s.sessionId,
        task_id: s.taskId || null,
        task_name: s.taskName || task.name || null,
        task_category: task.category || null,
        task_priority: task.priority == null ? null : task.priority,
        file_count: s.fileCount == null ? files.length : s.fileCount,
        duration_ms: durationMs,
        duration_minutes: msToMin(durationMs),
        bonus_rate: !!s.bonusRate,
        flagged: state.flagged,
        approval: state.approval,
        review_verdict: state.reviewVerdict,
        flagged_video_count: state.flaggedVideoCount,
        flag_reasons: state.reasons.length ? state.reasons : null,
        quality_value: quality.value,
        quality_label: quality.label,
        quality_json: quality.json,
        recorded_at: s.recordedAt || null,
        uploaded_at: s.uploadedAt || null,
        created_at: s.createdAt || null,
        last_modified: s.lastModified || null,
        session_date: sessionDate,
        organization_name: org.name,
        organization_key: orgKey,
        organization_role: org.role || null,
        user_email: result.email,
        user_uid: result.uid,
        user_resource_key: result.resourceKey,
        user_label: result.label,
      };
      result.sessions.push(sessionRow);

      for (const f of files) {
        let up = { ok: false, data: {} };
        if (mode === 'full') {
          up = await client.get('/api/v1/uploads/' + f.uploadId);
        }
        const u = (up.ok && up.data) || {};
        const dur = u.durationMs != null ? u.durationMs : durationMs;
        const q = normalizeQuality(f.quality);
        const videoRow = {
          dedupe_key: 'video:' + f.uploadId,
          session_id: s.sessionId,
          upload_id: f.uploadId,
          log_id: u.logId || null,
          file_name: f.filename || null,
          content_type: f.contentType || u.contentType || null,
          size_bytes: f.size == null ? null : f.size,
          size_mb: f.size == null ? null : round2(f.size / 1048576),
          blob_path: stripQuery(f.url),
          preview_url: f.url || null,
          preview_expires_at: f.expiresAt || null,
          task_id: s.taskId || u.taskId || null,
          task_name: s.taskName || u.taskName || task.name || null,
          task_category: task.category || null,
          task_priority: task.priority == null ? null : task.priority,
          duration_ms: dur,
          duration_minutes: msToMin(dur),
          session_minutes: msToMin(durationMs),
          bonus_rate: !!(s.bonusRate || u.taskWasBonusRate),
          upload_status: u.status || null,
          flagged: state.flagged,
          approval: state.approval,
          review_verdict: state.reviewVerdict,
          flagged_video_count: state.flaggedVideoCount,
          flag_key: state.reasons.length ? state.reasons[0].key : null,
          flag_title: state.reasons.length ? state.reasons[0].title : null,
          flag_description: state.reasons.length ? state.reasons[0].description : null,
          flag_reasons: state.reasons.length ? state.reasons : null,
          rejection_reason: state.rejectionReason,
          quality_overall: q.label,
          quality_value: q.value,
          quality_clarity: q.clarity,
          quality_variety: q.variety,
          quality_task: q.task,
          quality_json: q.json,
          recorded_at: f.recordedAt || s.recordedAt || null,
          uploaded_at: s.uploadedAt || null,
          created_at: u.createdAt || s.createdAt || null,
          video_date: sessionDate,
          session_meta: {
            bonusRate: !!s.bonusRate,
            fileCount: s.fileCount == null ? files.length : s.fileCount,
            unprocessedFiles: (d.unprocessedFiles || []).length,
            lastModified: s.lastModified || null,
          },
          upload_meta: u.meta && Object.keys(u.meta).length ? u.meta : null,
          organization_name: org.name,
          organization_key: orgKey,
          organization_role: org.role || null,
          user_email: result.email,
          user_uid: result.uid,
          user_resource_key: result.resourceKey,
          user_label: result.label,
        };
        result.videos.push(videoRow);
      }
    }

    // --- endpoints de admin (rol org admin) ---------------------------------
    if (opts.includeAdmin !== false && isAdminRole(org.role)) {
      const usersRes = await client.get('/api/v1/organizations/' + orgKey + '/users', {
        limit: 500, include_upload_stats: 'true', include_quality: 'true', include_feedback: 'true',
      });
      if (usersRes.ok) {
        orgInfo.users = usersRes.data.users || [];
        // el reporte de uploads trae el veredicto de revision y los metadatos de QA
        let offset = 0;
        const limit = 200;
        for (let page = 0; page < 20; page++) {
          const rep = await client.get('/api/v1/organizations/' + orgKey + '/uploads/report', {
            limit, offset, include_quality: 'true', include_flags: 'true',
          });
          if (!rep.ok) { warnings.push('uploads/report ' + org.name + ': ' + rep.error); break; }
          const rows = rep.data.rows || [];
          orgInfo.report.push(...rows);
          if (rep.data.totalDurationMs != null) orgInfo.reportTotalDurationMs = rep.data.totalDurationMs;
          if (rep.data.sessionCount != null) orgInfo.reportSessionCount = rep.data.sessionCount;
          if (!rep.data.hasMore || !rows.length) break;
          offset = rep.data.nextOffset != null ? rep.data.nextOffset : offset + rows.length;
        }
      } else {
        warnings.push('users ' + org.name + ': ' + usersRes.error);
      }
    }

    result.orgs.push(orgInfo);
  }

  result.summary = {
    sessions: result.sessions.length,
    videos: result.videos.length,
    flaggedSessions: result.sessions.filter((s) => s.flagged).length,
    flaggedVideos: result.videos.filter((v) => v.flagged).length,
    minutes: round2(result.sessions.reduce((a, s) => a + (s.duration_minutes || 0), 0)),
    requests: client.requests,
  };
  return result;
}

module.exports = {
  collectAccount, reviewState, normalizeQuality, normalizeReasons, isAdminRole,
  msToMin, round2, stripQuery,
};
