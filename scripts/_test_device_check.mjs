// ============================================================
// Banco de pruebas de la clasificacion de equipos (device-check.ts)
// ------------------------------------------------------------
// Cubre, sobre todo, el caso reportado el 2026-10-01: un Galaxy que el
// navegador reporta como "SM-S942B/DS" (dual-SIM). El sufijo "/DS" no puede
// dejar el equipo fuera de la whitelist: se normaliza antes de comparar.
//
// Importa el modulo REAL (Node quita los tipos), no una copia: si alguien
// rompe `normalizarModelo`, esto se pone en rojo.
// ============================================================
import { clasificarEquipo, normalizarModelo } from "../aitrainer/apply/device-check.ts";

let bad = 0;
function check(nombre, real, esperado) {
  const ok = real === esperado;
  if (!ok) bad++;
  console.log(`${ok ? "[OK]  " : "[FALLO]"} ${nombre} = ${JSON.stringify(real)}`);
}

// [modelo, clase esperada]
const casos = [
  ["SM-S942B/DS", "ok"], // el modelo del reporte
  ["SM-S942B", "ok"],
  ["sm-s942b", "ok"],
  ["SM-S947B/DS", "ok"],
  ["SM-S948B/DS", "ok"],
  ["SM-S938B", "ok"], // S25 Ultra
  ["SM-S911B", "ok"], // S23
  ["SM-A346M", "incompatible"],
  ["Pixel 8 Pro", "ok"],
  ["Pixel 4a", "incompatible"],
  ["Redmi Note 12", "incompatible"],
  ["", "sindato"],
];

for (const [modelo, esperado] of casos) {
  check(`clasificarEquipo(${JSON.stringify(modelo)})`, clasificarEquipo(modelo, false).clase, esperado);
}

check('normalizarModelo("SM-S942B/DS")', normalizarModelo("SM-S942B/DS"), "SM-S942B");
check('normalizarModelo("sm-s942b")', normalizarModelo("sm-s942b"), "SM-S942B");

console.log(bad === 0 ? "\nRESULTADO: TODO CORRECTO" : `\nRESULTADO: ${bad} comprobacion(es) fallan`);
process.exit(bad === 0 ? 0 : 1);
