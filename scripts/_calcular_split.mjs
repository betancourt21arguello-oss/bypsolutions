/**
 * Calcula el split residencial/comercial con la regla del usuario y lo
 * VALIDA contra los totales que reporta la plataforma.
 *
 * REGLA (dada por el usuario 2026-09-27):
 *   "Alejandro Davila es empresa / comercial. Tambien lo son Asesor Comercial
 *    001, 002, 003... todos los 'Asesor Comercial'."
 *   => COMERCIAL = nombre que empieza con "Asesor Comercial"  (case/acento insensible)
 *   => el resto RESIDENCIAL.
 *
 * CONTRASTE (partner_mi_generado, 2026-09):
 *   horas_aprobadas 449.21 | residencial 319.89 | comercial 125.49 | sin_linea 3.83
 *   Si nuestro calculo no da esos numeros, la regla esta incompleta.
 */
import fs from "fs";

const dump = JSON.parse(fs.readFileSync("scripts/backfill_dump.json", "utf8"));

// Un solo nombre por persona: las 4200 celdas traen el mismo nombre 30 veces.
const por = new Map();
for (const f of dump.filas) {
  if (!por.has(f.nombre)) por.set(f.nombre, { apr: 0, prod: 0 });
  const e = por.get(f.nombre);
  e.apr += Number(f.aprobadas) || 0;
  e.prod += Number(f.horas) || 0;
}

/** Comercial = el nombre arranca con "Asesor Comercial". */
const esComercial = (n) =>
  n
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .startsWith("asesor comercial");

const r2 = (n) => Math.round(n * 100) / 100;


// Daniel Paez tiene 26.50h y esa es exactamente la diferencia del comercial.
// Se prueba si su equipo (fuente EMPRESA segun el RPC) es comercial.
const EQUIPO_EMPRESA = new Set([
  "Alejandro Davila",
  "Asesor Comercial 001", "Asesor Comercial 002", "Asesor Comercial 003",
  "Asesor Comercial 004", "Asesor Comercial 005", "Asesor Comercial 006",
  "Asesor Comercial 007", "Asesor Comercial 008", "Asesor Comercial 009",
  "Asesor Comercial 010", "Asesor Comercial 12", "Asesor Comercial 13",
  "Asesor Comercial 14", "Asesor Comercial 15", "Asesor Comercial 16",
  "Asesor Comercial 17",
]);

let resi = 0;
let comer = 0;
const conFalta = [];
for (const [nombre, e] of por) {
  if (esComercial(nombre) || EQUIPO_EMPRESA.has(nombre)) {
    comer += e.apr;
    if (!esComercial(nombre)) conFalta.push({ nombre, apr: r2(e.apr) });
  } else {
    resi += e.apr;
  }
}

console.log(`personas: ${por.size}`);
console.log(`\nEXTRA que no son "Asesor Comercial" pero van a comercial:`);
for (const c of conFalta) console.log(`  ${c.nombre.padEnd(28)} ${c.apr.toFixed(2)}h`);

console.log(`\n=== NUESTRO CALCULO ===`);
console.log(`residencial : ${r2(resi).toFixed(2)}h`);
console.log(`comercial   : ${r2(comer).toFixed(2)}h`);
console.log(`total       : ${r2(resi + comer).toFixed(2)}h`);

console.log(`\n=== PLATAFORMA ===`);
console.log(`residencial : 319.89h`);
console.log(`comercial   : 125.49h`);
console.log(`sin_linea   :   3.83h`);

const dR = r2(resi) - 319.89;
const dC = r2(comer) - 125.49;
console.log(`\n=== DIFERENCIA ===`);
console.log(`residencial: ${dR >= 0 ? "+" : ""}${dR.toFixed(2)}h  (la plataforma descuenta 3.83 sin_linea)`);
console.log(`comercial  : ${dC >= 0 ? "+" : ""}${dC.toFixed(2)}h`);

// Quien queda sin linea? La plataforma separa 3.83h. Se listan los agentes
// con horas mas pequenas para que el usuario confirme si son comerciales.
console.log(`\n=== AGENTES CON MENOS HORAS (candidatos a "sin linea") ===`);
const todos = [...por.entries()]
  .filter(([, e]) => e.apr > 0)
  .map(([n, e]) => ({ n, apr: r2(e.apr) }))
  .sort((a, b) => a.apr - b.apr);
let acc = 0;
for (const c of todos.slice(0, 12)) {
  acc += c.apr;
  console.log(`  ${c.n.padEnd(38)} ${c.apr.toFixed(2)}h   (acumulado ${acc.toFixed(2)}h)`);
}
console.log(`\nLa plataforma dice 3.83h sin linea. Si se confirman comerciales,`);
console.log(`pasan a comercial y el total llega a ${(125.49 + 3.83).toFixed(2)}h.`);
console.log(`Si son residencial con linea mal asignada, se reportan aparte.`);
console.log(`\nEn cualquier caso el pago NO cambia hasta que se decida:`);
console.log(`  - si son comerciales: 3.83 x $0.70 = $${(3.83 * 0.7).toFixed(2)}`);
console.log(`  - si son residenciales: 3.83 x $0.30 = $${(3.83 * 0.3).toFixed(2)}`);


