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
  };
}

async function sb(cfg, table, { method = "GET", query = "", body = null, prefer = "" } = {}) {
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

async function firebaseLogin(cfg, email, password) {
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

async function minuteGet(cfg, token, pathname, query = {}) {
  const qs = Object.entries(query)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => encodeURIComponent(k) + "=" + encodeURIComponent(String(v)))
    .join("&");
  const url = API_HOST + pathname + (qs ? "?" + qs : "");
  const res = await fetch(url, {
    headers: {
      Authorization: "Bearer " + token,
      Accept: "application/json",
      "X-App-Version": APP_VERSION,
      "User-Agent": "Minute/" + APP_VERSION + " (Android 13; okhttp/4.9.2)",
    },
    signal: AbortSignal.timeout(30000),
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { ok: res.ok, status: res.status, data };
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

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const cfg = config(env);
  const path = url.pathname.replace(/^\/aitrainer\/eod\/api/, "") || "/";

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

      // 1. Login Firebase (Minute usa Firebase Auth)
      await sleep(1500);
      const auth = await firebaseLogin(cfg, email, password);
      if (!auth.ok) return json({ error: "credenciales de Minute invalidas", detail: auth.error }, 422);

      // 2. Obtener perfil de Minute
      const me = await minuteGet(cfg, auth.idToken, "/api/v1/users/me");
      if (!me.ok) return json({ error: "no se pudo obtener el perfil de Minute", detail: me.error }, 502);

      const profile = me.data || {};
      const orgs = profile.organizations || [];

      // 3. Buscar datos del agente en equipo_empowerlink por email
      let agenteNombre = null;
      let agenteId = null;
      let participanteId = null;
      let supervisor = null;
      const { data: equipoData } = await sb(cfg, "equipo_empowerlink", {
        query: `?select=nombre,id,participante_id,supervisor&email=eq.${encodeURIComponent(email)}&limit=1`,
      });
      if (equipoData && equipoData.length > 0) {
        const eq = equipoData[0];
        agenteNombre = eq.nombre;
        agenteId = eq.id;
        participanteId = eq.participante_id;
        supervisor = eq.supervisor;
      }

      // 4. Estadísticas del día de hoy
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayStr = today.toISOString().split("T")[0];
      const todayLocal = today.toLocaleDateString("es-VE", { timeZone: "America/Caracas" });

      let minutosGrabados = 0;
      let videosSubidos = 0;
      let sesionesGrabadas = 0;
      const tareasDistintas = new Set();
      let marcadosRechazados = 0;
      let estadoAprobadoHoy = "pendiente";
      const datosQA = { sessions: [], organizations: [], debug: [] };

      for (const org of orgs) {
        const key = org.resourceKey;
        const orgInfo = { key, name: org.name || org.resourceKey, sessions: [] };
        const list = await minuteGet(cfg, auth.idToken, "/api/v1/organizations/" + key + "/sessions");
        if (!list.ok) {
          datosQA.debug.push({ org: key, error: "list failed", status: list.status });
          continue;
        }
        const allSessions = list.data.sessions || [];
        datosQA.debug.push({ org: key, totalSessions: allSessions.length });
        for (const s of allSessions) {
          const dateStr = s.recordedAt || s.uploadedAt || s.createdAt;
          if (!dateStr) continue;
          const dte = new Date(dateStr);
          if (isNaN(dte.getTime())) continue;
          const sessionDate = dte.toISOString().split("T")[0];
          // Comparar fecha en zona horaria Venezuela (UTC-4)
          const sessionLocal = dte.toLocaleDateString("es-VE", { timeZone: "America/Caracas" });
          if (sessionLocal !== todayLocal) continue;

          sesionesGrabadas++;
          const det = await minuteGet(cfg, auth.idToken, "/api/v1/organizations/" + key + "/sessions/" + s.sessionId);
          if (det.ok) {
            const d = det.data || {};
            // Buscar duracion en múltiples campos posibles
            let duration = d.durationSeconds || d.duration || d.totalSeconds || d.lengthSeconds || d.total_seconds || d.duration_minutes || d.minutos || 0;
            // Si viene en minutos, convertir a segundos para el cálculo consistente
            if (d.duration_minutes || d.minutos) {
              duration = (d.duration_minutes || d.minutos) * 60;
            }
            minutosGrabados += Math.floor(duration / 60);
            if (d.uploaded) videosSubidos++;
            if (d.taskId) tareasDistintas.add(d.taskId);
            const flag = d.flag || s.flag;
            if (flag && flag.verdict === "rejected") marcadosRechazados++;
            if (flag && flag.verdict === "approved") estadoAprobadoHoy = "aprobado";
            // Guardar debug de la primera sesión para ver qué campos tiene
            if (sesionesGrabadas === 1) {
              datosQA.debug.push({ firstSessionKeys: Object.keys(d), firstSessionSample: { durationSeconds: d.durationSeconds, durationMinutes: d.duration_minutes, duration: d.duration, totalSeconds: d.totalSeconds, uploaded: d.uploaded, taskId: d.taskId, flag: d.flag } });
            }
            orgInfo.sessions.push({ id: s.sessionId, date: dateStr, duration, verdict: flag ? flag.verdict : null });
          } else {
            datosQA.debug.push({ session: s.sessionId, detailError: det.status });
          }
        }
        if (orgInfo.sessions.length > 0) datosQA.organizations.push(orgInfo);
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

      // 8. Metas
      const dailyHours = (minutosGrabados / 60).toFixed(1);
      const weeklyHours = (weeklyMinutes / 60).toFixed(1);
      const dailyGoal = 5;
      const weeklyGoal = 25;
      const dailyProgress = Math.min(100, Math.round((minutosGrabados / (dailyGoal * 60)) * 100));
      const weeklyProgress = Math.min(100, Math.round((weeklyMinutes / (weeklyGoal * 60)) * 100));

      return json({
        ok: true,
        email,
        debug: datosQA.debug,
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
        message: `Gracias por tu jornada de hoy. Hiciste ${dailyHours} horas hoy, lo cual es ${dailyProgress}% de la meta diaria.`,
      });
    }

    return json({ error: "ruta no encontrada" }, 404);
  } catch (e) {
    console.error("EOD checkin error:", e);
    return json({ error: (e && e.message) || String(e) }, 500);
  }
}
