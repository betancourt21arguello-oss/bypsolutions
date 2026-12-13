// Tests del TOPE INFALIBLE de los pagos_override_mensuales.
//
// Regla (decisión 2026-12-13, caso Luis Diaz dic-2026): un override de pago
// JAMÁS puede mostrar ni pagar una tarifa superior al tramo que las horas del
// mes ya ganaron — $3.50/h exige 101h, $3.00/h exige 81h, $2.50/h exige 51h.
// La fila guardada puede decir lo que quiera (excepciones históricas
// Richard/Francis); getPago la recorta al tope legal en el único punto por
// donde entra al cálculo.
//
// Si alguien reintroduce `const t1 = Number(override.tramo1_tarifa)` sin el
// Math.min, estos tests fallan acá y no en el recibo de un agente.
import { buildSync } from "esbuild";

const salida = buildSync({
  stdin: {
    contents: `
      export { getPago } from "./aitrainer/podio/src/utils/neon.ts";
      export { getTarifaTier2, calcPago } from "./aitrainer/podio/src/utils/tarifas.ts";
    `,
    resolveDir: process.cwd(),
    loader: "ts",
  },
  bundle: true,
  format: "esm",
  platform: "neutral",
  target: "es2020",
  write: false,
  logLevel: "silent",
}).outputFiles[0].text;

const { getPago, getTarifaTier2 } = await import(
  `data:text/javascript;base64,${Buffer.from(salida).toString("base64")}`
);

let failed = 0;
const check = (ok, msg, extra = "") => {
  console.log(`${ok ? "[OK]" : "[FALLO]"} ${msg}${extra ? ` :: ${extra}` : ""}`);
  if (!ok) failed++;
};
const cerca = (a, b) => Math.abs(Number(a) - b) < 0.005;

/** Miembro Tier 2 con N horas aprobadas en el mes (sin ajustes). */
function luisLike(horasMes, override) {
  return {
    nombre: "Luis Diaz",
    horas_aprobadas: String(horasMes),
    prev_month: 0,
    tier: 2,
    tierBase: 2,
    racha: { mesConDatos: true, horasMesAprobadas: horasMes, enRacha: false },
    horasTier2Api: 0,
    ajusteManual: null,
    pagoOverride: override,
  };
}

const ov35 = { id: "x", nombre: "Luis Diaz", mes: "2026-12", tramo1_horas: 999, tramo1_tarifa: 3.5, tramo2_tarifa: 3.5, concepto: "PODIO noviembre: 72.5 h a $3.50/h" };

// 1. Caso Luis Diaz (dic-2026): override $3.50 con solo 25h -> recortado a $2.00.
let p = getPago(luisLike(25, ov35), "2026-12");
check(cerca(p.tarifaBase, 2.0), "25h + override 3.5 -> tarifa $2.00 (tramo 1-50)", `tarifaBase=${p.tarifaBase}`);
check(cerca(p.pagoTotal, 50.0), "25h + override 3.5 -> pago $50.00", `pagoTotal=${p.pagoTotal}`);
check(cerca(p.tarifaEfectiva, 2.0), "25h + override 3.5 -> tarifa efectiva $2.00", `efectiva=${p.tarifaEfectiva}`);

// 2. Con 101h el override legal $3.50 se respeta.
p = getPago(luisLike(101, ov35), "2026-12");
check(cerca(p.tarifaBase, 3.5), "101h + override 3.5 -> tarifa $3.50 (tramo 101+)", `tarifaBase=${p.tarifaBase}`);
check(cerca(p.pagoTotal, 353.5), "101h + override 3.5 -> pago $353.50", `pagoTotal=${p.pagoTotal}`);

// 3. 90h: tope legal $3.00 (81-100) aunque el override diga $3.50.
p = getPago(luisLike(90, { ...ov35 }), "2026-12");
check(cerca(p.tarifaBase, 3.0), "90h + override 3.5 -> tarifa $3.00 (tramo 81-100)", `tarifaBase=${p.tarifaBase}`);

// 4. 90h con override $3.00 (legal) se respeta tal cual.
p = getPago(luisLike(90, { ...ov35, tramo1_tarifa: 3.0, tramo2_tarifa: 3.0 }), "2026-12");
check(cerca(p.tarifaBase, 3.0), "90h + override 3.0 -> tarifa $3.00 intacta", `tarifaBase=${p.tarifaBase}`);

// 5. Sin horas no hay tarifa: el override no inventa $3.50 en 0h.
p = getPago(luisLike(0, ov35), "2026-12");
check(cerca(p.pagoTotal, 0), "0h + override 3.5 -> pago $0.00", `pagoTotal=${p.pagoTotal}`);
check(cerca(p.tarifaBase, 0), "0h + override 3.5 -> tarifa $0.00", `tarifaBase=${p.tarifaBase}`);

// 6. Override inválido (tarifa 0) se ignora: manda el tramo normal.
p = getPago(luisLike(25, { ...ov35, tramo1_tarifa: 0 }), "2026-12");
check(cerca(p.tarifaBase, 2.0) && cerca(p.pagoTotal, 50.0), "override con tarifa 0 se ignora -> tarifa normal $2.00", `tarifaBase=${p.tarifaBase}`);

// 7. Mes legacy (2026-11): el tope usa la tabla vieja (51-80 -> $3.00).
p = getPago(luisLike(60, ov35), "2026-11");
check(cerca(p.tarifaBase, 3.0), "nov-2026 (legacy) 60h + override 3.5 -> tarifa $3.00", `tarifaBase=${p.tarifaBase}`);

// 8. Mixto estilo Richard a 100h: t1 $2.50 se respeta, t2 $3.50 se recorta a $3.00.
p = getPago(
  luisLike(100, { ...ov35, tramo1_horas: 21.6, tramo1_tarifa: 2.5, tramo2_tarifa: 3.5 }),
  "2026-12"
);
check(cerca(p.tarifaBase, 2.5), "mixto 100h: tramo1 $2.50 intacto", `tarifaBase=${p.tarifaBase}`);
check(cerca(p.tarifaExcedente, 3.0), "mixto 100h: tramo2 3.5 recortado a $3.00", `tarifaExcedente=${p.tarifaExcedente}`);
check(cerca(p.pagoTotal, 21.6 * 2.5 + 78.4 * 3.0), "mixto 100h: pago = 21.6x2.5 + 78.4x3.0", `pagoTotal=${p.pagoTotal}`);

// 9. El tope ES el tramo de horas: getTarifaTier2 manda.
check(cerca(getTarifaTier2(101, "2026-12"), 3.5), "tramo legal: 101h -> $3.50");
check(cerca(getTarifaTier2(100, "2026-12"), 3.0), "tramo legal: 100h -> $3.00");
check(cerca(getTarifaTier2(81, "2026-12"), 3.0), "tramo legal: 81h -> $3.00");
check(cerca(getTarifaTier2(51, "2026-12"), 2.5), "tramo legal: 51h -> $2.50");
check(cerca(getTarifaTier2(50, "2026-12"), 2.0), "tramo legal: 50h -> $2.00");

console.log(failed === 0 ? "\nRESULTADO: TODO CORRECTO" : `\nRESULTADO: ${failed} FALLO(S)`);
process.exit(failed === 0 ? 0 : 1);
