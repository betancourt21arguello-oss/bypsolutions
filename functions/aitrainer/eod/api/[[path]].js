// Portal EoD de Minute — https://bypsolutionsbpo.com/aitrainer/eod/api/checkin
// Login a Minute con Firebase Auth y calculo de produccion directamente contra la
// API de Minute (sesiones del usuario), con cortes de Venezuela:
//   - Diario:   8:01 pm -> 8:00 pm del dia siguiente (dia de 8 pm a 8 pm)
//   - Semanal:  domingo 8:01 pm -> domingo 8:00 pm
//   - Mensual:  1ro del mes 00:00 -> primer dia del mes siguiente 00:00
// Supabase solo se usa para metas, rechazos y un snapshot diario; si falla, la
// respuesta se sirve igual con los datos de Minute.

const IDENTITY_HOST = "https://identitytoolkit.googleapis.com";
const API_HOST = "https://minute-api-production.nicebush-c949d8c8.eastus2.azurecontainerapps.io";
const APP_VERSION = "1.29.0";
const VE_TZ = "America/Caracas";
const VE_UTC_OFFSET_HOURS = 4; // Venezuela = UTC-4, sin horario de verano

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });

/* --------------------- Fuente de verdad: Podio --------------------- */

// Tarifas y metas vigentes en aiTrainer/Podio (utils/tarifas.ts, utils/tiers.ts).
const TARIFA_BASE = 2.0;
const TARIFA_RACHA = 2.5;
const TARIFA_EXCEDENTE = 3.3344;
const META_MENSUAL_HORAS = 100; // Tier 1
const META_T2_HORAS = 81; // Tier 2 (tarifa maxima)
const T2_HORAS_NIVEL_2 = 51; // Tier 2 nivel 2 desde 51h

function parseHoras(valor) {
  const limpio = String(valor ?? "").trim().replace(/\s/g, "").replace(",", ".");
  const n = parseFloat(limpio || "0");
  return Number.isFinite(n) ? n : 0;
}

/** Horas netas del mes: horas_acumuladas - prev_month (mismo criterio que Podio). */
function getNetHours(horas, prevMonth) {
  const prev = parseFloat(prevMonth || "0") || 0;
  return prev > 0 ? Math.max(0, horas - prev) : horas;
}

/** Nombre comparable: sin acentos, sin espacios dobles, minusculas (utils/racha.ts). */
function normalizarNombre(nombre) {
  return String(nombre || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function getTarifaTier2(horas) {
  if (horas <= 0) return 0;
  if (horas <= 50) return 2.5;
  if (horas <= 80) return 3.0;
  return 3.5;
}

/**
 * Personas que Podio fuerza a Tier 2 por nombre (utils/tiers.ts
 * esTier2Forzado) aunque el roster no las marque como tier 2.
 */
function esTier2Forzado(nombre) {
  const n = normalizarNombre(nombre);
  return (
    n.includes("florimelda") ||
    (n.includes("luis") && n.includes("diaz")) ||
    n.includes("fihama") ||
    (n.includes("maria") && n.includes("villegas")) ||
    (n.includes("dennych") && n.includes("pino")) ||
    (n.includes("liliana") && n.includes("castro")) ||
    (n.includes("oscar") && n.includes("flores") && n.includes("henriquez")) ||
    (n.includes("yoscary") && n.includes("mata")) ||
    (n.includes("tayron") && n.includes("alvarez") && n.includes("mata"))
  );
}

/**
 * Roster agregado del Podio (get_podio_equipo): Tier 1 + Tier 2 ya fusionados
 * por nombre/email vinculado. Es la misma fuente que pinta aiTrainer/Podio.
 */
async function fetchPodioRoster(cfg) {
  if (!cfg.hasSupabase) return [];
  const res = await safeSb(cfg, "rpc/get_podio_equipo", { method: "POST", body: {} });
  if (res.error) return [];
  const data = res.data;
  if (Array.isArray(data)) {
    if (data.length > 0 && data[0] && Array.isArray(data[0].get_podio_equipo)) {
      return data[0].get_podio_equipo;
    }
    return data;
  }
  if (data && Array.isArray(data.get_podio_equipo)) return data.get_podio_equipo;
  return [];
}

/** Cuentas Tier 2 vinculadas: email -> nombre canonico del agente en Podio. */
async function fetchRosterLinks(cfg) {
  if (!cfg.hasSupabase) return [];
  const res = await safeSb(cfg, "podio_roster_links", {
    query: "?select=podio_agent,tier2_email",
  });
  return Array.isArray(res.data) ? res.data : [];
}

/**
 * Encuentra la ficha de Podio del agente que inicio sesion en Minute.
 * Orden: email exacto -> nombre normalizado -> email de una cuenta Tier 2
 * vinculada (podio_roster_links) -> nombre de esa cuenta vinculada.
 */
function matchPodioMember(rows, links, email, nombre) {
  const emailKey = String(email || "").trim().toLowerCase();
  const nameKey = normalizarNombre(nombre);

  let row = rows.find((r) => String(r.email || "").trim().toLowerCase() === emailKey);
  if (!row && nameKey) {
    row = rows.find((r) => normalizarNombre(r.nombre) === nameKey);
  }
  if (!row && emailKey) {
    const link = links.find((l) => String(l.tier2_email || "").trim().toLowerCase() === emailKey);
    if (link) {
      const agentKey = normalizarNombre(link.podio_agent);
      row = rows.find((r) => normalizarNombre(r.nombre) === agentKey);
    }
  }
  if (!row && nameKey) {
    const link = links.find((l) => normalizarNombre(l.podio_agent) === nameKey);
    if (link) {
      const tier2Key = normalizarNombre(link.tier2_email);
      row = rows.find((r) => normalizarNombre(r.email) === tier2Key);
    }
  }
  return row || null;
}

/**
 * Horas del mes que usa Podio para el nivel/pago del miembro.
 *   Tier 2 vinculado: el RPC ya deja la suma de las cuentas en horas_aprobadas.
 *   Resto: horas_aprobadas - prev_month (utils/horas.ts getNetHours).
 */
function podioMesHoras(row) {
  return Math.max(0, round2(getNetHours(parseHoras(row.horas_aprobadas), row.prev_month)));
}

/** Nivel visual Podio por tier + horas del mes (utils/compensation.ts). */
function podioLevel(tierNum, horas) {
  if (tierNum === 2) {
    if (horas >= META_T2_HORAS) {
      return { level: 3, medal: "ORO", label: "Tier 2 · Nivel 3", short: "Nivel 3" };
    }
    if (horas >= T2_HORAS_NIVEL_2) {
      return { level: 2, medal: "PLATA", label: "Tier 2 · Nivel 2", short: "Nivel 2" };
    }
    if (horas > 0) {
      return { level: 1, medal: "BASE", label: "Tier 2 · Nivel 1", short: "Nivel 1" };
    }
    return { level: 0, medal: "BASE", label: "Tier 2 · Sin horas", short: "Sin horas" };
  }
  if (horas >= META_MENSUAL_HORAS) {
    return { level: 3, medal: "ORO", label: "Tier 1 · Meta 100h", short: "Meta 100h" };
  }
  return { level: 1, medal: "BASE", label: "Tier 1 · En camino", short: "En camino" };
}

/** Tarifa base Tier 1 por horas del mes (utils/tarifas.ts). */
function tarifaTier1(horas) {
  return horas >= META_MENSUAL_HORAS ? TARIFA_RACHA : TARIFA_BASE;
}

const MEDAL_NAME = { ORO: "Oro", PLATA: "Plata", BASE: "Bronce" };

function config(env) {
  return {
    supabaseUrl: (env.SUPABASE_URL || env.VITE_SUPABASE_URL || "").replace(/\/$/, ""),
    serviceKey: env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY || "",
    firebaseKey: env.MINUTE_API_KEY || env.VITE_MINUTE_FIREBASE_API_KEY || "AIzaSyD1wdhw0mNPRIWA7ZALPnbZu4Lg7Lax5uE",
    minIntervalMs: Number(env.MINUTE_QA_MIN_INTERVAL_MS || 200),
    jitterMs: Number(env.MINUTE_QA_JITTER_MS || 200),
    maxSubrequests: Math.min(40, Math.max(1, Number(env.QA_MAX_SUBREQUESTS) || 40) || 40),
  };
}

async function sb(cfg, table, { method = "GET", query = "", body = null, prefer = "", reserve = 0 } = {}) {
  if (!cfg.hasSupabase) throw new Error("Supabase no configurado");
  if (cfg.subrequestsUsed >= cfg.maxSubrequests - reserve) {
    const error = new Error("se alcanzo el limite seguro de subrequests de Cloudflare para esta consulta");
    error.code = "SUBREQUEST_BUDGET_EXCEEDED";
    throw error;
  }
  cfg.subrequestsUsed++;
  const url = cfg.supabaseUrl + "/rest/v1/" + table + (query || "");
  const headers = {
    apikey: cfg.serviceKey,
    Authorization: "Bearer " + cfg.serviceKey,
    "Content-Type": "application/json",
  };
  if (prefer) headers["Prefer"] = prefer;
  const res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  if (!res.ok) throw new Error("Supabase " + table + " HTTP " + res.status + ": " + text.slice(0, 500));
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { data };
}

/** Supabase es opcional: nunca debe tumbar el panel si una tabla/columna falla. */
async function safeSb(cfg, table, opts) {
  if (!cfg.hasSupabase) return { data: null, skipped: true };
  try {
    return await sb(cfg, table, opts);
  } catch (e) {
    console.warn("[eod] Supabase " + table + ":", (e && e.message) || e);
    return { data: null, error: e };
  }
}

/** Un solo limitador global de ritmo (igual que el scraper local / portal QA). */
function makePacer(cfg) {
  let nextAt = 0;
  return async function pace() {
    const now = Date.now();
    const target = Math.max(now, nextAt);
    nextAt = target + cfg.minIntervalMs + Math.random() * cfg.jitterMs;
    if (target > now) await sleep(target - now);
  };
}

async function workerFetch(cfg, url, options, reserve = 0) {
  if (cfg.subrequestsUsed >= cfg.maxSubrequests - reserve) {
    const error = new Error("se alcanzo el limite seguro de subrequests de Cloudflare para esta consulta");
    error.code = "SUBREQUEST_BUDGET_EXCEEDED";
    throw error;
  }
  cfg.subrequestsUsed++;
  return fetch(url, options);
}

async function firebaseLogin(cfg, email, password, pace) {
  await pace();
  let res;
  try {
    res = await fetch(IDENTITY_HOST + "/v1/accounts:signInWithPassword?key=" + cfg.firebaseKey, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
      signal: AbortSignal.timeout(30000),
    });
  } catch (e) {
    return { ok: false, error: "network: " + ((e && e.message) || e) };
  }
  const j = await res.json().catch(() => null);
  if (j && j.idToken) return { ok: true, email: j.email, idToken: j.idToken, uid: j.localId };
  return { ok: false, error: (j && j.error && j.error.message) || ("HTTP " + res.status) };
}

async function minuteGet(cfg, token, pathname, query = {}, pace, reserve = 0) {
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
      }, reserve);
    } catch (e) {
      if (e && e.code === "SUBREQUEST_BUDGET_EXCEEDED") {
        return { ok: false, status: 0, data: null, error: e.message, budgetExceeded: true };
      }
      if (attempt < 3) {
        await sleep(400 * Math.pow(2, attempt));
        continue;
      }
      return { ok: false, status: 0, data: null, error: "network: " + ((e && e.message) || e) };
    }
    let text = "";
    try {
      text = await res.text();
    } catch (e) {
      if (attempt < 3) {
        await sleep(400 * Math.pow(2, attempt));
        continue;
      }
      return { ok: false, status: 0, data: null, error: "network: " + ((e && e.message) || e) };
    }
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (res.ok) return { ok: true, status: res.status, data };
    if (res.status === 429) {
      const ra = Number(res.headers.get("retry-after") || 0) * 1000;
      await sleep(ra || Math.min(30000, 2000 * Math.pow(2, attempt)));
      if (pace) await pace();
      continue;
    }
    if (res.status >= 500) { await sleep(600 * Math.pow(2, attempt)); continue; }
    return { ok: false, status: res.status, data, error: "HTTP " + res.status + ": " + (data && data.detail ? data.detail : "") };
  }
  return { ok: false, status: 0, data: null, error: "timeout" };
}

/* ------------------------- Cortes de Venezuela (UTC-4) ------------------------- */

/** Convierte una fecha/hora de pared de Venezuela a un Date UTC. */
function veWallToDate(y, m, d, h = 0, mi = 0, s = 0) {
  return new Date(Date.UTC(y, m - 1, d, h + VE_UTC_OFFSET_HOURS, mi, s, 0));
}

/** Partes de una fecha en la zona America/Caracas. */
function veParts(date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: VE_TZ,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
    hourCycle: "h23", weekday: "short",
  }).formatToParts(date);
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

/** Suma dias a una fecha de calendario (y, m, d) sin cruzar husos. */
function addDaysYmd(y, m, d, days) {
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  dt.setUTCDate(dt.getUTCDate() + days);
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}

function veYmd(date) {
  const p = veParts(date);
  return p.y + "-" + String(p.m).padStart(2, "0") + "-" + String(p.d).padStart(2, "0");
}

function veDateAtNoon(ymd) {
  const parts = String(ymd || "").split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  return veWallToDate(parts[0], parts[1], parts[2], 12, 0, 0);
}

/** Dia operativo: 8:01 pm -> 8:01 pm del dia siguiente (24 h exactas, sin huecos). */
function dayWindow(now) {
  const p = veParts(now);
  const afterCutoff = p.h > 20 || (p.h === 20 && p.mi >= 1);
  const ymd = afterCutoff ? { y: p.y, m: p.m, d: p.d } : addDaysYmd(p.y, p.m, p.d, -1);
  const start = veWallToDate(ymd.y, ymd.m, ymd.d, 20, 1, 0);
  const end = new Date(start.getTime() + 86400000);
  return { start, end };
}

/** Semana: domingo 8:01 pm -> domingo 8:01 pm (7 dias exactos). */
function weekWindow(now) {
  const p = veParts(now);
  const afterCutoff = p.h > 20 || (p.h === 20 && p.mi >= 1);
  let daysBack = p.dow;
  if (p.dow === 0 && !afterCutoff) daysBack = 7;
  const ymd = addDaysYmd(p.y, p.m, p.d, -daysBack);
  const start = veWallToDate(ymd.y, ymd.m, ymd.d, 20, 1, 0);
  const end = new Date(start.getTime() + 7 * 86400000);
  return { start, end };
}

/** Mes calendario de Venezuela: 1ro 00:00 -> 1ro del mes siguiente 00:00. */
function monthWindow(now) {
  const p = veParts(now);
  const start = veWallToDate(p.y, p.m, 1, 0, 0, 0);
  const next = p.m === 12 ? { y: p.y + 1, m: 1 } : { y: p.y, m: p.m + 1 };
  const end = veWallToDate(next.y, next.m, 1, 0, 0, 0);
  return { start, end };
}

/* ------------------------------ Agregaciones ------------------------------ */

function sessionTimestamp(s) {
  const raw = s && (
    s.recordedAt || s.recorded_at ||
    s.createdAt || s.created_at ||
    s.uploadedAt || s.uploaded_at
  );
  const t = raw ? Date.parse(raw) : NaN;
  return Number.isFinite(t) ? t : null;
}

/**
 * Estado de revision de una sesion en Minute.
 *   reviewStatus "accepted" -> aprobado (se paga)
 *   reviewStatus "flagged"  -> rechazado (Minute NO lo paga)
 *   reviewStatus "pending"  -> en revision (aun no aprobado; se conserva como
 *                              produccion hasta que se resuelva, ~72 h)
 * Se apoya primero en reviewStatus y cae a flag.verdict / flaggedVideoCount.
 */
function sessionReviewState(s) {
  const rs = String((s && (s.reviewStatus || s.review_status)) || "").toLowerCase();
  if (rs === "accepted" || rs === "approved") return "approved";
  if (rs === "rejected" || rs === "flagged" || rs === "declined") return "rejected";
  const flag = (s && s.flag) || {};
  const verdict = String(flag.verdict || flag.reviewVerdict || "").toLowerCase();
  if (verdict === "approved" || verdict === "accepted") return "approved";
  if (verdict === "rejected" || verdict === "flagged") return "rejected";
  const cnt = Number(flag.flaggedVideoCount != null ? flag.flaggedVideoCount : flag.flagged_video_count);
  if (cnt > 0) return "rejected";
  return "pending";
}

function summarize(sessions, start, end) {
  const startMs = start.getTime();
  // No contar sesiones con fecha futura (reloj del dispositivo adelantado).
  const endMs = Math.min(end.getTime(), Date.now() + 60000);
  let ms = 0, approvedMs = 0, rejectedMs = 0, pendingMs = 0;
  let videos = 0, approvedVideos = 0, rejectedVideos = 0, pendingVideos = 0;
  let count = 0, approvedCount = 0, rejectedCount = 0, pendingCount = 0;
  const tasks = new Set();

  for (const s of sessions || []) {
    const ts = sessionTimestamp(s);
    if (ts === null || ts < startMs || ts >= endMs) continue;
    const dur = Number(s.totalDurationMs != null ? s.totalDurationMs : (s.durationMs != null ? s.durationMs : s.duration_ms)) || 0;
    const files = Number(s.fileCount != null ? s.fileCount : s.file_count) || 0;
    count++;
    ms += dur;
    videos += files;
    const taskId = s.taskId || s.task_id;
    if (taskId) tasks.add(taskId);
    const state = sessionReviewState(s);
    if (state === "approved") { approvedMs += dur; approvedVideos += files; approvedCount++; }
    else if (state === "rejected") { rejectedMs += dur; rejectedVideos += files; rejectedCount++; }
    else { pendingMs += dur; pendingVideos += files; pendingCount++; }
  }

  return {
    sessions: count,
    videos,
    // Minutos sin redondear (float): las horas pagables se calculan sobre estos.
    minutes: ms / 60000,
    approvedMinutes: approvedMs / 60000,
    rejectedMinutes: rejectedMs / 60000,
    pendingMinutes: pendingMs / 60000,
    approvedVideos,
    rejectedVideos,
    pendingVideos,
    approvedCount,
    rejectedCount,
    pendingCount,
    tasks: tasks.size,
    flagged: rejectedCount,
  };
}

/** Une sesiones de varias organizaciones sin duplicar por sessionId. */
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

/** Clasifica una fila de video como rechazada segun lo que guarda el scraper. */
function isRejectedRow(r) {
  const fv = String(r.flag_verdict || "").toLowerCase();
  const ap = String(r.approval || "").toLowerCase();
  const rr = String(r.rejection_reason || "").trim();
  return (
    fv.includes("reject") || fv.includes("rechaz") || fv.includes("flag") ||
    fv.includes("feedback") || fv.includes("fraud") ||
    ap.includes("reject") || ap.includes("rechaz") || ap.includes("flag") ||
    rr.length > 0
  );
}

/**
 * Estado del Plan de Carrera ByP segun el nivel asignado en equipo_empowerlink
 * (oro / plata / bronce) y las horas del mes en curso.
 */
function careerState(tierRaw, horasMes, racha) {
  const tier = tierRaw === "oro" ? "ORO" : tierRaw === "bronce" ? "BASE" : "PLATA";
  let rate = 2.0;
  let rateExtra = null;
  let next = 60;
  let nextLabel = "Nivel Plata";
  let maintain = 0;

  if (tier === "PLATA") {
    maintain = 51;
    if (horasMes >= 101) {
      rate = 2.5;
      rateExtra = 3.33;
    }
    if (horasMes < 51) {
      next = 51;
      nextLabel = "Asegurar Plata";
    } else if (horasMes < 101) {
      next = 101;
      nextLabel = "Tarifa $2.50/h + Extra";
    } else {
      next = 115;
      nextLabel = "Ascenso a Nivel Oro";
    }
  } else if (tier === "ORO") {
    maintain = 101;
    if (horasMes >= 101) rate = 3.5;
    else if (horasMes >= 51) rate = 2.5;
    if (horasMes < 101) {
      next = 101;
      nextLabel = "Mantener Oro y $3.50/h";
    } else {
      next = 115;
      nextLabel = "Bono Racha Oro";
    }
  }

  const tierLabel = {
    BASE: "Nivel Base (Operador)",
    PLATA: "Nivel Plata (Pro)",
    ORO: "Nivel Oro (Élite)",
  }[tier];

  let bonus = 0;
  if (tier === "ORO" && horasMes >= 115) {
    bonus = racha >= 2 ? 25 : racha === 1 ? 15 : 0;
  }

  return {
    tier,
    tier_label: tierLabel,
    rate,
    rate_extra: rateExtra,
    next_hours: next,
    next_label: nextLabel,
    gap: Math.max(0, round2(next - horasMes)),
    maintain_hours: maintain,
    streak: racha || 0,
    bonus_usd: bonus,
  };
}

/**
 * Carrera/tier derivados del Podio (fuente de verdad).
 *
 * A diferencia de careerState (que usa el `nivel` bronce/plata/oro del roster),
 * aqui se usa el `tier` real de Podio y su nivel visual:
 *   Tier 2: 1-50h Nivel 1 · 51-80h Nivel 2 · 81h+ Nivel 3 (Oro).
 *   Tier 1: 100h+ Meta 100h (Oro).
 */
function careerFromPodio(row) {
  const tierNum = Number(row.tier) === 2 || esTier2Forzado(row.nombre) ? 2 : 1;
  const horas = podioMesHoras(row);
  const level = podioLevel(tierNum, horas);
  const medalName = MEDAL_NAME[level.medal] || "Bronce";
  const tierLabel = level.label + " (" + medalName + ")";

  if (tierNum === 2) {
    const rate = getTarifaTier2(horas);
    const next =
      level.level === 3 ? null : level.level === 2 ? META_T2_HORAS : T2_HORAS_NIVEL_2;
    const nextLabel =
      level.level === 3
        ? "Nivel máximo Tier 2"
        : level.level === 2
        ? "Nivel 3 (Oro) · $3.50/h"
        : "Nivel 2 (Plata) · $3.00/h";
    return {
      tier: level.medal,
      tier_num: 2,
      tier_label: tierLabel,
      level: level.level,
      level_label: level.label,
      level_short: level.short,
      medal: level.medal,
      medal_label: medalName,
      horas,
      rate,
      rate_extra: null,
      next_hours: next || META_T2_HORAS,
      next_label: nextLabel,
      gap: next ? Math.max(0, round2(next - horas)) : 0,
      maintain_hours: META_T2_HORAS,
      streak: 0,
      bonus_usd: 0,
    };
  }

  const rate = tarifaTier1(horas);
  const next = horas >= META_MENSUAL_HORAS ? null : META_MENSUAL_HORAS;
  return {
    tier: level.medal,
    tier_num: 1,
    tier_label: tierLabel,
    level: level.level,
    level_label: level.label,
    level_short: level.short,
    medal: level.medal,
    medal_label: medalName,
    horas,
    rate,
    rate_extra: horas > META_MENSUAL_HORAS ? TARIFA_EXCEDENTE : null,
    next_hours: next || META_MENSUAL_HORAS,
    next_label:
      horas >= META_MENSUAL_HORAS ? "Meta 100h alcanzada" : "Meta 100h · $2.50/h",
    gap: next ? Math.max(0, round2(next - horas)) : 0,
    maintain_hours: META_MENSUAL_HORAS,
    streak: 0,
    bonus_usd: 0,
  };
}

function progress(part, goal) {
  const g = Number(goal) || 0;
  if (g <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round(((Number(part) || 0) / g) * 100)));
}

const DEFAULT_GOALS = { daily: 5, weekly: 25, monthly: 101, usar_meta_personal: false };

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const cfg = config(env);
  cfg.hasSupabase = Boolean(cfg.serviceKey && cfg.supabaseUrl);
  cfg.subrequestsUsed = 0;
  const path = url.pathname.replace(/^\/aitrainer\/eod\/api/, "") || "/";
  const pace = makePacer(cfg);

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      },
    });
  }

  try {
    if (path === "/checkin" && request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      if (!body.email || !body.password) return json({ error: "email y password son obligatorios" }, 400);

      const email = String(body.email).trim().toLowerCase();
      const password = String(body.password);

      // 1. Login Firebase (Minute usa Firebase Auth)
      await sleep(1200);
      const auth = await firebaseLogin(cfg, email, password, pace);
      if (!auth.ok) return json({ error: "credenciales de Minute invalidas", detail: auth.error }, 422);

      // 2. Perfil + organizaciones
      await pace();
      const me = await minuteGet(cfg, auth.idToken, "/api/v1/users/me", {}, pace);
      if (!me.ok) return json({ error: "no se pudo obtener el perfil de Minute", detail: me.error }, 502);

      const profile = me.data || {};
      const orgs = Array.isArray(profile.organizations) ? profile.organizations : [];

      // 3. Datos del agente en Supabase (nivel es opcional: si la migracion no
      //    esta aplicada, se consulta sin esas columnas en vez de fallar todo).
      let agenteNombre = null;
      let agenteId = null;
      let participanteId = null;
      let supervisor = null;
      let agenteNivel = null;
      let agenteRacha = 0;

      let equipo = await safeSb(cfg, "equipo_empowerlink", {
        query: `?select=nombre,id,participante_id,supervisor,nivel,meses_consecutivos_oro&email=eq.${encodeURIComponent(email)}&limit=1`,
      });
      if (equipo.error) {
        equipo = await safeSb(cfg, "equipo_empowerlink", {
          query: `?select=nombre,id,participante_id,supervisor&email=eq.${encodeURIComponent(email)}&limit=1`,
        });
      }
      if (equipo.data && equipo.data.length > 0) {
        const eq = equipo.data[0];
        agenteNombre = eq.nombre;
        agenteId = eq.id;
        participanteId = eq.participante_id;
        supervisor = eq.supervisor;
        agenteNivel = eq.nivel || null;
        agenteRacha = Number(eq.meses_consecutivos_oro) || 0;
      }

      // 4. Cortes de Venezuela
      const now = new Date();
      const day = dayWindow(now);
      const week = weekWindow(now);
      const month = monthWindow(now);

      // 5. Sesiones desde la API de Minute (fuente de verdad).
      //    Se pide desde el inicio mas antiguo de los tres cortes (el dia
      //    operativo y la semana pueden empezar en el mes anterior).
      const fetchStart = new Date(Math.min(month.start.getTime(), week.start.getTime(), day.start.getTime()));
      const fetchEnd = new Date(now.getTime() + 60000);
      const debug = [];

      const collected = [];
      for (const org of orgs) {
        const orgKey = org && (org.resourceKey || org.resource_key);
        if (!orgKey) continue;
        await pace();
        const res = await minuteGet(
          cfg,
          auth.idToken,
          "/api/v1/organizations/" + encodeURIComponent(orgKey) + "/sessions",
          {
            start_date: fetchStart.toISOString(),
            end_date: fetchEnd.toISOString(),
            tz: VE_TZ,
          },
          pace,
        );
        if (!res.ok) {
          debug.push({ org: orgKey, error: res.error || ("HTTP " + res.status) });
          if (res.budgetExceeded) break;
          continue;
        }
        const rows = res.data && Array.isArray(res.data.sessions) ? res.data.sessions : [];
        for (const s of rows) collected.push(s);
      }

      const sessions = mergeSessions(collected);
      const daily = summarize(sessions, day.start, day.end);
      const weekly = summarize(sessions, week.start, week.end);
      const monthly = summarize(sessions, month.start, month.end);

      // Horas PAGABLES = minutos grabados - minutos rechazados.
      // Un video con reviewStatus "flagged" (rechazado) Minute no lo paga, asi
      // que no debe sumar a la semana ni al mes. Los "pending" se conservan:
      // Minute los paga como produccion y se resuelven dentro de las ~72 h de
      // revision; si luego se rechazan, el numero baja solo.
      const payableMinutes = (w) => Math.max(0, w.minutes - w.rejectedMinutes);
      const dailyHours = round2(daily.minutes / 60); // "grabadas hoy": produccion real del dia
      const weeklyHours = round2(payableMinutes(weekly) / 60);
      const monthlyHours = round2(payableMinutes(monthly) / 60);

      // 6. Metas personalizadas (si la tabla aun no existe se usan defaults)
      let goals = { ...DEFAULT_GOALS };
      const metas = await safeSb(cfg, "eod_metas_usuario", {
        query: `?select=meta_diaria_horas,meta_semanal_horas,meta_mensual_horas,usar_meta_personal&email_minute=eq.${encodeURIComponent(email)}&limit=1`,
      });
      if (metas.data && metas.data[0]) {
        const m = metas.data[0];
        goals = {
          daily: Number(m.meta_diaria_horas) || DEFAULT_GOALS.daily,
          weekly: Number(m.meta_semanal_horas) || DEFAULT_GOALS.weekly,
          monthly: Number(m.meta_mensual_horas) || DEFAULT_GOALS.monthly,
          usar_meta_personal: Boolean(m.usar_meta_personal),
        };
      }

      // 7. Rechazos y aprobaciones salen del reviewStatus de Minute (ver
      //    summarize). Antes se leian de minute_scrapper, que en esta cuenta
      //    estaba vacia y por eso "Horas rechazadas" mostraba 0.0 h aunque
      //    hubiera rechazos.

      // 8. Plan de carrera — la fuente de verdad es aiTrainer/Podio:
      //    se busca la ficha del agente en get_podio_equipo() (Tier 1 + Tier 2)
      //    y se calcula su tier/nivel con las mismas reglas del Podio.
      let career;
      try {
        const podioRows = await fetchPodioRoster(cfg);
        let podioRow = null;
        if (podioRows.length) {
          const links = await fetchRosterLinks(cfg);
          podioRow = matchPodioMember(podioRows, links, email, agenteNombre);
        }
        career = podioRow
          ? careerFromPodio(podioRow)
          : careerState(agenteNivel, monthlyHours, agenteRacha);
        if (!career.tier_num) career.tier_num = 1; // compat: sin match Podio
      } catch (e) {
        console.warn("[eod] Podio tier:", (e && e.message) || e);
        career = careerState(agenteNivel, monthlyHours, agenteRacha);
        career.tier_num = 1;
      }
      const monthlyGoal = goals.usar_meta_personal ? goals.monthly : career.next_hours || 101;

      // 9. Snapshot diario en Supabase (mejor esfuerzo: nunca bloquea la respuesta).
      //    La fecha del registro es el dia en que cierra el turno (8:00 pm).
      const fechaRegistro = veYmd(new Date(day.end.getTime() - 60000));
      const estadoAprobadoHoy = daily.rejectedCount > 0 ? "rechazado" : (daily.sessions > 0 ? "pendiente" : "sin actividad");
      await safeSb(cfg, "eod_minute_residencial", {
        method: "POST",
        query: "?on_conflict=fecha,email_minute",
        body: {
          fecha: fechaRegistro,
          email_minute: email,
          // La contrasena nunca se persiste: la columna es NOT NULL por legado.
          clave_minute: "",
          minutos_grabados: daily.minutes,
          videos_subidos: daily.videos,
          sesiones_grabadas: daily.sessions,
          tareas_distintas: daily.tasks,
          marcados_rechazados: daily.rejectedCount,
          estado_aprobado_hoy: estadoAprobadoHoy,
          agente_nombre: agenteNombre,
          agente_id: agenteId,
          participante_id: participanteId,
          supervisor: supervisor,
          datos_qa: {
            source: "minute-api",
            windows: {
              day: { start: day.start.toISOString(), end: day.end.toISOString() },
              week: { start: week.start.toISOString(), end: week.end.toISOString() },
              month: { start: month.start.toISOString(), end: month.end.toISOString() },
            },
            daily,
            weekly,
            monthly,
            orgs: orgs.map((o) => o && (o.resourceKey || o.resource_key)).filter(Boolean),
            debug,
          },
        },
        prefer: "resolution=merge-duplicates",
      });

      await safeSb(cfg, "rooster_interno", {
        method: "POST",
        query: "?on_conflict=email",
        body: { email: email, nombre: agenteNombre },
        prefer: "resolution=merge-duplicates",
      });

      const agentName =
        agenteNombre ||
        email
          .split("@")[0]
          .replace(/[._-]+/g, " ")
          .replace(/\b\w/g, (c) => c.toUpperCase());

      const dailyProgress = progress(daily.minutes, goals.daily * 60);
      const weeklyProgress = progress(payableMinutes(weekly), goals.weekly * 60);
      // monthlyGoal viene en HORAS: se compara contra las horas pagables.
      const monthlyProgress = progress(monthlyHours, monthlyGoal);

      return json({
        ok: true,
        email,
        source: "minute-api",
        windows: {
          day: { start: day.start.toISOString(), end: day.end.toISOString() },
          week: { start: week.start.toISOString(), end: week.end.toISOString() },
          month: { start: month.start.toISOString(), end: month.end.toISOString() },
        },
        agent: { nombre: agentName, nivel: agenteNivel || null, tier: career.tier_num || 1 },
        daily: {
          minutes: Math.round(daily.minutes),
          hours: dailyHours,
          progress: dailyProgress,
          goal: goals.daily,
          videos: daily.videos,
          approved_videos: daily.approvedVideos,
          rejected_videos: daily.rejectedVideos,
          pending_videos: daily.pendingVideos,
          rejected: daily.rejectedCount,
          approved: daily.approvedCount,
          sessions: daily.sessions,
          tasks: daily.tasks,
        },
        weekly: {
          minutes: Math.round(payableMinutes(weekly)),
          recorded_minutes: Math.round(weekly.minutes),
          hours: weeklyHours,
          recorded_hours: round2(weekly.minutes / 60),
          rejected_hours: round2(weekly.rejectedMinutes / 60),
          pending_hours: round2(weekly.pendingMinutes / 60),
          progress: weeklyProgress,
          goal: goals.weekly,
          videos: weekly.videos,
          approved_videos: weekly.approvedVideos,
          rejected_videos: weekly.rejectedVideos,
          pending_videos: weekly.pendingVideos,
          sessions: weekly.sessions,
        },
        monthly: {
          minutes: Math.round(payableMinutes(monthly)),
          recorded_minutes: Math.round(monthly.minutes),
          hours: monthlyHours,
          recorded_hours: round2(monthly.minutes / 60),
          rejected_hours: round2(monthly.rejectedMinutes / 60),
          pending_hours: round2(monthly.pendingMinutes / 60),
          videos: monthly.videos,
          approved_videos: monthly.approvedVideos,
          rejected_videos: monthly.rejectedVideos,
          pending_videos: monthly.pendingVideos,
          sessions: monthly.sessions,
          goal: monthlyGoal,
          progress: monthlyProgress,
        },
        rejected: {
          week_hours: round2(weekly.rejectedMinutes / 60),
          month_hours: round2(monthly.rejectedMinutes / 60),
          week_count: weekly.rejectedCount,
          month_count: monthly.rejectedCount,
        },
        career,
        goals: {
          daily: goals.daily,
          weekly: goals.weekly,
          monthly: goals.monthly,
          usar_meta_personal: goals.usar_meta_personal,
        },
        debug: debug.length ? debug : undefined,
        message: `Gracias por tu jornada de hoy. Hiciste ${dailyHours.toFixed(1)} horas hoy, lo cual es ${dailyProgress}% de la meta diaria.`,
      });
    }

    if (path === "/goals" && request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const d = Number(body.meta_diaria);
      const s = Number(body.meta_semanal);
      const m = Number(body.meta_mensual);
      if (!email || !password) return json({ error: "email y password son obligatorios" }, 400);
      if (!cfg.hasSupabase) return json({ error: "Supabase no configurado en el Worker" }, 503);

      // Verificar identidad contra Minute antes de escribir metas de otro agente
      const auth = await firebaseLogin(cfg, email, password, pace);
      if (!auth.ok) return json({ error: "credenciales de Minute invalidas", detail: auth.error }, 422);

      if (![d, s, m].every((n) => Number.isFinite(n) && n > 0)) {
        return json({ error: "las metas deben ser numeros positivos" }, 400);
      }
      try {
        await sb(cfg, "eod_metas_usuario", {
          method: "POST",
          query: "?on_conflict=email_minute",
          body: {
            email_minute: email,
            meta_diaria_horas: d,
            meta_semanal_horas: s,
            meta_mensual_horas: m,
            usar_meta_personal: Boolean(body.usar_meta_personal),
            updated_at: new Date().toISOString(),
          },
          prefer: "resolution=merge-duplicates",
        });
      } catch (e) {
        return json({ error: "no se pudieron guardar las metas", detail: (e && e.message) || e }, 502);
      }
      return json({
        ok: true,
        goals: {
          daily: d,
          weekly: s,
          monthly: m,
          usar_meta_personal: Boolean(body.usar_meta_personal),
        },
      });
    }

    return json({ error: "ruta no encontrada" }, 404);
  } catch (e) {
    console.error("EOD checkin error:", e);
    return json({ error: (e && e.message) || String(e) }, 500);
  }
}
