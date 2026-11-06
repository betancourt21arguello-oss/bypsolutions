/**
 * Cruza la clasificacion que trae la app (`vinculo` / `empresa_nombre`) con el
 * supervisor y las horas verificadas, para ver si alcanza para calcular el pago.
 *
 * NO hace peticiones: lee scripts/_dump_ranking.json, que se descargo de la
 * consola con _sondeo_tipo.mjs.txt.
 */
import fs from "fs";

const data = JSON.parse(fs.readFileSync("scripts/_dump_ranking.json", "utf8"));

console.log("personas:", data.length);
console.log("claves:", Object.keys(data[0] || {}).join(", "));

for (const campo of ["vinculo", "empresa_nombre", "trae_aprobadas"]) {
  const c = new Map();
  for (const f of data) {
    const k = f[campo] === null || f[campo] === undefined ? "(null)" : String(f[campo]);
    c.set(k, (c.get(k) || 0) + 1);
  }
  console.log(`\n=== ${campo} ===`);
  for (const [k, n] of [...c.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`  ${String(n).padStart(4)}  ${k}`);
  }
}

console.log("\n=== vinculo | empresa_nombre ===");
const sup = new Map();
for (const f of data) {
  const k = `${f.vinculo || "(null)"} | ${f.empresa_nombre || "(null)"}`;
  sup.set(k, (sup.get(k) || 0) + 1);
}
for (const [k, n] of [...sup.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(`  ${String(n).padStart(4)}  ${k}`);
}

console.log("\n=== horas por grupo ===");
const hs = new Map();
for (const f of data) {
  const k = f.vinculo || "(null)";
  const e = hs.get(k) || { n: 0, h: 0, a: 0 };
  e.n++;
  e.h += Number(f.horas) || 0;
  e.a += Number(f.horas_aprobadas) || 0;
  hs.set(k, e);
}
for (const [k, e] of [...hs.entries()].sort((a, b) => b[1].h - a[1].h)) {
  console.log(
    `  ${k.padEnd(14)} ${String(e.n).padStart(4)} personas  ` +
      `${e.h.toFixed(2)}h prod  ${e.a.toFixed(2)}h apr`
  );
}
