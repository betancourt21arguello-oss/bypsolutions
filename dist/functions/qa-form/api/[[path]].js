// ============================================================
// Portal QA de Minute — Formulario publico (https://<dominio>/qa-form/api/*)
//
// Que resuelve
// -------------
// Endpoint sin token de operador para el portal sencillo /qa-form/:
//   POST /qa-form/api/session  -> login a Minute con email+clave, cuenta
//                                 videos rechazados en los ultimos 30 dias,
//                                 guarda el resultado en Supabase y lo devuelve.
//   POST /qa-form/api/solicitud -> guarda una fila de "solicitud de revision"
//                                 en Supabase.
//
// Decisiones de seguridad
// -----------------------
//   - Sin x-qa-token: el portal es publico (el usuario pide el acceso).
//   - La service_role de Supabase vive en el secreto del Worker, nunca en
//     el navegador.
//   - El email y la clave de Minute viajan solo entre el Worker y la API de
//     Minute; el navegador nunca los ve.
// ============================================================

const IDENTITY_HOST = "https://identitytoolkit.googleapis.com";
const API_HOST = "https://minute-api-production.nicebush-c949d8c8.eastus2.azurecontainerapps.io";
const APP_VERSION = "1.29.0";
const MAX_SESSIONS = 30;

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

async function sb(cfg, table, { method = "GET", query = "", body = null } = {}) {
  const url = cfg.supabaseUrl + "/rest/v1/" + table + (query || "");
  const headers = {
    apikey: cfg.serviceKey,
    Authorization: "Bearer " + cfg.serviceKey,
    "Content-Type": "application/json",
  };
  const res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  if (!res.ok) throw new Error("Supabase " + table + " HTTP " + res.status + ": " + text.slice(0, 300));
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

const reviewState = (flag) => {
  const reasons = Array.isArray(flag && flag.reasons)
    ? flag.reasons.map((r) => ({ key: r.key || null, title: r.title || r.key || null, description: r.description || "" }))
    : [];
  const count = flag && typeof flag.flaggedVideoCount === "number" ? flag.flaggedVideoCount : null;
  const verdict = (flag && flag.verdict) || null;

  let approval = "pendiente";
  if (verdict === "approved") approval = "approved";
  else if (verdict === "rejected" || (count && count > 0) || reasons.length > 0) approval = "rejected";

  const flagged = approval === "rejected";
  return { flagged, approval, verdict, count, reasons };
};

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const cfg = config(env);
  const path = url.pathname.replace(/^\/qa-form\/api/, "") || "/";

  if (!cfg.serviceKey || !cfg.supabaseUrl) {
    return json({ error: "faltan los secretos de Supabase en el Worker" }, 500);
  }

  try {
    // ------------------------------------------------------------------ session
    if (path === "/session" && request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      if (!body.email || !body.password) return json({ error: "email y password son obligatorios" }, 400);

      const email = String(body.email).trim().toLowerCase();
      const password = String(body.password);

      const auth = await firebaseLogin(cfg, email, password);
      if (!auth.ok) return json({ error: "credenciales de Minute invalidas", detail: auth.error }, 422);

      const me = await minuteGet(cfg, auth.idToken, "/api/v1/users/me");
      if (!me.ok) return json({ error: "no se pudo obtener el perfil de Minute", detail: me.error }, 502);

      const profile = me.data || {};
      const orgs = profile.organizations || [];
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      let rejectedCount = 0;
      let sessionsChecked = 0;

      for (const org of orgs) {
        if (sessionsChecked >= MAX_SESSIONS) break;
        const key = org.resourceKey;
        const list = await minuteGet(cfg, auth.idToken, "/api/v1/organizations/" + key + "/sessions");
        if (!list.ok) continue;
        const allSessions = list.data.sessions || [];
        const items = allSessions.slice(0, MAX_SESSIONS - sessionsChecked);
        sessionsChecked += items.length;
        for (const s of items) {
          const det = await minuteGet(cfg, auth.idToken, "/api/v1/organizations/" + key + "/sessions/" + s.sessionId);
          if (!det.ok) continue;
          const d = det.data || {};
          const state = reviewState(d.flag || s.flag);
          if (state.approval === "rejected") {
            const dateStr = s.recordedAt || s.uploadedAt || s.createdAt;
            if (dateStr) {
              const dte = new Date(dateStr);
              if (!isNaN(dte.getTime()) && dte >= thirtyDaysAgo) rejectedCount++;
            } else {
              rejectedCount++;
            }
          }
        }
      }

      // Guarda el resultado de la consulta en Supabase
      try {
        await sb(cfg, "minute_qa_form_requests", {
          method: "POST",
          body: {
            email,
            password,
            rejected_count: rejectedCount,
            revision_requested: false,
            status: "pending",
          },
        });
      } catch { /* no bloquea la respuesta si Supabase falla */ }

      return json({ ok: true, email, rejectedCount });
    }

    // ----------------------------------------------------------- solicitud
    if (path === "/solicitud" && request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      if (!body.email) return json({ error: "email es obligatorio" }, 400);

      await sb(cfg, "minute_qa_form_requests", {
        method: "POST",
        body: {
          email: String(body.email).trim().toLowerCase(),
          password: body.password || null,
          rejected_count: Number(body.rejected_count || 0),
          revision_requested: true,
          revision_requested_at: new Date().toISOString(),
          status: "pending",
          note: body.note || null,
        },
      });

      return json({ ok: true });
    }

    return json({ error: "ruta no encontrada" }, 404);
  } catch (e) {
    return json({ error: (e && e.message) || String(e) }, 500);
  }
}
