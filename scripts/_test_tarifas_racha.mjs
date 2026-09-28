// Tests de la REGLA DE TARIFA del podio.
//
// La regla (decisión del 2026-09-28):
//   - La racha semanal de 25h es VISUAL: pinta la semana en verde y el robot en
//     estado RACHA, pero NO sube la tarifa.
//   - El único premium es la meta de 100h del mes: $2.50/h.
//   - Por encima de 100h, $3.3344/h.
//
// Estos tests fijan esa frontera porque es donde se gana y se pierde dinero:
// si alguien reintroduce `enRacha ||` en el cálculo, falla acá y no en un
// recibo. Ver .kilo/plans/1790466250342-podio-payment-streak-gamification.md
// ("Streaks are visual progress indicators only").
import { buildSync } from "esbuild";

const salida = buildSync({
  entryPoints: ["aitrainer/podio/src/utils/tarifas.ts"],
  bundle: true,
  format: "esm",
  platform: "neutral",
  target: "es2020",
  write: false,
  logLevel: "silent",
}).outputFiles[0].text;

const t = await import(
  "data:text/javascript;base64," + Buffer.from(salida).toString("base64")
);
const { calcPago, TARIFA_BASE, TARIFA_RACHA, TARIFA_EXCEDENTE, META_MENSUAL_HORAS } = t;

let failed = 0;
const check = (ok, msg) => {
  console.log(`${ok ? "[OK]" : "[FALLO]"} ${msg}`);
  if (!ok) failed++;
};

// --- La racha NO sube la tarifa -------------------------------------------
// Estos son los casos que cambian con la regla nueva. Con la anterior, todos
// pagaban $2.50/h.
const enRacha = calcPago(30, true);
check(enRacha.tarifaBase === TARIFA_BASE,
  `30h EN RACHA pagan tarifa base ($${TARIFA_BASE.toFixed(2)}), no $${TARIFA_RACHA.toFixed(2)} -> $${enRacha.tarifaBase.toFixed(2)}`);
check(enRacha.pagoTotal === 60,
  `30h en racha = $60, no $75 -> $${enRacha.pagoTotal}`);

// Un caso de producción real: Brandy cerró la semana 2026-09-27 en verde
// (25.64h producidas) y tiene 30h de mes. Antes le pagiaban a $2.50.
const brandy = calcPago(30.0, true);
check(brandy.pagoTotal === 60.0,
  `Brandy con racha y 30h de mes cobra $60, no $75 -> $${brandy.pagoTotal}`);
check(brandy.enRacha === true,
  "pero sigue marcado en racha: el reconocimiento visual no se pierde");

// --- La meta de 100h SÍ sube la tarifa, con o sin racha ---------------------
const metaConRacha = calcPago(100, true);
const metaSinRacha = calcPago(100, false);
check(metaConRacha.tarifaBase === TARIFA_RACHA,
  `100h con racha = $${TARIFA_RACHA.toFixed(2)}/h -> $${metaConRacha.tarifaBase.toFixed(2)}`);
check(metaSinRacha.tarifaBase === TARIFA_RACHA,
  `100h SIN racha también = $${TARIFA_RACHA.toFixed(2)}/h: la meta no exige racha -> $${metaSinRacha.tarifaBase.toFixed(2)}`);
check(metaConRacha.pagoTotal === metaSinRacha.pagoTotal,
  `con y sin racha el pago es idéntico a 100h ($${metaConRacha.pagoTotal})`);

// Justo por debajo de la meta sigue tarifa base, aunque esté en racha.
const justoAntes = calcPago(META_MENSUAL_HORAS - 0.01, true);
check(justoAntes.tarifaBase === TARIFA_BASE,
  `99.99h en racha siguen a tarifa base -> $${justoAntes.tarifaBase.toFixed(2)}`);

// --- El tramo extra ------------------------------------------------------
const conExtra = calcPago(120, true);
check(Math.abs(conExtra.horasExcedente - 20) < 1e-9,
  `a 120h hay 20h extra -> ${conExtra.horasExcedente}`);
check(Math.abs(conExtra.pagoBase - 250) < 1e-9,
  `las primeras 100h se pagan a $2.50 = $250 -> $${conExtra.pagoBase}`);
check(Math.abs(conExtra.pagoExcedente - 20 * TARIFA_EXCEDENTE) < 1e-6,
  `las 20h extra van a $${TARIFA_EXCEDENTE.toFixed(4)}/h -> $${conExtra.pagoExcedente.toFixed(2)}`);
check(Math.abs(conExtra.pagoTotal - (250 + 20 * TARIFA_EXCEDENTE)) < 1e-6,
  `total = $${conExtra.pagoTotal.toFixed(2)}`);

// El extra NO depende de la racha: se paga igual.
const extraSinRacha = calcPago(120, false);
check(extraSinRacha.pagoTotal === conExtra.pagoTotal,
  "el tramo extra es idéntico con y sin racha");

// --- Casos borde ---------------------------------------------------------
check(calcPago(0, true).pagoTotal === 0, "0h = $0 aunque esté en racha");
check(calcPago(0, false).tarifaBase === TARIFA_BASE, "0h sin racha = tarifa base");
check(calcPago(-5, true).pagoTotal === 0, "horas negativas se truncan a 0");
check(calcPago(30, true).metaAlcanzada === false,
  "30h no cuenta como meta alcanzada aunque esté en racha");

console.log(failed === 0 ? "\nRESULTADO: TODO CORRECTO" : `\nRESULTADO: ${failed} FALLO(S)`);
process.exit(failed === 0 ? 0 : 1);
