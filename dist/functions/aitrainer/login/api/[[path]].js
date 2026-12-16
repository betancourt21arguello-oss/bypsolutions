// ============================================================================
// Login automatico a Minute — segunda fuente de verdad
// ----------------------------------------------------------------------------
// Ruta: POST https://<dominio>/aitrainer/login/api/sync
//
// Para que existe
// ---------------
// El scraper horario (unified_scraper.js -> podio_hoy) es la primera fuente:
// si el agente produjo horas hoy, el portal lo pinta como "con login". Cuando
// el scraper falla o va retrasado, este endpoint consulta la API de Minute con
// las credenciales de public.minute_credenciales y guarda en
// public.minute_login_dia si el agente, en la ventana operativa de Venezuela,
// inicio al menos una sesion o produjo al menos 1 minuto.
//
// Diferencias a proposito con /aitrainer/eod/api/checkin
// ------------------------------------------------------
//   - Se registra como "login" (minute_login_dia.origen = 'login'), NUNCA como
//     finalizacion de jornada. No escribe eod_minute_residencial.
//   - No descarga detalle de sesiones ni uploads: solo el listado de sesiones.
//     Es la menor huella posible para saber si hubo actividad.
//   - Corre en lotes pequenos y con ritmo + jitter. Un login por credencial por
//     pasada; el GitHub Action lo invoca en bucle hasta terminar.
//
// Seguridad
// ---------
// Requiere el secreto MINUTE_LOGIN_TOKEN en el Worker y el header
// x-login-token (o ?token=). Si el secreto no esta configurado, falla cerrado.
//
// Parametros del endpoint
// -----------------------
//   offset  fila inicial de minute_credenciales (default 0)
//   limit   1..6 credenciales por invocacion (default MINUTE_LOGIN_BATCH o 3)
//   force   1 para re-chequear aunque ya se haya hecho hace < skipMinutes
//   dry     1 para devolver que credenciales se procesarian, sin llamar a Minute
//
// Variables de entorno (Cloudflare Pages)
// ---------------------------------------
//   MINUTE_LOGIN_TOKEN              obligatorio
//   SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY   (ya usados por eod/qa)
//   MINUTE_API_KEY                  opcional (Firebase Web API key)
//   MINUTE_LOGIN_MIN_INTERVAL_MS    default 1400
//   MINUTE_LOGIN_JITTER_MS          default 900
//   MINUTE_LOGIN_BATCH              default 3 (max 6)
//   MINUTE_LOGIN_SKIP_MINUTES       default 90 (idempotencia entre reintentos)
//   MINUTE_LOGIN_MAX_ORGS           default 3 (limite de organizaciones leidas)
//   MINUTE_LOGIN_MAX_SUBREQUESTS    default 42 (Cloudflare permite 50)
// ============================================================================

const IDENTITY_HOST = "https://identitytoolkit.googleapis.com";
const API_HOST =
  "https://minute-api-production.nicebush-c949d8c8.eastus2.azurecontainerapps.io";
const APP_VERSION = "1.29.0";
const VE_UTC_OFFSET_HOURS = 4; // Venezuela = UTC-4, sin horario de verano.

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const pad2 = (n) => String(n).padStart(2, "0");
const normEmail = (v) => String(v || "").trim().toLowerCase();
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers,
    },
  });

/* ------------------------------------------------------------------ config */

function config(env) {
  return {
    supabaseUrl: (env.SUPABASE_URL || env.VITE_SUPABASE_URL || "").replace(/\/$/, ""),
    serviceKey: env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY || "",
    firebaseKey:
      env.MINUTE_API_KEY ||
      env.VITE_MINUTE_FIREBASE_API_KEY ||
      "AIzaSyD1wdhw0mNPRIWA7ZALPnbZu4Lg7Lax5uE",
    token: env.MINUTE_LOGIN_TOKEN || "",
    minIntervalMs: Math.max(700, Number(env.MINUTE_LOGIN_MIN_INTERVAL_MS || 1400) || 1400),
    jitterMs: Math.max(0, Number(env.MINUTE_LOGIN_JITTER_MS || 900) || 900),
    batchDefault: Math.min(6, Math.max(1, Number(env.MINUTE_LOGIN_BATCH || 3) || 3)),
    skipMinutes: Math.max(0, Number(env.MINUTE_LOGIN_SKIP_MINUTES || 90) || 90),
    maxOrgs: Math.min(5, Math.max(1, Number(env.MINUTE_LOGIN_MAX_ORGS || 3) || 3)),
    maxSubrequests: Math.min(45, Math.max(10, Number(env.MINUTE_LOGIN_MAX_SUBREQUESTS || 42) || 42)),
  };
}

/* ------------------------------------------------------------- subrequests */

async function workerFetch(cfg, url, options, reserve = 0) {
  if (cfg.subrequestsUsed >= cfg.maxSubrequests - reserve) {
    const error = new Error("se alcanzo el limite seguro de subrequests de Cloudflare");
    error.code = "SUBREQUEST_BUDGET_EXCEEDED";
    throw error;
  }
  cfg.subrequestsUsed++;
  return fetch(url, options);
}

/** Un solo limitador global de ritmo, con jitter (igual que el scraper/QA). */
function makePacer(cfg) {
  let nextAt = 0;
  return async function pace() {
    const now = Date.now();
    const target = Math.max(now, nextAt);
    nextAt = target + cfg.minIntervalMs + Math.random() * cfg.jitterMs;
    if (target > now) await sleep(target - now);
  };
}

function safeEqual(a, b) {
  const x = String(a || "");
  const y = String(b || "");
  if (x.length !== y.length) return false;
  let out = 0;
  for (let i = 0; i < x.length; i++) out |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return out === 0;
}

/* ---------------------------------------------------------------- supabase */

async function sb(cfg, table, opts = {}) {
  if (!cfg.supabaseUrl || !cfg.serviceKey) throw new Error("Supabase no configurado");
  const { method = "GET", query = "", body = null, prefer = "", reserve = 0 } = opts;
  const headers = {
    apikey: cfg.serviceKey,
    Authorization: "Bearer " + cfg.serviceKey,
    "Content-Type": "application/json",
  };
  if (prefer) headers.Prefer = prefer;

  const res = await workerFetch(
    cfg,
    cfg.supabaseUrl + "/rest/v1/" + table + (query || ""),
    { method, headers, body: body ? JSON.stringify(body) : undefined },
    reserve,
  );
  const text = await res.text();
  if (!res.ok) {
    throw new Error("Supabase " + table + " HTTP " + res.status + ": " + text.slice(0, 300));
  }
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return data;
}

/* --------------------------------------------------------------- operativa */

/**
 * Ventana operativa de Venezuela: dia anterior 20:01 -> dia en curso 20:01.
 *
 * `fecha` es la etiqueta del dia que TERMINA a las 20:00. Entre las 20:01 y
 * las 23:59 la etiqueta ya es el dia siguiente (misma regla que
 * portal-app/src/components/InformeDiario/lib/fechas.ts).
 */
export function operatingDay(now = new Date()) {
  // Restar el offset y leer componentes UTC = hora de pared de Caracas.
  const ve = new Date(now.getTime() - VE_UTC_OFFSET_HOURS * 3600000);
  const y = ve.getUTCFullYear();
  const m = ve.getUTCMonth() + 1;
  const d = ve.getUTCDate();
  const hh = ve.getUTCHours();
  const mm = ve.getUTCMinutes();

  const afterCut = hh > 20 || (hh === 20 && mm >= 1);
  const labelDt = new Date(Date.UTC(y, m - 1, d + (afterCut ? 1 : 0), 12, 0, 0));
  const label = {
    y: labelDt.getUTCFullYear(),
    m: labelDt.getUTCMonth() + 1,
    d: labelDt.getUTCDate(),
  };

  const prevDt = new Date(Date.UTC(label.y, label.m - 1, label.d - 1, 12, 0, 0));
  const prev = {
    y: prevDt.getUTCFullYear(),
    m: prevDt.getUTCMonth() + 1,
    d: prevDt.getUTCDate(),
  };

  const start = new Date(
    Date.UTC(prev.y, prev.m - 1, prev.d, 20 + VE_UTC_OFFSET_HOURS, 1, 0, 0),
  );
  const end = new Date(
    Date.UTC(label.y, label.m - 1, label.d, 20 + VE_UTC_OFFSET_HOURS, 1, 0, 0),
  );

  return {
    fecha: label.y + "-" + pad2(label.m) + "-" + pad2(label.d),
    start,
    end,
    startMs: start.getTime(),
    endMs: end.getTime(),
    afterCut,
  };
}

export function sessionTimestamp(s) {
  const raw = s && (s.recordedAt || s.uploadedAt || s.createdAt || s.lastModified);
  const t = raw ? Date.parse(raw) : NaN;
  return Number.isFinite(t) ? t : null;
}

/** Agrega solo las sesiones cuya fecha cae dentro de la ventana operativa. */
export function summarizeSessions(sessions, startMs, endMs) {
  let minutos = 0;
  let sesiones = 0;
  let videos = 0;
  for (const s of sessions || []) {
    const ts = sessionTimestamp(s);
    if (ts === null || ts < startMs || ts >= endMs) continue;
    sesiones++;
    const dur =
      Number(
        s.totalDurationMs != null
          ? s.totalDurationMs
          : s.durationMs != null
            ? s.durationMs
            : s.duration_ms,
      ) || 0;
    minutos += dur / 60000;
    videos +=
      Number(s.fileCount != null ? s.fileCount : s.file_count) || 0;
  }
  return { minutos: round2(minutos), sesiones, videos };
}

/* ------------------------------------------------------------------ minute */

async function firebaseLogin(cfg, email, password, pace) {
  await pace();
  let res;
  try {
    res = await workerFetch(
      cfg,
      IDENTITY_HOST + "/v1/accounts:signInWithPassword?key=" + cfg.firebaseKey,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
        signal: AbortSignal.timeout(30000),
      },
      1,
    );
  } catch (e) {
    if (e && e.code === "SUBREQUEST_BUDGET_EXCEEDED") {
      return { ok: false, error: e.message, budget: true };
    }
    return { ok: false, error: "network: " + ((e && e.message) || e) };
  }

  const j = await res.json().catch(() => null);
  if (j && j.idToken) {
    return { ok: true, email: j.email || email, idToken: j.idToken, uid: j.localId };
  }
  const msg = (j && j.error && j.error.message) || "HTTP " + res.status;
  return {
    ok: false,
    error: msg,
    rateLimited: /TOO_MANY_ATTEMPTS|BLOCKING_FUNCTION|IP_BLOCK/i.test(msg),
  };
}

async function minuteGet(cfg, token, pathname, pace, reserve = 1) {
  const url = API_HOST + pathname;
  for (let attempt = 0; attempt < 2; attempt++) {
    await pace();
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
          signal: AbortSignal.timeout(30000),
        },
        reserve,
      );
    } catch (e) {
      if (e && e.code === "SUBREQUEST_BUDGET_EXCEEDED") {
        return { ok: false, status: 0, error: e.message, budget: true };
      }
      if (attempt === 0) {
        await sleep(700);
        continue;
      }
      return { ok: false, status: 0, error: "network: " + ((e && e.message) || e) };
    }

    let text = "";
    try {
      text = await res.text();
    } catch {
      /* respuesta sin cuerpo */
    }
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }

    if (res.ok) return { ok: true, status: res.status, data };
    if (res.status === 429) {
      return { ok: false, status: 429, data, error: "HTTP 429", rateLimited: true };
    }
    if (res.status >= 500 && attempt === 0) {
      await sleep(900);
      continue;
    }
    return {
      ok: false,
      status: res.status,
      data,
      error: "HTTP " + res.status + ": " + (data && data.detail ? data.detail : ""),
    };
  }
  return { ok: false, status: 0, error: "timeout" };
}

/* --------------------------------------------------------------- un agente */

async function checkAccount(cfg, cred, win, pace) {
  const email = normEmail(cred.email_minute);
  const base = {
    email_minute: email,
    agente_nombre: cred.agente_nombre || null,
    fecha: win.fecha,
    logged_in: false,
    minutos: 0,
    sesiones: 0,
    videos: 0,
    confiable: false,
    ventana_inicio: win.start.toISOString(),
    ventana_fin: win.end.toISOString(),
    error: null,
  };

  if (!cred.clave_minute) {
    return { ...base, error: "credencial sin clave" };
  }

  const auth = await firebaseLogin(cfg, email, cred.clave_minute, pace);
  if (!auth.ok) {
    return {
      ...base,
      error: "login: " + auth.error,
      rateLimited: Boolean(auth.rateLimited),
      budget: Boolean(auth.budget),
    };
  }

  const me = await minuteGet(cfg, auth.idToken, "/api/v1/users/me", pace);
  if (!me.ok) {
    return {
      ...base,
      error: "users/me: " + me.error,
      rateLimited: Boolean(me.rateLimited),
      budget: Boolean(me.budget),
    };
  }

  const profile = me.data || {};
  const orgs = Array.isArray(profile.organizations) ? profile.organizations : null;
  if (!orgs) {
    return { ...base, error: "users/me sin organizations" };
  }

  const usadas = orgs.slice(0, cfg.maxOrgs);
  let fallas = orgs.length - usadas.length;
  let leidas = 0;
  let minutos = 0;
  let sesiones = 0;
  let videos = 0;

  for (const org of usadas) {
    const key = org && (org.resourceKey || org.resource_key);
    if (!key) {
      fallas++;
      continue;
    }
    const list = await minuteGet(
      cfg,
      auth.idToken,
      "/api/v1/organizations/" + encodeURIComponent(key) + "/sessions",
      pace,
    );
    if (!list.ok) {
      fallas++;
      if (list.rateLimited) {
        return {
          ...base,
          error: "sessions: rate limit",
          rateLimited: true,
          confiable: leidas > 0 && sesiones > 0,
        };
      }
      if (list.budget) {
        return {
          ...base,
          error: "presupuesto de subrequests agotado",
          budget: true,
          confiable: leidas > 0 && sesiones > 0,
        };
      }
      continue;
    }
    leidas++;
    const agg = summarizeSessions(
      list.data && list.data.sessions,
      win.startMs,
      win.endMs,
    );
    minutos += agg.minutos;
    sesiones += agg.sesiones;
    videos += agg.videos;
  }

  // Sin organizaciones no hay donde producir: la lectura es concluyente.
  // Con organizaciones, si falto alguna y aun no hay actividad, no se puede
  // afirmar "no hizo login" -> confiable=false.
  const confiable =
    orgs.length === 0 ? true : leidas > 0 && (fallas === 0 || sesiones > 0);

  return {
    ...base,
    logged_in: sesiones > 0 || minutos >= 1,
    minutos: round2(minutos),
    sesiones,
    videos,
    confiable,
    error:
      fallas > 0
        ? fallas + " organizacion(es) no se pudieron leer"
        : null,
  };
}

/* ---------------------------------------------------------------- handler */

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const cfg = config(env || {});
  cfg.subrequestsUsed = 0;
  const path = url.pathname.replace(/^\/aitrainer\/login\/api/, "") || "/";
  const win = operatingDay(new Date());

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, x-login-token",
      },
    });
  }

  if (path === "/" || path === "/health") {
    return json({
      ok: true,
      service: "minute-login",
      token_required: Boolean(cfg.token),
      batch_default: cfg.batchDefault,
      skip_minutes: cfg.skipMinutes,
      max_orgs: cfg.maxOrgs,
      fecha_operativa: win.fecha,
      ventana: { inicio: win.start.toISOString(), fin: win.end.toISOString() },
      now: new Date().toISOString(),
    });
  }

  if (path !== "/sync") {
    return json({ error: "ruta no encontrada" }, 404);
  }

  if (!cfg.token) {
    return json({ error: "falta MINUTE_LOGIN_TOKEN en el Worker" }, 500);
  }
  const token =
    request.headers.get("x-login-token") || url.searchParams.get("token") || "";
  if (!safeEqual(token, cfg.token)) {
    return json({ error: "token invalido" }, 401);
  }

  if (!cfg.supabaseUrl || !cfg.serviceKey) {
    return json({ error: "faltan los secretos de Supabase en el Worker" }, 500);
  }

  const offset = Math.max(0, Number(url.searchParams.get("offset") || 0) || 0);
  const limit = Math.min(
    6,
    Math.max(
      1,
      Number(url.searchParams.get("limit") || cfg.batchDefault) || cfg.batchDefault,
    ),
  );
  const force = ["1", "true"].includes(url.searchParams.get("force") || "");
  const dry = ["1", "true"].includes(url.searchParams.get("dry") || "");

  try {
    const raw = await sb(cfg, "minute_credenciales", {
      query:
        "?select=email_minute,clave_minute,agente_nombre,origen,verificado" +
        "&order=email_minute&limit=" + limit + "&offset=" + offset,
      reserve: 2,
    });

    const fetched = Array.isArray(raw) ? raw : [];
    const nextOffset = fetched.length < limit ? null : offset + limit;
    const valid = fetched.filter((c) => c && c.email_minute && c.clave_minute);

    if (!valid.length) {
      return json({
        ok: true,
        fecha: win.fecha,
        ventana: { inicio: win.start.toISOString(), fin: win.end.toISOString() },
        batch: { offset, limit, fetched: fetched.length, valid: 0, processed: 0 },
        next_offset: nextOffset,
        stop: false,
      });
    }

    if (dry) {
      return json({
        ok: true,
        dry: true,
        fecha: win.fecha,
        ventana: { inicio: win.start.toISOString(), fin: win.end.toISOString() },
        batch: { offset, limit, fetched: fetched.length, valid: valid.length },
        credenciales: valid.map((c) => ({
          email: normEmail(c.email_minute),
          nombre: c.agente_nombre || null,
          origen: c.origen || null,
        })),
        next_offset: nextOffset,
      });
    }

    // Idempotencia: no repetir un chequeo reciente de la misma fecha operativa.
    let recientes = new Set();
    if (!force && cfg.skipMinutes > 0) {
      const since = new Date(Date.now() - cfg.skipMinutes * 60000).toISOString();
      const rec = await sb(cfg, "minute_login_dia", {
        query:
          "?select=email_minute&fecha=eq." +
          win.fecha +
          "&checked_at=gte." +
          encodeURIComponent(since),
        reserve: 2,
      });
      recientes = new Set(
        (Array.isArray(rec) ? rec : []).map((r) => normEmail(r.email_minute)),
      );
    }

    const pendientes = valid.filter(
      (c) => !recientes.has(normEmail(c.email_minute)),
    );

    // Orden aleatorio dentro del lote: dos pasadas no empiezan por la misma
    // persona y el patron de llamadas no es predecible.
    for (let i = pendientes.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pendientes[i], pendientes[j]] = [pendientes[j], pendientes[i]];
    }

    const pace = makePacer(cfg);
    const rows = [];
    let stop = false;
    let rateLimited = false;

    for (const cred of pendientes) {
      const row = await checkAccount(cfg, cred, win, pace);
      rows.push(row);
      if (row.rateLimited) {
        stop = true;
        rateLimited = true;
        break;
      }
      if (row.budget) {
        stop = true;
        break;
      }
    }

    if (rows.length) {
      try {
        await sb(cfg, "rpc/minute_login_sync_save", {
          method: "POST",
          body: { p_rows: rows },
          reserve: 0,
        });
      } catch (e) {
        // Respaldo si la RPC aun no esta aplicada: se guarda el resultado igual.
        console.warn("[minute-login] RPC fallo, upsert directo:", (e && e.message) || e);
        await sb(cfg, "minute_login_dia", {
          method: "POST",
          query: "?on_conflict=email_minute,fecha",
          body: rows,
          prefer: "resolution=merge-duplicates,return=minimal",
          reserve: 0,
        });
      }
    }

    return json({
      ok: true,
      fecha: win.fecha,
      ventana: { inicio: win.start.toISOString(), fin: win.end.toISOString() },
      batch: {
        offset,
        limit,
        fetched: fetched.length,
        valid: valid.length,
        recent_skipped: valid.length - pendientes.length,
        processed: rows.length,
      },
      resumen: {
        con_login: rows.filter((r) => r.confiable && r.logged_in).length,
        sin_login: rows.filter((r) => r.confiable && !r.logged_in).length,
        sin_dato: rows.filter((r) => !r.confiable).length,
        errores: rows.filter((r) => r.error).length,
      },
      rate_limited: rateLimited,
      stop,
      next_offset: stop ? null : nextOffset,
      results: rows.map((r) => ({
        email: r.email_minute,
        nombre: r.agente_nombre,
        logged_in: r.logged_in,
        confiable: r.confiable,
        minutos: r.minutos,
        sesiones: r.sesiones,
        error: r.error,
      })),
    });
  } catch (e) {
    return json({ error: (e && e.message) || String(e) }, 500);
  }
}
