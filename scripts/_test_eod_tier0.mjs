/**
 * Prueba del plan de carrera Tier 0 (TTAI New Codes) en el Worker EoD.
 * Verifica que:
 *   - una ficha Tier 0 (get_podio_equipo tier = 0) sale con tier_num 0 y
 *     tarifa plana $2.00/h (sin racha, sin siguiente tramo),
 *   - las horas del mes suman las normales + las aceptadas de New Codes
 *     (RPC get_podio_new_codes_mes),
 *   - el Tier 2 forzado por nombre NO pisa el Tier 0 (Maite Chacon),
 *   - un residente con nivel 'bronce' sin match Podio tambien es Tier 0,
 *   - el frontend EOD no convierte el tier 0 en 1 (`c.tier_num || 1`).
 *
 *   node scripts/_test_eod_tier0.mjs
 */
import { readFileSync } from "fs";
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
const today = new Date(now);
const y = today.getUTCFullYear();
const m = today.getUTCMonth();
const d = today.getUTCDate();
let dayStart = Date.UTC(y, m, d, 4);
if (dayStart > now) dayStart -= 86400000;
const sessionTs = new Date(Math.max(dayStart + 60000, now - 5 * 60000)).toISOString();

const sessions = [
  {
    sessionId: "s-ok",
    fileCount: 2,
    totalDurationMs: 60 * 60000,
    recordedAt: sessionTs,
    createdAt: sessionTs,
    uploadedAt: sessionTs,
    lastModified: sessionTs,
    taskId: "task-1",
    flag: { flaggedVideoCount: 0 },
  },
];

function jsonRes(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// Escenario mutable entre corridas.
const mock = {
  identityNames: [],
  podioRoster: [],
  newCodesMes: [],
  equipoRow: null,
  snapshot: null,
};

globalThis.fetch = async (input, init = {}) => {
  const url = String(input);

  if (url.includes("identitytoolkit") && url.includes("signInWithPassword")) {
    return jsonRes({ idToken: "fake-token", email: "agente@example.com", localId: "uid-1" });
  }
  if (url.endsWith("/api/v1/users/me")) {
    return jsonRes({ organizations: [{ resourceKey: "org-1", name: "BYP" }] });
  }
  if (url.includes("/api/v1/organizations/") && url.includes("/sessions?")) {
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

    if (url.includes("/rest/v1/rpc/eod_identity_names")) {
      return jsonRes(
        mock.identityNames.map((n) => ({ nombre: n, fuente: "alias", prioridad: 1 })),
      );
    }
    if (url.includes("/rest/v1/rpc/get_podio_equipo")) {
      return jsonRes(mock.podioRoster);
    }
    if (url.includes("/rest/v1/rpc/get_podio_new_codes_mes")) {
      return jsonRes(mock.newCodesMes);
    }
    if (url.includes("/rest/v1/rpc/")) return jsonRes([]);

    if (method === "POST" && url.includes("/rest/v1/eod_minute_residencial")) {
      if (body && !Array.isArray(body)) mock.snapshot = body;
      return jsonRes([]);
    }
    if (url.includes("/rest/v1/equipo_empowerlink")) {
      if (method === "GET" && mock.equipoRow && url.includes("nivel")) {
        return jsonRes([mock.equipoRow]);
      }
      return jsonRes([]);
    }
    if (url.includes("/rest/v1/equipo_tier2")) return jsonRes([]);
    if (url.includes("/rest/v1/eod_agent_aliases")) return jsonRes([]);
    if (url.includes("/rest/v1/podio_roster_links")) return jsonRes([]);
    if (url.includes("/rest/v1/eod_metas_usuario")) return jsonRes([]);
    if (url.includes("/rest/v1/recruits")) return jsonRes([]);
    if (url.includes("/rest/v1/eod_minute_residencial")) return jsonRes([]);
    if (url.includes("/rest/v1/minute_credenciales")) return jsonRes([]);
    return jsonRes([]);
  }

  return jsonRes({ error: "unexpected url " + url }, 404);
};

const env = {
  SUPABASE_URL: "https://fake.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "fake-service-key",
  MINUTE_QA_MIN_INTERVAL_MS: "0",
  MINUTE_QA_JITTER_MS: "0",
};

async function checkin() {
  const res = await onRequest({
    request: new Request("https://byp.test/aitrainer/eod/api/checkin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "agente@example.com", password: "Secreta123" }),
    }),
    env,
  });
  return { status: res.status, payload: await res.json() };
}

/* ---------- Escenario 1: ficha Podio Tier 0 (con fila Tier 2 suelta) ---------- */
mock.identityNames = ["Maite Lorena Chacon Macias"];
mock.podioRoster = [
  {
    nombre: "Maite Lorena Chacon Macias",
    horas_aprobadas: "10.00",
    no_aprobadas: null,
    supervisor: "Sup",
    flag: null,
    suppervisot_id: null,
    updated_at: null,
    prev_month: null,
    tier: 0,
    email: "mchaconmacias@gmail.com",
    miembro_key: "t1:1",
    headmount_propio: false,
    tier2_horas_aprobadas: null,
    tier2_no_aprobadas: null,
    emails: ["mchaconmacias@gmail.com"],
  },
  // Fila Tier 2 suelta de la misma persona: get_podio_equipo ya la excluye,
  // pero si llegara, el Tier 0 debe mandar (tambien es Tier 2 forzado).
  {
    nombre: "Maite Lorena Chacon Macias",
    horas_aprobadas: "50.00",
    no_aprobadas: null,
    supervisor: "Sup",
    flag: null,
    suppervisot_id: null,
    updated_at: null,
    prev_month: null,
    tier: 2,
    email: "otro@correo.com",
    miembro_key: "t2:99",
    headmount_propio: false,
    tier2_horas_aprobadas: null,
    tier2_no_aprobadas: null,
    emails: ["otro@correo.com"],
  },
];
mock.newCodesMes = [
  {
    nombre: "Maite Lorena Chacon Macias",
    collector: "mchaconmacias@gmail.com",
    horas_aprobadas_mes: 5.5,
    horas_pendientes: 2,
    dias: 3,
  },
];
mock.equipoRow = null;
mock.snapshot = null;

let r = await checkin();
let c = r.payload && r.payload.career;
ok("checkin responde 200", r.status === 200, r.payload);
ok("Tier 0: tier_num = 0", c && c.tier_num === 0, c);
ok("Tier 0: tier = BASE", c && c.tier === "BASE", c);
ok("Tier 0: tier_label New Codes", c && /Tier 0 · New Codes/.test(c.tier_label || ""), c);
ok("Tier 0: tarifa plana 2.00", c && c.rate === 2.0 && c.rate_extra == null, c);
ok("Tier 0: sin siguiente tramo ni mantencion", c && c.next_hours == null && c.maintain_hours === 0, c);
ok("Tier 0: horas = normales (10) + New Codes (5.5) = 15.5", c && c.horas === 15.5, c);
ok("Tier 0: horas_new_codes = 5.5", c && c.horas_new_codes === 5.5, c);
ok("Tier 2 forzado no pisa Tier 0", c && c.tier_num === 0, c);
ok("agent.tier = 0", r.payload.agent && r.payload.agent.tier === 0, r.payload.agent);
ok("snapshot.carrera.tier_num = 0", mock.snapshot && mock.snapshot.carrera && mock.snapshot.carrera.tier_num === 0, mock.snapshot && mock.snapshot.carrera);

/* ---------- Escenario 2: nivel bronce sin match Podio ---------- */
mock.identityNames = ["Ana Bronce"];
mock.podioRoster = [
  {
    nombre: "Otra Persona",
    horas_aprobadas: "80.00",
    no_aprobadas: null,
    supervisor: null,
    flag: null,
    suppervisot_id: null,
    updated_at: null,
    prev_month: null,
    tier: 1,
    email: "otra@correo.com",
    miembro_key: "t1:2",
    headmount_propio: false,
    tier2_horas_aprobadas: null,
    tier2_no_aprobadas: null,
    emails: ["otra@correo.com"],
  },
];
mock.newCodesMes = [
  { nombre: "Ana Bronce", collector: "ana@correo.com", horas_aprobadas_mes: 3, horas_pendientes: 0, dias: 1 },
];
mock.equipoRow = {
  nombre: "Ana Bronce",
  id: "u-1",
  participante_id: null,
  supervisor: null,
  nivel: "bronce",
  meses_consecutivos_oro: 0,
  binance_id: null,
  status: "activo",
  skipped: false,
  locked: false,
  updated_at: null,
};
mock.snapshot = null;

r = await checkin();
c = r.payload && r.payload.career;
ok("bronce sin Podio: tier_num = 0", c && c.tier_num === 0, c);
ok("bronce sin Podio: tier = BASE y rate 2.00", c && c.tier === "BASE" && c.rate === 2.0, c);
ok("bronce sin Podio: horas = Minute (0) + New Codes (3)", c && c.horas === 3, c);
ok("bronce sin Podio: agent.tier = 0", r.payload.agent && r.payload.agent.tier === 0, r.payload.agent);

/* ---------- Escenario 3: residente normal no se toca ---------- */
mock.identityNames = ["Otra Persona"];
mock.podioRoster = [
  {
    nombre: "Otra Persona",
    horas_aprobadas: "120.00",
    no_aprobadas: null,
    supervisor: null,
    flag: null,
    suppervisot_id: null,
    updated_at: null,
    prev_month: null,
    tier: 1,
    email: "otra@correo.com",
    miembro_key: "t1:2",
    headmount_propio: false,
    tier2_horas_aprobadas: null,
    tier2_no_aprobadas: null,
    emails: ["otra@correo.com"],
  },
];
mock.newCodesMes = [
  { nombre: "Otra Persona", collector: "x@correo.com", horas_aprobadas_mes: 9, horas_pendientes: 0, dias: 2 },
];
mock.equipoRow = null;

r = await checkin();
c = r.payload && r.payload.career;
ok("Tier 1: tier_num = 1", c && c.tier_num === 1, c);
ok("Tier 1: horas NO suman New Codes (120)", c && c.horas === 120, c);
ok("Tier 1: agent.tier = 1", r.payload.agent && r.payload.agent.tier === 1, r.payload.agent);

/* ---------- Frontend EOD: tier 0 no se convierte en 1 ---------- */
const html = readFileSync(
  fileURLToPath(new URL("../public/aitrainer/eod/index.html", import.meta.url)),
  "utf8",
);
ok("EOD html: sin `c.tier_num || 1`", !html.includes("c.tier_num || 1"));
ok("EOD html: fallback explicito de tier_num", html.includes("c.tier_num != null ? Number(c.tier_num) : 1"));
ok("EOD html: deriveCareerTier0", html.includes("function deriveCareerTier0"));
ok("EOD html: TIER_SHORT con 0 = Bronce", html.includes('0: "Bronce"'));
ok("EOD html: etiqueta Tier 0 · New Codes", html.includes('"Tier 0 · New Codes"'));

console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLOS`);
process.exit(fallos === 0 ? 0 : 1);
