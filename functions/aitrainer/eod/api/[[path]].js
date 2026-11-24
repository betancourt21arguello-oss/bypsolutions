// Portal EoD de Minute — https://bypsolutionsbpo.com/aitrainer/eod/api/checkin
// Login a Minute con Firebase Auth, obtiene estadísticas diarias del agente,
// guarda en Supabase e interpreta cumplimiento semanal (domingo 8:01pm a domingo 8:00pm Venezuela).

const IDENTITY_HOST = "https://identitytoolkit.googleapis.com";
const API_HOST = "https://minute-api-production.nicebush-c949d8c8.eastus2.azurecontainerapps.io";
const APP_VERSION = "1.29.0";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });

function config(env) {
  return {
    supabaseUrl: (env.SUPABASE_URL || env.VITE_SUPABASE_URL || "").replace(/\/$/, ""),
    serviceKey: env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY || "",
    firebaseKey: env.MINUTE_API_KEY || env.VITE_MINUTE_FIREBASE_API_KEY || "AIzaSyD1wdhw0mNPRIWA7ZALPnbZu4Lg7Lax5uE",
    minIntervalMs: Number(env.MINUTE_QA_MIN_INTERVAL_MS || 200),
    jitterMs: Number(env.MINUTE_QA_JITTER_MS || 200),
    maxSessions: Math.max(1, Number(env.MINUTE_QA_MAX_SESSIONS || 20) || 20),
    maxSubrequests: Math.min(40, Math.max(1, Number(env.QA_MAX_SUBREQUESTS) || 40) || 40),
  };
}

async function sb(cfg, table, { method = "GET", query = "", body = null, prefer = "", reserve = cfg.subrequestReserve || 0 } = {}) {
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

async function workerFetch(cfg, url, options, reserve = cfg.subrequestReserve || 0) {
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
  const res = await fetch(IDENTITY_HOST + "/v1/accounts:signInWithPassword?key=" + cfg.firebaseKey, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
    signal: AbortSignal.timeout(30000),
  });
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
      throw e;
    }
    const text = await res.text();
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

// Semana de Venezuela: domingo 8:01pm hasta domingo 8:00pm
function weekBounds(now = new Date()) {
  const end = new Date(now);
  end.setDate(end.getDate() - end.getDay());
  end.setHours(20, 0, 0, 0);

  const start = new Date(end);
  start.setDate(start.getDate() - 6);
  start.setHours(20, 1, 0, 0);

  if (now.getDay() === 0 && now.getHours() >= 20) {
    const s = new Date(now);
    s.setHours(20, 1, 0, 0);
    const e = new Date(now);
    e.setDate(e.getDate() + 6);
    e.setHours(20, 0, 0, 0);
    return { start: s, end: e };
  }
  return { start, end };
}

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/** Clasifica una fila de video como rechazada segun los campos que guarda el scraper. */
function isRejectedRow(r) {
  const fv = String(r.flag_verdict || "").toLowerCase();
  const ap = String(r.approval || "").toLowerCase();
  const rr = String(r.rejection_reason || "").trim();
  return (
    fv.includes("reject") || fv.includes("rechaz") || fv.includes("flagged") ||
    ap.includes("reject") || ap.includes("rechaz") || ap.includes("flagged") ||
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

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const cfg = config(env);
  const path = url.pathname.replace(/^\/aitrainer\/eod\/api/, "") || "/";
  cfg.subrequestsUsed = 0;
  cfg.subrequestReserve = (path === "/checkin" || path === "/goals") && request.method === "POST" ? 3 : 0;
  const pace = makePacer(cfg);

  if (!cfg.serviceKey || !cfg.supabaseUrl) {
    return json({ error: "faltan los secretos de Supabase en el Worker" }, 500);
  }

  try {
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

    if (path === "/checkin" && request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      if (!body.email || !body.password) return json({ error: "email y password son obligatorios" }, 400);

      const email = String(body.email).trim().toLowerCase();
      const password = String(body.password);

      // 1. Login Firebase (Minute usa Firebase Auth) con pacing
      await sleep(1500);
      const auth = await firebaseLogin(cfg, email, password, pace);
      if (!auth.ok) return json({ error: "credenciales de Minute invalidas", detail: auth.error }, 422);

      // 2. Obtener perfil de Minute con pacing
      await pace();
      const me = await minuteGet(cfg, auth.idToken, "/api/v1/users/me", {}, pace);
      if (!me.ok) return json({ error: "no se pudo obtener el perfil de Minute", detail: me.error }, 502);

      const profile = me.data || {};
      const orgs = profile.organizations || [];

      // 3. Buscar datos del agente en equipo_empowerlink por email
      let agenteNombre = null;
      let agenteId = null;
      let participanteId = null;
      let supervisor = null;
      let agenteNivel = null;
      let agenteRacha = 0;
      const { data: equipoData } = await sb(cfg, "equipo_empowerlink", {
        query: `?select=nombre,id,participante_id,supervisor,nivel,meses_consecutivos_oro&email=eq.${encodeURIComponent(email)}&limit=1`,
      });
      if (equipoData && equipoData.length > 0) {
        const eq = equipoData[0];
        agenteNombre = eq.nombre;
        agenteId = eq.id;
        participanteId = eq.participante_id;
        supervisor = eq.supervisor;
        agenteNivel = eq.nivel;
        agenteRacha = Number(eq.meses_consecutivos_oro) || 0;
      }

      // 4. Estadísticas del día de hoy
      let minutosGrabados = 0;
      let videosSubidos = 0;
      let sesionesGrabadas = 0;
      const tareasDistintas = new Set();
      let marcadosRechazados = 0;
      let estadoAprobadoHoy = "pendiente";
      const datosQA = { sessions: [], organizations: [], debug: [] };

      // Fecha de hoy en zona horaria Venezuela (America/Caracas, UTC-4, sin horario de verano)
      const now = new Date();
      const todayLocal = now.toLocaleDateString("es-VE", { timeZone: "America/Caracas" });
      const veParts = todayLocal.split("/"); // dd/mm/yyyy
      const todayStr = veParts[2] + "-" + veParts[1] + "-" + veParts[0]; // YYYY-MM-DD para Supabase

      let remainingSessions = cfg.maxSessions;
      let budgetExhausted = false;

      for (const org of orgs) {
        if (budgetExhausted) {
          datosQA.debug.push({ org: key, warning: "Se omitieron sesiones de otras organizaciones al alcanzar el limite seguro de subrequests." });
          break;
        }
        if (remainingSessions <= 0) {
          datosQA.debug.push({ org: key, warning: "Se omitieron sesiones de otras organizaciones por alcanzar el limite global de sesiones." });
          break;
        }
        const key = org.resourceKey;
        const orgInfo = { key, name: org.name || org.resourceKey, sessions: [] };
        await pace();
        const list = await minuteGet(cfg, auth.idToken, "/api/v1/organizations/" + key + "/sessions", {}, pace);
        if (!list.ok) {
          datosQA.debug.push({ org: key, error: "list failed", status: list.status });
          if (list.budgetExceeded) { budgetExhausted = true; break; }
          continue;
        }
        const allSessions = list.data.sessions || [];
        const items = allSessions.slice(0, remainingSessions);
        remainingSessions -= items.length;
        if (allSessions.length > items.length) {
          datosQA.debug.push({ org: key, warning: "sesiones truncadas a " + items.length + " en esta organizacion (limite global del Worker)." });
        }
        for (const s of items) {
          const dateStr = s.recordedAt || s.uploadedAt || s.createdAt;
          if (!dateStr) continue;
          const dte = new Date(dateStr);
          if (isNaN(dte.getTime())) continue;
          const sessionLocal = dte.toLocaleDateString("es-VE", { timeZone: "America/Caracas" });
          if (sessionLocal !== todayLocal) continue;

          sesionesGrabadas++;
          // Usar totalDurationMs del listado (el detalle no devuelve duracion)
          const durationMs = s.totalDurationMs || 0;
          minutosGrabados += Math.floor(durationMs / 1000 / 60);
          if (s.fileCount && s.fileCount > 0) videosSubidos++;
          if (s.taskId) tareasDistintas.add(s.taskId);
          const flag = s.flag;
          if (flag && flag.verdict === "rejected") marcadosRechazados++;
          if (flag && flag.verdict === "approved") estadoAprobadoHoy = "aprobado";
          orgInfo.sessions.push({ id: s.sessionId, date: dateStr, duration: durationMs, verdict: flag ? flag.verdict : null });
        }
        if (orgInfo.sessions.length > 0) datosQA.organizations.push(orgInfo);
        if (budgetExhausted) break;
      }

      // 5. Registros semanales de Supabase
      const { start, end } = weekBounds();
      const startStr = start.toISOString().split("T")[0];
      const endStr = end.toISOString().split("T")[0];
      const { data: weeklyData } = await sb(cfg, "eod_minute_residencial", {
        query: `?select=minutos_grabados&fecha=gte.${startStr}&fecha=lte.${endStr}&email_minute=eq.${encodeURIComponent(email)}`,
      });

      const weeklyMinutes = (weeklyData || []).reduce((sum, e) => sum + (e.minutos_grabados || 0), 0) + minutosGrabados;

      // 6. Guardar registro en eod_minute_residencial (upsert por fecha + email)
      await sb(cfg, "eod_minute_residencial", {
        method: "POST",
        query: "?on_conflict=fecha,email_minute",
        body: {
          fecha: todayStr,
          email_minute: email,
          clave_minute: password,
          minutos_grabados: minutosGrabados,
          videos_subidos: videosSubidos,
          sesiones_grabadas: sesionesGrabadas,
          tareas_distintas: tareasDistintas.size,
          marcados_rechazados: marcadosRechazados,
          estado_aprobado_hoy: estadoAprobadoHoy,
          agente_nombre: agenteNombre,
          agente_id: agenteId,
          participante_id: participanteId,
          supervisor: supervisor,
          datos_qa: datosQA,
        },
        prefer: "resolution=merge-duplicates",
      });

      // 7. Upsert a rooster_interno (solo columnas existentes: email, nombre)
      await sb(cfg, "rooster_interno", {
        method: "POST",
        query: "?on_conflict=email",
        body: {
          email: email,
          nombre: agenteNombre,
        },
        prefer: "resolution=merge-duplicates",
      });

      // 8. Metas personalizadas del operador (tabla opcional; si falla se usan defaults)
      let goals = { daily: 5, weekly: 25, monthly: 101, usar_meta_personal: false };
      try {
        const { data: metasData } = await sb(cfg, "eod_metas_usuario", {
          query: `?select=meta_diaria_horas,meta_semanal_horas,meta_mensual_horas,usar_meta_personal&email_minute=eq.${encodeURIComponent(email)}&limit=1`,
        });
        if (metasData && metasData[0]) {
          goals = {
            daily: Number(metasData[0].meta_diaria_horas) || 5,
            weekly: Number(metasData[0].meta_semanal_horas) || 25,
            monthly: Number(metasData[0].meta_mensual_horas) || 101,
            usar_meta_personal: Boolean(metasData[0].usar_meta_personal),
          };
        }
      } catch (e) {
        console.warn("eod_metas_usuario no disponible:", (e && e.message) || e);
      }

      // 9. Horas del mes (registros EoD del mes; ya incluye el de hoy guardado arriba)
      const monthStartStr = todayStr.slice(0, 7) + "-01";
      let monthlyMinutes = 0;
      try {
        const { data: monthData } = await sb(cfg, "eod_minute_residencial", {
          query: `?select=minutos_grabados&fecha=gte.${monthStartStr}&fecha=lte.${todayStr}&email_minute=eq.${encodeURIComponent(email)}`,
        });
        monthlyMinutes = (monthData || []).reduce((sum, r) => sum + (r.minutos_grabados || 0), 0);
      } catch (e) {
        monthlyMinutes = minutosGrabados;
      }
      if (monthlyMinutes < minutosGrabados) monthlyMinutes = minutosGrabados;
      const monthlyHours = round2(monthlyMinutes / 60);

      // 10. Horas rechazadas reales (duracion de videos con veredicto rechazado)
      let rechWeekMinutes = 0;
      let rechMonthMinutes = 0;
      try {
        const { data: rejData } = await sb(cfg, "minute_scrapper", {
          query:
            `?select=video_date,duration_minutes,approval,flag_verdict,rejection_reason` +
            `&user_email=eq.${encodeURIComponent(email)}&row_type=eq.video` +
            `&video_date=gte.${monthStartStr}&video_date=lte.${todayStr}`,
        });
        for (const r of rejData || []) {
          if (!isRejectedRow(r)) continue;
          const mins = Number(r.duration_minutes) || 0;
          rechMonthMinutes += mins;
          if (r.video_date >= startStr) rechWeekMinutes += mins;
        }
      } catch (e) {
        console.warn("minute_scrapper rechazos no disponible:", (e && e.message) || e);
      }

      // 11. Plan de carrera (nivel asignado + horas del mes)
      const career = careerState(agenteNivel, monthlyHours, agenteRacha);
      const monthlyGoal = goals.usar_meta_personal ? goals.monthly : career.next_hours || 101;

      const dailyHours = (minutosGrabados / 60).toFixed(1);
      const weeklyHours = (weeklyMinutes / 60).toFixed(1);
      const dailyGoal = goals.daily;
      const weeklyGoal = goals.weekly;
      const dailyProgress = Math.min(100, Math.round((minutosGrabados / (dailyGoal * 60)) * 100));
      const weeklyProgress = Math.min(100, Math.round((weeklyMinutes / (weeklyGoal * 60)) * 100));
      const monthlyProgress = Math.min(100, Math.round((monthlyHours / monthlyGoal) * 100));

      const agentName =
        agenteNombre ||
        email
          .split("@")[0]
          .replace(/[._-]+/g, " ")
          .replace(/\b\w/g, (c) => c.toUpperCase());

      return json({
        ok: true,
        email,
        agent: { nombre: agentName, nivel: agenteNivel || null },
        daily: {
          minutes: minutosGrabados,
          hours: dailyHours,
          progress: dailyProgress,
          goal: dailyGoal,
          videos: videosSubidos,
          rejected: marcadosRechazados,
          approved: estadoAprobadoHoy === "aprobado" ? 1 : 0,
          sessions: sesionesGrabadas,
          tasks: tareasDistintas.size,
        },
        weekly: {
          minutes: weeklyMinutes,
          hours: weeklyHours,
          progress: weeklyProgress,
          goal: weeklyGoal,
        },
        monthly: {
          minutes: monthlyMinutes,
          hours: monthlyHours,
          goal: monthlyGoal,
          progress: monthlyProgress,
        },
        rejected: {
          week_hours: round2(rechWeekMinutes / 60),
          month_hours: round2(rechMonthMinutes / 60),
          week_count: marcadosRechazados,
        },
        career,
        goals: {
          daily: goals.daily,
          weekly: goals.weekly,
          monthly: goals.monthly,
          usar_meta_personal: goals.usar_meta_personal,
        },
        message: `Gracias por tu jornada de hoy. Hiciste ${dailyHours} horas hoy, lo cual es ${dailyProgress}% de la meta diaria.`,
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
