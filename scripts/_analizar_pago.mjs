/**
 * Lista a quién se le REDUCE el pago al cambiar a daily_podio, ordenado por
 * reducción. Motivo: daily_podio arranca el 13/09, así que la producción del
 * 1 al 12 de septiembre no está en la tabla. Si eso ya se pagó, el número es
 * correcto; si no, se le estaría pagando de menos.
 *
 * Uso: node scripts/_analizar_pago.mjs   (requiere el volcado previo)
 */
import { readFileSync } from "fs";

const v = JSON.parse(readFileSync("scripts/podio_daily_dump.json", "utf8"));
const mes = new Map(
  v.mes.map((m) => [
    m.nombre,
    { ...m, horas_mes: Number(m.horas_mes), horas_qc: Number(m.horas_qc ?? 0) },
  ])
);

const rows = [];
for (const m of v.members) {
  const f = mes.get(m.nombre);
  if (!f) continue;
  const acum = parseFloat(m.horas_aprobadas || "0") || 0;
  const prev = parseFloat(m.prev_month || "0") || 0;
  const antes = prev > 0 ? Math.max(0, acum - prev) : acum;
  rows.push({
    n: m.nombre,
    hab: f.horas_mes,
    qc: f.horas_qc,
    antes,
    dif: f.horas_mes - antes,
  });
}

const f2 = (n) => Number(n).toFixed(1);
const baja = rows.filter((r) => r.dif < -0.05).sort((a, b) => a.dif - b.dif);
const sube = rows.filter((r) => r.dif > 0.05).sort((a, b) => b.dif - a.dif);

console.log(`con fila en daily_podio: ${rows.length}`);
console.log(`  pagan menos: ${baja.length} · pagan igual: ${rows.length - baja.length - sube.length} · pagan más: ${sube.length}`);

const tot = (a, k) => a.reduce((s, r) => s + r[k], 0);
console.log(
  `\ntotal equipo: ${f2(tot(rows, "antes"))}h -> ${f2(tot(rows, "hab"))}h ` +
    `(${f2(tot(rows, "dif"))}h, ${(((tot(rows, "dif") / tot(rows, "antes")) * 100)).toFixed(1)}%)`
);

console.log("\n=== A QUIÉN SE LE REDUCE EL PAGO (revisar con quien hizo el pago anterior) ===");
console.log("   (daily_podio arranca el 13/09: no incluye la producción del 1 al 12)");
for (const r of baja) {
  console.log(`  ${r.n.slice(0, 32).padEnd(32)} ${f2(r.antes).padStart(5)} -> ${f2(r.hab).padStart(5)}h   ${f2(r.dif).padStart(6)}`);
}

console.log("\n=== A QUIÉN SE LE AUMENTA EL PAGO ===");
for (const r of sube) {
  console.log(`  ${r.n.slice(0, 32).padEnd(32)} ${f2(r.antes).padStart(5)} -> ${f2(r.hab).padStart(5)}h   ${f2(r.dif).padStart(6)}  (qc ${f2(r.qc)})`);
}
