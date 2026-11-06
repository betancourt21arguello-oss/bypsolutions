/**
 * Verifica el calculo de pagos contra produccion y lo contrasta con los
 * totales que reporta la plataforma (partner_mi_generado, 2026-09).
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
const H = { apikey: K, Authorization: `Bearer ${K}`, "Content-Type": "application/json" };
const r2 = (n) => Math.round(n * 100) / 100;

const r = await fetch(`${U}/rest/v1/rpc/get_pagos_supervisores`, {
  method: "POST",
  headers: H,
  body: JSON.stringify({ p_mes: "2026-09-01" }),
});
if (!r.ok) {
  console.error("RPC fallo:", r.status, (await r.text()).slice(0, 300));
  process.exit(1);
}
const filas = await r.json();

console.log("=== PAGO POR SUPERVISOR (2026-09) ===");
console.log("supervisor                 pers     resi    comer      horas      PAGO");
for (const f of filas) {
  console.log(
    `${String(f.supervisor).padEnd(25)} ${String(f.personas).padStart(4)} ` +
      `${r2(Number(f.horas_residencial)).toFixed(2).padStart(8)} ` +
      `${r2(Number(f.horas_comercial)).toFixed(2).padStart(8)} ` +
      `${r2(Number(f.horas_total)).toFixed(2).padStart(9)} ` +
      `${("$" + r2(Number(f.pago_total)).toFixed(2)).padStart(10)}`
  );
}

const tH = filas.reduce((a, f) => a + Number(f.horas_total), 0);
const tR = filas.reduce((a, f) => a + Number(f.horas_residencial), 0);
const tC = filas.reduce((a, f) => a + Number(f.horas_comercial), 0);
const tP = filas.reduce((a, f) => a + Number(f.pago_total), 0);

console.log(`\n=== TOTALES ===`);
console.log(`horas totales   ${r2(tH).toFixed(2)}h`);
console.log(`residencial     ${r2(tR).toFixed(2)}h`);
console.log(`comercial       ${r2(tC).toFixed(2)}h`);
console.log(`PAGO TOTAL      $${r2(tP).toFixed(2)}`);

console.log(`\n=== CONTRASTE CON LA PLATAFORMA (partner_mi_generado) ===`);
const okC = Math.abs(tC - 125.49) < 0.05;
const okH = Math.abs(tH - 449.21) < 0.05;
console.log(`comercial  ${r2(tC).toFixed(2)}h vs 125.49h  ${okC ? "OK" : "DIFIERE " + r2(tC - 125.49).toFixed(2)}`);
console.log(`total      ${r2(tH).toFixed(2)}h vs 449.21h  ${okH ? "OK" : "DIFIERE " + r2(tH - 449.21).toFixed(2)}`);

// El detalle tiene que cuadrar con el pago del supervisor. PostgREST puede
// devolver el array envuelto en { get_pagos_detalle: [...] } segun la version,
// asi que se normaliza antes de usar.
const crudo = await (await fetch(`${U}/rest/v1/rpc/get_pagos_detalle`, {
  method: "POST",
  headers: H,
  body: JSON.stringify({ p_mes: "2026-09-01", p_supervisor: "Carian Silvera" }),
})).json();
const d = Array.isArray(crudo) ? crudo : crudo?.get_pagos_detalle ?? [];
const sumaDetalle = d.reduce((a, x) => a + Number(x.pago), 0);
const filaCarian = filas.find((f) => f.supervisor === "Carian Silvera");
console.log(`\n=== DETALLE (Carian Silvera) ===`);
console.log(`agentes: ${d.length}`);
for (const x of d.slice(0, 5)) {
  console.log(`  ${String(x.nombre).slice(0, 36).padEnd(36)} ${x.linea.padEnd(12)} ${r2(Number(x.horas)).toFixed(2).padStart(7)}h  $${r2(Number(x.pago)).toFixed(2)}`);
}
if (d.length > 5) console.log(`  ... y ${d.length - 5} mas`);
const cuadra = Math.abs(sumaDetalle - Number(filaCarian.pago_total)) < 0.05;
console.log(`\nsuma del detalle $${r2(sumaDetalle).toFixed(2)} vs total del supervisor $${r2(Number(filaCarian.pago_total)).toFixed(2)}  ${cuadra ? "OK" : "NO CUADRA"}`);

const sin = filas.find((f) => f.supervisor === "Sin supervisor");
if (sin) {
  console.log(`\nSIN SUPERVISOR: ${sin.personas}p, ${r2(Number(sin.horas_total)).toFixed(2)}h, $${r2(Number(sin.pago_total)).toFixed(2)} (informativo)`);
}
