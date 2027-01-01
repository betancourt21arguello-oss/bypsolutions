import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";

// ============================================================================
// Export planilla de pago (CSV) desde Supabase
// Lee .env (root), consulta tablas públicas con service role key y escribe 3
// CSVs en exports/: residencial, comercial, supervisores.
// ============================================================================

// --- Leer .env (root) ---
const env = fs.readFileSync(".env", "utf8").replace(/^\uFEFF/, "");
const g = (k) =>
  env
    .split(/\r?\n/)
    .find((l) => l.startsWith(k + "="))
    ?.split("=")
    .slice(1)
    .join("=")
    .trim()
    .replace(/^["']|["']$/g, "");

const SUPABASE_URL = g("SUPABASE_URL") || g("VITE_SUPABASE_URL");
const SUPABASE_SERVICE_ROLE_KEY = g("SUPABASE_SERVICE_ROLE_KEY");

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error("Faltan SUPABASE_URL/VITE_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

// --- Normalizacion de nombre (equivalente JS a public._byp_norm / unaccent) ---
const ACENTOS = {
  á: "a", é: "e", í: "i", ó: "o", ú: "u", ü: "u", ñ: "n",
  Á: "a", É: "e", Í: "i", Ó: "o", Ú: "u", Ü: "u", Ñ: "n"
};
const norm = (s) =>
  String(s ?? "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[áéíóúüñÁÉÍÓÚÜÑ]/g, (c) => ACENTOS[c]);

// --- CLI: --mes YYYY-MM (default: mes actual en America/Caracas) ---
const args = process.argv.slice(2);
let mesArg = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--mes" && args[i + 1]) {
    mesArg = args[i + 1];
    i++;
  } else if (args[i].startsWith("--mes=")) {
    mesArg = args[i].slice("--mes=".length);
  }
}

let mes;
if (mesArg && /^\d{4}-\d{2}$/.test(mesArg)) {
  mes = mesArg;
} else {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Caracas",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  })
    .formatToParts(new Date())
    .reduce((acc, p) => ({ ...acc, [p.type]: p.value }), {});
  mes = `${parts.year}-${parts.month}`;
}
const [y, m] = mes.split("-").map(Number);
const ini = new Date(Date.UTC(y, m - 1, 1)).toISOString().slice(0, 10);
const fin = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);

const r2 = (n) => Math.round((Number(n ?? 0) || 0) * 100) / 100;
const f2 = (n) => r2(n).toFixed(2);
const parseNum = (s) => {
  const n = Number(String(s ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};

// --- Consultas (una query por tabla) ---
const [
  rEquipo,
  rPodio,
  rAjustes,
  rAgenteLinea,
  rProfiles,
  rPaymentMethods
] = await Promise.all([
  supabase.from("equipo_empowerlink").select("nombre, supervisor"),
  supabase.from("daily_podio").select("nombre, fecha, horas_del_dia, horas_aprobadas_dia").gte("fecha", ini).lt("fecha", fin),
  supabase.from("ajustes_manuales").select("nombre, ajuste_manual_monto, ajuste_manual_fecha").gte("ajuste_manual_fecha", ini).lt("ajuste_manual_fecha", fin),
  supabase.from("agente_linea").select("nombre, linea"),
  supabase.from("profiles").select("full_name, whatsapp, email"),
  supabase.from("recruit_payment_methods").select("full_name, email, binance_id")
]);

const check = (label, res, fatal = true) => {
  if (res.error) {
    const msg = `Error consultando ${label}: ${res.error.message}`;
    if (fatal) {
      console.error(msg);
      process.exit(1);
    }
    console.warn(msg + " (continuando sin esta fuente)");
    return [];
  }
  return res.data ?? [];
};

const equipo = check("equipo_empowerlink", rEquipo);
const podio = check("daily_podio", rPodio);
const ajustes = check("ajustes_manuales", rAjustes);
const agenteLinea = check("agente_linea", rAgenteLinea);
const profiles = check("profiles", rProfiles);
const paymentMethods = check("recruit_payment_methods", rPaymentMethods, false);

// --- Indexes ---
const horasProd = new Map(); // norm(nombre) -> SUM(horas_del_dia) mes
const horasApr = new Map();  // norm(nombre) -> SUM(horas_aprobadas_dia) mes
const horasRech = new Map(); // norm(nombre) -> SUM(max(0, prod - aprob)) mes (dias verificados)
for (const r of podio) {
  const k = norm(r.nombre);
  const prod = Number(r.horas_del_dia ?? 0);
  horasProd.set(k, (horasProd.get(k) ?? 0) + prod);
  // Solo del mes consultado: nunca el acumulado histórico de equipo_empowerlink.
  if (r.horas_aprobadas_dia != null) {
    const apr = Number(r.horas_aprobadas_dia) || 0;
    horasApr.set(k, (horasApr.get(k) ?? 0) + apr);
    horasRech.set(k, (horasRech.get(k) ?? 0) + Math.max(0, prod - apr));
  }
}

const ajustesMap = new Map(); // norm(nombre) -> SUM(ajuste_manual_monto) mes
for (const r of ajustes) {
  const k = norm(r.nombre);
  ajustesMap.set(k, (ajustesMap.get(k) ?? 0) + Number(r.ajuste_manual_monto ?? 0));
}

const lineaMap = new Map(); // norm(nombre) -> linea
for (const r of agenteLinea) {
  lineaMap.set(norm(r.nombre), r.linea);
}

const profileMap = new Map(); // norm(full_name) -> {whatsapp, email}
for (const r of profiles) {
  profileMap.set(norm(r.full_name), { whatsapp: r.whatsapp ?? "", email: r.email ?? "" });
}

const binanceByName = new Map(); // norm(full_name) -> binance_id
const binanceByEmail = new Map(); // norm(email) -> binance_id
for (const r of paymentMethods) {
  const nm = norm(r.full_name);
  if (nm) binanceByName.set(nm, r.binance_id ?? "");
  if (r.email) binanceByEmail.set(norm(r.email), r.binance_id ?? "");
}

const contactoDe = (nombre) => {
  const k = norm(nombre);
  const p = profileMap.get(k) ?? {};
  const binance = binanceByName.get(k) ?? binanceByEmail.get(norm(p.email ?? "")) ?? "";
  return { whatsapp: p.whatsapp, email: p.email, binance_id: binance };
};

// --- Regla de linea (tabla -> regla del nombre -> residencial) ---
const lineaDe = (nombre) => {
  const k = norm(nombre);
  const t = lineaMap.get(k);
  if (t) return t;
  if (k.startsWith("asesor comercial")) return "comercial";
  return "residencial";
};

// --- Tarifa ---
const tarifaDe = (linea, base) => {
  if (linea === "comercial") return { tarifa_usd_hora: 3, monto: 3 * base };
  if (base < 100) return { tarifa_usd_hora: 2, monto: 2 * base };
  if (base === 100) return { tarifa_usd_hora: 2.5, monto: 2.5 * 100 };
  const monto = 2.5 * 100 + 3.33 * (base - 100);
  return { tarifa_usd_hora: base > 0 ? monto / base : 0, monto };
};

// --- Filas por agente ---
const agentes = [];
for (const e of equipo) {
  const nombre = e.nombre ?? "";
  const k = norm(nombre);
  const horasProducidas = Number(horasProd.get(k) ?? 0);
  // Aprobadas y rechazadas DEL MES (daily_podio). No se usa el acumulado de
  // equipo_empowerlink, que no se reinicia al cambiar de mes.
  const horasAprobadas = Number(horasApr.get(k) ?? 0);
  const horasRechazadas = Number(horasRech.get(k) ?? 0);
  const ajusteManual = Number(ajustesMap.get(k) ?? 0);
  const base = horasProducidas + ajusteManual;
  const linea = lineaDe(nombre);
  const { tarifa_usd_hora, monto } = tarifaDe(linea, base);
  const c = contactoDe(nombre);

  agentes.push({
    Agente: nombre,
    supervisor: e.supervisor ?? null,
    linea,
    horas_producidas: horasProducidas,
    horas_aprobadas: horasAprobadas,
    horas_rechazadas: horasRechazadas,
    ajuste_manual_horas: ajusteManual,
    base_horas: base,
    tarifa_usd_hora,
    monto_total_a_pagar: monto,
    telefono_whatsapp: c.whatsapp,
    correo: c.email,
    binance_id: c.binance_id
  });
}

agentes.sort((a, b) => a.Agente.localeCompare(b.Agente));

const residenciales = agentes.filter((a) => a.linea === "residencial");
const comerciales = agentes.filter((a) => a.linea === "comercial");

// --- Tabla de supervisores (agrupado por supervisor) ---
const supMap = new Map();
for (const a of agentes) {
  const sup = a.supervisor ? a.supervisor : "Sin supervisor";
  const k = norm(sup);
  if (!supMap.has(k)) {
    supMap.set(k, {
      supervisor: sup === "Sin supervisor" ? "Sin supervisor" : sup,
      horas_residenciales_equipo: 0,
      horas_comerciales_equipo: 0,
      total_a_pagar: 0
    });
  }
  const s = supMap.get(k);
  if (a.linea === "residencial") s.horas_residenciales_equipo += a.base_horas;
  else s.horas_comerciales_equipo += a.base_horas;
  s.total_a_pagar += a.monto_total_a_pagar;
}

const supervisores = [];
for (const [k, s] of supMap) {
  const c = contactoDe(s.supervisor === "Sin supervisor" ? "" : s.supervisor);
  supervisores.push({
    supervisor: s.supervisor,
    horas_residenciales_equipo: s.horas_residenciales_equipo,
    horas_comerciales_equipo: s.horas_comerciales_equipo,
    total_a_pagar: s.total_a_pagar,
    binance_id: c.binance_id,
    correo: c.email,
    telefono_whatsapp: c.whatsapp
  });
}
supervisores.sort((a, b) => {
  if (a.supervisor === "Sin supervisor") return 1;
  if (b.supervisor === "Sin supervisor") return -1;
  return r2(b.total_a_pagar) - r2(a.total_a_pagar);
});

// --- CSV ---
const escapeCsv = (field) => {
  const s = String(field ?? "");
  if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
};

const toCsv = (rows, headers) => {
  const lines = [headers.join(",")];
  for (const row of rows) {
    lines.push(headers.map((h) => escapeCsv(row[h] ?? "")).join(","));
  }
  return lines.join("\n") + "\n";
};

const RES_HEADERS = [
  "Agente", "horas_producidas", "horas_aprobadas", "horas_rechazadas",
  "ajuste_manual_horas", "tarifa_usd_hora", "monto_total_a_pagar",
  "telefono_whatsapp", "binance_id", "correo"
];
const SUP_HEADERS = [
  "supervisor", "horas_residenciales_equipo", "horas_comerciales_equipo",
  "total_a_pagar", "binance_id", "correo", "telefono_whatsapp"
];

const fmtRow = (row, numCols) => {
  const out = { ...row };
  for (const c of numCols) {
    if (out[c] !== undefined && out[c] !== "") out[c] = f2(out[c]);
  }
  return out;
};

const NUM_AGENT = [
  "horas_producidas", "horas_aprobadas", "horas_rechazadas",
  "ajuste_manual_horas", "base_horas", "tarifa_usd_hora", "monto_total_a_pagar"
];
const NUM_SUP = ["horas_residenciales_equipo", "horas_comerciales_equipo", "total_a_pagar"];

const dir = "exports";
fs.mkdirSync(dir, { recursive: true });

const rutas = {
  residencial: path.join(dir, `planilla_residencial_${mes}.csv`),
  comercial: path.join(dir, `planilla_comercial_${mes}.csv`),
  supervisores: path.join(dir, `planilla_supervisores_${mes}.csv`)
};

fs.writeFileSync(rutas.residencial, toCsv(fmtRows(residenciales, NUM_AGENT), RES_HEADERS));
fs.writeFileSync(rutas.comercial, toCsv(fmtRows(comerciales, NUM_AGENT), RES_HEADERS));
fs.writeFileSync(rutas.supervisores, toCsv(fmtRows(supervisores, NUM_SUP), SUP_HEADERS));

function fmtRows(rows, numCols) {
  return rows.map((row) => fmtRow(row, numCols));
}

const totRes = residenciales.reduce((a, r) => a + r.monto_total_a_pagar, 0);
const totCom = comerciales.reduce((a, r) => a + r.monto_total_a_pagar, 0);
const totSup = supervisores.reduce((a, r) => a + r.total_a_pagar, 0);

console.log(`Planilla ${mes} generada en exports/`);
console.log(`  planilla_residencial_${mes}.csv   ${residenciales.length} filas, $${f2(totRes)}`);
console.log(`  planilla_comercial_${mes}.csv     ${comerciales.length} filas, $${f2(totCom)}`);
console.log(`  planilla_supervisores_${mes}.csv  ${supervisores.length} filas, $${f2(totSup)}`);
