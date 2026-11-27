/**
 * Prueba de humo del checkout EoD completo, con Minute y Supabase simulados.
 * Verifica que:
 *   - el dia se corte por calendario de Venezuela (no por 8:01 pm),
 *   - las horas del dia y las rechazadas se calculen bien,
 *   - la credencial se guarde en minute_credenciales,
 *   - el snapshot diario se guarde en eod_minute_residencial sin la clave.
 *
 *   node scripts/_test_eod_flow.mjs
 */
import { fileURLToPath, pathToFileURL } from "url";

const WORKER = pathToFileURL(
  fileURLToPath(new URL("../functions/aitrainer/eod/api/[[path]].js", import.meta.url)),
).href;

const { onRequest } = await import(WORKER);

let fallos = 0;
const ok = (nombre, cond, extra) => {
  if (cond) console.log("OK   " + nombre);
  else {
    fallos++;
    console.error("FALLO " + nombre + (extra !== undefined ? " -> " + JSON.stringify(extra) : ""));
  }
};

const now = Date.now();
const VE_START_UTC_HOUR = 4; // 00:00 America/Caracas = 04:00Z
const today = new Date(now);
const y = today.getUTCFullYear();
const m = today.getUTCMonth();
const d = today.getUTCDate();
let dayStart = Date.UTC(y, m, d, VE_START_UTC_HOUR);
if (dayStart > now) dayStart -= 86400000;
const sessionTs = new Date(Math.max(dayStart + 60000, now - 5 * 60000)).toISOString();

const sessions = [
  {
    sessionId: "s-ok",
    fileCount: 2,
    totalDurationMs: 60 * 60000, // 60 min, 1 rechazo
    recordedAt: sessionTs,
    createdAt: sessionTs,
    uploadedAt: sessionTs,
    lastModified: sessionTs,
    taskId: "task-1",
    flag: { flaggedVideoCount: 1, reasons: [{ key: "framing" }] },
  },
  {
    sessionId: "s-pending",
    fileCount: 1,
    totalDurationMs: 30 * 60000, // 30 min, en revision
    recordedAt: sessionTs,
    createdAt: sessionTs,
    uploadedAt: sessionTs,
    lastModified: sessionTs,
    taskId: "task-1",
    flag: { flaggedVideoCount: 0 },
  },
];

const captured = { credentials: null, snapshot: null, rooster: null, sessionQuery: null };

globalThis.fetch = async (input, init = {}) => {
  const url = String(input);

  if (url.includes("identitytoolkit") && url.includes("signInWithPassword")) {
    return jsonRes({ idToken: "fake-token", email: "agente@example.com", localId: "uid-1" });
  }
  if (url.endsWith("/api/v1/users/me")) {
    return jsonRes({ organizations: [{ resourceKey: "org-1", name: "BYP" }] });
  }
  if (url.includes("/api/v1/organizations/") && url.includes("/sessions?")) {
    captured.sessionQuery = url;
    return jsonRes({ sessions });
  }
  if (url.includes("/api/v1/organizations/") && url.includes("/sessions/")) {
    return jsonRes({ files: [], flag: null });
  }

  if (url.includes("/rest/v1/")) {
    const method = String(init.method || "GET").toUpperCase();
    let body = null;
    try {
      body = init.body ? JSON.parse(init.body) : null;
    } catch {
      body = init.body;
    }

    if (method === "POST" && url.includes("/rest/v1/minute_credenciales")) {
      captured.credentials = body;
      return jsonRes([]);
    }
    if (method === "POST" && url.includes("/rest/v1/eod_minute_residencial")) {
      // El snapshot del dia va como objeto; el backfill de dias previos va
      // como array. Solo interesa el primero para estas aserciones.
      if (body && !Array.isArray(body)) captured.snapshot = body;
      return jsonRes([]);
    }
    if (method === "POST" && url.includes("/rest/v1/rooster_interno")) {
      captured.rooster = body;
      return jsonRes([]);
    }
    if (url.includes("/rest/v1/eod_minute_residencial")) return jsonRes([]);
    if (url.includes("/rest/v1/equipo_empowerlink")) return jsonRes([]);
    if (url.includes("/rest/v1/eod_metas_usuario")) return jsonRes([]);
    if (url.includes("/rest/v1/podio_roster_links")) return jsonRes([]);
    if (url.includes("/rest/v1/recruits")) return jsonRes([]);
    if (url.includes("/rest/v1/rpc/")) return jsonRes([]);
    return jsonRes([]);
  }

  return jsonRes({ error: "unexpected url " + url }, 404);
};

function jsonRes(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const env = {
  SUPABASE_URL: "https://fake.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "fake-service-key",
  MINUTE_QA_MIN_INTERVAL_MS: "0",
  MINUTE_QA_JITTER_MS: "0",
};

const res = await onRequest({
  request: new Request("https://byp.test/aitrainer/eod/api/checkin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: " Agente@Example.com ", password: "Secreta123" }),
  }),
  env,
});

const payload = await res.json();

ok("checkout responde 200", res.status === 200, { status: res.status, payload });
ok("horas de hoy = 1.5", payload.daily && payload.daily.hours === 1.5, payload.daily);
ok("1 sesion rechazada", payload.daily && payload.daily.rejected === 1, payload.daily);
ok("horas rechazadas de la semana = 1.0", payload.rejected && payload.rejected.week_hours === 1, payload.rejected);
ok("1 sesion rechazada en la semana", payload.rejected && payload.rejected.week_count === 1, payload.rejected);
ok("credenciales guardadas", captured.credentials && captured.credentials.email_minute === "agente@example.com", captured.credentials);
ok("credencial verificada con su clave", captured.credentials && captured.credentials.clave_minute === "Secreta123" && captured.credentials.verificado === true, captured.credentials);
ok("snapshot guardado", captured.snapshot && captured.snapshot.email_minute === "agente@example.com", captured.snapshot);
ok("snapshot sin clave", captured.snapshot && !("clave_minute" in captured.snapshot), captured.snapshot);
ok(
  "snapshot con fecha del dia VE",
  captured.snapshot && captured.snapshot.fecha === new Date(dayStart).toISOString().slice(0, 10),
  captured.snapshot && captured.snapshot.fecha,
);
ok("snapshot con horas y rechazos", captured.snapshot && captured.snapshot.horas_grabadas === 1.5 && captured.snapshot.marcados_rechazados === 1, captured.snapshot);
ok("datos_qa.daily.rejectedMinutes = 60", captured.snapshot && captured.snapshot.datos_qa.daily.rejectedMinutes === 60, captured.snapshot && captured.snapshot.datos_qa.daily);
ok("la consulta de sesiones no envia tz", Boolean(captured.sessionQuery) && !captured.sessionQuery.includes("tz="), captured.sessionQuery);
ok(
  "la consulta de sesiones envia start_date y end_date",
  Boolean(captured.sessionQuery) && captured.sessionQuery.includes("start_date=") && captured.sessionQuery.includes("end_date="),
  captured.sessionQuery,
);
ok("respuesta reporta persisted y credentials_saved", payload.persisted === true && payload.credentials_saved === true, {
  persisted: payload.persisted,
  credentials_saved: payload.credentials_saved,
});

// --- Minute caido: nunca responder 0.0 h como si fuera un dato real --------
captured.credentials = null;
globalThis.fetch = async (input, init = {}) => {
  const url = String(input);
  if (url.includes("identitytoolkit") && url.includes("signInWithPassword")) {
    return jsonRes({ idToken: "fake-token", email: "agente@example.com" });
  }
  if (url.endsWith("/api/v1/users/me")) {
    return jsonRes({ organizations: [{ resourceKey: "org-1", name: "BYP" }] });
  }
  if (url.includes("/api/v1/organizations/") && url.includes("/sessions?")) {
    return jsonRes({ detail: "upstream caido" }, 500);
  }
  if (url.includes("/rest/v1/") && String(init.method || "GET").toUpperCase() === "POST") {
    const body = init.body ? JSON.parse(init.body) : null;
    if (url.includes("/rest/v1/minute_credenciales")) captured.credentials = body;
    return jsonRes([]);
  }
  if (url.includes("/rest/v1/")) return jsonRes([]);
  return jsonRes({}, 404);
};

const resFail = await onRequest({
  request: new Request("https://byp.test/aitrainer/eod/api/checkin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "agente@example.com", password: "Secreta123" }),
  }),
  env,
});
const failPayload = await resFail.json();
ok("si Minute falla responde 502, no 0.0 h", resFail.status === 502 && /no se pudo consultar/.test(failPayload.error || ""), {
  status: resFail.status,
  error: failPayload.error,
});
ok("la credencial se guarda aunque falle la consulta de sesiones", captured.credentials && captured.credentials.email_minute === "agente@example.com", captured.credentials);

console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLOS`);
process.exit(fallos === 0 ? 0 : 1);
