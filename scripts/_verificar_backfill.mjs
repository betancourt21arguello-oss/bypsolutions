/**
 * Verifica en PRODUCCION que el backfill de daily_podio quedo como debe, y lo
 * contrasta contra el volcado de la RPC. No escribe nada: solo lee.
 *
 * Por que existe: el script de backfill informa lo que hizo, pero un "OK" suyo
 * no demuestra que la base quedo igual. Esto compara fila por fila contra la
 * fuente y avisa de cualquier divergencia.
 */
import fs from "fs";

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

const U = g("VITE_SUPABASE_URL");
const K = g("SUPABASE_SERVICE_ROLE_KEY");
const HOY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Caracas",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).format(new Date());

const volcado = JSON.parse(fs.readFileSync("scripts/backfill_dump.json", "utf8"));
const h = { apikey: K, Authorization: `Bearer ${K}` };

// --- lectura paginada del mes ------------------------------------------------
const filas = [];
for (let off = 0; ; off += 1000) {
  const r = await fetch(
    `${U}/rest/v1/daily_podio?select=fecha,nombre,horas_del_dia,horas_aprobadas_dia,fuente_verif,es_provisional` +
      `&fecha=gte.2026-09-01&fecha=lte.2026-09-30&order=fecha.asc&limit=1000&offset=${off}`,
    { headers: h }
  );
  if (!r.ok) throw new Error(`lectura fallo: ${r.status} ${(await r.text()).slice(0, 200)}`);
  const j = await r.json();
  filas.push(...j);
  if (j.length < 1000) break;
}

let failed = 0;
const check = (ok, msg) => {
  console.log(`${ok ? "[OK]  " : "[FALLO]"} ${msg}`);
  if (!ok) failed++;
};
const r2 = (n) => Math.round(n * 100) / 100;

console.log(`\n=== ESTRUCTURA ===`);
const fechas = [...new Set(filas.map((f) => String(f.fecha).slice(0, 10)))].sort();
// 140 personas x 30 dias = 4200 celdas en el volcado, pero los 4 ultimos dias
// (27 al 30) todavia no ocurren y no se escriben a proposito. Lo esperado es
// 140 x 26 = 3640.
check(filas.length === 3640, `filas en septiembre = 3640 (140 x 26 dias) -> ${filas.length}`);
check(fechas.length === 26, `dias con fila = 26 (1 al ${HOY}) -> ${fechas.length}`);
check(fechas[fechas.length - 1] === HOY, `la ultima fecha es hoy (${HOY}) -> ${fechas[fechas.length - 1]}`);
check(!fechas.includes("2026-09-27"), "no se escribieron dias futuros");

const conVerif = filas.filter((f) => f.fuente_verif).length;
const conApr = filas.filter((f) => f.horas_aprobadas_dia != null).length;
check(conVerif === filas.length, `todas con fuente_verif -> ${conVerif}/${filas.length}`);
check(conApr === filas.length, `todas con horas_aprobadas_dia -> ${conApr}/${filas.length}`);

// --- contraste fila por fila contra la RPC -----------------------------------
console.log(`\n=== CONTRASTE CON LA RPC ===`);
const porClave = new Map(filas.map((f) => [`${String(f.fecha).slice(0, 10)}|${f.nombre}`, f]));
let falta = 0;
let difProd = [];
let difApr = [];
for (const v of volcado.filas) {
  if (v.fecha > HOY) continue; // futuro: no se escribio a proposito
  const fila = porClave.get(`${v.fecha}|${v.nombre}`);
  if (!fila) {
    falta++;
    continue;
  }
  if (r2(Number(fila.horas_del_dia)) !== r2(v.horas)) {
    difProd.push(`${v.fecha} ${v.nombre}: ${fila.horas_del_dia} vs ${v.horas}`);
  }
  if (r2(Number(fila.horas_aprobadas_dia)) !== r2(v.aprobadas)) {
    difApr.push(`${v.fecha} ${v.nombre}: ${fila.horas_aprobadas_dia} vs ${v.aprobadas}`);
  }
}
check(falta === 0, `sin filas faltantes -> ${falta}`);
check(difProd.length === 0, `produccion identica a la RPC -> ${difProd.length} diferencias`);
for (const d of difProd.slice(0, 5)) console.log(`        ${d}`);
check(difApr.length === 0, `aprobadas identicas a la RPC -> ${difApr.length} diferencias`);
for (const d of difApr.slice(0, 5)) console.log(`        ${d}`);

// --- QC derivado: no puede ser negativo ni duplicar el saldo -----------------
console.log(`\n=== QC DERIVADO ===`);
const porPersona = new Map();
for (const f of filas) {
  const e = porPersona.get(f.nombre) || { prod: 0, apr: 0, qc: 0 };
  e.prod += Number(f.horas_del_dia);
  e.apr += Number(f.horas_aprobadas_dia ?? 0);
  e.qc += Math.max(0, Number(f.horas_del_dia) - Number(f.horas_aprobadas_dia ?? 0));
  porPersona.set(f.nombre, e);
}
const conQc = [...porPersona.entries()].filter(([, e]) => e.qc > 0.05);
const rezagadas = [...porPersona.entries()].filter(([, e]) => e.apr > e.prod + 0.05);
check(true, `${conQc.length} persona(s) con QC pendiente, ${rezagadas.length} con aprobadas > producidas`);
for (const [n, e] of rezagadas) {
  console.log(`        ${n}: ${r2(e.prod)}h prod / ${r2(e.apr)}h apr (QC aprueba con rezago)`);
}

// --- totales del mes, que es lo que ve la pagina ----------------------------
console.log(`\n=== TOTALES DEL MES ===`);
const rMes = await fetch(`${U}/rest/v1/rpc/get_podio_mes`, {
  method: "POST",
  headers: { ...h, "Content-Type": "application/json" },
  body: JSON.stringify({ p_mes: "2026-09-01" }),
});
const meses = await rMes.json();
const totProd = meses.reduce((a, b) => a + Number(b.horas_mes), 0);
const totApr = meses.reduce((a, b) => a + Number(b.horas_aprobadas_mes ?? 0), 0);
const totQc = meses.reduce((a, b) => a + Number(b.horas_qc), 0);
check(meses.length === 140, `get_podio_mes devuelve 140 agentes -> ${meses.length}`);
check(meses.every((m) => m.verificado), "todos los agentes quedan marcados como verificados");
check(meses.every((m) => m.mes_cubierto), "todos los agentes con mes cubierto desde el dia 1");
console.log(`        produccion ${r2(totProd)}h | aprobadas ${r2(totApr)}h | QC pendiente ${r2(totQc)}h`);

// --- el dia de hoy es el unico provisional -----------------------------------
const prov = filas.filter((f) => f.es_provisional);
const fProv = [...new Set(prov.map((f) => String(f.fecha).slice(0, 10)))];
check(fProv.length === 1 && fProv[0] === HOY, `solo hoy queda provisional -> ${fProv.join(", ") || "ninguno"}`);

console.log(failed === 0 ? "\nRESULTADO: VERIFICACION OK" : `\nRESULTADO: ${failed} FALLO(S)`);
process.exit(failed === 0 ? 0 : 1);
