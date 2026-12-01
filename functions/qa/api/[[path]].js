// ============================================================
// Portal QA de Minute — Pages Function (https://<dominio>/qa/api/*)
//
// Que resuelve
// -------------
// La interfaz (public/qa/) es estatica: no puede llevar la service_role de
// Supabase ni salir a la API de Minute con credenciales. Esta funcion es el
// backend:
//
//   GET  /qa/api/capabilities  -> que puede hacer esta instancia
//   GET  /qa/api/stats         -> KPIs
//   GET  /qa/api/videos        -> videos (filtros email/approval/flagged)
//   GET  /qa/api/sessions      -> sesiones
//   GET  /qa/api/accounts      -> cuentas guardadas (sin clave)
//   POST /qa/api/accounts      -> guarda la lista de cuentas
//   POST /qa/api/session       -> login + scrape de UNA cuenta
//
// Decisiones de seguridad
// -----------------------
//   - Cerrado por token: sin `x-qa-token` (o `?token=`) que coincida con
//     env.QA_TOKEN, TODAS las rutas devuelven 401. El token se pide en el
//     navegador la primera vez y se guarda en sessionStorage.
//   - Allowlist opcional de operadores (env.QA_ALLOWED_EMAILS, separado por
//     comas). Con ella, solo esos correos pueden usar el portal.
//   - La service_role vive en el secreto del Worker, nunca en el navegador.
//   - NO se expone un endpoint para correr 200 cuentas desde el navegador: una
//     invocacion de Worker tiene limite de tiempo. La carga masiva se hace
//     desde el PC (npm run qa:scrape -- --from=supabase) o desde el portal
//     local; aqui solo se guarda la lista.
//   - El ritmo de peticiones se mantiene igual que en el scraper local
//     (separacion minima + dispersion aleatoria, un login por cuenta).
// ============================================================

const IDENTITY_HOST = "https://identitytoolkit.googleapis.com";
const SECURE_TOKEN_HOST = "https://securetoken.googleapis.com";
const API_HOST = "https://minute-api-production.nicebush-c949d8c8.eastus2.azurecontainerapps.io";
const APP_VERSION = "1.29.0";
const TZ = "America/Caracas";

// ------------------------------------------------------------------ helpers
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...(_reqShowCount ? { "X-Requests-Total": String(getRequestCount()) } : {}), ...headers },
  });
let _reqShowCount = false;
const dayKey = (d) =>
  d ? new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(d)) : null;

// ------------------------------------------------------------------- config
function config(env) {
  return {
    supabaseUrl: (env.SUPABASE_URL || env.VITE_SUPABASE_URL || "").replace(/\/$/, ""),
    serviceKey: env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY || "",
    firebaseKey: env.MINUTE_API_KEY || env.VITE_MINUTE_FIREBASE_API_KEY || "AIzaSyD1wdhw0mNPRIWA7ZALPnbZu4Lg7Lax5uE",
    token: env.QA_TOKEN || "",
    allowed: (env.QA_ALLOWED_EMAILS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean),
    minIntervalMs: Number(env.MINUTE_QA_MIN_INTERVAL_MS || 220),
    jitterMs: Number(env.MINUTE_QA_JITTER_MS || 260),
    maxSessions: Math.max(1, Number(env.MINUTE_QA_MAX_SESSIONS || 20) || 20),
    maxSubrequests: Math.min(40, Math.max(1, Number(env.QA_MAX_SUBREQUESTS) || 40)),
    cacheTtlMs: Number(env.QA_TOKEN_CACHE_TTL_MS || 300000),
    showRequestCount: env.QA_SHOW_REQUEST_COUNT === "true",
  };
}

// ------------------------------------------------------------------ token cache
// Cache en memoria con TTL corto (Worker es stateless por invocacion).
const tokenCache = new Map();
function cacheGet(token) {
  const entry = tokenCache.get(token);
  if (!entry) return null;
  if (Date.now() > entry.expiry) { tokenCache.delete(token); return null; }
  return entry.value;
}
function cacheSet(token, value, ttlMs) {
  tokenCache.set(token, { value, expiry: Date.now() + ttlMs });
}
function cacheDel(token) {
  tokenCache.delete(token);
}

// Contador de peticiones internas a Minute API (para cabecera X-Requests-Total).
let requestCount = 0;
function resetRequestCount() { requestCount = 0; }
function incRequestCount() { requestCount++; }
function getRequestCount() { return requestCount; }

async function workerFetch(cfg, url, options, reserve = cfg.subrequestReserve || 0) {
  if (cfg.subrequestsUsed >= cfg.maxSubrequests - reserve) {
    const error = new Error("se alcanzo el limite seguro de subrequests de Cloudflare para esta consulta");
    error.code = "SUBREQUEST_BUDGET_EXCEEDED";
    throw error;
  }
  cfg.subrequestsUsed++;
  return fetch(url, options);
}

/** Un solo limitador global de ritmo (igual que el scraper local). */
function makePacer(cfg) {
  let nextAt = 0;
  return async function pace() {
    const now = Date.now();
    const target = Math.max(now, nextAt);
    nextAt = target + cfg.minIntervalMs + Math.random() * cfg.jitterMs;
    if (target > now) await sleep(target - now);
  };
}

// --------------------------------------------------------------- supabase
async function sb(cfg, table, { method = "GET", query = "", body = null, onConflict = null, count = false, reserve = cfg.subrequestReserve || 0 } = {}) {
  const url = cfg.supabaseUrl + "/rest/v1/" + table + (query || "");
  const headers = {
    apikey: cfg.serviceKey,
    Authorization: "Bearer " + cfg.serviceKey,
    "Content-Type": "application/json",
  };
  if (count) headers.Prefer = "count=exact";
  if (onConflict) headers.Prefer = ((headers.Prefer ? headers.Prefer + ", " : "") + "resolution=merge-duplicates,return=minimal");
  const res = await workerFetch(cfg, url, { method, headers, body: body ? JSON.stringify(body) : undefined }, reserve);
  const text = await res.text();
  if (!res.ok) {
    throw new Error("Supabase " + table + " HTTP " + res.status + ": " + text.slice(0, 300));
  }
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { data, count: res.headers.get("content-range") || "" };
}

// --------------------------------------------------------------- token lookup
async function lookupToken(cfg, token) {
  if (!cfg.supabaseUrl || !cfg.serviceKey) return null;
  const cached = cacheGet(token);
  if (cached !== null) return cached;
  try {
    const r = await sb(cfg, "minute_qa_tokens", {
      query: "?token=eq." + encodeURIComponent(token) + "&select=id,token,name,is_admin,active,last_used_at,last_used_ip,use_count&limit=1",
    });
    const rows = r.data || [];
    const entry = rows.length ? rows[0] : null;
    if (entry && entry.active) cacheSet(token, entry, cfg.cacheTtlMs);
    else if (entry && !entry.active) cacheSet(token, null, cfg.cacheTtlMs);
    return entry;
  } catch {
    return null;
  }
}

function trackTokenUse(cfg, token, tokenEntry, ip) {
  if (!tokenEntry || tokenEntry.id === "env" || !cfg.supabaseUrl || !cfg.serviceKey) return;
  const updates = {
    last_used_at: new Date().toISOString(),
    last_used_ip: ip || null,
    use_count: Number(tokenEntry.use_count || 0) + 1,
  };
  sb(cfg, "minute_qa_tokens", {
    method: "PATCH",
    query: "?id=eq." + tokenEntry.id,
    body: updates,
  }).catch(() => {});
  cacheDel(token);
}

// ------------------------------------------------------------------ minute
async function firebaseLogin(cfg, email, password, pace) {
  const local = email.split("@")[0];
  const domains = [...new Set([email.split("@")[1], "empowerlinkbpo.com", "empowerlinkbpo.net", "empowerlinkbpo.co"].filter(Boolean))];
  const candidates = [email];
  for (const d of domains) {
    if (candidates.length > 2) break;
    if (!candidates.includes(local + "@" + d)) candidates.push(local + "@" + d);
  }
  const tried = [];
  for (let i = 0; i < candidates.length; i++) {
    if (i > 0) await sleep(1500 + Math.random() * 2500);
    await pace();
    let res;
    try {
      res = await workerFetch(cfg, IDENTITY_HOST + "/v1/accounts:signInWithPassword?key=" + cfg.firebaseKey, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: candidates[i], password, returnSecureToken: true }),
        signal: AbortSignal.timeout(30000),
      });
    } catch (e) {
      if (e && e.code === "SUBREQUEST_BUDGET_EXCEEDED") {
        return { ok: false, error: e.message, status: "subrequest_budget_exceeded", tried };
      }
      throw e;
    }
    const j = await res.json().catch(() => null);
    if (j && j.idToken) return { ok: true, email: candidates[i], idToken: j.idToken, uid: j.localId };
    const msg = (j && j.error && j.error.message) || ("HTTP " + res.status);
    tried.push(candidates[i] + ": " + msg);
    if (/TOO_MANY_ATTEMPTS|BLOCKING_FUNCTION|IP_BLOCK/i.test(msg)) {
      return { ok: false, error: msg, rateLimited: true, tried };
    }
  }
  return { ok: false, error: tried.join(" | "), tried };
}

async function minuteGet(cfg, token, pathname, query = {}) {
  incRequestCount();
  const qs = Object.entries(query)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => encodeURIComponent(k) + "=" + encodeURIComponent(String(v)))
    .join("&");
  const url = API_HOST + pathname + (qs ? "?" + qs : "");
  for (let attempt = 0; attempt < 4; attempt++) {
    let res;
    try {
      res = await workerFetch(cfg, url, {
        headers: {
          Authorization: "Bearer " + token,
          Accept: "application/json",
          "X-App-Version": APP_VERSION,
          "User-Agent": "Minute/" + APP_VERSION + " (Android 13; okhttp/4.9.2)",
        },
        signal: AbortSignal.timeout(30000),
      });
    } catch (e) {
      if (e && e.code === "SUBREQUEST_BUDGET_EXCEEDED") {
        return { ok: false, status: 0, data: null, error: e.message, budgetExceeded: true };
      }
      throw e;
    }
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (res.ok) return { ok: true, status: res.status, data };
    if (res.status === 429) {
      const ra = Number(res.headers.get("retry-after") || 0) * 1000;
      await sleep(ra || Math.min(30000, 2000 * Math.pow(2, attempt)));
      continue;
    }
    if (res.status >= 500) { await sleep(600 * Math.pow(2, attempt)); continue; }
    return { ok: false, status: res.status, data, error: "HTTP " + res.status + ": " + (data && data.detail ? data.detail : "") };
  }
  return { ok: false, status: 0, data: null, error: "timeout" };
}

const reviewState = (flag) => {
  const reasons = Array.isArray(flag && flag.reasons)
    ? flag.reasons.map((r) => ({ key: r.key || null, title: r.title || r.key || null, description: r.description || "" }))
    : [];
  const count = flag && typeof flag.flaggedVideoCount === "number" ? flag.flaggedVideoCount : null;
  const verdict = (flag && flag.verdict) || null;
  const v = String(verdict || "").toLowerCase();

  let approval = "pendiente";
  if (v === "approved" || v === "accepted" || v === "aprobado" || v === "aceptado") approval = "approved";
  else if (v === "rejected" || v === "flagged" || v === "declined" || v === "rechazado" || (count && count > 0) || reasons.length > 0) approval = "rejected";

  const flagged = approval === "rejected";
  const text = [
    verdict ? "veredicto: " + verdict : null,
    count ? "videos marcados: " + count : null,
    ...reasons.map((r) => (r.title || r.key || "motivo") + (r.description ? " — " + r.description : "")),
  ].filter(Boolean).join(" | ") || null;
  return { flagged, approval, verdict, count, reasons, text };
};

const qualityOf = (q) => {
  if (!q) return { value: null, label: null, clarity: null, variety: null, task: null };
  const s = {};
  for (const x of Array.isArray(q.scores) ? q.scores : []) if (x && x.category) s[x.category] = x.label || x.value;
  return {
    value: (q.overall && (q.overall.value || q.overall.label)) || null,
    label: (q.overall && (q.overall.label || q.overall.value)) || null,
    clarity: s.clarity || null, variety: s.variety || null, task: s.task || null,
  };
};

// ------------------------------------------------------------------ scrape
async function scrapeOne(cfg, email, password, label) {
  const pace = makePacer(cfg);
  const auth = await firebaseLogin(cfg, email, password, pace);
  if (!auth.ok) return { ok: false, error: auth.error, attempts: auth.tried, status: auth.status || (auth.rateLimited ? "rate_limited" : "login_failed") };

  const me = await minuteGet(cfg, auth.idToken, "/api/v1/users/me");
  if (!me.ok) return { ok: false, error: "users/me " + me.error, status: me.budgetExceeded ? "subrequest_budget_exceeded" : "error" };
  const profile = me.data || {};
  const orgs = profile.organizations || [];
  const sessions = [];
  const videos = [];
  const warnings = [];
  let remainingSessions = cfg.maxSessions;
  let budgetExhausted = false;

  for (const org of orgs) {
    if (budgetExhausted) {
      warnings.push("Se omitieron sesiones de otras organizaciones al alcanzar el limite seguro de subrequests.");
      break;
    }
    if (remainingSessions <= 0) {
      warnings.push("Se omitieron sesiones de otras organizaciones por alcanzar el limite global de " + cfg.maxSessions + " sesiones.");
      break;
    }
    const key = org.resourceKey;
    const tasksRes = await minuteGet(cfg, auth.idToken, "/api/v1/orgs/" + key + "/tasks");
    const taskMap = {};
    if (tasksRes.ok) {
      for (const t of tasksRes.data.tasks || []) {
        taskMap[t.id] = {
          name: t.name || null,
          category: (t.categories || []).map((c) => (c && (c.label || c.slug)) || String(c)).join(" | ") || null,
          priority: t.priority == null ? null : t.priority,
        };
      }
    }
    if (tasksRes.budgetExceeded) {
      warnings.push("Se omitieron sesiones al alcanzar el limite seguro de subrequests.");
      budgetExhausted = true;
      break;
    }
    const list = await minuteGet(cfg, auth.idToken, "/api/v1/organizations/" + key + "/sessions");
    if (!list.ok) {
      warnings.push("sessions " + org.name + ": " + list.error);
      if (list.budgetExceeded) {
        budgetExhausted = true;
        break;
      }
      continue;
    }
    const allSessions = list.data.sessions || [];
    const items = allSessions.slice(0, remainingSessions);
    remainingSessions -= items.length;
    if (allSessions.length > items.length) {
      warnings.push("sesiones truncadas a " + items.length + " en esta organizacion (limite global del Worker). La carga completa se hace desde el PC.");
    }
    for (const s of items) {
      await pace();
      const det = await minuteGet(cfg, auth.idToken, "/api/v1/organizations/" + key + "/sessions/" + s.sessionId);
      if (!det.ok) {
        warnings.push("session " + s.sessionId + ": " + det.error);
        if (det.budgetExceeded) {
          budgetExhausted = true;
          break;
        }
        continue;
      }
      const d = det.data || {};
      const files = d.files || [];
      const state = reviewState(d.flag || s.flag);
      const task = taskMap[s.taskId] || {};
      const q = qualityOf(files[0] && files[0].quality);
      const dur = s.totalDurationMs;
      const date = dayKey(s.recordedAt || s.uploadedAt || s.createdAt);
      const stamp = {
        run_id: "web_" + Date.now(),
        user_email: auth.email,
        user_label: label || null,
        user_uid: auth.uid,
        user_resource_key: profile.resourceKey || null,
        organization_name: org.name,
        organization_key: key,
        organization_role: org.role || null,
      };
      sessions.push({
        ...stamp,
        dedupe_key: "session:" + s.sessionId,
        session_id: s.sessionId,
        task_id: s.taskId || null,
        task_name: s.taskName || task.name || null,
        task_category: task.category || null,
        task_priority: task.priority == null ? null : task.priority,
        file_count: s.fileCount == null ? files.length : s.fileCount,
        duration_ms: dur,
        duration_minutes: dur == null ? null : Math.round((dur / 60000) * 100) / 100,
        bonus_rate: !!s.bonusRate,
        flagged: state.flagged,
        approval: state.approval,
        review_verdict: state.verdict,
        flagged_video_count: state.count,
        flag_reasons: state.reasons.length ? state.reasons : null,
        quality_value: q.value,
        quality_label: q.label,
        recorded_at: s.recordedAt || null,
        uploaded_at: s.uploadedAt || null,
        created_at: s.createdAt || null,
        last_modified: s.lastModified || null,
        session_date: date,
      });
      for (const f of files) {
        const fq = qualityOf(f.quality);
        videos.push({
          ...stamp,
          dedupe_key: "video:" + f.uploadId,
          session_id: s.sessionId,
          upload_id: f.uploadId,
          file_name: f.filename || null,
          content_type: f.contentType || null,
          size_bytes: f.size == null ? null : f.size,
          size_mb: f.size == null ? null : Math.round((f.size / 1048576) * 100) / 100,
          blob_path: typeof f.url === "string" ? f.url.split("?")[0] : null,
          preview_url: f.url || null,
          preview_expires_at: f.expiresAt || null,
          task_id: s.taskId || null,
          task_name: s.taskName || task.name || null,
          task_category: task.category || null,
          task_priority: task.priority == null ? null : task.priority,
          duration_ms: dur,
          duration_minutes: dur == null ? null : Math.round((dur / 60000) * 100) / 100,
          session_minutes: dur == null ? null : Math.round((dur / 60000) * 100) / 100,
          bonus_rate: !!s.bonusRate,
          upload_status: null,
          flagged: state.flagged,
          approval: state.approval,
          review_verdict: state.verdict,
          flagged_video_count: state.count,
          flag_key: state.reasons.length ? state.reasons[0].key : null,
          flag_title: state.reasons.length ? state.reasons[0].title : null,
          flag_description: state.reasons.length ? state.reasons[0].description : null,
          flag_reasons: state.reasons.length ? state.reasons : null,
          rejection_reason: state.text,
          quality_overall: fq.label,
          quality_value: fq.value,
          quality_clarity: fq.clarity,
          quality_variety: fq.variety,
          quality_task: fq.task,
          recorded_at: f.recordedAt || s.recordedAt || null,
          uploaded_at: s.uploadedAt || null,
          created_at: s.createdAt || null,
          video_date: date,
        });
      }
    }
    if (budgetExhausted) break;
  }
  return {
    ok: true,
    email: auth.email,
    uid: auth.uid,
    warnings,
    orgs: orgs.map((o) => ({ name: o.name, role: o.role })),
    sessions,
    videos,
    summary: {
      sessions: sessions.length,
      videos: videos.length,
      flaggedVideos: videos.filter((v) => v.flagged).length,
      minutes: Math.round(sessions.reduce((a, s) => a + (s.duration_minutes || 0), 0) * 100) / 100,
    },
  };
}

// ------------------------------------------------------------------ handler
export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const cfg = config(env);
  _reqShowCount = cfg.showRequestCount;
  const path = url.pathname.replace(/^\/qa\/api/, "").replace(/^\/api/, "") || "/";
  cfg.subrequestsUsed = 0;
  cfg.subrequestReserve = path === "/session" && request.method === "POST" ? 3 : 0;
  // --- gate ---------------------------------------------------------------
  if (!cfg.serviceKey || !cfg.supabaseUrl) {
    return json({ error: "faltan los secretos de Supabase en el Worker" }, 500);
  }
  const token = request.headers.get("x-qa-token") || url.searchParams.get("token") || "";
  const ip = request.headers.get("cf-connecting-ip") || "";
  let tokenEntry = null;
  let isAdmin = false;

  if (cfg.token) {
    // Token requerido: busca en DB primero, fallback a env var QA_TOKEN.
    if (!token) return json({ error: "token invalido o ausente", code: "token_required" }, 401);
    tokenEntry = await lookupToken(cfg, token);
    if (!tokenEntry) {
      if (token === cfg.token) {
        tokenEntry = { id: "env", token: cfg.token, name: "QA_TOKEN (env)", is_admin: true, active: true };
        isAdmin = true;
      } else {
        return json({ error: "token invalido o ausente", code: "token_required" }, 401);
      }
    } else {
      trackTokenUse(cfg, token, tokenEntry, ip);
      isAdmin = !!tokenEntry.is_admin;
    }
  }
  // Si no hay QA_TOKEN, el portal queda abierto (comportamiento original).

  if (cfg.allowed.length) {
    const who = (request.headers.get("cf-access-authenticated-user-email") || request.headers.get("x-qa-user") || "").toLowerCase();
    if (!who || !cfg.allowed.includes(who)) {
      return json({ error: "este portal no esta habilitado para tu cuenta" }, 403);
    }
  }

  try {
    if (path === "/capabilities") {
      return json({
        bulk: false,
        bulkHint: "Guarda la lista y ejecuta la carga desde tu PC: npm run qa:scrape -- --from=supabase",
        maxSessions: cfg.maxSessions,
        tokenRequired: !!cfg.token,
        site: "cloudflare-pages",
        tokens: true,
        admin: isAdmin,
      }, undefined, { "X-Requests-Total": String(getRequestCount()) });
    }

    if (path === "/stats" && request.method === "GET") {
      const [v, s, a] = await Promise.all([
        sb(cfg, "minute_qa_videos", { query: "?select=id,approval,user_email", count: true }),
        sb(cfg, "minute_qa_sessions", { query: "?select=id,flagged", count: true }),
        sb(cfg, "minute_qa_accounts", { query: "?select=id,email,last_status", count: true }),
      ]);
      const total = (r) => Number((r.count || "").split("/")[1] || 0);
      const videos = v.data || [];
      return json({
        videos: total(v),
        sessions: total(s),
        accounts: total(a),
        approved: videos.filter((x) => x.approval === "approved").length,
        rejected: videos.filter((x) => x.approval === "rejected").length,
        flaggedSessions: (s.data || []).filter((x) => x.flagged).length,
        users: [...new Set(videos.map((x) => x.user_email))].length,
        accountStatuses: a.data || [],
      });
    }

    if (path === "/videos" && request.method === "GET") {
      const limit = Math.min(Number(url.searchParams.get("limit") || 500), 2000);
      let q = "?select=*&order=recorded_at.desc&limit=" + limit;
      const email = url.searchParams.get("email");
      const approval = url.searchParams.get("approval");
      const flagged = url.searchParams.get("flagged");
      if (email) q += "&user_email=eq." + encodeURIComponent(email);
      if (approval) q += "&approval=eq." + encodeURIComponent(approval);
      if (flagged === "true") q += "&flagged=eq.true";
      const r = await sb(cfg, "minute_qa_videos", { query: q });
      return json({ videos: r.data || [], total: (r.data || []).length });
    }

    if (path === "/sessions" && request.method === "GET") {
      const limit = Math.min(Number(url.searchParams.get("limit") || 500), 2000);
      let q = "?select=*&order=recorded_at.desc&limit=" + limit;
      const email = url.searchParams.get("email");
      if (email) q += "&user_email=eq." + encodeURIComponent(email);
      const r = await sb(cfg, "minute_qa_sessions", { query: q });
      return json({ sessions: r.data || [], total: (r.data || []).length });
    }

    if (path === "/accounts" && request.method === "GET") {
      const r = await sb(cfg, "minute_qa_accounts", { query: "?select=email,label,enabled,last_status,last_error,last_login_at,last_seen_at,sessions_count,videos_count,flagged_count,minutes_total&order=email" });
      return json({ accounts: (r.data || []).map((a) => ({ ...a, has_password: undefined })) });
    }

    if (path === "/accounts" && request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      const list = (body.accounts || []).map((a) => ({
        email: String(a.email || "").trim().toLowerCase(),
        password: a.password || null,
        label: a.label || null,
        enabled: true,
      })).filter((a) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a.email));
      if (!list.length) return json({ error: "lista vacia o invalida" }, 400);
      const r = await sb(cfg, "minute_qa_accounts", {
        method: "POST",
        query: "?on_conflict=email",
        body: list,
        onConflict: "email",
      });
      return json({ ok: true, saved: list.length, accounts: list.map((a) => ({ email: a.email, label: a.label })) });
    }

    if (path === "/session" && request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      if (!body.email || !body.password) return json({ error: "email y password son obligatorios" }, 400);
      const out = await scrapeOne(cfg, String(body.email).trim(), String(body.password), body.label || null);
      // 401 queda reservado al gate del portal (token de operador). Un login
      // fallido de Minute es un error de la consulta, no del portal.
      if (!out.ok) {
        const status = out.status === "subrequest_budget_exceeded" ? 503 : 422;
        return json({ ...out, code: out.status || "login_failed" }, status);
      }
      const stamp = { run_id: "web_" + Date.now() };
      if (out.sessions.length) {
        await sb(cfg, "minute_qa_sessions", {
          method: "POST", query: "?on_conflict=dedupe_key",
          body: out.sessions.map((s) => ({ ...s, ...stamp })), onConflict: "dedupe_key", reserve: 0,
        });
      }
      if (out.videos.length) {
        await sb(cfg, "minute_qa_videos", {
          method: "POST", query: "?on_conflict=dedupe_key",
          body: out.videos.map((v) => ({ ...v, ...stamp })), onConflict: "dedupe_key", reserve: 0,
        });
      }
      await sb(cfg, "minute_qa_accounts", {
        method: "POST", query: "?on_conflict=email",
        body: [{
          email: out.email.toLowerCase(), password: body.password, label: body.label || null,
          last_run_id: stamp.run_id, last_status: "ok", last_login_at: new Date().toISOString(),
          last_seen_at: new Date().toISOString(), user_uid: out.uid,
          sessions_count: out.sessions.length, videos_count: out.videos.length,
          flagged_count: out.summary.flaggedVideos, minutes_total: out.summary.minutes,
        }],
        onConflict: "email",
        reserve: 0,
      });
      return json(out);
    }

    // --- gestion de tokens (solo admin) ------------------------------------
    if (path === "/tokens" && request.method === "GET") {
      if (!isAdmin) return json({ error: "se requiere token de administrador" }, 403);
      const r = await sb(cfg, "minute_qa_tokens", { query: "?select=id,name,is_admin,active,last_used_at,last_used_ip,use_count,created_at&order=created_at.desc" });
      return json({ tokens: (r.data || []).map((t) => ({ ...t, token: null })) });
    }

    if (path === "/tokens" && request.method === "POST") {
      if (!isAdmin) return json({ error: "se requiere token de administrador" }, 403);
      const body = await request.json().catch(() => ({}));
      const newToken = String(body.token || "").trim();
      if (newToken.length < 24) return json({ error: "el token debe tener al menos 24 caracteres" }, 400);
      const exists = await sb(cfg, "minute_qa_tokens", { query: "?token=eq." + encodeURIComponent(newToken) + "&select=id" });
      if ((exists.data || []).length) return json({ error: "el token ya existe" }, 409);
      const ins = await sb(cfg, "minute_qa_tokens", {
        method: "POST",
        body: [{ token: newToken, name: body.name || null, is_admin: !!body.is_admin, active: true }],
      });
      cacheDel(newToken);
      return json({ ok: true, token: newToken, name: body.name || null, is_admin: !!body.is_admin });
    }

    if (path.startsWith("/tokens/") && request.method === "DELETE") {
      if (!isAdmin) return json({ error: "se requiere token de administrador" }, 403);
      const id = path.split("/").pop();
      if (!id || id === "env") return json({ error: "no se puede eliminar este token" }, 400);
      if (tokenEntry && tokenEntry.id === id) return json({ error: "no se puede eliminar el token en uso" }, 400);
      await sb(cfg, "minute_qa_tokens", { method: "DELETE", query: "?id=eq." + id });
      return json({ ok: true });
    }

    return json({ error: "ruta no encontrada" }, 404);
  } catch (e) {
    return json({ error: (e && e.message) || String(e) }, 500);
  }
}
