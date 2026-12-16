// Portal EoD de Minute — https://bypsolutionsbpo.com/aitrainer/eod/api/checkin
// Login a Minute con Firebase Auth y calculo de produccion directamente contra la
// API de Minute (sesiones del usuario), con cortes de Venezuela:
//   - Diario:   dia calendario 00:00 -> 24:00 (America/Caracas). Es "hoy" tal
//               como lo entiende el operador: un checkout a las 8:30 pm debe
//               incluir toda la jornada, no arrancar en cero al pasar el corte.
//   - Semanal:  domingo 8:01 pm -> domingo 8:00 pm
//   - Mensual:  1ro del mes 00:00 -> primer dia del mes siguiente 00:00
// Supabase guarda credenciales (minute_credenciales), metas y un snapshot
// diario (eod_minute_residencial). Si Supabase falla, la respuesta se sirve
// igual con los datos de Minute.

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
const TARIFA_EXCEDENTE = 3.33; // Tier 1: cada hora después de 100h
const META_MENSUAL_HORAS = 100; // Tier 1
const META_T2_HORAS = 101; // Tier 2: retención (tarifa máxima desde 101h)
const T2_HORAS_NIVEL_2 = 51; // Tier 2 nivel 2 desde 51h
const T2_HORAS_NIVEL_3 = 81; // Tier 2 nivel 3 desde 81h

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

/* --------------------- Metodo de pago (Binance ID) --------------------- */

/** Mismo normalizado que los RPC: espacios y guiones fuera. */
function normalizeBinanceId(value) {
  return String(value || "").replace(/[\s-]+/g, "").trim();
}

/**
 * Validacion identica a aitrainer/apply/paymentInfo.tsx. Deliberadamente
 * permisiva: Binance usa el formato corto numerico y el legacy con @.
 */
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

function getTarifaTier2(horas) {
  if (horas <= 0) return 0;
  if (horas <= 50) return 2.0;
  if (horas <= 80) return 2.5;
  if (horas <= 100) return 3.0;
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
    (n.includes("tayron") && n.includes("alvarez") && n.includes("mata")) ||
    // Maite Lorena Chacon Macias: Tier 2 en BD, match por nombre falla entre
    // tier 1 ("Maite Lorena Chacon Macias") y tier 2 ("Maite chacon").
    (n.includes("maite") && n.includes("chacon") && (n.includes("lorena") || n.includes("macias")))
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
 * Horas ACEPTADAS de TTAI New Codes del mes corriente por persona (solo Tier 0).
 * Fuente: RPC get_podio_new_codes_mes (misma que usa el Podio; migracion
 * 20261215120000). Devuelve Map<nombre_normalizado, horas>. Si la RPC no
 * existe o falla, Map vacio: el Tier 0 sigue mostrando sus horas normales.
 */
async function fetchNewCodesMes(cfg, now) {
  const map = new Map();
  if (!cfg.hasSupabase) return map;
  try {
    const p = veParts(now || new Date());
    const mes = p.y + "-" + String(p.m).padStart(2, "0") + "-01";
    const res = await safeSb(cfg, "rpc/get_podio_new_codes_mes", {
      method: "POST",
      body: { p_mes: mes },
      reserve: 1,
    });
    if (res.error) return map;
    let rows = res.data;
    if (Array.isArray(rows) && rows.length > 0 && rows[0] && Array.isArray(rows[0].get_podio_new_codes_mes)) {
      rows = rows[0].get_podio_new_codes_mes;
    }
    if (rows && !Array.isArray(rows) && Array.isArray(rows.get_podio_new_codes_mes)) {
      rows = rows.get_podio_new_codes_mes;
    }
    if (!Array.isArray(rows)) return map;
    for (const r of rows) {
      if (!r) continue;
      const key = normalizarNombre(r.nombre);
      if (!key) continue;
      const h = round2(parseHoras(r.horas_aprobadas_mes) || 0);
      map.set(key, round2((map.get(key) || 0) + h));
    }
  } catch (e) {
    console.warn("[eod] New Codes mes:", (e && e.message) || e);
  }
  return map;
}

/** Horas New Codes de una persona por sus nombres candidatos (sin duplicar). */
function newCodesHorasPara(map, nombres) {
  if (!(map instanceof Map) || map.size === 0) return 0;
  let total = 0;
  const vistos = new Set();
  for (const n of nombres || []) {
    const key = normalizarNombre(n);
    if (!key || vistos.has(key)) continue;
    vistos.add(key);
    total += Number(map.get(key)) || 0;
  }
  return round2(total);
}

/* --------------------- Identidad: email Minute -> nombre --------------------- */

/**
 * Nombres candidatos del agente que inicio sesion en Minute.
 *
 * El correo de Minute casi nunca coincide con `equipo_empowerlink.email`
 * (esa columna esta vacia en la mayoria de las filas). La RPC
 * eod_identity_names() cruza el correo contra todas las fuentes que si lo
 * tienen: alias explicitos, correo institucional, Tier 2, links del roster,
 * rooster_interno, recruits (postulacion) y el historial del propio EoD.
 */
async function fetchIdentityNames(cfg, email) {
  const emailKey = String(email || "").trim().toLowerCase();
  const nombres = [];
  const push = (n) => {
    const limpio = String(n || "").trim();
    const key = normalizarNombre(limpio);
    if (!key) return;
    if (!nombres.some((x) => normalizarNombre(x) === key)) nombres.push(limpio);
  };

  if (!emailKey) return nombres;

  const rpc = await safeSb(cfg, "rpc/eod_identity_names", {
    method: "POST",
    body: { p_email: emailKey },
    reserve: 2,
  });
  if (rpc.data && !rpc.error) {
    const rows = Array.isArray(rpc.data) ? rpc.data : [];
    for (const r of rows) push(typeof r === "string" ? r : r && r.nombre);
  }
  if (nombres.length) return nombres;

  // Respaldo si la migracion de la RPC aun no esta aplicada.
  const recruits = await safeSb(cfg, "recruits", {
    query: `?select=full_name&email=eq.${encodeURIComponent(emailKey)}&limit=2`,
    reserve: 1,
  });
  if (Array.isArray(recruits.data)) recruits.data.forEach((r) => push(r.full_name));

  const historial = await safeSb(cfg, "eod_minute_residencial", {
    query: `?select=agente_nombre&email_minute=eq.${encodeURIComponent(emailKey)}&agente_nombre=not.is.null&order=fecha.desc&limit=3`,
    reserve: 1,
  });
  if (Array.isArray(historial.data)) historial.data.forEach((r) => push(r.agente_nombre));

  return nombres;
}

/* --------------------- Roster Podio: Tier 1 + Tier 2 fusionados --------------------- */

/** Fila Tier 2 pura (miembro_key "t2:..."); las filas base son "t1:...". */
function esFilaTier2(row) {
  const key = String((row && row.miembro_key) || "");
  if (key.startsWith("t2:")) return true;
  if (key.startsWith("t1:")) return false;
  return Number(row && row.tier) === 2;
}

function horasNetas(horas, prevMonth) {
  return Math.max(0, round2(getNetHours(parseHoras(horas), prevMonth)));
}

/**
 * Fusiona Tier 1 + Tier 2 en una sola ficha por persona, igual que
 * mergeTierMembers() de aiTrainer/Podio: se conserva la fila base (Tier 1) y
 * se le adjuntan las horas Tier 2. El match es por email exacto y, si no hay,
 * por nombre normalizado (mayusculas/acentos/espacios no importan).
 *
 * Campos que agrega cada ficha:
 *   tier1_horas / tier1_prev  horas crudas de la fila base (equipo_empowerlink)
 *   tier2_horas / tier2_prev  horas crudas de la fila Tier 2 (equipo_tier2)
 *   emails[]                  todos los correos conocidos de la persona
 */
function mergePodioRoster(rows) {
  const bases = [];
  const tier2 = [];

  for (const row of rows) {
    if (!row) continue;
    const esT2 = esFilaTier2(row);
    // Fila base ya agregada por podio_roster_links: el RPC sumo las cuentas
    // Tier 2 en horas_aprobadas y dejo prev_month = NULL.
    const agregadaPorLinks =
      !esT2 && Number(row.tier) === 2 && row.tier2_horas_aprobadas != null;

    const miembro = {
      ...row,
      // Tier 0 (New Codes) se conserva: su tarifa es plana y sus horas son
      // normales + New Codes aceptadas (get_podio_equipo ya devuelve tier 0).
      tier: esT2 ? 2 : Number(row.tier) === 2 ? 2 : Number(row.tier) === 0 ? 0 : 1,
      emails: row.email ? [row.email] : [],
      tier1_horas: esT2 ? null : agregadaPorLinks ? null : row.horas_aprobadas ?? null,
      tier1_prev: esT2 ? null : row.prev_month ?? null,
      tier2_horas: esT2 ? row.horas_aprobadas ?? null : agregadaPorLinks ? row.tier2_horas_aprobadas : null,
      tier2_prev: esT2 ? row.prev_month ?? null : null,
      tier2_horas_aprobadas: esT2 ? row.horas_aprobadas ?? null : agregadaPorLinks ? row.tier2_horas_aprobadas : null,
    };
    if (esT2) tier2.push(miembro);
    else bases.push(miembro);
  }

  const porEmail = new Map();
  const porNombre = new Map();
  for (const m of bases) {
    for (const e of m.emails) {
      const key = String(e || "").trim().toLowerCase();
      if (key) porEmail.set(key, m);
    }
    porNombre.set(normalizarNombre(m.nombre), m);
  }

  for (const t2 of tier2) {
    const emailKey = String(t2.email || "").trim().toLowerCase();
    const nombreKey = normalizarNombre(t2.nombre);
    const base = (emailKey && porEmail.get(emailKey)) || porNombre.get(nombreKey);

    if (!base) {
      bases.push(t2);
      if (emailKey) porEmail.set(emailKey, t2);
      porNombre.set(nombreKey, t2);
      continue;
    }

    // Tier 0 (New Codes) manda: una fila Tier 2 suelta de la misma persona
    // no lo convierte en Tier 2 (get_podio_equipo ya la excluye; defensa).
    if (base.tier === 0) continue;

    base.tier = 2;
    base.tier2_horas = t2.tier2_horas;
    base.tier2_prev = t2.tier2_prev;
    base.tier2_horas_aprobadas = t2.tier2_horas_aprobadas;
    base.headmount_propio = Boolean(t2.headmount_propio);
    base.email = t2.email ?? base.email ?? null;
    if (t2.email) base.emails.push(t2.email);
  }

  for (const m of bases) {
    // Tier 0 (New Codes) manda sobre el Tier 2 forzado por nombre
    // (p. ej. Maite Lorena Chacon Macias está en ambos).
    if (m.tier !== 0 && esTier2Forzado(m.nombre)) m.tier = 2;
  }
  return bases;
}

/** Tokens del nombre normalizado (sin acentos, minusculas). */
function nombreTokens(nombre) {
  return normalizarNombre(nombre).split(" ").filter(Boolean);
}

/**
 * Puntaje de parecido entre dos nombres completos.
 * Exige mismo primer nombre y que TODOS los tokens del nombre corto esten en
 * el largo (p. ej. "Richard Andrade" dentro de "Richard Rafael Andrade Pinto").
 * Devuelve 0 cuando no hay evidencia suficiente: nunca adivina.
 */
function puntajeNombre(a, b) {
  const ta = nombreTokens(a);
  const tb = nombreTokens(b);
  if (ta.length < 2 || tb.length < 2) return 0;
  if (ta[0] !== tb[0]) return 0;
  const corto = ta.length <= tb.length ? ta : tb;
  const largo = new Set(ta.length <= tb.length ? tb : ta);
  if (corto.length < 2) return 0;
  if (!corto.every((t) => largo.has(t))) return 0;
  // Mas tokens coincidentes = mejor; empate se resuelve por ficha Tier 2.
  return corto.length * 10 + (corto.length / largo.size) * 5;
}

/**
 * Encuentra la ficha fusionada de Podio del agente que inicio sesion en Minute.
 * Orden:
 *   1. email exacto (incluye correos Tier 2 de la persona)
 *   2. nombre exacto normalizado (cualquier nombre candidato)
 *   3. email Tier 2 vinculado en podio_roster_links -> nombre del agente
 *   4. subconjunto de tokens del nombre, solo si hay UN unico mejor candidato
 */
function matchPodioMember(members, links, email, nombres) {
  const emailKey = String(email || "").trim().toLowerCase();
  const candidatos = (nombres || []).map(normalizarNombre).filter(Boolean);

  if (emailKey) {
    const porEmail = members.find((m) =>
      (m.emails || []).some((e) => String(e || "").trim().toLowerCase() === emailKey),
    );
    if (porEmail) return porEmail;
  }

  for (const key of candidatos) {
    const exacto = members.find((m) => normalizarNombre(m.nombre) === key);
    if (exacto) return exacto;
  }

  if (emailKey) {
    const link = (links || []).find(
      (l) => String(l.tier2_email || "").trim().toLowerCase() === emailKey,
    );
    if (link) {
      const agentKey = normalizarNombre(link.podio_agent);
      const porLink = members.find((m) => normalizarNombre(m.nombre) === agentKey);
      if (porLink) return porLink;
    }
  }

  const puntuados = [];
  for (const key of candidatos) {
    for (const m of members) {
      const score = puntajeNombre(key, m.nombre);
      if (score > 0) puntuados.push({ m, score, tier2: Number(m.tier) === 2 });
    }
  }
  if (puntuados.length) {
    puntuados.sort((a, b) => b.score - a.score || Number(b.tier2) - Number(a.tier2));
    const mejor = puntuados[0];
    const empate = puntuados[1] && puntuados[1].score === mejor.score;
    if (!empate) return mejor.m;
  }

  return null;
}

/**
 * Horas del mes de la ficha fusionada, con el criterio de Podio
 * (utils/horas.ts getHorasMes):
 *   Tier 1: horas base - prev_month.
 *   Tier 2: horas base + horas de la cuenta Tier 2.
 *   Tier 0: horas normales (como Tier 1) + aceptadas de TTAI New Codes.
 * Si la fila base ya viene agregada por podio_roster_links solo cuenta una vez.
 */
function podioMesHoras(miembro, horasNewCodes = 0) {
  const t1 = miembro.tier1_horas != null ? horasNetas(miembro.tier1_horas, miembro.tier1_prev) : 0;
  const t2 = miembro.tier2_horas != null ? round2(parseHoras(miembro.tier2_horas) || 0) : 0;
  const t0 = Number(miembro.tier) === 0 ? Math.max(0, round2(Number(horasNewCodes) || 0)) : 0;
  return Math.max(0, round2(t1 + t2 + t0));
}

/** Nivel visual Podio por tier + horas del mes (utils/compensation.ts). */
function podioLevel(tierNum, horas) {
  if (tierNum === 0) {
    // Tier 0 (New Codes): tarifa plana, sin niveles ni siguiente tramo.
    return { level: 1, medal: "BASE", label: "Tier 0 · New Codes", short: "Tier 0" };
  }

  if (tierNum === 2) {
    // 4 niveles: 1-50 / 51-80 / 81-100 / 101+ (meta de retención 101h).
    if (horas >= META_T2_HORAS) {
      return { level: 4, medal: "ORO", label: "Tier 2 · Nivel 4", short: "Nivel 4" };
    }
    if (horas >= T2_HORAS_NIVEL_3) {
      return { level: 3, medal: "PLATA", label: "Tier 2 · Nivel 3", short: "Nivel 3" };
    }
    if (horas >= T2_HORAS_NIVEL_2) {
      return { level: 2, medal: "BASE", label: "Tier 2 · Nivel 2", short: "Nivel 2" };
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
    maxFlagEnrich: Math.max(0, Math.min(15, Number(env.MINUTE_EOD_FLAG_ENRICH || 10) || 10)),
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

/* ------------------------- Metodo de pago: lectura ------------------------- */

const PAY_T1_SELECT =
  "nombre,id,participante_id,binance_id,status,skipped,locked,updated_at";
const PAY_T2_SELECT =
  "id,full_name,email,binance_id,pago_status,payment_skipped,locked,updated_at";

/**
 * Fila Tier 1 (equipo_empowerlink) del agente. Es la misma tabla que usa el
 * formulario de pago; equipo_empowerlink es la fuente de verdad del Tier 1.
 * Si el id no aparece, cruza por correo / correo institucional como el checkin.
 */
async function fetchEquipoRowForPayment(cfg, email, agenteId) {
  const emailKey = String(email || "").trim().toLowerCase();
  if (agenteId) {
    const byId = await safeSb(cfg, "equipo_empowerlink", {
      query: `?select=${PAY_T1_SELECT}&id=eq.${encodeURIComponent(agenteId)}&limit=1`,
    });
    if (Array.isArray(byId.data) && byId.data[0]) return byId.data[0];
  }
  if (!emailKey) return null;
  const byEmail = await safeSb(cfg, "equipo_empowerlink", {
    query: `?select=${PAY_T1_SELECT}&or=(email.eq.${encodeURIComponent(emailKey)},correo_institucional.eq.${encodeURIComponent(emailKey)})&limit=5`,
  });
  const rows = Array.isArray(byEmail.data) ? byEmail.data : [];
  return rows.find((r) => normalizeBinanceId(r.binance_id)) || rows[0] || null;
}

/**
 * Fila Tier 1 por nombre canonico (los candidatos de eod_identity_names).
 * equipo_empowerlink.email esta vacio en casi todas las filas, asi que el
 * cruce por correo del login de Minute falla aunque la persona tenga su
 * Binance ID registrado. `nombre` es la PK de la tabla, y los alias
 * (eod_agent_aliases.podio_agent) apuntan a ese mismo nombre.
 */
async function fetchEquipoRowByNames(cfg, nombres) {
  const keys = (nombres || []).map(normalizarNombre).filter(Boolean);
  if (!keys.length) return null;
  const lista = (nombres || [])
    .map((n) => `"${String(n).replace(/"/g, '""')}"`)
    .join(",");
  const base = `&nombre=in.(${lista})&limit=10`;
  let res = await safeSb(cfg, "equipo_empowerlink", {
    query: `?select=nombre,id,participante_id,supervisor,nivel,meses_consecutivos_oro,binance_id,status,skipped,locked,updated_at${base}`,
  });
  if (res.error) {
    // Respaldo si la migracion de nivel aun no esta aplicada.
    res = await safeSb(cfg, "equipo_empowerlink", {
      query: `?select=nombre,id,participante_id,supervisor,binance_id,status,skipped,locked,updated_at${base}`,
    });
  }
  const rows = Array.isArray(res.data) ? res.data : [];
  if (!rows.length) return null;
  return (
    rows.find((r) => normalizeBinanceId(r.binance_id)) ||
    rows.find((r) => keys.includes(normalizarNombre(r.nombre))) ||
    rows[0]
  );
}

/**
 * Filas Tier 2 (equipo_tier2) de la persona: por correo exacto (las cuentas
 * Train Them AI guardan el correo real) y, si no hay, por nombre normalizado
 * usando los nombres candidatos de eod_identity_names.
 */
async function fetchTier2RowsForPayment(cfg, email, nombres) {
  const emailKey = String(email || "").trim().toLowerCase();
  if (emailKey) {
    const byEmail = await safeSb(cfg, "equipo_tier2", {
      query: `?select=${PAY_T2_SELECT}&email=eq.${encodeURIComponent(emailKey)}&limit=5`,
    });
    const rows = Array.isArray(byEmail.data) ? byEmail.data : [];
    if (rows.length) return rows;
  }
  const keys = new Set((nombres || []).map(normalizarNombre).filter(Boolean));
  if (!keys.size) return [];
  const all = await safeSb(cfg, "equipo_tier2", {
    query: `?select=${PAY_T2_SELECT}&status=eq.complete&limit=1000`,
  });
  const rows = Array.isArray(all.data) ? all.data : [];
  return rows.filter((r) => keys.has(normalizarNombre(r.full_name)));
}

/**
 * Elige la fila de pago que representa al agente. Si alguna de sus filas ya
 * tiene Binance ID, esa gana (asi "falta" solo es true cuando de verdad no hay
 * dato en ninguna). Tier 1 manda sobre Tier 2 a igualdad de condiciones.
 */
async function resolvePaymentRow(cfg, { email, agenteId, tier1Row, nombres }) {
  // Si el lookup por correo no hallo la ficha Tier 1, se cruza por el nombre
  // canonico: sin esto el panel marca "Faltan datos de pago" a agentes que si
  // tienen Binance ID (el correo de Minute no coincide con equipo_empowerlink).
  if (!tier1Row) tier1Row = await fetchEquipoRowByNames(cfg, nombres);
  if (tier1Row && normalizeBinanceId(tier1Row.binance_id)) {
    return { ...tier1Row, __tabla: "equipo_empowerlink" };
  }
  const rows = [];
  if (tier1Row) rows.push({ ...tier1Row, __tabla: "equipo_empowerlink" });
  const tier2 = await fetchTier2RowsForPayment(cfg, email, nombres);
  for (const r of tier2) rows.push({ ...r, __tabla: "equipo_tier2" });
  if (!rows.length) return null;
  return rows.find((r) => normalizeBinanceId(r.binance_id)) || rows[0];
}

/** Vista publica (al duenio autenticado) del metodo de pago. */
function paymentView(row) {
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
    estado: row.status || row.pago_status || null,
    locked: Boolean(row.locked),
    source: row.__tabla || null,
    updated_at: row.updated_at || null,
  };
}

/**
 * Escritura del metodo de pago para el duenio autenticado por Minute.
 *
 * Se escribe directo sobre la tabla (service_role) a proposito: el candado de
 * `submit_payment_method` existe para que el link anonimo no pueda editar sin
 * el reclutador. Aqui la persona ya demostro ser duenia de la cuenta con su
 * clave de Minute, y el pedido es justamente que pueda ajustarlo desde su panel.
 * El trigger del candado se dispara igual (deja locked=true), pero no bloquea.
 */
async function persistPayment(cfg, row, binanceId) {
  const table = row.__tabla === "equipo_tier2" ? "equipo_tier2" : "equipo_empowerlink";
  const isT2 = table === "equipo_tier2";
  const filtro = row.id
    ? `id=eq.${encodeURIComponent(row.id)}`
    : row.participante_id
    ? `participante_id=eq.${encodeURIComponent(row.participante_id)}`
    : "";
  if (!filtro) throw new Error("fila de pago sin identificador");

  const select = isT2
    ? "id,full_name,email,binance_id,pago_status,payment_skipped,locked,updated_at"
    : "nombre,id,participante_id,binance_id,status,skipped,locked,updated_at";

  const base = isT2
    ? {
        binance_id: binanceId,
        pago_status: "submitted",
        payment_skipped: false,
        payment_submitted_at: new Date().toISOString(),
      }
    : { binance_id: binanceId, status: "submitted", skipped: false };

  let res;
  try {
    res = await sb(cfg, table, {
      method: "PATCH",
      query: `?${filtro}&select=${select}`,
      body: base,
      prefer: "return=representation",
    });
  } catch (e) {
    // Si la columna payment_submitted_at aun no existe, se reintenta sin ella.
    if (!isT2) throw e;
    res = await sb(cfg, table, {
      method: "PATCH",
      query: `?${filtro}&select=${select}`,
      body: { binance_id: binanceId, pago_status: "submitted" },
      prefer: "return=representation",
    });
  }

  const updated = Array.isArray(res.data) ? res.data[0] : res.data;
  if (!updated) throw new Error("Supabase no devolvio la fila actualizada");
  return { ...updated, __tabla: table };
}

/**
 * Guarda la credencial de Minute en la tabla unica `minute_credenciales`.
 * Se llama SOLO despues de un login exitoso contra Firebase: asi una clave
 * mal tecleada nunca pisa la credencial buena que ya estaba guardada.
 * Reintenta una vez si falla, pero nunca bloquea el flujo del checkout:
 * si Supabase no esta configurado o la tabla no existe, el checkout sigue
 * funcionando y se reporta en `credentials_saved`.
 */
async function saveCredentials(cfg, email, password, agenteNombre) {
  const emailKey = String(email || "").trim().toLowerCase();
  if (!emailKey || !password) return { ok: false, skipped: true };
  const now = new Date().toISOString();
  const body = {
    email_minute: emailKey,
    clave_minute: String(password),
    origen: "eod",
    verificado: true,
    ultimo_login_ok: now,
    ultimo_error: null,
    updated_at: now,
  };
  // Solo se envia el nombre cuando se conoce: asi un guardado desde /goals no
  // borra el nombre que ya tenia la fila (merge-duplicates conserva lo omitido).
  if (agenteNombre) body.agente_nombre = agenteNombre;

  let ultimoError = null;
  for (let intento = 0; intento < 2; intento++) {
    try {
      const res = await sb(cfg, "minute_credenciales", {
        method: "POST",
        query: "?on_conflict=email_minute",
        body,
        prefer: "resolution=merge-duplicates",
      });
      return { ok: true, error: null };
    } catch (e) {
      ultimoError = (e && e.message) || String(e);
      console.warn("[eod] saveCredentials intento " + (intento + 1) + " fallo:", ultimoError);
      if (intento === 0) await sleep(300);
    }
  }
  return { ok: false, error: ultimoError };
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

/**
 * Dia calendario de Venezuela: 00:00 -> 24:00.
 *
 * Es la definicion correcta para "horas grabadas hoy". El corte operativo
 * anterior (8:01 pm -> 8:01 pm) hacia que un checkout hecho despues de las
 * 8:01 pm arrancara una ventana nueva y mostrara 0.0 h aunque la persona
 * hubiera trabajado todo el dia.
 */
export function dayWindow(now) {
  const p = veParts(now);
  const start = veWallToDate(p.y, p.m, p.d, 0, 0, 0);
  const end = new Date(start.getTime() + 86400000);
  return { start, end };
}

/** Semana: domingo 8:01 pm -> domingo 8:01 pm (7 dias exactos). */
export function weekWindow(now) {
  const p = veParts(now);
  const afterCutoff = p.h > 20 || (p.h === 20 && p.mi >= 1);
  let daysBack = p.dow;
  if (p.dow === 0 && !afterCutoff) daysBack = 7;
  const ymd = addDaysYmd(p.y, p.m, p.d, -daysBack);
  const start = veWallToDate(ymd.y, ymd.m, ymd.d, 20, 1, 0);
  const end = new Date(start.getTime() + 7 * 86400000);
  return { start, end };
}

/**
 * Semana de empresa: domingo 00:00 -> domingo 00:00 (zona Venezuela).
 *
 * El EoD personal usa el corte operativo domingo 8:01 pm. El esquema de
 * empresas se mide "de domingo a domingo" en dia calendario, asi que esta
 * ventana es independiente de weekWindow().
 */
export function companyWeekWindow(now) {
  const p = veParts(now);
  const ymd = addDaysYmd(p.y, p.m, p.d, -p.dow);
  const start = veWallToDate(ymd.y, ymd.m, ymd.d, 0, 0, 0);
  const end = new Date(start.getTime() + 7 * 86400000);
  return { start, end };
}

/** Mes calendario de Venezuela: 1ro 00:00 -> 1ro del mes siguiente 00:00. */
export function monthWindow(now) {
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
 * En el listado del dueño Minute entrega `flag.flaggedVideoCount` (sin
 * verdict), por eso un contador > 0 ES un rechazo. Tambien se aceptan
 * reasons/verdict por si el detalle trae la forma completa.
 */
export function sessionReviewState(s) {
  const rs = String((s && (s.reviewStatus || s.review_status)) || "").toLowerCase();
  if (rs === "accepted" || rs === "approved") return "approved";
  if (rs === "rejected" || rs === "flagged" || rs === "declined") return "rejected";
  const flag = (s && s.flag) || {};
  const verdict = String(flag.verdict || flag.reviewVerdict || "").toLowerCase();
  if (verdict === "approved" || verdict === "accepted") return "approved";
  if (verdict === "rejected" || verdict === "flagged") return "rejected";
  const cnt = Number(flag.flaggedVideoCount != null ? flag.flaggedVideoCount : flag.flagged_video_count);
  if (Number.isFinite(cnt) && cnt > 0) return "rejected";
  if (Array.isArray(flag.reasons) && flag.reasons.length > 0) return "rejected";
  if (flag.flagged === true) return "rejected";
  return "pending";
}

/**
 * true cuando el listado ya trae informacion de revision para la sesion
 * (aunque sea "0 marcados"). Asi no gastamos subrequests de mas.
 */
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

/**
 * El listado de sesiones puede no incluir el flag de revision en algunos
 * tenants/versiones de Minute. Para que "horas rechazadas" no se quede en 0,
 * se completa el flag con el detalle (/sessions/{id}?includeFlag=true) de las
 * sesiones recientes (dia/semana) que no lo traen. Se limita a cfg.maxFlagEnrich
 * llamadas para respetar el presupuesto de subrequests de Cloudflare.
 */
async function enrichSessionFlags(cfg, token, sessions, since, pace) {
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
    // Reserva 4 subrequests para las escrituras de Supabase del final.
    if (cfg.subrequestsUsed >= cfg.maxSubrequests - 4) break;
    await pace();
    const sid = s.sessionId || s.id;
    const res = await minuteGet(
      cfg,
      token,
      "/api/v1/organizations/" + encodeURIComponent(s.__orgKey) + "/sessions/" + encodeURIComponent(sid),
      { includeFlag: true },
      pace,
      4,
    );
    if (res.ok && res.data && res.data.flag) {
      s.flag = res.data.flag;
      done++;
    }
  }
  return done;
}

export function summarize(sessions, start, end) {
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
function careerState(tierRaw, horasMes, racha, horasNewCodes = 0) {
  // Tier 0 (New Codes): el roster marca nivel 'bronce' (migracion
  // 20261215120000 alinea bronce = Tier 0). Tarifa plana $2.00/h sobre las
  // horas normales + las aceptadas de TTAI New Codes; sin ascensos ni meta.
  if (String(tierRaw || "").trim().toLowerCase() === "bronce") {
    const nc = Math.max(0, round2(Number(horasNewCodes) || 0));
    const horas = round2(Math.max(0, Number(horasMes) || 0) + nc);
    return {
      tier: "BASE",
      tier_num: 0,
      tier_label: "Tier 0 · New Codes (Bronce)",
      level: 1,
      level_label: "Tier 0 · New Codes",
      level_short: "Tier 0",
      medal: "BASE",
      medal_label: "Bronce",
      horas,
      horas_new_codes: nc,
      rate: TARIFA_BASE,
      rate_extra: null,
      next_hours: null,
      next_label: "Tarifa plana · $" + TARIFA_BASE.toFixed(2) + "/h",
      gap: 0,
      maintain_hours: 0,
      streak: racha || 0,
      bonus_usd: 0,
    };
  }
  const tier = tierRaw === "oro" ? "ORO" : "PLATA";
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
 *   Tier 2: 1-50h Nivel 1 ($2.00/h) · 51-80h Nivel 2 ($2.50/h) ·
 *           81-100h Nivel 3 ($3.00/h) · 101h+ Nivel 4 / Oro ($3.50/h).
 *   Tier 1: 100h+ Meta 100h (Oro); después $3.33/h.
 */
function careerFromPodio(row, horasNewCodes = 0) {
  // Tier 0 MANDA: get_podio_equipo ya devuelve tier 0 para las fichas con
  // alias New Codes y nunca se les fuerza Tier 2.
  const tierNum =
    Number(row.tier) === 0 ? 0 : Number(row.tier) === 2 || esTier2Forzado(row.nombre) ? 2 : 1;
  const horasNewCodesT0 = tierNum === 0 ? Math.max(0, round2(Number(horasNewCodes) || 0)) : 0;
  const horas = podioMesHoras(row, horasNewCodesT0);
  const level = podioLevel(tierNum, horas);
  const medalName = MEDAL_NAME[level.medal] || "Bronce";
  const tierLabel = level.label + " (" + medalName + ")";

  if (tierNum === 0) {
    // Tier 0 (New Codes): tarifa plana $2.00/h, sin siguiente tramo ni racha.
    return {
      tier: "BASE",
      tier_num: 0,
      tier_label: tierLabel,
      level: level.level,
      level_label: level.label,
      level_short: level.short,
      medal: level.medal,
      medal_label: medalName,
      horas,
      horas_new_codes: horasNewCodesT0,
      podio_name: row.nombre || null,
      podio_tier1_horas: row.tier1_horas != null ? horasNetas(row.tier1_horas, row.tier1_prev) : null,
      podio_tier2_horas: null,
      rate: TARIFA_BASE,
      rate_extra: null,
      next_hours: null,
      next_label: "Tarifa plana · $" + TARIFA_BASE.toFixed(2) + "/h",
      gap: 0,
      maintain_hours: 0,
      streak: 0,
      bonus_usd: 0,
    };
  }

  if (tierNum === 2) {
    const rate = getTarifaTier2(horas);
    const next =
      level.level >= 4
        ? null
        : level.level === 3
        ? META_T2_HORAS
        : level.level === 2
        ? T2_HORAS_NIVEL_3
        : T2_HORAS_NIVEL_2;
    const nextLabel =
      level.level >= 4
        ? "Nivel máximo Tier 2"
        : level.level === 3
        ? "Nivel 4 (Oro) · $3.50/h"
        : level.level === 2
        ? "Nivel 3 (Plata) · $3.00/h"
        : "Nivel 2 (Bronce) · $2.50/h";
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
      podio_name: row.nombre || null,
      podio_tier1_horas: row.tier1_horas != null ? horasNetas(row.tier1_horas, row.tier1_prev) : null,
      podio_tier2_horas: row.tier2_horas != null ? horasNetas(row.tier2_horas, row.tier2_prev) : null,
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
    podio_name: row.nombre || null,
    podio_tier1_horas: row.tier1_horas != null ? horasNetas(row.tier1_horas, row.tier1_prev) : null,
    podio_tier2_horas: row.tier2_horas != null ? horasNetas(row.tier2_horas, row.tier2_prev) : null,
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

/** Resumen de una ventana para el esquema de empresas (horas validas). */
function windowStats(w, payableMinutes) {
  return {
    minutes: Math.round(payableMinutes),
    hours: round2(payableMinutes / 60),
    recorded_hours: round2(w.minutes / 60),
    approved_hours: round2(w.approvedMinutes / 60),
    payable_hours: round2(payableMinutes / 60),
    rejected_hours: round2(w.rejectedMinutes / 60),
    pending_hours: round2(w.pendingMinutes / 60),
    videos: w.videos,
    approved_videos: w.approvedVideos,
    rejected_videos: w.rejectedVideos,
    pending_videos: w.pendingVideos,
    sessions: w.sessions,
    rejected: w.rejectedCount,
    approved: w.approvedCount,
  };
}

const DEFAULT_GOALS = { daily: 5, weekly: 25, monthly: 101, usar_meta_personal: false };

// Esquema de empresas (telefonos asignados / comodato): sin Tier 1/Tier 2.
const EMPRESA_TARIFA = 3;        // USD por hora valida (grabada - rechazada)
const EMPRESA_META_DIARIA = 3;   // horas minimas por dia
const EMPRESA_META_SEMANAL = 15; // horas minimas de domingo a domingo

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
      let empresaModo = null;
      let empresaNombre = null;
      let equipoRow = null;

      let equipo = await safeSb(cfg, "equipo_empowerlink", {
        query: `?select=nombre,id,participante_id,supervisor,nivel,meses_consecutivos_oro,binance_id,status,skipped,locked,updated_at&or=(email.eq.${encodeURIComponent(email)},correo_institucional.eq.${encodeURIComponent(email)})&limit=1`,
      });
      if (equipo.error) {
        // Respaldo si la migracion de nivel aun no esta aplicada. Se conservan
        // las columnas de pago: son las que lee el metodo de pago del panel.
        equipo = await safeSb(cfg, "equipo_empowerlink", {
          query: `?select=nombre,id,participante_id,supervisor,binance_id,status,skipped,locked,updated_at&or=(email.eq.${encodeURIComponent(email)},correo_institucional.eq.${encodeURIComponent(email)})&limit=1`,
        });
      }
      if (equipo.error) {
        equipo = await safeSb(cfg, "equipo_empowerlink", {
          query: `?select=nombre,id,participante_id,supervisor&email=eq.${encodeURIComponent(email)}&limit=1`,
        });
      }
      if (equipo.data && equipo.data.length > 0) {
        const eq = equipo.data[0];
        equipoRow = eq;
        agenteNombre = eq.nombre;
        agenteId = eq.id;
        participanteId = eq.participante_id;
        supervisor = eq.supervisor;
        agenteNivel = eq.nivel || null;
        agenteRacha = Number(eq.meses_consecutivos_oro) || 0;
      }

      // 3b. Modo empresa: el alias del correo Minute puede marcar el telefono
      //     como comodato o propio. En ese caso el panel muestra el EoD de
      //     empresas (sin Tier 1/Tier 2) a $3 por hora valida.
      let alias = await safeSb(cfg, "eod_agent_aliases", {
        query: `?select=note,podio_agent,empresa&minute_email=eq.${encodeURIComponent(email)}&limit=1`,
      });
      if (alias.error) {
        // Respaldo si la columna empresa aun no esta aplicada.
        alias = await safeSb(cfg, "eod_agent_aliases", {
          query: `?select=note,podio_agent&minute_email=eq.${encodeURIComponent(email)}&limit=1`,
        });
      }
      if (Array.isArray(alias.data) && alias.data[0]) {
        const a = alias.data[0];
        const modo = String(a.note || "").trim().toLowerCase();
        if (modo.startsWith("empresa-")) {
          empresaModo = modo;
          empresaNombre = a.empresa || null;
          if (!agenteNombre && a.podio_agent) agenteNombre = a.podio_agent;
        }
      }

      // 3c. Identidad por correo, una sola vez: la usan el plan de carrera y
      //     el metodo de pago (equipo_empowerlink.email casi nunca coincide,
      //     asi que eod_identity_names es el cruce confiable).
      const identidadNombres = await fetchIdentityNames(cfg, email);
      if (
        agenteNombre &&
        !identidadNombres.some((n) => normalizarNombre(n) === normalizarNombre(agenteNombre))
      ) {
        identidadNombres.push(agenteNombre);
      }

      // 3d. Si el correo de Minute no cruzo con equipo_empowerlink (email casi
      //     siempre vacio), la ficha Tier 1 se resuelve por el nombre canonico
      //     de eod_identity_names. Sin esto el metodo de pago, el supervisor y
      //     el nivel salen en blanco aunque la persona tenga Binance ID.
      if (!equipoRow) {
        const eqNombre = await fetchEquipoRowByNames(cfg, identidadNombres);
        if (eqNombre) {
          equipoRow = eqNombre;
          agenteNombre = eqNombre.nombre;
          agenteId = eqNombre.id;
          participanteId = eqNombre.participante_id;
          supervisor = eqNombre.supervisor;
          agenteNivel = eqNombre.nivel || null;
          agenteRacha = Number(eqNombre.meses_consecutivos_oro) || 0;
        }
      }

      // 4. Guardar la credencial verificada en la tabla unica. Se hace aqui
      //    (login ya validado) y no ante un login fallido, para no pisar una
      //    clave correcta con una mal tecleada.
      const creds = await saveCredentials(cfg, email, password, agenteNombre);

      // 5. Cortes de Venezuela
      const now = new Date();
      const day = dayWindow(now);
      const week = weekWindow(now);
      const month = monthWindow(now);

      // 6. Sesiones desde la API de Minute (fuente de verdad).
      //    Un solo barrido por organizacion cubre dia, semana y mes: se pide
      //    desde el inicio del mes (con un dia de margen) y se filtra en
      //    memoria. Sin el parametro `tz` para que el servidor no reinterprete
      //    los bordes: el corte real se hace aqui, en UTC, contra las ventanas
      //    de Venezuela.
      const historyStart = new Date(now.getTime() - 8 * 86400000);
      const fetchStart = new Date(Math.min(month.start.getTime() - 86400000, historyStart.getTime()));
      const fetchEnd = new Date(now.getTime());
      const debug = [];

      if (!orgs.length) {
        return json(
          {
            error: "tu cuenta de Minute no tiene organizaciones activas",
            detail: { organizations: 0 },
          },
          502,
        );
      }

      const collected = [];
      let orgsOk = 0;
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
          },
          pace,
        );
        if (!res.ok) {
          debug.push({ org: orgKey, error: res.error || ("HTTP " + res.status) });
          if (res.budgetExceeded) break;
          continue;
        }
        orgsOk++;
        const rows = res.data && Array.isArray(res.data.sessions) ? res.data.sessions : [];
        for (const s of rows) {
          if (s && typeof s === "object") collected.push({ ...s, __orgKey: orgKey });
        }
      }

      // Sin ninguna respuesta valida NO se responde 0.0 h: seria un dato falso
      // (la persona pudo haber trabajado). Se devuelve error para que el panel
      // lo muestre en vez de un cero enganoso.
      if (!orgsOk) {
        return json(
          {
            error: "no se pudo consultar tu produccion en Minute; intenta de nuevo en unos segundos",
            detail: debug,
          },
          502,
        );
      }

      const sessions = mergeSessions(collected);
      const flagsEnriched = await enrichSessionFlags(cfg, auth.idToken, sessions, week.start, pace);
      const daily = summarize(sessions, day.start, day.end);
      const weekly = summarize(sessions, week.start, week.end);
      const monthly = summarize(sessions, month.start, month.end);
      const companyWeek = companyWeekWindow(now);
      const companyWeekly = summarize(sessions, companyWeek.start, companyWeek.end);

      // Ultimos 7 dias (dia calendario VE) para el resumen semanal del panel.
      const history = [];
      const pNow = veParts(now);
      for (let i = 6; i >= 0; i--) {
        const ymd = addDaysYmd(pNow.y, pNow.m, pNow.d, -i);
        const hStart = veWallToDate(ymd.y, ymd.m, ymd.d, 0, 0, 0);
        const hEnd = new Date(hStart.getTime() + 86400000);
        const w = summarize(sessions, hStart, hEnd);
        history.push({
          fecha: ymd.y + "-" + String(ymd.m).padStart(2, "0") + "-" + String(ymd.d).padStart(2, "0"),
          hours: round2(w.minutes / 60),
          payable_hours: round2(Math.max(0, w.minutes - w.rejectedMinutes) / 60),
          rejected_hours: round2(w.rejectedMinutes / 60),
          sessions: w.sessions,
          videos: w.videos,
        });
      }

       // Horas PAGABLES = minutos aprobados + minutos pendientes por sincronizar.
       // "Aprobadas" son las de empowerlink oficial + aprobadas de Minute API que
       // no esten incluidas en las de empowerlink.
       // "En QC" son las que en empowerlink aun aparecen en QA, mas los minutos
       // de Minute que aun no se han agregado / cargado a empowerlink y que aun
       // estan en estado pendiente.
       // "Por sincronizar" aparecen esos minutos de Minute que aun no se han
       // cargado en Minute. Si hubo algun valor de Minute agregado en "Aprobadas"
       // por encima de lo oficial de empowerlink, o en "En QC" debe eso aparecer
       // reflejado en "Por sincronizar".
       const payableMinutes = (w) => Math.max(0, w.approvedMinutes);
      const dailyPayableMinutes = payableMinutes(daily);
      const weeklyPayableMinutes = payableMinutes(weekly);
      const monthlyPayableMinutes = payableMinutes(monthly);
      const companyWeeklyPayableMinutes = payableMinutes(companyWeekly);
      const dailyHours = round2(daily.minutes / 60); // "grabadas hoy": produccion real del dia
      const dailyPayableHours = round2(dailyPayableMinutes / 60);
      const weeklyHours = round2(weeklyPayableMinutes / 60);
      const monthlyHours = round2(monthlyPayableMinutes / 60);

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
      //    se busca la ficha del agente en get_podio_equipo() (Tier 1 + Tier 2
      //    fusionados por persona) y se calcula su tier/nivel con las mismas
      //    reglas del Podio. La identidad se resuelve por TODAS las fuentes que
      //    tengan el correo de Minute (RPC eod_identity_names), porque
      //    equipo_empowerlink.email suele estar vacio.
      let career;
      try {
        const podioRows = await fetchPodioRoster(cfg);
        let podioRow = null;
        if (podioRows.length) {
          const nombres = identidadNombres;
          const links = await fetchRosterLinks(cfg);
          const members = mergePodioRoster(podioRows);
          podioRow = matchPodioMember(members, links, email, nombres);
        }
        if (podioRow && Number(podioRow.tier) === 0) {
          // Tier 0: horas del mes = normales + aceptadas de TTAI New Codes.
          const ncMap = await fetchNewCodesMes(cfg, now);
          const horasNc = newCodesHorasPara(ncMap, [podioRow.nombre, ...identidadNombres]);
          career = careerFromPodio(podioRow, horasNc);
        } else if (podioRow) {
          career = careerFromPodio(podioRow);
        } else if (String(agenteNivel || "").trim().toLowerCase() === "bronce") {
          // Sin match Podio pero el roster lo marca bronce (= Tier 0).
          const ncMap = await fetchNewCodesMes(cfg, now);
          const horasNc = newCodesHorasPara(ncMap, [agenteNombre, ...identidadNombres]);
          career = careerState(agenteNivel, monthlyHours, agenteRacha, horasNc);
        } else {
          career = careerState(agenteNivel, monthlyHours, agenteRacha);
        }
        // El tier 0 es valido: solo se rellena cuando no viene (compat).
        if (career.tier_num == null || !Number.isFinite(Number(career.tier_num))) {
          career.tier_num = 1; // compat: sin match Podio
        }
        career.source = podioRow ? "podio" : "equipo";
      } catch (e) {
        console.warn("[eod] Podio tier:", (e && e.message) || e);
        career = careerState(agenteNivel, monthlyHours, agenteRacha);
        if (career.tier_num == null) career.tier_num = 1;
        career.source = "equipo";
      }

      // 8b. Metodo de pago del agente (Binance ID). Se resuelve despues del
      //     Podio para sumar su nombre canonico a los candidatos del cruce.
      if (
        career &&
        career.podio_name &&
        !identidadNombres.some((n) => normalizarNombre(n) === normalizarNombre(career.podio_name))
      ) {
        identidadNombres.push(career.podio_name);
      }
      const pagoRow = await resolvePaymentRow(cfg, {
        email,
        agenteId,
        tier1Row: equipoRow,
        nombres: identidadNombres,
      });
      const payment = paymentView(pagoRow);

      // Meta mensual de progreso: la del tramo siguiente; Tier 0 no tiene
      // siguiente tramo (tarifa plana) y usa 100h, igual que getTierMeta(0).
      const monthlyGoal = goals.usar_meta_personal
        ? goals.monthly
        : career.next_hours || (career.tier_num === 0 ? 100 : 101);

      // 9. Snapshot diario en Supabase (mejor esfuerzo: nunca bloquea la respuesta).
      //    Una fila por fecha calendario de Venezuela + correo. Al reejecutar el
      //    checkout el mismo dia se actualiza la fila (upsert), no se duplica.
      const fechaRegistro = veYmd(now);
      const estadoAprobadoHoy =
        daily.rejectedCount > 0
          ? "rechazado"
          : daily.approvedCount > 0 && daily.pendingCount === 0
          ? "aprobado"
          : daily.sessions > 0
          ? "pendiente"
          : "sin actividad";
      const snapshot = await safeSb(cfg, "eod_minute_residencial", {
        method: "POST",
        query: "?on_conflict=fecha,email_minute",
        body: {
          fecha: fechaRegistro,
          email_minute: email,
          minutos_grabados: Math.round(daily.minutes),
          minutos_grabados_exactos: round2(daily.minutes),
          minutos_rechazados: round2(daily.rejectedMinutes),
          videos_subidos: daily.videos,
          sesiones_grabadas: daily.sessions,
          tareas_distintas: daily.tasks,
          marcados_rechazados: daily.rejectedCount,
          estado_aprobado_hoy: estadoAprobadoHoy,
          empresa_modo: empresaModo || undefined,
          empresa: empresaNombre || undefined,
          horas_grabadas: dailyHours,
          horas_pagables_semana: weeklyHours,
          horas_pagables_mes: monthlyHours,
          horas_rechazadas_semana: round2(weekly.rejectedMinutes / 60),
          horas_rechazadas_mes: round2(monthly.rejectedMinutes / 60),
          metas: {
            daily: goals.daily,
            weekly: goals.weekly,
            monthly: goals.monthly,
            usar_meta_personal: goals.usar_meta_personal,
          },
          carrera: career,
          fuente: "minute-api",
          updated_at: new Date().toISOString(),
          // undefined = no se envia: en un upsert conserva el valor previo en
          // vez de borrarlo cuando la busqueda de identidad no resuelve nada.
          agente_nombre: agenteNombre || (career && career.podio_name) || undefined,
          agente_id: agenteId || undefined,
          participante_id: participanteId || undefined,
          supervisor: supervisor || undefined,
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
            flags_enriched: flagsEnriched,
            debug,
          },
        },
        prefer: "resolution=merge-duplicates",
      });

      // 10. Backfill: snapshot diario para fechas anteriores en el rango de
      //     sesiones consultadas. Hoy ya se guardo arriba; esto cubre los dias
      //     previos para que get_empresas_eod / @aitrainer/empresas/ tenga
      //     historico completo de horas por dia, no solo el dia del checkout.
      const filasBackfill = [];
      const startYmd = veYmd(fetchStart);
      const hoyVe = veYmd(now);
      const estadoHoy = (w) =>
        w.rejectedCount > 0
          ? "rechazado"
          : w.approvedCount > 0 && w.pendingCount === 0
          ? "aprobado"
          : w.sessions > 0
          ? "pendiente"
          : "sin actividad";
      let cursorYmd = startYmd;
      while (cursorYmd < hoyVe) {
        const parts = cursorYmd.split("-").map(Number);
        const dStart = veWallToDate(parts[0], parts[1], parts[2], 0, 0, 0);
        const dEnd = new Date(dStart.getTime() + 86400000);
        const wd = summarize(sessions, dStart, dEnd);
        filasBackfill.push({
          fecha: cursorYmd,
          email_minute: email,
          minutos_grabados: Math.round(wd.minutes),
          minutos_grabados_exactos: round2(wd.minutes),
          minutos_rechazados: round2(wd.rejectedMinutes),
          videos_subidos: wd.videos,
          sesiones_grabadas: wd.sessions,
          tareas_distintas: wd.tasks,
          marcados_rechazados: wd.rejectedCount,
          estado_aprobado_hoy: estadoHoy(wd),
          empresa_modo: empresaModo || undefined,
          empresa: empresaNombre || undefined,
          horas_grabadas: round2(wd.minutes / 60),
          horas_pagables_semana: weeklyHours,
          horas_pagables_mes: monthlyHours,
          horas_rechazadas_semana: round2(weekly.rejectedMinutes / 60),
          horas_rechazadas_mes: round2(monthly.rejectedMinutes / 60),
          metas: {
            daily: goals.daily,
            weekly: goals.weekly,
            monthly: goals.monthly,
            usar_meta_personal: goals.usar_meta_personal,
          },
          carrera: career,
          fuente: "minute-api",
          updated_at: new Date().toISOString(),
          agente_nombre:
            agenteNombre || (career && career.podio_name) || undefined,
          agente_id: agenteId || undefined,
          participante_id: participanteId || undefined,
          supervisor: supervisor || undefined,
          datos_qa: {
            source: "minute-api",
            windows: {
              day: { start: dStart.toISOString(), end: dEnd.toISOString() },
              week: { start: week.start.toISOString(), end: week.end.toISOString() },
              month: { start: month.start.toISOString(), end: month.end.toISOString() },
            },
            daily: wd,
            weekly,
            monthly,
            flags_enriched: flagsEnriched,
          },
        });
        const nextDate = new Date(dEnd.getTime());
        const pNext = veParts(nextDate);
        cursorYmd =
          String(pNext.y).padStart(4, "0") +
          "-" +
          String(pNext.m).padStart(2, "0") +
          "-" +
          String(pNext.d).padStart(2, "0");
      }
      if (filasBackfill.length > 0) {
        await safeSb(cfg, "eod_minute_residencial", {
          method: "POST",
          query: "?on_conflict=fecha,email_minute",
          body: filasBackfill,
          prefer: "resolution=merge-duplicates",
        });
      }

      await safeSb(cfg, "rooster_interno", {
        method: "POST",
        query: "?on_conflict=email",
        body: { email: email, nombre: agenteNombre },
        prefer: "resolution=merge-duplicates",
      });

      const agentName =
        agenteNombre ||
        (career && career.podio_name) ||
        email
          .split("@")[0]
          .replace(/[._-]+/g, " ")
          .replace(/\b\w/g, (c) => c.toUpperCase());

      const dailyProgress = progress(daily.minutes, goals.daily * 60);
      const weeklyProgress = progress(payableMinutes(weekly), goals.weekly * 60);
      // monthlyGoal viene en HORAS: se compara contra las horas pagables.
      const monthlyProgress = progress(monthlyHours, monthlyGoal);

      // Esquema de empresas: 3 h/dia y 15 h/semana (domingo a domingo) como
      // minimo, y $3 por hora valida (grabada - rechazada).
      const empresa = empresaModo
        ? {
            modo: empresaModo,
            nombre: empresaNombre || null,
            tarifa: EMPRESA_TARIFA,
            meta_diaria: EMPRESA_META_DIARIA,
            meta_semanal: EMPRESA_META_SEMANAL,
            daily: windowStats(daily, dailyPayableMinutes),
            weekly: {
              ...windowStats(companyWeekly, companyWeeklyPayableMinutes),
              inicio: companyWeek.start.toISOString(),
              fin: companyWeek.end.toISOString(),
            },
            monthly: windowStats(monthly, monthlyPayableMinutes),
            pago_estimado_dia: round2((dailyPayableMinutes / 60) * EMPRESA_TARIFA),
            pago_estimado_semana: round2((companyWeeklyPayableMinutes / 60) * EMPRESA_TARIFA),
            pago_estimado_mes: round2((monthlyPayableMinutes / 60) * EMPRESA_TARIFA),
            cumple_diaria: round2(dailyPayableMinutes / 60) >= EMPRESA_META_DIARIA,
            cumple_semanal: round2(companyWeeklyPayableMinutes / 60) >= EMPRESA_META_SEMANAL,
            faltan_diaria: round2(Math.max(0, EMPRESA_META_DIARIA - dailyPayableMinutes / 60)),
            faltan_semanal: round2(Math.max(0, EMPRESA_META_SEMANAL - companyWeeklyPayableMinutes / 60)),
          }
        : null;

      return json({
        ok: true,
        email,
        source: "minute-api",
        empresa_modo: empresaModo,
        empresa_nombre: empresaNombre,
        empresa,
        history,
        windows: {
          day: { start: day.start.toISOString(), end: day.end.toISOString() },
          week: { start: week.start.toISOString(), end: week.end.toISOString() },
          month: { start: month.start.toISOString(), end: month.end.toISOString() },
          company_week: { start: companyWeek.start.toISOString(), end: companyWeek.end.toISOString() },
        },
        agent: {
          nombre: agentName,
          nivel: agenteNivel || null,
          tier: career.tier_num != null ? career.tier_num : 1,
        },
        daily: {
          minutes: Math.round(daily.minutes),
          hours: dailyHours,
          recorded_hours: round2(daily.minutes / 60),
          approved_hours: round2(daily.approvedMinutes / 60),
          payable_hours: dailyPayableHours,
          progress: dailyProgress,
          goal: goals.daily,
          videos: daily.videos,
          approved_videos: daily.approvedVideos,
          rejected_videos: daily.rejectedVideos,
          pending_videos: daily.pendingVideos,
          rejected_hours: round2(daily.rejectedMinutes / 60),
          pending_hours: round2(daily.pendingMinutes / 60),
          rejected: daily.rejectedCount,
          approved: daily.approvedCount,
          sessions: daily.sessions,
          tasks: daily.tasks,
        },
        weekly: {
          minutes: Math.round(weeklyPayableMinutes),
          recorded_minutes: Math.round(weekly.minutes),
          hours: weeklyHours,
          recorded_hours: round2(weekly.minutes / 60),
          approved_hours: round2(weekly.approvedMinutes / 60),
          payable_hours: round2(weeklyPayableMinutes / 60),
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
          minutes: Math.round(monthlyPayableMinutes),
          recorded_minutes: Math.round(monthly.minutes),
          hours: monthlyHours,
          recorded_hours: round2(monthly.minutes / 60),
          approved_hours: round2(monthly.approvedMinutes / 60),
          payable_hours: round2(monthlyPayableMinutes / 60),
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
        payment,
        goals: {
          daily: goals.daily,
          weekly: goals.weekly,
          monthly: goals.monthly,
          usar_meta_personal: goals.usar_meta_personal,
        },
        persisted: !snapshot.error && !snapshot.skipped,
        credentials_saved: Boolean(creds.ok),
        credentials_error: creds.error || null,
        debug: debug.length ? debug : undefined,
        message: empresa
          ? `Jornada de empresa registrada. Hoy llevas ${dailyPayableHours.toFixed(1)} horas validas de una meta minima de ${EMPRESA_META_DIARIA} horas.`
          : `Gracias por tu jornada de hoy. Hiciste ${dailyHours.toFixed(1)} horas hoy, lo cual es ${dailyProgress}% de la meta diaria.`,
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

      // Login valido = credencial buena: se guarda en la tabla unica.
      await saveCredentials(cfg, email, password, null);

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

    if (path === "/payment" && request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      if (!email || !password) return json({ error: "email y password son obligatorios" }, 400);
      if (!cfg.hasSupabase) return json({ error: "Supabase no configurado en el Worker" }, 503);

      const problema = validateBinanceId(body.binance_id);
      if (problema) return json({ error: problema }, 400);

      // La clave de Minute es la prueba de que es su propia cuenta. Igual que
      // /goals: sin login valido no se escribe ni se devuelve el dato.
      const auth = await firebaseLogin(cfg, email, password, pace);
      if (!auth.ok) return json({ error: "credenciales de Minute invalidas", detail: auth.error }, 422);

      const identidadNombres = await fetchIdentityNames(cfg, email);
      const tier1Row = await fetchEquipoRowForPayment(cfg, email, null);
      if (
        tier1Row &&
        tier1Row.nombre &&
        !identidadNombres.some((n) => normalizarNombre(n) === normalizarNombre(tier1Row.nombre))
      ) {
        identidadNombres.push(tier1Row.nombre);
      }

      const pagoRow = await resolvePaymentRow(cfg, {
        email,
        agenteId: tier1Row && tier1Row.id,
        tier1Row,
        nombres: identidadNombres,
      });
      if (!pagoRow) {
        return json(
          { error: "no encontramos tu ficha de pago. Escríbele a tu reclutador o supervisor." },
          404,
        );
      }

      const binanceId = normalizeBinanceId(body.binance_id);
      let actualizada;
      try {
        actualizada = await persistPayment(cfg, pagoRow, binanceId);
      } catch (e) {
        return json(
          { error: "no se pudo guardar tu metodo de pago", detail: (e && e.message) || e },
          502,
        );
      }

      await saveCredentials(
        cfg,
        email,
        password,
        pagoRow.nombre || pagoRow.full_name || tier1Row?.nombre || null,
      );

      return json({ ok: true, email, payment: paymentView(actualizada) });
    }

    return json({ error: "ruta no encontrada" }, 404);
  } catch (e) {
    console.error("EOD checkin error:", e);
    return json({ error: (e && e.message) || String(e) }, 500);
  }
}
