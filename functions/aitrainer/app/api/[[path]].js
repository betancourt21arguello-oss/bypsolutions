import { calcularPagoPodio } from "../../../../aitrainer/podio/src/utils/podioPayout.js";
import {
  emailInFilter as linkedInFilter,
  linkedWarning,
  readSiblingAccounts,
  resolveLinkedAccounts,
} from "../../_shared/linkedAccounts.js";

// ============================================================================
// aiTrainer App — API Backend (Cloudflare Pages Function)
// Ruta: https://bypsolutionsbpo.com/aitrainer/app/api/*
// ----------------------------------------------------------------------------
// Endpoints:
//   GET  /health     -> estado basico del worker
//   POST /login      -> autentica contra Minute (Firebase Auth) y devuelve
//                       sesion (idToken/refreshToken, nunca password) + panel
//   POST /dashboard  -> verifica Bearer idToken (o renueva con refreshToken)
//                       contra Firebase Auth y devuelve el panel del mes pedido
//   GET  /payment    -> metodo de pago del usuario (Binance ID)
//   POST /payment    -> crea o actualiza el metodo de pago (Binance ID)
//
// Seguridad:
//   - Nunca confia en el email enviado en el body: siempre toma el correo
//     verificado por Firebase Auth.
//   - Nunca devuelve rate_usd / amount_usd / raw internos del partner de
//     ttai_new_codes_sessions: calcula y devuelve solo la tarifa del agente.
//   - Solo lectura respecto a Minute, eod_agent_aliases, ttai_new_codes_sessions,
//     app_horas_manuales y app_tarifas (no escribe eod_minute_residencial ni
//     minute_credenciales ni ajustes_manuales).
//   - Lee minute_credenciales solo para abrir las cuentas vinculadas de la misma
//     persona (_shared/linkedAccounts.js); nunca devuelve claves ni tokens ajenos.
// ============================================================================

const IDENTITY_HOST = "https://identitytoolkit.googleapis.com";
const SECURE_TOKEN_HOST = "https://securetoken.googleapis.com";
const API_HOST = "https://minute-api-production.nicebush-c949d8c8.eastus2.azurecontainerapps.io";
const APP_VERSION = "1.29.0";
const VE_TZ = "America/Caracas";
const VE_UTC_OFFSET_HOURS = 4; // Venezuela = UTC-4, sin horario de verano
const DEFAULT_COMMERCIAL_RATE = 4.0;
const DEFAULT_BASE_RATE = 2.0;
const VALIDATION_TOLERANCE_HOURS = 0.02; // ~1.2 min por redondeos

/** Subrequests reservados para registros aprobados, pago de Podio y cache. */
const POST_MINUTE_RESERVE = 14;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
export const round4 = (n) => Math.round((Number(n) || 0) * 10000) / 10000;
const pad2 = (n) => String(n).padStart(2, "0");
export const normEmail = (v) => String(v || "").trim().toLowerCase();

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...CORS_HEADERS,
      ...headers,
    },
  });

function config(env = {}) {
  return {
    supabaseUrl: (env.SUPABASE_URL || env.VITE_SUPABASE_URL || "").replace(/\/$/, ""),
    serviceKey: env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY || "",
    firebaseKey:
      env.MINUTE_API_KEY ||
      env.VITE_MINUTE_FIREBASE_API_KEY ||
      "AIzaSyD1wdhw0mNPRIWA7ZALPnbZu4Lg7Lax5uE",
    maxFlagEnrich: Math.max(0, Math.min(10, Number(env.APP_MAX_FLAG_ENRICH || 8) || 8)),
    maxSubrequests: Math.min(42, Math.max(10, Number(env.APP_MAX_SUBREQUESTS || 42) || 42)),
  };
}

async function workerFetch(cfg, url, options, reserve = 0) {
  if (cfg.subrequestsUsed >= cfg.maxSubrequests - reserve) {
    const err = new Error("Se alcanzó el límite temporal de consultas; intenta de nuevo.");
    err.code = "SUBREQUEST_BUDGET_EXCEEDED";
    throw err;
  }
  cfg.subrequestsUsed++;
  return fetch(url, options);
}

async function sb(cfg, table, { method = "GET", query = "", body = null, prefer = "", reserve = 0 } = {}) {
  if (!cfg.hasSupabase) throw new Error("Supabase no configurado");
  const url = cfg.supabaseUrl + "/rest/v1/" + table + (query || "");
  const headers = {
    apikey: cfg.serviceKey,
    Authorization: "Bearer " + cfg.serviceKey,
    "Content-Type": "application/json",
  };
  if (prefer) headers.Prefer = prefer;
  const res = await workerFetch(
    cfg,
    url,
    {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20000),
    },
    reserve,
  );
  const text = await res.text();
  if (!res.ok) throw new Error("Supabase " + table + " HTTP " + res.status + ": " + text.slice(0, 300));
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { data };
}

async function safeSb(cfg, table, opts) {
  if (!cfg.hasSupabase) return { data: null, skipped: true };
  try {
    return await sb(cfg, table, opts);
  } catch (e) {
    console.warn("[aitrainer-app] Supabase " + table + ":", (e && e.message) || e);
    return { data: null, error: e };
  }
}

function unwrapRpcRows(data, rpcName) {
  if (Array.isArray(data)) {
    if (data[0] && typeof data[0] === "object" && Array.isArray(data[0][rpcName])) {
      return data[0][rpcName];
    }
    return data;
  }
  if (data && typeof data === "object") {
    if (Array.isArray(data[rpcName])) return data[rpcName];
    if (Array.isArray(data.result)) return data.result;
    if (Array.isArray(data.data)) return data.data;
  }
  return [];
}

async function fetchPodioResidentialPayout(cfg, { email, linkedEmails, name, month }) {
  if (!cfg.hasSupabase) throw new Error("Supabase no disponible para conciliar el pago residencial");
  const daysSinceMonthStart = Math.ceil((Date.now() - Date.parse(`${month}-01T00:00:00Z`)) / 86400000);
  const sourceDays = Math.min(400, Math.max(90, daysSinceMonthStart + 2));
  const [team, monthRows, tierRows, tier2Rows, ttaiRows, fieldmotionRows, adjustments, overrides, recruits] =
    await Promise.all([
      safeSb(cfg, "rpc/get_podio_equipo", { method: "POST", body: {} }),
      safeSb(cfg, "rpc/get_podio_mes", { method: "POST", body: { p_mes: `${month}-01` } }),
      safeSb(cfg, "rpc/get_podio_tier_mes", { method: "POST", body: { p_desde: month, p_hasta: month } }),
      safeSb(cfg, "rpc/get_podio_tier2_daily", { method: "POST", body: { p_dias: sourceDays } }),
      safeSb(cfg, "rpc/get_podio_ttai_daily", { method: "POST", body: { p_dias: sourceDays } }),
      safeSb(cfg, "rpc/get_podio_fieldmotion_daily", { method: "POST", body: { p_dias: sourceDays } }),
      safeSb(cfg, "rpc/get_podio_ajustes_manuales", { method: "POST", body: { p_mes: month } }),
      safeSb(cfg, "rpc/get_podio_pago_overrides", { method: "POST", body: {} }),
      safeSb(cfg, "rpc/get_podio_recruits", { method: "POST", body: {} }),
    ]);
  const responses = [team, monthRows, tierRows, tier2Rows, ttaiRows, fieldmotionRows, adjustments, overrides, recruits];
  const failed = responses.find((result) => result.error || result.skipped || result.data == null);
  if (failed) throw failed.error || new Error("No se pudieron leer todas las fuentes de pago de Podio");
  const rows = (result, name) => unwrapRpcRows(result.data, name);
  return calcularPagoPodio({
    period: month,
    targetEmail: email,
    targetEmails: linkedEmails,
    targetName: name,
    members: rows(team, "get_podio_equipo"),
    monthRows: rows(monthRows, "get_podio_mes"),
    tierRows: rows(tierRows, "get_podio_tier_mes"),
    tier2Rows: rows(tier2Rows, "get_podio_tier2_daily"),
    ttaiRows: rows(ttaiRows, "get_podio_ttai_daily"),
    fieldmotionRows: rows(fieldmotionRows, "get_podio_fieldmotion_daily"),
    adjustments: rows(adjustments, "get_podio_ajustes_manuales"),
    overrides: rows(overrides, "get_podio_pago_overrides"),
    recruits: rows(recruits, "get_podio_recruits"),
  });
}

/**
 * "Registros aprobados" del mes = EmpowerLink (scraper `daily_podio`) +
 * TTAI New Codes (`equipo_ttai`, vía `get_podio_ttai_daily`) + FieldMotion
 * (`equipo_fieldmotion`, vía `get_podio_fieldmotion_daily`). Es la misma suma
 * que el Podio muestra en `horasFuentes` (EmpowerLink + TTAI + FieldMotion).
 * `emails` son los correos vinculados del agente (alias siblings).
 */
async function fetchRegistrosAprobadosMes(cfg, { name, emails, month }) {
  const empty = { approved_hours: 0, last_synced_at: null };
  if (!cfg.hasSupabase) return empty;

  const normName = (s) =>
    String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const normAlias = (e) => {
    const clean = String(e ?? "").trim().toLowerCase();
    if (!clean) return "";
    const at = clean.lastIndexOf("@");
    if (at <= 0) return clean;
    const local = clean.slice(0, at);
    const domain = clean.slice(at + 1);
    return domain === "gmail.com" || domain === "googlemail.com"
      ? `${local.split("+")[0]}@gmail.com`
      : clean;
  };
  const emailsLower = new Set(
    (emails || []).map((e) => String(e || "").trim().toLowerCase()).filter(Boolean),
  );
  const emailsAlias = new Set(Array.from(emailsLower).map(normAlias).filter(Boolean));
  const targetName = normName(name);

  const matchesAgent = (row) => {
    const email = String(row?.email || "").trim().toLowerCase();
    if (email && (emailsLower.has(email) || emailsAlias.has(normAlias(email)))) return true;
    return Boolean(targetName) && normName(row?.nombre) === targetName;
  };
  const sumMonth = (rows) => {
    let total = 0;
    for (const r of rows || []) {
      const fecha = String(r?.fecha || "").slice(0, 10);
      if (!fecha.startsWith(month)) continue;
      if (!matchesAgent(r)) continue;
      total += Number(r.approved_hours ?? 0) || 0;
    }
    return total;
  };
  const unwrapArr = (data) => {
    if (Array.isArray(data)) return data;
    if (data && typeof data === "object") {
      for (const v of Object.values(data)) if (Array.isArray(v)) return v;
    }
    return [];
  };

  try {
    // 1) EmpowerLink (scraper) — diario por nombre canónico + última actualización.
    const enc = name ? encodeURIComponent(String(name)) : "";
    const lastDay = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate();
    const empRes = enc
      ? await safeSb(cfg, "daily_podio", {
          query:
            `?select=fecha,horas_aprobadas_dia,horas_del_dia,updated_at` +
            `&nombre=eq.${enc}&fecha=gte.${month}-01&fecha=lte.${month}-${lastDay}&order=updated_at.desc`,
        })
      : { data: null };
    let empower = 0;
    let lastSynced = null;
    if (!empRes.error && Array.isArray(empRes.data)) {
      for (const r of empRes.data) {
        empower += Number(r.horas_aprobadas_dia ?? r.horas_del_dia ?? 0) || 0;
        if (r.updated_at && (!lastSynced || String(r.updated_at) > String(lastSynced))) {
          lastSynced = r.updated_at;
        }
      }
    }

    // 2) TTAI New Codes + 3) FieldMotion — RPC diarios (cubren el mes).
    const daysSinceMonthStart = Math.ceil(
      (Date.now() - Date.parse(`${month}-01T00:00:00Z`)) / 86400000,
    );
    const sourceDays = Math.min(400, Math.max(90, daysSinceMonthStart + 2));
    const [ttaiRes, fmRes] = await Promise.all([
      safeSb(cfg, "rpc/get_podio_ttai_daily", { method: "POST", body: { p_dias: sourceDays } }),
      safeSb(cfg, "rpc/get_podio_fieldmotion_daily", {
        method: "POST",
        body: { p_dias: sourceDays },
      }),
    ]);
    const ttai = sumMonth(unwrapArr(ttaiRes.data));
    const fm = sumMonth(unwrapArr(fmRes.data));

    return {
      approved_hours: round2(empower + ttai + fm),
      last_synced_at: lastSynced,
    };
  } catch {
    return empty;
  }
}

function postgrestIn(values) {
  const clean = values
    .map((v) => String(v || "").trim())
    .filter(Boolean)
    .map((v) => '"' + v.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"');
  return "in.(" + clean.join(",") + ")";
}

/* ------------------------- Firebase / Minute Auth ------------------------- */

function friendlyAuthError(code) {
  const raw = String(code || "").toUpperCase();
  if (
    raw.includes("INVALID_LOGIN_CREDENTIALS") ||
    raw.includes("INVALID_PASSWORD") ||
    raw.includes("EMAIL_NOT_FOUND") ||
    raw.includes("INVALID_EMAIL")
  ) {
    return "Correo o contraseña de Minute incorrectos.";
  }
  if (raw.includes("TOO_MANY_ATTEMPTS")) {
    return "Demasiados intentos fallidos. Espera unos minutos e intenta de nuevo.";
  }
  if (raw.includes("USER_DISABLED")) {
    return "Esta cuenta de Minute se encuentra deshabilitada.";
  }
  if (raw.includes("NETWORK")) {
    return "No pudimos conectar con Minute. Revisa tu conexión e intenta de nuevo.";
  }
  return "No pudimos validar tus credenciales de Minute.";
}

async function firebaseSignIn(cfg, email, password, reserve = 0) {
  let res;
  try {
    res = await workerFetch(
      cfg,
      IDENTITY_HOST + "/v1/accounts:signInWithPassword?key=" + cfg.firebaseKey,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
        signal: AbortSignal.timeout(25000),
      },
      reserve,
    );
  } catch (e) {
    return { ok: false, code: "NETWORK", error: friendlyAuthError("NETWORK: " + e.message) };
  }
  const j = await res.json().catch(() => null);
  if (res.ok && j && j.idToken) {
    const expiresInSec = Number(j.expiresIn || 3600);
    return {
      ok: true,
      email: normEmail(j.email || email),
      idToken: j.idToken,
      refreshToken: j.refreshToken || null,
      uid: j.localId || null,
      expiresAt: Date.now() + Math.max(60, expiresInSec - 60) * 1000,
    };
  }
  const code = (j && j.error && j.error.message) || "HTTP_" + res.status;
  return { ok: false, code, error: friendlyAuthError(code) };
}

async function firebaseLookup(cfg, idToken) {
  if (!idToken) return { ok: false, code: "MISSING_TOKEN" };
  let res;
  try {
    res = await workerFetch(
      cfg,
      IDENTITY_HOST + "/v1/accounts:lookup?key=" + cfg.firebaseKey,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(20000),
      },
    );
  } catch (e) {
    return { ok: false, code: "NETWORK", detail: e.message };
  }
  const j = await res.json().catch(() => null);
  const user = j && Array.isArray(j.users) ? j.users[0] : null;
  if (res.ok && user && user.email) {
    return {
      ok: true,
      email: normEmail(user.email),
      uid: user.localId || null,
      displayName: user.displayName || null,
    };
  }
  const code = (j && j.error && j.error.message) || "INVALID_TOKEN";
  return { ok: false, code };
}

async function firebaseRefresh(cfg, refreshToken) {
  if (!refreshToken) return { ok: false, code: "MISSING_REFRESH" };
  let res;
  try {
    res = await workerFetch(
      cfg,
      SECURE_TOKEN_HOST + "/v1/token?key=" + cfg.firebaseKey,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body:
          "grant_type=refresh_token&refresh_token=" + encodeURIComponent(String(refreshToken)),
        signal: AbortSignal.timeout(20000),
      },
    );
  } catch (e) {
    return { ok: false, code: "NETWORK", detail: e.message };
  }
  const j = await res.json().catch(() => null);
  if (res.ok && j && j.id_token) {
    const expiresInSec = Number(j.expires_in || 3600);
    return {
      ok: true,
      idToken: j.id_token,
      refreshToken: j.refresh_token || refreshToken,
      expiresAt: Date.now() + Math.max(60, expiresInSec - 60) * 1000,
    };
  }
  const code = (j && j.error && j.error.message) || "REFRESH_FAILED";
  return { ok: false, code };
}

async function verifySession(cfg, request, body) {
  const authHeader = request.headers.get("Authorization") || "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  let idToken = bearer || String((body && body.idToken) || "").trim();
  let refreshToken = String((body && body.refreshToken) || "").trim() || null;
  let expiresAt = null;

  if (idToken) {
    const check = await firebaseLookup(cfg, idToken);
    if (check.ok) {
      return {
        ok: true,
        email: check.email,
        uid: check.uid,
        displayName: check.displayName,
        idToken,
        refreshToken,
        expiresAt,
      };
    }
  }

  if (refreshToken) {
    const ref = await firebaseRefresh(cfg, refreshToken);
    if (ref.ok) {
      idToken = ref.idToken;
      refreshToken = ref.refreshToken;
      expiresAt = ref.expiresAt;
      const check = await firebaseLookup(cfg, idToken);
      if (check.ok) {
        return {
          ok: true,
          email: check.email,
          uid: check.uid,
          displayName: check.displayName,
          idToken,
          refreshToken,
          expiresAt,
        };
      }
    }
  }

  return { ok: false, error: "Tu sesión expiró. Inicia sesión de nuevo.", code: "SESSION_EXPIRED" };
}

/* ------------------------------- Minute API ------------------------------- */

async function minuteGet(cfg, token, pathname, query = {}, reserve = 0) {
  const qs = Object.entries(query)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => encodeURIComponent(k) + "=" + encodeURIComponent(String(v)))
    .join("&");
  const url = API_HOST + pathname + (qs ? "?" + qs : "");
  for (let attempt = 0; attempt < 3; attempt++) {
    let res;
    try {
      res = await workerFetch(
        cfg,
        url,
        {
          headers: {
            Authorization: "Bearer " + token,
            Accept: "application/json",
            "X-App-Version": APP_VERSION,
            "User-Agent": "Minute/" + APP_VERSION + " (Android 13; okhttp/4.9.2)",
          },
          signal: AbortSignal.timeout(25000),
        },
        reserve,
      );
    } catch (e) {
      if (e && e.code === "SUBREQUEST_BUDGET_EXCEEDED") {
        return { ok: false, status: 0, data: null, error: e.message, budgetExceeded: true };
      }
      if (attempt < 2) {
        await sleep(350 * Math.pow(2, attempt));
        continue;
      }
      return { ok: false, status: 0, data: null, error: "Error de red con Minute" };
    }
    const text = await res.text().catch(() => "");
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    if (res.ok) return { ok: true, status: res.status, data };
    if (res.status === 429 && attempt < 2) {
      await sleep(1500 * (attempt + 1));
      continue;
    }
    if (res.status >= 500 && attempt < 2) {
      await sleep(500 * (attempt + 1));
      continue;
    }
    return {
      ok: false,
      status: res.status,
      data,
      error: "Minute HTTP " + res.status + (data && data.detail ? ": " + data.detail : ""),
    };
  }
  return { ok: false, status: 0, data: null, error: "Tiempo de espera agotado con Minute" };
}

/* ------------------------- Cortes de Venezuela (UTC-4) ------------------------- */

export function veWallToDate(y, m, d, h = 0, mi = 0, s = 0) {
  return new Date(Date.UTC(y, m - 1, d, h + VE_UTC_OFFSET_HOURS, mi, s, 0));
}

export function veParts(date) {
  const d = date instanceof Date ? date : new Date(date);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: VE_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  }).formatToParts(d);
  const get = (t) => (parts.find((p) => p.type === t) || {}).value;
  const dowMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    y: Number(get("year")),
    m: Number(get("month")),
    d: Number(get("day")),
    h: Number(get("hour")) % 24,
    mi: Number(get("minute")),
    s: Number(get("second")),
    dow: dowMap[get("weekday")] != null ? dowMap[get("weekday")] : 0,
  };
}

export function addDaysYmd(y, m, d, days) {
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  dt.setUTCDate(dt.getUTCDate() + days);
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}

export function veYmd(date) {
  const p = veParts(date);
  return p.y + "-" + pad2(p.m) + "-" + pad2(p.d);
}

export function veMonthKey(date) {
  const p = veParts(date);
  return p.y + "-" + pad2(p.m);
}

export function parseMonthKey(raw, now = new Date()) {
  const fallback = veMonthKey(now);
  const clean = String(raw || "").trim();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(clean)) return fallback;
  return clean;
}

export function monthWindowForKey(monthKey) {
  const [y, m] = monthKey.split("-").map(Number);
  const start = veWallToDate(y, m, 1, 0, 0, 0);
  const next = m === 12 ? { y: y + 1, m: 1 } : { y, m: m + 1 };
  const end = veWallToDate(next.y, next.m, 1, 0, 0, 0);
  return { y, m, start, end };
}

export function dayWindow(now) {
  const p = veParts(now);
  const start = veWallToDate(p.y, p.m, p.d, 0, 0, 0);
  return { start, end: new Date(start.getTime() + 86400000), ymd: p.y + "-" + pad2(p.m) + "-" + pad2(p.d) };
}

/** Semana operativa EoD: domingo 8:01 pm -> domingo 8:01 pm (America/Caracas). */
export function weekWindow(now) {
  const p = veParts(now);
  const afterCutoff = p.h > 20 || (p.h === 20 && p.mi >= 1);
  let daysBack = p.dow;
  if (p.dow === 0 && !afterCutoff) daysBack = 7;
  const ymd = addDaysYmd(p.y, p.m, p.d, -daysBack);
  const start = veWallToDate(ymd.y, ymd.m, ymd.d, 20, 1, 0);
  return { start, end: new Date(start.getTime() + 7 * 86400000) };
}

/* ------------------------- Agregaciones de Minute ------------------------- */

function sessionTimestamp(s) {
  const raw =
    s &&
    (s.recordedAt ||
      s.recorded_at ||
      s.createdAt ||
      s.created_at ||
      s.uploadedAt ||
      s.uploaded_at);
  const t = raw ? Date.parse(raw) : NaN;
  return Number.isFinite(t) ? t : null;
}

export function sessionReviewState(s) {
  const rs = String((s && (s.reviewStatus || s.review_status || s.status)) || "").trim().toLowerCase();
  if (["accepted", "approved", "aprobado", "aprobada"].includes(rs)) return "approved";
  if (["rejected", "flagged", "declined", "rechazado", "rechazada"].includes(rs)) return "rejected";
  const flag = (s && s.flag) || {};
  const verdict = String(flag.verdict || flag.reviewVerdict || "").toLowerCase();
  if (verdict === "approved" || verdict === "accepted") return "approved";
  if (verdict === "rejected" || verdict === "flagged") return "rejected";
  const cnt = Number(
    flag.flaggedVideoCount != null ? flag.flaggedVideoCount : flag.flagged_video_count,
  );
  if (Number.isFinite(cnt) && cnt > 0) return "rejected";
  if (Array.isArray(flag.reasons) && flag.reasons.length > 0) return "rejected";
  if (flag.flagged === true) return "rejected";
  return "pending";
}

function flagKnown(s) {
  const f = s && s.flag;
  if (!f || typeof f !== "object") return false;
  return (
    f.flaggedVideoCount != null ||
    f.flagged_video_count != null ||
    f.verdict != null ||
    f.reviewVerdict != null ||
    Array.isArray(f.reasons)
  );
}

async function enrichSessionFlags(cfg, tokenFor, sessions, since) {
  if (!cfg.maxFlagEnrich) return 0;
  const sinceMs = since.getTime();
  const targets = sessions
    .filter((s) => {
      const ts = sessionTimestamp(s);
      return (
        ts !== null &&
        ts >= sinceMs &&
        !flagKnown(s) &&
        Boolean(s && s.__orgKey) &&
        Boolean(s && (s.sessionId || s.id))
      );
    })
    .sort((a, b) => (sessionTimestamp(b) || 0) - (sessionTimestamp(a) || 0))
    .slice(0, cfg.maxFlagEnrich);

  let done = 0;
  for (const s of targets) {
    if (cfg.subrequestsUsed >= cfg.maxSubrequests - POST_MINUTE_RESERVE) break;
    const sid = s.sessionId || s.id;
    const res = await minuteGet(
      cfg,
      tokenFor(s),
      "/api/v1/organizations/" + encodeURIComponent(s.__orgKey) + "/sessions/" + encodeURIComponent(sid),
      { includeFlag: true },
      POST_MINUTE_RESERVE,
    );
    if (res.ok && res.data && res.data.flag) {
      s.flag = res.data.flag;
      done++;
    }
  }
  return done;
}

function mergeSessions(rows) {
  const map = new Map();
  for (const s of rows || []) {
    if (!s) continue;
    const id = s.sessionId || s.session_id || s.id;
    if (id) {
      if (!map.has(id)) map.set(id, s);
    } else {
      map.set(Symbol("session"), s);
    }
  }
  return Array.from(map.values());
}

export function summarizeMinute(sessions, start, end, nowMs = Date.now()) {
  const startMs = start.getTime();
  const endMs = Math.min(end.getTime(), nowMs + 60000);
  let ms = 0;
  let approvedMs = 0;
  let rejectedMs = 0;
  let pendingMs = 0;
  let videos = 0;
  let count = 0;
  let approvedCount = 0;
  let rejectedCount = 0;
  let pendingCount = 0;

  for (const s of sessions || []) {
    const ts = sessionTimestamp(s);
    if (ts === null || ts < startMs || ts >= endMs) continue;
    const dur =
      Number(
        s.totalDurationMs != null
          ? s.totalDurationMs
          : s.durationMs != null
          ? s.durationMs
          : s.duration_ms,
      ) || 0;
    const files = Number(s.fileCount != null ? s.fileCount : s.file_count) || 0;
    count++;
    ms += dur;
    videos += files;
    const state = sessionReviewState(s);
    if (state === "approved") {
      approvedMs += dur;
      approvedCount++;
    } else if (state === "rejected") {
      rejectedMs += dur;
      rejectedCount++;
    } else {
      pendingMs += dur;
      pendingCount++;
    }
  }

  return {
    recorded_hours: round4(ms / 3600000),
    approved_hours: round4(approvedMs / 3600000),
    rejected_hours: round4(rejectedMs / 3600000),
    pending_hours: round4(pendingMs / 3600000),
    sessions: count,
    videos,
    approved_sessions: approvedCount,
    rejected_sessions: rejectedCount,
    pending_sessions: pendingCount,
  };
}

/* --------------------- Tarifas, TTAI y conciliacion --------------------- */

export function normalizeOrg(org) {
  const v = String(org || "").trim().toLowerCase();
  if (v === "commercial" || v === "comercial") return "commercial";
  if (v === "residential" || v === "residencial") return "residential";
  return v || "other";
}

/**
 * Resuelve la tarifa por hora del agente.
 * Regla vigente: solo Comercial cobra $4.00/h (salvo override explicito
 * por correo en public.app_tarifas).
 */
export function resolveAgentRate(email, organization, tarifas = []) {
  const emailKey = normEmail(email);
  const org = normalizeOrg(organization);
  const active = (tarifas || []).filter((t) => t && t.activo !== false);

  const byEmailOrg = active.find(
    (t) =>
      t.scope_type === "email" &&
      normEmail(t.scope_value) === emailKey &&
      String(t.organization || "*").toLowerCase() === org,
  );
  if (byEmailOrg) {
    return {
      rate_usd: Number(byEmailOrg.tarifa_usd) || 0,
      label: byEmailOrg.etiqueta || (org === "commercial" ? "Comercial" : "TTAI"),
      source: "email_override",
    };
  }

  const byEmailAny = active.find(
    (t) =>
      t.scope_type === "email" &&
      normEmail(t.scope_value) === emailKey &&
      String(t.organization || "*").toLowerCase() === "*",
  );
  if (byEmailAny) {
    return {
      rate_usd: Number(byEmailAny.tarifa_usd) || 0,
      label: byEmailAny.etiqueta || (org === "commercial" ? "Comercial" : "TTAI"),
      source: "email_override",
    };
  }

  const byOrg = active.find(
    (t) => t.scope_type === "organization" && String(t.scope_value || "").toLowerCase() === org,
  );
  if (byOrg) {
    return {
      rate_usd: Number(byOrg.tarifa_usd) || 0,
      label: byOrg.etiqueta || (org === "commercial" ? "Comercial" : "TTAI Residencial"),
      source: "organization",
    };
  }

  const byDefault = active.find((t) => t.scope_type === "default");
  if (byDefault && org !== "commercial") {
    return {
      rate_usd: Number(byDefault.tarifa_usd) || 0,
      label: byDefault.etiqueta || "TTAI Base",
      source: "default",
    };
  }

  if (org === "commercial") {
    return { rate_usd: DEFAULT_COMMERCIAL_RATE, label: "Comercial", source: "fallback" };
  }
  if (org === "residential") {
    return { rate_usd: DEFAULT_BASE_RATE, label: "TTAI Residencial", source: "fallback" };
  }
  return { rate_usd: DEFAULT_BASE_RATE, label: "TTAI", source: "fallback" };
}

function ttaiRowDate(row) {
  if (row && row.recorded_date) return String(row.recorded_date).slice(0, 10);
  if (row && row.recorded_at) {
    const t = Date.parse(row.recorded_at);
    if (Number.isFinite(t)) return veYmd(new Date(t));
  }
  return null;
}

function ttaiRowMonth(row) {
  const d = ttaiRowDate(row);
  return d ? d.slice(0, 7) : null;
}

export function summarizeTtai(rows, email, tarifas = []) {
  let approvedHours = 0;
  let pendingHours = 0;
  let rejectedHours = 0;
  let approvedCount = 0;
  let pendingCount = 0;
  let rejectedCount = 0;
  let pendingAmount = 0;
  let lastSyncedAt = null;

  const groups = new Map();
  const safeSessions = [];

  for (const r of rows || []) {
    if (!r) continue;
    const hours = Number(r.hours) || 0;
    const status = String(r.status || "").toLowerCase();
    const org = normalizeOrg(r.organization);
    const rate = resolveAgentRate(r.collector_norm || email, org, tarifas);
    const date = ttaiRowDate(r);
    const amountExact = hours * rate.rate_usd;

    if (r.synced_at && (!lastSyncedAt || r.synced_at > lastSyncedAt)) {
      lastSyncedAt = r.synced_at;
    }

    if (status === "accepted" || status === "approved") {
      approvedHours += hours;
      approvedCount++;
      const gKey = `${org}:${rate.rate_usd}:${rate.label}`;
      let g = groups.get(gKey);
      if (!g) {
        g = {
          kind: "ttai",
          key: `ttai:${gKey}`,
          organization: org,
          label: rate.label,
          rate_usd: rate.rate_usd,
          hours: 0,
          sessions_count: 0,
          invite_codes: new Set(),
        };
        groups.set(gKey, g);
      }
      g.hours += hours;
      g.sessions_count++;
      if (r.invite_code) g.invite_codes.add(String(r.invite_code));
    } else if (status === "rejected" || status === "flagged") {
      rejectedHours += hours;
      rejectedCount++;
    } else {
      pendingHours += hours;
      pendingCount++;
      pendingAmount += amountExact;
    }

    // Solo campos seguros para el agente (nunca rate_usd ni amount_usd del partner).
    safeSessions.push({
      id: String(r.id || ""),
      recorded_date: date,
      recorded_at: r.recorded_at || null,
      accepted_at: r.accepted_at || null,
      hours: round4(hours),
      status: status === "accepted" || status === "approved"
        ? "accepted"
        : status === "rejected" || status === "flagged"
        ? "rejected"
        : "pending",
      organization: org,
      invite_code: r.invite_code || null,
      workplace: r.workplace || null,
      task: r.task || null,
      agent_rate_usd: rate.rate_usd,
      agent_rate_label: rate.label,
      agent_amount_usd: round2(amountExact),
    });
  }

  safeSessions.sort((a, b) => {
    const ta = a.recorded_at || (a.recorded_date ? a.recorded_date + "T00:00:00Z" : "");
    const tb = b.recorded_at || (b.recorded_date ? b.recorded_date + "T00:00:00Z" : "");
    return tb.localeCompare(ta);
  });

  const breakdown = Array.from(groups.values())
    .sort((a, b) => b.hours * b.rate_usd - a.hours * a.rate_usd)
    .map((g) => {
      const codes = Array.from(g.invite_codes).slice(0, 3).join(", ");
      const sesLabel = g.sessions_count === 1 ? "1 sesión aprobada" : `${g.sessions_count} sesiones aprobadas`;
      return {
        kind: "ttai",
        key: g.key,
        organization: g.organization,
        label: g.label,
        sublabel: codes ? `${sesLabel} · ${codes}` : sesLabel,
        hours: round4(g.hours),
        rate_usd: round2(g.rate_usd),
        amount_usd: round2(g.hours * g.rate_usd),
        sessions_count: g.sessions_count,
      };
    });

  return {
    approved_hours: round4(approvedHours),
    pending_hours: round4(pendingHours),
    rejected_hours: round4(rejectedHours),
    approved_sessions: approvedCount,
    pending_sessions: pendingCount,
    rejected_sessions: rejectedCount,
    total_sessions: safeSessions.length,
    pending_amount_usd: round2(pendingAmount),
    last_synced_at: lastSyncedAt,
    breakdown,
    sessions: safeSessions,
  };
}

export function buildFinanceSummary(ttaiSummary, manualRows = []) {
  const manualItems = (manualRows || []).map((m) => {
    const hours = Number(m.horas) || 0;
    const rate = Number(m.tarifa_usd) || 0;
    const amount = round2(hours * rate);
    return {
      kind: "manual",
      key: `manual:${m.id || `${m.fecha}:${hours}`}`,
      id: m.id || null,
      label: String(m.concepto || "Ajuste manual de horas").trim(),
      sublabel: m.fecha ? `Registro manual · ${m.fecha}` : "Registro manual",
      hours: round4(hours),
      rate_usd: round2(rate),
      amount_usd: amount,
      fecha: m.fecha || null,
      nota: m.nota || null,
    };
  });

  const ttaiAmount = round2(
    (ttaiSummary.breakdown || []).reduce((acc, line) => acc + (Number(line.amount_usd) || 0), 0),
  );
  const manualHours = round4(manualItems.reduce((acc, line) => acc + line.hours, 0));
  const manualAmount = round2(manualItems.reduce((acc, line) => acc + line.amount_usd, 0));
  const breakdown = [...(ttaiSummary.breakdown || []), ...manualItems];
  const totalUsd = round2(ttaiAmount + manualAmount);

  return {
    currency: "USD",
    ttai_approved_hours: round4(ttaiSummary.approved_hours || 0),
    ttai_pending_hours: round4(ttaiSummary.pending_hours || 0),
    ttai_amount_usd: ttaiAmount,
    ttai_pending_amount_usd: round2(ttaiSummary.pending_amount_usd || 0),
    manual_hours: manualHours,
    manual_amount_usd: manualAmount,
    payable_hours: round4((ttaiSummary.approved_hours || 0) + manualHours),
    total_usd: totalUsd,
    breakdown,
    manual_items: manualItems,
  };
}

export function buildValidation(minuteMonth, ttaiMonth, minuteOk, lastSyncedAt) {
  const mRec = round4((minuteMonth && minuteMonth.recorded_hours) || 0);
  const mApp = round4((minuteMonth && minuteMonth.approved_hours) || 0);
  const mPend = round4((minuteMonth && minuteMonth.pending_hours) || 0);
  const mRej = round4((minuteMonth && minuteMonth.rejected_hours) || 0);
  const tApp = round4((ttaiMonth && ttaiMonth.approved_hours) || 0);
  const tPend = round4((ttaiMonth && ttaiMonth.pending_hours) || 0);
  const diffApproved = round4(mApp - tApp);

  let status = "empty";
  let title = "Sin horas aprobadas en el mes";
  let detail = "Cuando haya sesiones aprobadas en el mes, aparecerán aquí para el cálculo del cobro.";

  if (!minuteOk) {
    status = "minute_offline";
    title = "No se pudo actualizar la actividad";
    detail =
      "No fue posible consultar la actividad en vivo en este momento.";
  } else if (mApp === 0 && tApp === 0) {
    if (mPend > 0 || tPend > 0) {
      status = "reviewing";
      title = "Sesiones en revisión";
      detail = "Tus horas grabadas aún están siendo revisadas antes de pasar a aprobadas.";
    }
  } else if (Math.abs(diffApproved) <= VALIDATION_TOLERANCE_HOURS) {
    status = "matched";
    title = "Validado · Todo esta sincronizado";
    detail = "";
  } else if (diffApproved > VALIDATION_TOLERANCE_HOURS) {
    status = "pending_sync";
    title = `Hay ${Math.abs(diffApproved).toFixed(2)} h pendientes de sincronización`;
    detail =
      "Las horas aprobadas se reflejarán en el siguiente ciclo de actualización.";
  } else {
    status = "ttai_ahead";
    title = `Hay ${Math.abs(diffApproved).toFixed(2)} h de diferencia entre registros`;
    detail =
      "El monto se actualizará cuando las fuentes estén sincronizadas.";
  }

  return {
    status,
    title,
    detail,
    tolerance_hours: VALIDATION_TOLERANCE_HOURS,
    minute_ok: Boolean(minuteOk),
    minute_recorded_hours: mRec,
    minute_approved_hours: mApp,
    minute_pending_hours: mPend,
    minute_rejected_hours: mRej,
    ttai_approved_hours: tApp,
    ttai_pending_hours: tPend,
    diff_approved_hours: diffApproved,
    last_synced_at: lastSyncedAt || null,
  };
}

function firstNameFrom(fullName, email) {
  const clean = String(fullName || "").trim();
  if (clean) return clean.split(/\s+/)[0];
  const local = normEmail(email).split("@")[0] || "Operador";
  const base = local.split("+")[0].split(/[._-]/)[0] || local;
  return base.charAt(0).toUpperCase() + base.slice(1);
}

/* --------------------------- Cuentas vinculadas --------------------------- */

const linkedQuery = (cfg) => (table, opts) => safeSb(cfg, table, opts);

/** Nombre del agente segun ttai_collector_alias (lo administra ByP). */
async function ttaiAliasName(cfg, email) {
  const escaped = email.replace(/\\/g, "\\\\").replace(/[%_]/g, "\\$&");
  const res = await safeSb(cfg, "ttai_collector_alias", {
    query: `?select=nombre&collector=ilike.${encodeURIComponent(escaped)}&activo=eq.true&limit=1`,
  });
  return (Array.isArray(res.data) && res.data[0] && res.data[0].nombre) || null;
}

function resolveLinked(cfg, email) {
  return resolveLinkedAccounts(linkedQuery(cfg), email, {
    fallbackName: (e) => ttaiAliasName(cfg, e),
  });
}

function minuteOrgList(profile) {
  const orgs = Array.isArray(profile && profile.organizations)
    ? profile.organizations
    : [];
  return orgs
    .map((o) => ({
      key: (o && (o.resourceKey || o.resource_key)) || "",
      name: (o && (o.name || o.displayName || o.title)) || "",
    }))
    .filter((o) => o.key);
}

/** Sesiones de una cuenta en sus organizaciones. */
async function readOrgSessions(cfg, token, orgs, { start, end }, reserve = 2) {
  const sessions = [];
  let orgsOk = 0;
  let error = null;
  for (const org of orgs) {
    const res = await minuteGet(
      cfg,
      token,
      "/api/v1/organizations/" + encodeURIComponent(org.key) + "/sessions",
      { start_date: start.toISOString(), end_date: end.toISOString() },
      reserve,
    );
    if (!res.ok) {
      if (!error) error = res.error || "Error consultando Minute";
      if (res.budgetExceeded) break;
      continue;
    }
    orgsOk++;
    const rows = res.data && Array.isArray(res.data.sessions) ? res.data.sessions : [];
    for (const s of rows) {
      if (s && typeof s === "object") {
        sessions.push({ ...s, __orgKey: org.key, __orgName: org.name });
      }
    }
  }
  return { sessions, orgsOk, error };
}

/** Lee las demas cuentas de Minute de la persona con su clave guardada. */
function readLinkedAccounts(cfg, linked, range) {
  const reserve = POST_MINUTE_RESERVE;
  return readSiblingAccounts(linkedQuery(cfg), linked, {
    signIn: (email, password) => firebaseSignIn(cfg, email, password, reserve),
    readAccount: async (token) => {
      const me = await minuteGet(cfg, token, "/api/v1/users/me", {}, reserve);
      if (!me.ok) return { ok: false, error: me.error };
      const orgs = minuteOrgList(me.data);
      const read = await readOrgSessions(cfg, token, orgs, range, reserve);
      // Una lectura parcial daria menos horas de las reales sin avisar.
      return { ok: !read.error, orgs, sessions: read.sessions };
    },
  });
}

/* --------------------------- Builder del panel --------------------------- */

async function loadDashboard(cfg, auth, requestedMonth) {
  const now = new Date();
  const currentMonthKey = veMonthKey(now);
  const monthKey = parseMonthKey(requestedMonth, now);
  const isCurrentMonth = monthKey === currentMonthKey;
  const mWin = monthWindowForKey(monthKey);
  const dWin = dayWindow(now);
  const wWin = weekWindow(now);

  const email = normEmail(auth.email);

  // 1. Persona detras del correo: nombre canonico y todos sus correos
  //    vinculados. El panel es de la persona, no del correo de entrada.
  const linked = await resolveLinked(cfg, email);
  const alias = linked.alias;
  const linkedEmails = linked.emails;
  let fullName =
    linked.canonical || (alias && String(alias.podio_agent || "").trim()) || null;
  const datoVinculado = (campo) =>
    (alias && alias[campo]) || (linked.aliases.find((a) => a[campo]) || {})[campo] || null;
  const empresa = datoVinculado("empresa");
  const telefono = datoVinculado("telefono");
  const emailInFilter = encodeURIComponent(postgrestIn(linkedEmails));

  // 2. Consultas en paralelo a Supabase (solo columnas seguras).
  const [ttaiRes, manualRes, tarifasRes] = await Promise.all([
    safeSb(cfg, "ttai_new_codes_sessions", {
      query:
        `?select=id,collector_norm,recorded_at,recorded_date,uploaded_date,accepted_at,hours,status,organization,invite_code,workplace,task,synced_at` +
        `&collector_norm=${emailInFilter}&order=recorded_at.desc.nullslast&limit=500`,
    }),
    safeSb(cfg, "app_horas_manuales", {
      query:
        `?select=id,email_norm,mes,fecha,horas,tarifa_usd,concepto,nota` +
        `&email_norm=${emailInFilter}&activo=eq.true&order=fecha.desc,created_at.desc&limit=200`,
    }),
    safeSb(cfg, "app_tarifas", {
      query: `?select=scope_type,scope_value,organization,tarifa_usd,etiqueta,activo&activo=eq.true&limit=200`,
    }),
  ]);

  const allTtaiRows = Array.isArray(ttaiRes.data) ? ttaiRes.data : [];
  const allManualRows = Array.isArray(manualRes.data) ? manualRes.data : [];
  const tarifas = Array.isArray(tarifasRes.data) ? tarifasRes.data : [];
  const supabaseOk = Boolean(cfg.hasSupabase && !ttaiRes.error);
  // Una tarifa propia por correo vale para la persona, entre con el que entre.
  const rateEmail =
    linkedEmails.find((e) =>
      tarifas.some(
        (t) => t.activo !== false && t.scope_type === "email" && normEmail(t.scope_value) === e,
      ),
    ) || email;

  // Meses disponibles (siempre incluye el mes actual y el seleccionado).
  const monthSet = new Set([currentMonthKey, monthKey]);
  for (const r of allTtaiRows) {
    const mk = ttaiRowMonth(r);
    if (mk) monthSet.add(mk);
  }
  for (const m of allManualRows) {
    if (m && m.mes) monthSet.add(String(m.mes));
  }
  const availableMonths = Array.from(monthSet).sort((a, b) => b.localeCompare(a));

  const monthTtaiRows = allTtaiRows.filter((r) => ttaiRowMonth(r) === monthKey);
  const monthManualRows = allManualRows.filter((m) => String(m.mes || "") === monthKey);

  // 3. Consulta en vivo a Minute API.
  const emptyBucket = {
    recorded_hours: 0,
    approved_hours: 0,
    rejected_hours: 0,
    pending_hours: 0,
    sessions: 0,
    videos: 0,
    approved_sessions: 0,
    rejected_sessions: 0,
    pending_sessions: 0,
  };

  let minuteOk = false;
  let minuteComplete = false;
  let minuteError = null;
  let minuteOrgs = [];
  let minuteProfileName = null;
  let minuteMonth = { ...emptyBucket };
  let minuteWeek = isCurrentMonth ? { ...emptyBucket } : null;
  let minuteDay = isCurrentMonth ? { ...emptyBucket } : null;
  let minuteSessions = [];
  let minuteSessionsSource = "none";
  let minuteSessionsTruncated = false;
  let dailyHistory = [];

  const historyStart = new Date(now.getTime() - 8 * 86400000);
  const fetchStart = new Date(
    Math.min(
      mWin.start.getTime() - 86400000,
      isCurrentMonth ? historyStart.getTime() : mWin.start.getTime() - 86400000,
    ),
  );
  const fetchEnd = new Date(Math.min(now.getTime(), mWin.end.getTime() + 86400000));
  const range = { start: fetchStart, end: fetchEnd };

  // Cuenta con la que se entro.
  let own = null;
  const me = await minuteGet(cfg, auth.idToken, "/api/v1/users/me", {}, 4);
  if (me.ok && me.data) {
    const profile = me.data;
    minuteProfileName = profile.displayName || profile.name || profile.fullName || null;
    if (!fullName && minuteProfileName) fullName = String(minuteProfileName).trim();
    minuteOrgs = minuteOrgList(profile);
    if (minuteOrgs.length) {
      own = await readOrgSessions(cfg, auth.idToken, minuteOrgs, range);
      minuteError = own.error;
    } else {
      minuteError = "Tu cuenta de Minute no tiene organizaciones activas.";
    }
  } else {
    minuteError = (me && me.error) || "No se pudo consultar tu perfil en Minute.";
  }

  // Produccion de la persona = suma de todas sus cuentas de Minute. Si la de
  // entrada no se puede leer (p. ej. Minute la deshabilito), se muestran las
  // demas con un aviso: el panel no depende de con cual se entro.
  const ownOk = Boolean(own && own.orgsOk > 0);
  const siblings = await readLinkedAccounts(cfg, linked, range);
  const accounts = [
    ...(ownOk ? [{ email, token: auth.idToken, orgs: minuteOrgs, sessions: own.sessions }] : []),
    ...siblings.accounts,
  ];
  if (accounts.length) {
    minuteOk = true;
    minuteError = linkedWarning([...(ownOk ? [] : [email]), ...siblings.unavailable]) || own?.error;
    minuteComplete = !minuteError;
    const tokens = new Map(accounts.map((a) => [a.email, a.token]));
    minuteOrgs = Array.from(
      new Map(accounts.flatMap((a) => a.orgs).map((o) => [o.key, o])).values(),
    );
    const sessions = mergeSessions(
      accounts.flatMap((a) => a.sessions.map((s) => ({ ...s, __account: a.email }))),
    );
    const enrichSince = isCurrentMonth ? wWin.start : mWin.start;
    await enrichSessionFlags(cfg, (s) => tokens.get(s.__account), sessions, enrichSince);

    const monthStartMs = mWin.start.getTime();
    const monthEndMs = Math.min(mWin.end.getTime(), now.getTime() + 60000);
    const monthSessionRows = sessions
      .filter((s) => {
        const timestamp = sessionTimestamp(s);
        return timestamp !== null && timestamp >= monthStartMs && timestamp < monthEndMs;
      })
      .map((s) => {
        const timestamp = sessionTimestamp(s);
        const durationMs = Number(s.totalDurationMs ?? s.durationMs ?? s.duration_ms) || 0;
        return {
          account: s.__account,
          id: String(s.sessionId || s.session_id || s.id || `${timestamp}:${durationMs}`),
          recorded_at: timestamp ? new Date(timestamp).toISOString() : null,
          recorded_date: timestamp ? veYmd(new Date(timestamp)) : null,
          task: String(s.taskName || s.task || s.title || s.workplace || "Sesión Minute").slice(0, 180),
          workplace: String(s.workplace || s.organizationName || s.__orgName || "").slice(0, 120),
          organization: String(s.__orgName || "").slice(0, 120),
          duration_seconds: Math.max(0, Math.round(durationMs / 1000)),
          videos: Math.max(0, Number(s.fileCount ?? s.file_count) || 0),
          status: sessionReviewState(s),
          synced_at: now.toISOString(),
        };
      })
      .sort((a, b) => String(b.recorded_at || "").localeCompare(String(a.recorded_at || "")));
    minuteSessionsTruncated = monthSessionRows.length > 300;
    const visibles = monthSessionRows.slice(0, 300);
    minuteSessions = visibles.map(({ account, ...row }) => row);
    minuteSessionsSource = "live";
    // La copia se guarda por cuenta: cada sesion pertenece a un solo correo.
    await Promise.all(
      accounts.map((a) => {
        const rows = visibles
          .filter((row) => row.account === a.email)
          .map(({ account, ...row }) => row);
        if (!rows.length && a.email !== email) return null;
        return safeSb(cfg, "rpc/minute_app_sessions_sync", {
          method: "POST",
          body: { p_email: a.email, p_rows: rows },
          reserve: a.email === email ? 1 : POST_MINUTE_RESERVE - 1,
        });
      }),
    );

    const nowMs = now.getTime();
    minuteMonth = summarizeMinute(sessions, mWin.start, mWin.end, nowMs);
    if (isCurrentMonth) {
      minuteWeek = summarizeMinute(sessions, wWin.start, wWin.end, nowMs);
      minuteDay = summarizeMinute(sessions, dWin.start, dWin.end, nowMs);

      const pNow = veParts(now);
      for (let i = 6; i >= 0; i--) {
        const ymd = addDaysYmd(pNow.y, pNow.m, pNow.d, -i);
        const hs = veWallToDate(ymd.y, ymd.m, ymd.d, 0, 0, 0);
        const he = new Date(hs.getTime() + 86400000);
        const w = summarizeMinute(sessions, hs, he, nowMs);
        dailyHistory.push({
          fecha: ymd.y + "-" + pad2(ymd.m) + "-" + pad2(ymd.d),
          recorded_hours: round2(w.recorded_hours),
          approved_hours: round2(w.approved_hours),
          rejected_hours: round2(w.rejected_hours),
          pending_hours: round2(w.pending_hours),
          sessions: w.sessions,
        });
      }
    } else {
      // Mes historico: ultimos 7 dias del mes seleccionado con actividad (o ultimos 7).
      const daysInMonth = new Date(Date.UTC(mWin.y, mWin.m, 0)).getUTCDate();
      const allDays = [];
      for (let d = 1; d <= daysInMonth; d++) {
        const hs = veWallToDate(mWin.y, mWin.m, d, 0, 0, 0);
        const he = new Date(hs.getTime() + 86400000);
        const w = summarizeMinute(sessions, hs, he, nowMs);
        allDays.push({
          fecha: mWin.y + "-" + pad2(mWin.m) + "-" + pad2(d),
          recorded_hours: round2(w.recorded_hours),
          approved_hours: round2(w.approved_hours),
          rejected_hours: round2(w.rejected_hours),
          pending_hours: round2(w.pending_hours),
          sessions: w.sessions,
        });
      }
      const activeDays = allDays.filter((d) => d.recorded_hours > 0);
      dailyHistory = activeDays.length ? activeDays.slice(-10) : allDays.slice(-7);
    }
  }

  if (!fullName && auth.displayName) fullName = String(auth.displayName).trim();

  // Si Minute falla, el panel puede mostrar los metadatos guardados en el último
  // inicio de sesión correcto. No se usa esa copia para calcular horas ni pagos:
  // los totales permanecen marcados como no disponibles.
  if (!minuteOk && cfg.hasSupabase) {
    const cached = await Promise.all(
      linkedEmails.map((e) =>
        safeSb(cfg, "rpc/minute_app_sessions_read", {
          method: "POST",
          body: { p_email: e, p_month: monthKey },
          reserve: POST_MINUTE_RESERVE,
        }),
      ),
    );
    const cachedRows = mergeSessions(cached.flatMap((r) => (Array.isArray(r.data) ? r.data : [])))
      .sort((a, b) => String(b.recorded_at || "").localeCompare(String(a.recorded_at || "")))
      .slice(0, 300);
    if (cachedRows.length) {
      minuteSessions = cachedRows.map((row) => ({
        id: String(row.id || ""),
        recorded_at: row.recorded_at || null,
        task: String(row.task || "Sesión Minute"),
        workplace: String(row.workplace || row.organization || ""),
        organization: String(row.organization || ""),
        duration_seconds: Math.max(0, Number(row.duration_seconds) || 0),
        videos: Math.max(0, Number(row.videos) || 0),
        status: ["approved", "pending", "rejected"].includes(row.status) ? row.status : "pending",
        synced_at: row.synced_at || null,
      }));
      minuteSessionsSource = "cached";
      minuteSessionsTruncated = cachedRows.length >= 300;
    }
  }

  // 4. Si Minute no estuvo disponible, rellenar dailyHistory desde TTAI para no dejar grafica vacia.
  if (!minuteOk) {
    const byDate = new Map();
    for (const r of monthTtaiRows) {
      const dt = ttaiRowDate(r);
      if (!dt) continue;
      const cur = byDate.get(dt) || {
        fecha: dt,
        recorded_hours: 0,
        approved_hours: 0,
        rejected_hours: 0,
        pending_hours: 0,
        sessions: 0,
      };
      const h = Number(r.hours) || 0;
      const st = String(r.status || "").toLowerCase();
      cur.recorded_hours += h;
      if (st === "accepted" || st === "approved") cur.approved_hours += h;
      else if (st === "rejected" || st === "flagged") cur.rejected_hours += h;
      else cur.pending_hours += h;
      cur.sessions++;
      byDate.set(dt, cur);
    }
    dailyHistory = Array.from(byDate.values())
      .sort((a, b) => a.fecha.localeCompare(b.fecha))
      .slice(-10)
      .map((d) => ({
        ...d,
        recorded_hours: round2(d.recorded_hours),
        approved_hours: round2(d.approved_hours),
        rejected_hours: round2(d.rejected_hours),
        pending_hours: round2(d.pending_hours),
      }));
  }

  // 5. Resumen TTAI (mes, semana, hoy).
  const ttaiMonth = summarizeTtai(monthTtaiRows, rateEmail, tarifas);
  let ttaiWeek = null;
  let ttaiDay = null;
  if (isCurrentMonth) {
    const weekStartMs = wWin.start.getTime();
    const weekEndMs = wWin.end.getTime();
    const weekRows = allTtaiRows.filter((r) => {
      if (r.recorded_at) {
        const t = Date.parse(r.recorded_at);
        if (Number.isFinite(t)) return t >= weekStartMs && t < weekEndMs;
      }
      const d = ttaiRowDate(r);
      return Boolean(d && d >= veYmd(wWin.start) && d <= dWin.ymd);
    });
    const dayRows = allTtaiRows.filter((r) => ttaiRowDate(r) === dWin.ymd);
    ttaiWeek = summarizeTtai(weekRows, rateEmail, tarifas);
    ttaiDay = summarizeTtai(dayRows, rateEmail, tarifas);
  }

  // "Registros aprobados" del panel de sincronización = EmpowerLink (scraper
  // `daily_podio`) + TTAI New Codes (`equipo_ttai`) + FieldMotion
  // (`equipo_fieldmotion`), leídos de Supabase. Se compara contra Minute en vivo.
  const registrosFuentes = await fetchRegistrosAprobadosMes(cfg, {
    name: fullName,
    emails: linkedEmails,
    month: monthKey,
  });
  const registros =
    registrosFuentes.approved_hours > 0
      ? {
          ...ttaiMonth,
          approved_hours: registrosFuentes.approved_hours,
          last_synced_at: registrosFuentes.last_synced_at || ttaiMonth.last_synced_at,
        }
      : ttaiMonth;

  let finance = buildFinanceSummary(ttaiMonth, monthManualRows);
  const validation = buildValidation(minuteMonth, registros, minuteOk, registros.last_synced_at);

  // Podio comparte únicamente el resumen, sin publicar correos ni sesiones.
  // Un alias creado a partir del nombre editable de Minute no es un vínculo válido.
  if (minuteComplete && linked.canonical) {
    await safeSb(cfg, "podio_minute_monthly", {
      method: "POST",
      query: "?on_conflict=nombre,mes",
      prefer: "resolution=merge-duplicates",
      reserve: 9, // Consultas necesarias del cálculo residencial.
      body: {
        nombre: linked.canonical.trim().toLowerCase(),
        mes: `${monthKey}-01`,
        recorded_hours: minuteMonth.recorded_hours,
        approved_hours: minuteMonth.approved_hours,
        rejected_hours: minuteMonth.rejected_hours,
        pending_hours: Math.max(minuteMonth.pending_hours, ttaiMonth.pending_hours),
        synced_at: now.toISOString(),
      },
    });
  }

  // El cálculo residencial de Podio manda para agentes vinculados al roster.
  // Las sesiones comerciales conservan el cálculo y la tarifa existentes.
  const hasCommercial = ttaiMonth.sessions.some((s) => s.organization === "commercial");
  const isCommercialEmpresa = Boolean(empresa && !/residential|residencial/i.test(String(empresa)));
  const hasResidential = ttaiMonth.sessions.some((s) => s.organization === "residential") ||
    /residential|residencial/i.test(String(empresa || "")) ||
    minuteOrgs.some((org) => /residential|residencial/i.test(`${org.name} ${org.key}`)) ||
    (Boolean(linked.canonical) && !isCommercialEmpresa);
  let podioPayout = null;
  if (hasResidential) {
    try {
      podioPayout = await fetchPodioResidentialPayout(cfg, {
        email,
        linkedEmails,
        name: fullName,
        month: monthKey,
      });
    } catch (error) {
      console.warn("[aitrainer-app] no se pudo conciliar el pago residencial con Podio:", error?.message || error);
      podioPayout = { status: "unavailable" };
    }
  }

  if (hasResidential && podioPayout?.status === "matched") {
    const commercialRows = monthTtaiRows.filter((row) => String(row.organization || "").toLowerCase() === "commercial");
    const commercialSummary = summarizeTtai(commercialRows, rateEmail, tarifas);
    const commercialFinance = buildFinanceSummary(
      commercialSummary,
      hasCommercial ? monthManualRows : [],
    );
    const residentialLine = {
      kind: "ttai",
      key: `podio:${monthKey}`,
      label: "Monto calculado",
      sublabel: `${podioPayout.tier === 2 ? "Tier 2" : podioPayout.tier === 0 ? "Tier 0" : "Tier 1"} · ${monthKey}`,
      hours: round4(podioPayout.horas),
      rate_usd: podioPayout.horas > 0 ? round2(podioPayout.total_usd / podioPayout.horas) : podioPayout.tarifa_usd,
      amount_usd: podioPayout.total_usd,
    };
    finance = {
      ...finance,
      ttai_approved_hours: round4(podioPayout.horas + commercialSummary.approved_hours),
      ttai_amount_usd: round2(podioPayout.pago_horas_usd + commercialSummary.ttai_amount_usd),
      manual_hours: hasCommercial ? commercialFinance.manual_hours : 0,
      manual_amount_usd: hasCommercial ? commercialFinance.manual_amount_usd : 0,
      payable_hours: round4(podioPayout.horas + commercialFinance.payable_hours),
      total_usd: round2(podioPayout.total_usd + commercialFinance.total_usd),
      breakdown: [residentialLine, ...commercialFinance.breakdown],
      manual_items: hasCommercial ? commercialFinance.manual_items : [],
      payout_status: "podio",
    };
  } else if (hasResidential && podioPayout && podioPayout.status !== "not_in_podio") {
    // No sustituir el cálculo de Podio por una estimación app_tarifas si la
    // ficha existe pero falta alguna fuente necesaria para una cifra autoritativa.
    finance = { ...finance, total_usd: 0, breakdown: [], payout_status: "podio_unavailable" };
  } else {
    finance = { ...finance, payout_status: "standard" };
  }

  const primaryRate = hasResidential && podioPayout?.status === "matched"
    ? { rate_usd: podioPayout.tarifa_usd, label: "Tarifa principal" }
    : hasResidential && podioPayout && podioPayout.status !== "not_in_podio"
      ? { rate_usd: null, label: "Tarifa no disponible" }
      : resolveAgentRate(rateEmail, hasCommercial ? "commercial" : "residential", tarifas);

  return {
    generated_at: now.toISOString(),
    month: monthKey,
    current_month: currentMonthKey,
    is_current_month: isCurrentMonth,
    available_months: availableMonths,
    user: {
      email,
      first_name: firstNameFrom(fullName, email),
      full_name: fullName || firstNameFrom(null, email),
      has_alias: Boolean(alias && alias.podio_agent),
      empresa,
      telefono,
      linked_emails: linkedEmails,
      organizations: minuteOrgs.map((o) => o.name || o.key),
      primary_rate_usd: primaryRate.rate_usd,
      primary_rate_label: primaryRate.label,
    },
    minute: {
      ok: minuteOk,
      error: minuteError,
      month: minuteMonth,
      week: minuteWeek,
      day: minuteDay,
      daily_history: dailyHistory,
      sessions: minuteSessions,
      sessions_source: minuteSessionsSource,
      sessions_truncated: minuteSessionsTruncated,
    },
    ttai: {
      ok: supabaseOk,
      month: {
        approved_hours: ttaiMonth.approved_hours,
        pending_hours: ttaiMonth.pending_hours,
        rejected_hours: ttaiMonth.rejected_hours,
        approved_sessions: ttaiMonth.approved_sessions,
        pending_sessions: ttaiMonth.pending_sessions,
        rejected_sessions: ttaiMonth.rejected_sessions,
        total_sessions: ttaiMonth.total_sessions,
        pending_amount_usd: ttaiMonth.pending_amount_usd,
        last_synced_at: ttaiMonth.last_synced_at,
      },
      week: ttaiWeek
        ? {
            approved_hours: ttaiWeek.approved_hours,
            pending_hours: ttaiWeek.pending_hours,
            rejected_hours: ttaiWeek.rejected_hours,
            approved_sessions: ttaiWeek.approved_sessions,
            pending_sessions: ttaiWeek.pending_sessions,
          }
        : null,
      day: ttaiDay
        ? {
            approved_hours: ttaiDay.approved_hours,
            pending_hours: ttaiDay.pending_hours,
            rejected_hours: ttaiDay.rejected_hours,
            approved_sessions: ttaiDay.approved_sessions,
            pending_sessions: ttaiDay.pending_sessions,
          }
        : null,
      sessions: ttaiMonth.sessions,
    },
    validation,
    finance,
  };
}

/* --------------------------- Metodo de pago --------------------------- */

function normalizarNombre(nombre) {
  return String(nombre || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function normalizeBinanceId(value) {
  return String(value || "").replace(/[\s-]+/g, "").trim();
}

function validateBinanceId(value) {
  const id = normalizeBinanceId(value);
  if (!id) return "Ingresa tu Binance ID.";
  if (id.length < 6) return "Tu Binance ID es demasiado corto. Verifícalo en la app de Binance.";
  if (!/^[a-zA-Z0-9@._-]+$/.test(id)) {
    return "El Binance ID solo puede tener letras, números y el símbolo @.";
  }
  return null;
}

function maskBinanceId(value) {
  const id = normalizeBinanceId(value);
  return id ? "******* " + id.slice(-4) : null;
}

function paymentView(row, source) {
  if (!row) {
    return {
      encontrado: false,
      metodo: "binance",
      tiene_dato: false,
      falta: true,
      binance_id: null,
      binance_masked: null,
      estado: null,
      locked: false,
      source: null,
      updated_at: null,
    };
  }
  const binance = normalizeBinanceId(row.binance_id);
  return {
    encontrado: true,
    metodo: "binance",
    tiene_dato: Boolean(binance),
    falta: !binance,
    binance_id: binance || null,
    binance_masked: maskBinanceId(binance),
    estado: row.estado || row.status || row.pago_status || null,
    locked: Boolean(row.locked),
    source: source || row.__tabla || null,
    updated_at: row.updated_at || null,
  };
}

function commercialPaymentView(row) {
  if (!row) {
    return {
      encontrado: false,
      metodo: "binance",
      tiene_dato: false,
      falta: true,
      binance_id: null,
      binance_masked: null,
      estado: null,
      locked: false,
      source: null,
      updated_at: null,
    };
  }
  const pago = row.pago && typeof row.pago === "object" ? row.pago : {};
  const binance = normalizeBinanceId(pago.binanceId || pago.binance_id);
  return {
    encontrado: true,
    metodo: "binance",
    tiene_dato: Boolean(binance),
    falta: !binance,
    binance_id: binance || null,
    binance_masked: maskBinanceId(binance),
    estado: pago.status || pago.estado || null,
    locked: false,
    source: "leads_empresas_ia",
    updated_at: row.updated_at || null,
  };
}

const PAY_T1_SELECT =
  "nombre,id,participante_id,email,correo_institucional,binance_id,status,skipped,locked,updated_at";
const PAY_T2_SELECT =
  "id,full_name,email,binance_id,pago_status,payment_skipped,locked,updated_at";

function fallbackNameFromEmail(email) {
  const local = normEmail(email).split("@")[0] || "Contributor";
  const words = local.split(/[._+-]+/).filter(Boolean);
  const name = words
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ")
    .trim();
  return name.length >= 2 ? name : "Contributor";
}

async function collectIdentityNames(cfg, auth, linked) {
  const emailKey = normEmail(auth && auth.email);
  const names = [];
  const push = (n) => {
    const limpio = String(n || "").replace(/\s+/g, " ").trim();
    const key = normalizarNombre(limpio);
    if (!key) return;
    if (names.some((x) => normalizarNombre(x) === key)) return;
    names.push(limpio);
  };
  if (!emailKey) return names;

  push(linked.canonical);
  if (linked.alias) push(linked.alias.podio_agent);

  if (auth && auth.idToken) {
    const me = await minuteGet(cfg, auth.idToken, "/api/v1/users/me", {}, 3);
    if (me.ok && me.data) {
      push(me.data.displayName || me.data.name || me.data.fullName);
    }
  }
  push(auth && auth.displayName);

  const rpc = await safeSb(cfg, "rpc/eod_identity_names", {
    method: "POST",
    body: { p_email: emailKey },
    reserve: 2,
  });
  if (Array.isArray(rpc.data)) {
    const rows = [...rpc.data].sort(
      (a, b) => (Number(a && a.prioridad) || 99) - (Number(b && b.prioridad) || 99),
    );
    for (const r of rows) push(typeof r === "string" ? r : r && r.nombre);
  }

  if (linked.alias) push(await ttaiAliasName(cfg, emailKey));

  const recruits = await safeSb(cfg, "recruits", {
    query: `?select=full_name&email=eq.${encodeURIComponent(emailKey)}&limit=3`,
  });
  if (Array.isArray(recruits.data)) recruits.data.forEach((r) => push(r.full_name));

  if (!names.length) push(fallbackNameFromEmail(emailKey));
  return names;
}

function dedupeCandidates(rows) {
  const seen = new Set();
  const out = [];
  for (const r of rows) {
    if (!r) continue;
    const key = `${r.__tabla}:${r.id || r.nombre || r.full_name || r.email || ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(r);
  }
  return out;
}

async function fetchAgentPaymentRow(cfg, linked, names) {
  const candidates = [];
  const enCorreos = linkedInFilter(linked.emails);

  // Con varias cuentas manda la ficha de la persona, no la del correo usado.
  if (linked.multiple) {
    const own = await safeSb(cfg, "equipo_empowerlink", {
      query: `?select=${PAY_T1_SELECT}&nombre=eq.${encodeURIComponent(linked.canonical)}&limit=1`,
    });
    for (const r of Array.isArray(own.data) ? own.data : []) {
      candidates.push({ ...r, __tabla: "equipo_empowerlink" });
    }
  }

  const t1 = await safeSb(cfg, "equipo_empowerlink", {
    query:
      `?select=${PAY_T1_SELECT}` +
      `&or=(email.${enCorreos},correo_institucional.${enCorreos})&order=nombre.asc&limit=5`,
  });
  for (const r of Array.isArray(t1.data) ? t1.data : []) {
    candidates.push({ ...r, __tabla: "equipo_empowerlink" });
  }

  const t2 = await safeSb(cfg, "equipo_tier2", {
    query: `?select=${PAY_T2_SELECT}&email=${enCorreos}&order=email.asc&limit=5`,
  });
  for (const r of Array.isArray(t2.data) ? t2.data : []) {
    candidates.push({ ...r, __tabla: "equipo_tier2" });
  }

  const nameList = (names || [])
    .map((n) => String(n || "").replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const nameKeys = new Set(nameList.map(normalizarNombre).filter(Boolean));

  if (nameList.length) {
    const t1n = await safeSb(cfg, "equipo_empowerlink", {
      query: `?select=${PAY_T1_SELECT}&nombre=${encodeURIComponent(postgrestIn(nameList))}&limit=10`,
    });
    for (const r of Array.isArray(t1n.data) ? t1n.data : []) {
      candidates.push({ ...r, __tabla: "equipo_empowerlink" });
    }

    const t2n = await safeSb(cfg, "equipo_tier2", {
      query: `?select=${PAY_T2_SELECT}&status=eq.complete&limit=1000`,
    });
    for (const r of Array.isArray(t2n.data) ? t2n.data : []) {
      if (nameKeys.has(normalizarNombre(r.full_name))) {
        candidates.push({ ...r, __tabla: "equipo_tier2" });
      }
    }
  }

  const rows = dedupeCandidates(candidates);
  if (!rows.length) return null;
  return (
    rows.find((r) => normalizeBinanceId(r.binance_id)) ||
    rows.find((r) => r.__tabla === "equipo_empowerlink") ||
    rows[0]
  );
}

async function syncAgentPaymentLink(cfg, row, email) {
  const emailKey = normEmail(email);
  if (!row || !emailKey) return row;
  const isT2 = row.__tabla === "equipo_tier2";
  const nombre = String((isT2 ? row.full_name : row.nombre) || "").trim();

  if (!isT2 && row.nombre && !String(row.email || "").trim()) {
    const res = await safeSb(cfg, "equipo_empowerlink", {
      method: "PATCH",
      query: `?nombre=eq.${encodeURIComponent(row.nombre)}&select=${PAY_T1_SELECT}`,
      body: { email: emailKey },
      prefer: "return=representation",
    });
    const updated = Array.isArray(res.data) ? res.data[0] : res.data;
    if (updated) row = { ...updated, __tabla: "equipo_empowerlink" };
  }

  if (nombre) {
    await safeSb(cfg, "eod_agent_aliases", {
      method: "POST",
      query: "?on_conflict=minute_email",
      body: { minute_email: emailKey, podio_agent: nombre, note: "aitrainer app" },
      prefer: "resolution=ignore-duplicates",
    });
  }
  return row;
}

async function createAgentPaymentRow(cfg, nombre, linked) {
  const emailKey = linked.email;
  const cleanName = String(nombre || "").replace(/\s+/g, " ").trim() || fallbackNameFromEmail(emailKey);
  try {
    const res = await sb(cfg, "equipo_empowerlink", {
      method: "POST",
      query: `?select=${PAY_T1_SELECT}`,
      body: {
        nombre: cleanName,
        email: emailKey,
        status: "pending",
        skipped: false,
        origen: "equipo",
        fuente: "aitrainer-app",
      },
      prefer: "return=representation",
    });
    const row = Array.isArray(res.data) ? res.data[0] : res.data;
    if (!row) throw new Error("Supabase no devolvio la ficha creada");
    return { ...row, __tabla: "equipo_empowerlink" };
  } catch (e) {
    const again = await fetchAgentPaymentRow(cfg, linked, [cleanName]);
    if (again) return again;
    throw e;
  }
}

async function resolveAgentPaymentTarget(cfg, auth, linked) {
  const names = await collectIdentityNames(cfg, auth, linked);
  let row = await fetchAgentPaymentRow(cfg, linked, names);
  if (!row) row = await createAgentPaymentRow(cfg, names[0], linked);
  row = await syncAgentPaymentLink(cfg, row, linked.email);
  return row;
}

/** Ficha comercial de la persona (cualquiera de sus correos), si existe. */
async function fetchCommercialLead(cfg, linked) {
  const lead = await safeSb(cfg, "leads_empresas_ia", {
    query:
      `?select=id,email,pago,updated_at&email=${linkedInFilter(linked.emails)}` +
      `&order=updated_at.desc.nullslast,id.asc&limit=1`,
  });
  return (Array.isArray(lead.data) && lead.data[0]) || null;
}

const CONTRATO_URL_FIELDMOTION = "https://bypsolutionsbpo.com/aitrainer/vincular/";
const CONTRATO_URL_TTAI = "https://bypsolutionsbpo.com/aitrainer/registro/";
const EMPOWERLINK_DEFAULT = "https://app.empowerlinkbpo.com/validacion.html?org=EQUIPO-DANIELA";
/** Mismo mapeo que aitrainer/apply/fallbackUrls.ts (tier1Url por supervisor). */
const EMPOWERLINK_POR_ALIAS = {
  francisco: "https://app.empowerlinkbpo.com/validacion.html?org=TEAM-FRANCISCO",
  carian: "https://app.empowerlinkbpo.com/validacion.html?org=EQUIPO-CARIAN",
  daniela: "https://app.empowerlinkbpo.com/validacion.html?org=EQUIPO-DANIELA",
  doris: "https://app.empowerlinkbpo.com/validacion.html?org=DORIS",
  david: "https://app.empowerlinkbpo.com/validacion.html?org=DAVID",
  paola: "https://app.empowerlinkbpo.com/validacion.html?org=PAOLA",
  raquel: "https://app.empowerlinkbpo.com/validacion.html?org=RAQUEL",
  gledys: "https://app.empowerlinkbpo.com/validacion.html?org=GLEDYS",
  ana: "https://app.empowerlinkbpo.com/validacion.html?org=TEAM-ANA",
};

const EMPOWERLINK_APP = "https://app.empowerlinkbpo.com/app";
/**
 * Pasos reales del onboarding de EmpowerLink (evidencia en emp.html: cita,
 * capacitacion, examen y firma son paginas propias del portal). Son los enlaces
 * directos que se entregan al agente: no existe un token de sesion ajeno que
 * permita entrar "ya autenticado" — EmpowerLink confirma el correo por correo —
 * asi que el enlace corto es lo mas cerca de "aterrizar en el paso".
 */
const EMPOWERLINK_ONB = "https://app.empowerlinkbpo.com/";
const EMPOWERLINK_PASOS = {
  app: `${EMPOWERLINK_APP}`,
  cita: `${EMPOWERLINK_ONB}cita.html`,
  capacitacion: `${EMPOWERLINK_ONB}capacitacion.html`,
  examen: `${EMPOWERLINK_ONB}examen.html`,
  firma: `${EMPOWERLINK_ONB}firma.html`,
};
/** Código de organización EmpowerLink por alias (mismo mapa que tier1Url). */
const EMPOWERLINK_ORG_POR_ALIAS = {
  francisco: "TEAM-FRANCISCO",
  carian: "EQUIPO-CARIAN",
  daniela: "EQUIPO-DANIELA",
  doris: "DORIS",
  david: "DAVID",
  paola: "PAOLA",
  raquel: "RAQUEL",
  gledys: "GLEDYS",
  ana: "TEAM-ANA",
};

/** minute-orgs.type -> familia de contrato (los tipos reales traen sufijo). */
function familiaOrg(valor) {
  const t = String(valor || "").toLowerCase();
  if (t.startsWith("empowerlink")) return "empowerlink";
  if (t.startsWith("fieldmotion")) return "fieldmotion";
  if (t.startsWith("ttai")) return "ttai";
  return "";
}

/** Camino de Inicia -> familia. Es el mismo mapa de la migración 20270102150000. */
const CAMINO_FAMILIA = { vanguardia: "ttai", overclock: "empowerlink", striker: "fieldmotion" };

/**
 * Enlace de firma de contrato.
 *
 * Antes dependía solo de `minute_org` (que en los cierres zero-touch nunca se
 * guardaba) y comparaba contra "fieldmotion"/"ttai", nombres que no existen en
 * minute-orgs ('fieldmotion-residential', 'ttai-residential'): el botón no
 * aparecía para STRIKER ni para VANGUARDIA. Hoy manda el camino del registro y
 * la org es un refuerzo; el correo viaja prellenado para que el agente solo
 * toque el botón del portal de firma.
 */
function contratoPara(row) {
  if (!row) return null;
  const familia = familiaOrg(row.org_type) || CAMINO_FAMILIA[String(row.camino || "").toLowerCase()] || "";
  if (!familia) return null;
  const alias = String(row.reclutador || row.supervisor_alias || "").trim().toLowerCase();
  const email = normEmail(row.email || row.minute_email || "");
  const camino = String(row.camino || "").toLowerCase() || null;

  if (familia === "empowerlink") {
    return {
      tipo: familia,
      modo: "empowerlink",
      camino,
      // Enlace de capacitación/firma del portal; la cuenta se crea en el backend.
      url: EMPOWERLINK_POR_ALIAS[alias] || EMPOWERLINK_DEFAULT,
      appUrl: EMPOWERLINK_APP,
      pasos: EMPOWERLINK_PASOS,
      org: EMPOWERLINK_ORG_POR_ALIAS[alias] || "EQUIPO-DANIELA",
      reclutador: alias || "daniela",
    };
  }
  if (familia === "fieldmotion") {
    return {
      tipo: familia,
      modo: "vincular",
      camino,
      url: `${CONTRATO_URL_FIELDMOTION}?origen=inicia-app${email ? `&email=${encodeURIComponent(email)}` : ""}`,
    };
  }
  return {
    tipo: familia,
    modo: "registro",
    camino,
    url:
      `${CONTRATO_URL_TTAI}?reclutador=${encodeURIComponent(alias || "daniela")}` +
      `${email ? `&email=${encodeURIComponent(email)}` : ""}&origen=inicia-app`,
  };
}

/** Llama una Edge Function del proyecto desde el servidor (el navegador nunca la ve). */
async function fnCall(cfg, slug, payload) {
  const res = await workerFetch(
    cfg,
    `${cfg.supabaseUrl}/functions/v1/${slug}`,
    {
      method: "POST",
      headers: {
        apikey: cfg.serviceKey,
        Authorization: "Bearer " + cfg.serviceKey,
        "Content-Type": "application/json",
        // onboarding-progreso valida el Origin de los navegadores; el Worker no
        // lo envia por defecto, asi que se declara el origen del sitio.
        Origin: "https://bypsolutionsbpo.com",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30000),
    },
    POST_MINUTE_RESERVE,
  );
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  return { ok: res.ok, status: res.status, data };
}

/** Contraseña válida para EmpowerLink: letra + número, sin ambiguos, sin espacios. */
function generarClaveEmpowerlink(long = 12) {
  const MAY = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const MIN = "abcdefghijkmnpqrstuvwxyz";
  const NUM = "23456789";
  const TODOS = MAY + MIN + NUM;
  const idx = (n) => {
    const b = new Uint8Array(1);
    crypto.getRandomValues(b);
    return b[0] % n;
  };
  const partes = [MAY[idx(MAY.length)], MIN[idx(MIN.length)], NUM[idx(NUM.length)]];
  while (partes.length < long) partes.push(TODOS[idx(TODOS.length)]);
  for (let i = partes.length - 1; i > 0; i--) {
    const j = idx(i + 1);
    const t = partes[i];
    partes[i] = partes[j];
    partes[j] = t;
  }
  return partes.join("");
}

async function onboardingRosterPayment(cfg, email, binanceId = null) {
  const { data } = await sb(cfg, "rpc/onboarding_pago_roster", {
    method: "POST",
    body: { p_minute_email: normEmail(email), p_binance_id: binanceId },
  });
  return unwrapRpcRows(data, "onboarding_pago_roster")[0] || null;
}

function rosterPaymentView(row) {
  return paymentView(row.activo ? row : null, "rooster_interno");
}

async function getPaymentForUser(cfg, auth) {
  const roster = await onboardingRosterPayment(cfg, auth.email);
  if (roster) return rosterPaymentView(roster);
  const linked = await resolveLinked(cfg, auth.email);
  const lead = await fetchCommercialLead(cfg, linked);
  if (lead) return commercialPaymentView(lead);
  const names = await collectIdentityNames(cfg, auth, linked);
  const row = await fetchAgentPaymentRow(cfg, linked, names);
  return paymentView(row, row && row.__tabla ? row.__tabla : null);
}

async function persistAgentPayment(cfg, row, binanceId, email) {
  const isT2 = row.__tabla === "equipo_tier2";
  const filtro = isT2
    ? row.id
      ? `id=eq.${encodeURIComponent(row.id)}`
      : ""
    : row.nombre
    ? `nombre=eq.${encodeURIComponent(row.nombre)}`
    : row.id
    ? `id=eq.${encodeURIComponent(row.id)}`
    : "";
  if (!filtro) throw new Error("fila de pago sin identificador");

  const select = isT2 ? PAY_T2_SELECT : PAY_T1_SELECT;
  const emailKey = normEmail(email);
  const base = isT2
    ? {
        binance_id: binanceId,
        pago_status: "submitted",
        payment_skipped: false,
        payment_submitted_at: new Date().toISOString(),
      }
    : {
        binance_id: binanceId,
        status: "submitted",
        skipped: false,
        ...(emailKey && !String(row.email || "").trim() ? { email: emailKey } : {}),
      };

  let res;
  try {
    res = await sb(cfg, isT2 ? "equipo_tier2" : "equipo_empowerlink", {
      method: "PATCH",
      query: `?${filtro}&select=${select}`,
      body: base,
      prefer: "return=representation",
    });
  } catch (e) {
    if (!isT2) throw e;
    res = await sb(cfg, "equipo_tier2", {
      method: "PATCH",
      query: `?${filtro}&select=${select}`,
      body: { binance_id: binanceId, pago_status: "submitted" },
      prefer: "return=representation",
    });
  }

  const updated = Array.isArray(res.data) ? res.data[0] : res.data;
  if (!updated) throw new Error("Supabase no devolvio la fila actualizada");
  return { ...updated, __tabla: isT2 ? "equipo_tier2" : "equipo_empowerlink" };
}

async function persistCommercialPayment(cfg, row, binanceId) {
  const pago = row.pago && typeof row.pago === "object" ? row.pago : {};
  const next = {
    ...pago,
    method: "binance",
    binanceId: normalizeBinanceId(binanceId),
  };
  const res = await sb(cfg, "leads_empresas_ia", {
    method: "PATCH",
    query: `?id=eq.${encodeURIComponent(row.id)}&select=id,pago,updated_at`,
    body: { pago: next },
    prefer: "return=representation",
  });
  const updated = Array.isArray(res.data) ? res.data[0] : res.data;
  if (!updated) throw new Error("Supabase no devolvio la fila actualizada");
  return updated;
}

/* -------------------------------- Handler -------------------------------- */

async function getTodayShiftForUser(cfg, auth) {
  const emailKey = normEmail(auth.email);
  const todayVe = veYmd(new Date());
  const [todayRes, recentRes] = await Promise.all([
    safeSb(cfg, "app_daily_checkins", {
      method: "GET",
      query: `?select=*&fecha=eq.${encodeURIComponent(todayVe)}&email_norm=eq.${encodeURIComponent(emailKey)}&limit=1`,
    }),
    safeSb(cfg, "app_daily_checkins", {
      method: "GET",
      query: `?select=projected_hours&email_norm=eq.${encodeURIComponent(emailKey)}&order=fecha.desc&limit=7`,
    }),
  ]);
  const todayRow = Array.isArray(todayRes.data) ? todayRes.data[0] : null;
  const recentRows = Array.isArray(recentRes.data) ? recentRes.data : [];
  let suggestedHours = 6;
  if (recentRows.length > 0) {
    const avg = recentRows.reduce((sum, r) => sum + (Number(r.projected_hours) || 0), 0) / recentRows.length;
    if (Number.isFinite(avg) && avg > 0) {
      suggestedHours = Math.max(1, Math.min(12, Math.round(avg)));
    }
  }
  return {
    fecha: todayVe,
    suggested_hours: suggestedHours,
    record: todayRow
      ? {
          ...todayRow,
          projected_hours: Number(todayRow.projected_hours ?? 0),
          actual_hours: todayRow.actual_hours != null ? Number(todayRow.actual_hours) : null,
        }
      : null,
  };
}

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/aitrainer\/app\/api/, "") || "/";
  const cfg = config(env);
  cfg.hasSupabase = Boolean(cfg.supabaseUrl && cfg.serviceKey);
  cfg.subrequestsUsed = 0;

  try {
    if (path === "/health" && request.method === "GET") {
      return json({ ok: true, service: "aitrainer-app", supabase: cfg.hasSupabase });
    }

    if (path === "/login" && request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      const email = normEmail(body && body.email);
      const password = String((body && body.password) || "");
      if (!email || !password) {
        return json({ error: "Ingresa tu correo y contraseña de Minute." }, 400);
      }
      if (!cfg.hasSupabase) {
        return json({ error: "Servicio de base de datos no configurado." }, 503);
      }

      const auth = await firebaseSignIn(cfg, email, password);
      if (!auth.ok) {
        return json({ error: auth.error, code: auth.code }, 401);
      }

      const data = await loadDashboard(cfg, auth, body && body.month);
      return json({
        ok: true,
        session: {
          email: auth.email,
          idToken: auth.idToken,
          refreshToken: auth.refreshToken,
          expiresAt: auth.expiresAt,
        },
        data,
      });
    }

    if (path === "/dashboard" && request.method === "POST") {
      if (!cfg.hasSupabase) {
        return json({ error: "Servicio de base de datos no configurado." }, 503);
      }
      const body = await request.json().catch(() => ({}));
      const auth = await verifySession(cfg, request, body);
      if (!auth.ok) {
        return json({ error: auth.error, code: auth.code }, 401);
      }

      const data = await loadDashboard(cfg, auth, body && body.month);
      return json({
        ok: true,
        session: {
          email: auth.email,
          idToken: auth.idToken,
          refreshToken: auth.refreshToken,
          expiresAt: auth.expiresAt,
        },
        data,
      });
    }

    if (path === "/contrato" && request.method === "GET") {
      if (!cfg.hasSupabase) {
        return json({ error: "Servicio de base de datos no configurado." }, 503);
      }
      const auth = await verifySession(cfg, request, {});
      if (!auth.ok) {
        return json({ error: auth.error, code: auth.code }, 401);
      }
      const contratoData = await safeSb(cfg, "rpc/onboarding_contrato_por_email", {
        method: "POST",
        body: { p_email: auth.email },
      });
      const row = unwrapRpcRows(contratoData.data, "onboarding_contrato_por_email")[0] || null;
      const contrato = contratoPara(row);
      const firmadoAt = row?.contrato_firmado_at ?? null;
      const estado = String(row?.estado || "");
      return json({
        ok: true,
        contrato,
        firmado_at: firmadoAt,
        camino: row?.camino ?? null,
        estado: estado || null,
        zero_touch: Boolean(row?.zero_touch),
        minute_listo: Boolean(row?.minute_listo),
        // Pantalla bloqueada: solo para registros de Inicia ya aprobados/activos
        // que aún no firmaron. Así no se bloquea a los agentes del flujo histórico.
        bloqueado: Boolean(contrato) && !firmadoAt && (estado === "aprobado" || estado === "activo"),
      });
    }

    // POST /contrato/minute -> garantizar la cuenta de Minute antes de firmar.
    //
    // Es el cierre del analisis de "donde conviene crear la cuenta": el alta ya
    // no depende del supervisor ni de que el registro zero-touch terminara bien.
    // El servidor usa la clave que el agente eligio (Vault) y la organizacion de
    // su camino; la clave nunca viaja al navegador. Idempotente.
    if (path === "/contrato/minute" && request.method === "POST") {
      if (!cfg.hasSupabase) {
        return json({ error: "Servicio de base de datos no configurado." }, 503);
      }
      const auth = await verifySession(cfg, request, {});
      if (!auth.ok) {
        return json({ error: auth.error, code: auth.code }, 401);
      }
      const contratoData = await safeSb(cfg, "rpc/onboarding_contrato_por_email", {
        method: "POST",
        body: { p_email: auth.email },
      });
      const row = unwrapRpcRows(contratoData.data, "onboarding_contrato_por_email")[0] || null;
      if (!row) {
        return json({ error: "No encontramos tu registro de Inicia. Escribe a ByP para continuar." }, 404);
      }
      // No se corta aunque minute_listo sea true: la cuenta puede estar en la
      // organizacion equivocada y la Edge Function realinea solo cuando hace
      // falta (es barata cuando ya esta bien alineada).
      const res = await fnCall(cfg, "onboarding-progreso", {
        action: "asegurar_cuenta",
        lead_id: String(row.lead_id || ""),
      });
      const r = res.data || {};
      if (!res.ok || r.ok !== true) {
        return json(
          { ok: false, retryable: true, error: r.error || "No pudimos crear tu cuenta de Minute. Inténtalo de nuevo." },
          res.status >= 400 ? res.status : 502,
        );
      }
      return json({
        ok: true,
        ya_existe: Boolean(r.ya_existe),
        email: r.email || normEmail(row.email),
        org: r.org || null,
        camino: r.camino || row.camino || null,
      });
    }

    // POST /contrato/empowerlink -> crear la cuenta de EmpowerLink del agente
    // desde el backend con los datos ya recogidos en Inicia. La contraseña se
    // genera aquí y se muestra una sola vez, solo a su dueño (sesión verificada).
    if (path === "/contrato/empowerlink" && request.method === "POST") {
      if (!cfg.hasSupabase) {
        return json({ error: "Servicio de base de datos no configurado." }, 503);
      }
      const auth = await verifySession(cfg, request, {});
      if (!auth.ok) {
        return json({ error: auth.error, code: auth.code }, 401);
      }
      const contratoData = await safeSb(cfg, "rpc/onboarding_contrato_por_email", {
        method: "POST",
        body: { p_email: auth.email },
      });
      const row = unwrapRpcRows(contratoData.data, "onboarding_contrato_por_email")[0] || null;
      const contrato = contratoPara(row);
      if (!contrato) {
        return json({ error: "No encontramos tu registro de Inicia. Escribe a ByP para continuar." }, 404);
      }
      if (contrato.modo !== "empowerlink") {
        return json({ error: "Tu camino no usa EmpowerLink. Usa el botón de tu contrato." }, 409);
      }

      const seedData = await safeSb(cfg, "rpc/onboarding_recruit_seed", {
        method: "POST",
        body: { p_email: normEmail(auth.email), p_reclutador: contrato.reclutador || "daniela" },
      });
      const seedRaw = Array.isArray(seedData.data) ? seedData.data[0] : seedData.data;
      const recruitId = String(seedRaw?.recruit_id || "");
      if (!recruitId) {
        console.warn("[aitrainer-app] onboarding_recruit_seed sin recruit_id:", seedData.error?.message || "sin dato");
        return json({ error: "No pudimos preparar tu postulación en EmpowerLink. Escribe a ByP y la completamos." }, 502);
      }

      const password = generarClaveEmpowerlink();
      const alta = await fnCall(cfg, "empowerlink-register", {
        recruit_id: recruitId,
        password,
        org: contrato.org,
      });
      const r = alta.data || {};
      if (!alta.ok || r.ok !== true) {
        const codigo = String(r.code || "");
        if (codigo === "email_exists") {
          return json({
            ok: false,
            needPassword: true,
            code: "email_exists",
            email: normEmail(auth.email),
            message:
              r.message ||
              "Este correo ya tiene una cuenta de EmpowerLink. Te enviamos un enlace para crear una nueva contraseña; revisa tu correo (y la carpeta de spam).",
            url: contrato.appUrl,
          });
        }
        return json({
          ok: false,
          retryable: true,
          error: r.message || "No pudimos crear tu cuenta de EmpowerLink. Inténtalo de nuevo.",
        }, 502);
      }

      // Constancia del enlace entregado (la firma se detecta en EmpowerLink).
      await safeSb(cfg, "rpc/onboarding_marcar_contrato", {
        method: "POST",
        body: { p_email: normEmail(auth.email), p_contract_url: contrato.url, p_signed: false },
      });

      return json({
        ok: true,
        email: normEmail(auth.email),
        // Si la cuenta ya existía no se mostró ni se usó esta contraseña.
        password: r.alreadyCreated ? null : password,
        ya_creada: Boolean(r.alreadyCreated),
        confirmacion_requerida: r.emailConfirmationRequired !== false,
        org: contrato.org,
        reclutador: contrato.reclutador || "daniela",
        url: contrato.appUrl,
        validacionUrl: contrato.url,
        pasos: contrato.pasos || EMPOWERLINK_PASOS,
      });
    }

    if (path === "/payment" && request.method === "GET") {
      if (!cfg.hasSupabase) {
        return json({ error: "Servicio de base de datos no configurado." }, 503);
      }
      const auth = await verifySession(cfg, request, {});
      if (!auth.ok) {
        return json({ error: auth.error, code: auth.code }, 401);
      }
      const payment = await getPaymentForUser(cfg, auth);
      return json({ ok: true, email: auth.email, payment });
    }

    if (path === "/payment" && request.method === "POST") {
      if (!cfg.hasSupabase) {
        return json({ error: "Servicio de base de datos no configurado." }, 503);
      }
      const body = await request.json().catch(() => ({}));
      const auth = await verifySession(cfg, request, body);
      if (!auth.ok) {
        return json({ error: auth.error, code: auth.code }, 401);
      }
      const problema = validateBinanceId(body.binance_id);
      if (problema) return json({ error: problema }, 400);

      const emailKey = normEmail(auth.email);
      const roster = await onboardingRosterPayment(cfg, emailKey, normalizeBinanceId(body.binance_id));
      if (roster) {
        if (!roster.activo) return json({ error: "Podrás guardar tus datos de pago cuando se active tu postulación." }, 403);
        return json({ ok: true, email: auth.email, payment: rosterPaymentView(roster) });
      }
      const linked = await resolveLinked(cfg, emailKey);
      const lead = await fetchCommercialLead(cfg, linked);
      if (lead) {
        const updated = await persistCommercialPayment(cfg, lead, body.binance_id);
        return json({ ok: true, email: auth.email, payment: commercialPaymentView(updated) });
      }

      const fullNameRow = await resolveAgentPaymentTarget(cfg, auth, linked);
      const updated = await persistAgentPayment(cfg, fullNameRow, body.binance_id, emailKey);
      const synced = await syncAgentPaymentLink(cfg, updated, emailKey);
      return json({ ok: true, email: auth.email, payment: paymentView(synced, synced.__tabla) });
    }

    if (path === "/shift/today" && request.method === "GET") {
      if (!cfg.hasSupabase) {
        return json({ error: "Servicio de base de datos no configurado." }, 503);
      }
      const auth = await verifySession(cfg, request, {});
      if (!auth.ok) {
        return json({ error: auth.error, code: auth.code }, 401);
      }
      const shift = await getTodayShiftForUser(cfg, auth);
      return json({ ok: true, email: auth.email, shift });
    }

    if (path === "/shift/login" && request.method === "POST") {
      if (!cfg.hasSupabase) {
        return json({ error: "Servicio de base de datos no configurado." }, 503);
      }
      const body = await request.json().catch(() => ({}));
      const auth = await verifySession(cfg, request, body);
      if (!auth.ok) {
        return json({ error: auth.error, code: auth.code }, 401);
      }
      const projected = Number(body.projected_hours);
      if (!Number.isFinite(projected) || projected <= 0 || projected > 24) {
        return json({ error: "Indica una proyección válida entre 0.5 y 24 horas." }, 400);
      }
      const emailKey = normEmail(auth.email);
      const linked = await resolveLinked(cfg, emailKey);
      const todayVe = veYmd(new Date());
      const nowIso = new Date().toISOString();
      const existingRes = await safeSb(cfg, "app_daily_checkins", {
        method: "GET",
        query: `?select=*&fecha=eq.${encodeURIComponent(todayVe)}&email_norm=eq.${encodeURIComponent(emailKey)}&limit=1`,
      });
      const existing = Array.isArray(existingRes.data) ? existingRes.data[0] : null;
      const payload = {
        fecha: todayVe,
        email_norm: emailKey,
        podio_agent: linked.canonical || null,
        login_at: existing?.login_at || nowIso,
        logout_at: null,
        projected_hours: round2(projected),
        status: "active",
        updated_at: nowIso,
      };
      const savedRes = await sb(cfg, "app_daily_checkins", {
        method: "POST",
        query: "?on_conflict=fecha,email_norm&select=*",
        prefer: "resolution=merge-duplicates,return=representation",
        body: payload,
      });
      const saved = Array.isArray(savedRes.data) ? savedRes.data[0] : savedRes.data;
      return json({
        ok: true,
        shift: {
          ...saved,
          projected_hours: Number(saved?.projected_hours ?? projected),
          actual_hours: saved?.actual_hours != null ? Number(saved.actual_hours) : null,
        },
      });
    }

    if (path === "/shift/logout" && request.method === "POST") {
      if (!cfg.hasSupabase) {
        return json({ error: "Servicio de base de datos no configurado." }, 503);
      }
      const body = await request.json().catch(() => ({}));
      const auth = await verifySession(cfg, request, body);
      if (!auth.ok) {
        return json({ error: auth.error, code: auth.code }, 401);
      }
      const emailKey = normEmail(auth.email);
      const todayVe = veYmd(new Date());
      const nowIso = new Date().toISOString();
      const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) || null : null;
      const actualHours = body.actual_hours != null && Number.isFinite(Number(body.actual_hours))
        ? round2(Math.max(0, Number(body.actual_hours)))
        : null;
      const existingRes = await safeSb(cfg, "app_daily_checkins", {
        method: "GET",
        query: `?select=*&fecha=eq.${encodeURIComponent(todayVe)}&email_norm=eq.${encodeURIComponent(emailKey)}&limit=1`,
      });
      const existing = Array.isArray(existingRes.data) ? existingRes.data[0] : null;
      if (!existing) {
        return json({ error: "No hay una jornada iniciada hoy." }, 404);
      }
      const savedRes = await sb(cfg, "app_daily_checkins", {
        method: "PATCH",
        query: `?id=eq.${encodeURIComponent(existing.id)}&select=*`,
        prefer: "return=representation",
        body: {
          logout_at: nowIso,
          actual_hours: actualHours,
          note,
          status: "closed",
          updated_at: nowIso,
        },
      });
      const saved = Array.isArray(savedRes.data) ? savedRes.data[0] : savedRes.data;
      return json({
        ok: true,
        shift: {
          ...saved,
          projected_hours: Number(saved?.projected_hours ?? 0),
          actual_hours: saved?.actual_hours != null ? Number(saved.actual_hours) : null,
        },
      });
    }

    return json({ error: "Ruta no encontrada" }, 404);
  } catch (e) {
    console.error("[aitrainer-app] error:", e);
    return json({ error: (e && e.message) || "Error interno del servidor" }, 500);
  }
}
