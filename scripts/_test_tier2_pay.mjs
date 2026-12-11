// Banco de pruebas de la paga Tier 2 y del cálculo de horas/pago.
//
// Uso: node scripts/_test_tier2_pay.mjs
//
// Tarifas vigentes desde 2026-12 (spec aitrainer/podio/src/utils/tarifas.ts):
//   Tier 2 (tarifa única sobre el total del mes):
//     1-50h $2.00 · 51-80h $2.50 · 81-100h $3.00 · 101h+ $3.50 (retención 101h)
//   Tier 1: 1-99h $2.00 · 100h $2.50 en TODAS las horas (= $250) ·
//           cada hora después de 100h $3.33.
//   Pro/Elite no cambian la tarifa: siguen en $3.50/h (solo reconocimiento).
//
// Se empaqueta con esbuild porque tarifas.ts importa ./periodo sin extensión
// (Node crudo no lo resuelve) y los módulos comparten types.ts.
import { buildSync } from "esbuild";

const salida = buildSync({
  stdin: {
    contents: `
      export { calcPago, getTarifaTier2, getMetaT2Horas, getT2Cortes, UMBRAL_T2_PRO, META_T2_HORAS, TARIFA_EXCEDENTE, TARIFA_BASE, TARIFA_RACHA, META_MENSUAL_HORAS }
        from "./aitrainer/podio/src/utils/tarifas.ts";
      export { getHorasMes } from "./aitrainer/podio/src/utils/horas.ts";
      export { getPago } from "./aitrainer/podio/src/utils/neon.ts";
      export { getCompensationInfo, getMotivationalCopy }
        from "./aitrainer/podio/src/utils/compensation.ts";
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

const t = await import(
  "data:text/javascript;base64," + Buffer.from(salida).toString("base64")
);
const {
  calcPago,
  getTarifaTier2,
  getMetaT2Horas,
  UMBRAL_T2_PRO,
  META_T2_HORAS,
  TARIFA_EXCEDENTE,
  getHorasMes,
  getPago,
  getCompensationInfo,
  getMotivationalCopy,
} = t;

let fallos = 0;
const ok = (nombre, cond, extra = "") => {
  if (!cond) fallos++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${nombre}${extra ? " :: " + extra : ""}`);
};
const cerca = (a, b) => Math.abs(a - b) < 0.0001;

// ============================================================
// 1. Tarifa Tier 2: tramos planos sobre el total del mes
// ============================================================
ok("0h -> tarifa 0", getTarifaTier2(0) === 0);
ok("1h -> $2.00", getTarifaTier2(1) === 2.0);
ok("49h -> $2.00 (ACEPTACIÓN: 49h cobra $2/h)", getTarifaTier2(49) === 2.0);
ok("50h -> $2.00", getTarifaTier2(50) === 2.0);
ok("51h -> $2.50 (ACEPTACIÓN: 51h cobra $2.5/h)", getTarifaTier2(51) === 2.5);
ok("80h -> $2.50", getTarifaTier2(80) === 2.5);
ok("81h -> $3.00", getTarifaTier2(81) === 3.0);
ok("100h -> $3.00", getTarifaTier2(100) === 3.0);
ok("101h -> $3.50 (retención 101h)", getTarifaTier2(101) === 3.5);
ok("150h -> $3.50", getTarifaTier2(150) === 3.5);

const casosT2 = [
  [0, 0],
  [1, 2],
  [49, 98], // 49 × $2.00
  [50, 100], // 50 × $2.00
  [51, 127.5], // 51 × $2.50
  [80, 200], // 80 × $2.50
  [81, 243], // 81 × $3.00
  [100, 300], // 100 × $3.00
  [101, 353.5], // 101 × $3.50
];
for (const [horas, esperado] of casosT2) {
  const pago = calcPago(horas, false, 2);
  ok(`Tier 2 · ${horas}h = $${esperado}`, cerca(pago.pagoTotal, esperado), `$${pago.pagoTotal}`);
  ok(`Tier 2 · ${horas}h no usa excedente`, pago.horasExcedente === 0 && pago.pagoExcedente === 0);
  ok(`Tier 2 · ${horas}h guarda tier=2`, pago.tier === 2);
}
ok("Tier 2 · meta (100h) recién a 101h",
  !calcPago(100, false, 2).metaAlcanzada && calcPago(101, false, 2).metaAlcanzada);
ok(`Tier 2 · meta de retención = ${META_T2_HORAS}h`, META_T2_HORAS === 101);
ok(`Tier 2 · umbral Pro/Elite = ${UMBRAL_T2_PRO}h`, UMBRAL_T2_PRO === 115);

// ============================================================
// 2. Tier 1: meta de 100h y tramo extra a $3.33
// ============================================================
const t1_50 = calcPago(50, false, 1);
ok("Tier 1 · 50h = $100", cerca(t1_50.pagoTotal, 100), `$${t1_50.pagoTotal}`);
const t1_99 = calcPago(99, true, 1);
ok("Tier 1 · 99h = $198 (la racha no cambia la tarifa)",
  cerca(t1_99.tarifaBase, 2.0) && cerca(t1_99.pagoTotal, 198), `$${t1_99.pagoTotal}`);
const t1_100 = calcPago(100, false, 1);
ok("Tier 1 · 100h = $250 (las 100h completas a $2.50)",
  cerca(t1_100.pagoTotal, 250) && t1_100.metaAlcanzada, `$${t1_100.pagoTotal}`);
const t1_101 = calcPago(101, false, 1);
ok("Tier 1 · 101h = $253.33 ($250 + 1h × $3.33)",
  cerca(t1_101.pagoTotal, 253.33), `$${t1_101.pagoTotal}`);
const t1_120 = calcPago(120, false, 1);
ok("Tier 1 · 120h = $316.60 ($250 + 20h × $3.33)",
  cerca(t1_120.pagoTotal, 250 + 20 * 3.33), `$${t1_120.pagoTotal}`);
ok("Tier 1 · excedente = $3.33/h exacto", cerca(TARIFA_EXCEDENTE, 3.33), `${TARIFA_EXCEDENTE}`);
ok("Tier 1 · 101h no usa la tarifa racha en el excedente",
  cerca(t1_101.pagoExcedente, 3.33), `$${t1_101.pagoExcedente}`);
ok("sin tier explicito se asume Tier 1", calcPago(50, false).tier === 1);

// ============================================================
// 3. getHorasMes: la FUENTE de horas la decide el roster (tierBase)
// ============================================================
// Ficha Tier 2 (roster): aprobadas del mes + TTAI del mes + ajuste en horas.
const t2roster = {
  tier: 2,
  tierBase: 2,
  horas_aprobadas: "999",
  prev_month: null,
  racha: { enRacha: true, mesConDatos: true, horasMesAprobadas: 40 },
  horasTier2Api: 15,
  ajusteManual: { ajuste_manual_monto: 5, ajuste_manual_dolares: 0 },
};
ok("Tier 2 roster: aprobadas + TTAI + ajuste horas = 60",
  cerca(getHorasMes(t2roster), 60), `${getHorasMes(t2roster)}`);

const t2dolares = { ...t2roster, ajusteManual: { ajuste_manual_monto: 5, ajuste_manual_dolares: 10 } };
ok("Tier 2: ajuste en DÓLARES no suma horas (solo se paga en $)",
  cerca(getHorasMes(t2dolares), 55), `${getHorasMes(t2dolares)}`);

// Degradado (roster Tier 2, tier efectivo 1): la fuente sigue siendo Tier 2.
const degradado = { ...t2roster, tier: 1 };
ok("Degradado T2→T1: sigue contando sus horas Tier 2 (tierBase manda)",
  cerca(getHorasMes(degradado), 60), `${getHorasMes(degradado)}`);

// Ascendido (roster Tier 1, tier efectivo 2): fuente Tier 1 hasta tener TTAI.
const ascendido = {
  tier: 2,
  tierBase: 1,
  horas_aprobadas: "40",
  prev_month: "10",
  racha: { enRacha: false, mesConDatos: false },
};
ok("Ascendido T1→T2: sus horas siguen siendo las Tier 1 (40 − 10 = 30)",
  cerca(getHorasMes(ascendido), 30), `${getHorasMes(ascendido)}`);

const tier1 = {
  tier: 1,
  horas_aprobadas: "40",
  prev_month: "10",
  racha: { enRacha: false, mesConDatos: false },
};
ok("Tier 1 sin fila del mes: 40 − prev_month 10 = 30", cerca(getHorasMes(tier1), 30));

// ============================================================
// 4. getPago: la TARIFA la decide el tier EFECTIVO del mes
// ============================================================
// Tier 2 base: tarifa plana por tramo.
const pagoBase = getPago({ ...t2roster, racha: { ...t2roster.racha, horasMesAprobadas: 101 }, horasTier2Api: 0, ajusteManual: null });
ok("getPago Tier 2 con 101h = $353.50", cerca(pagoBase.pagoTotal, 353.5), `$${pagoBase.pagoTotal}`);

// Pro/Elite: MISMA tarifa que Tier 2 (badge/recognition, no dinero).
const pagoPro = getPago({
  ...t2roster,
  tierRango: "pro",
  racha: { ...t2roster.racha, horasMesAprobadas: 101 },
  horasTier2Api: 0,
  ajusteManual: null,
});
ok("getPago Tier 2 Pro con 101h = $353.50 (misma tarifa, sin recargo)",
  cerca(pagoPro.pagoTotal, 353.5), `$${pagoPro.pagoTotal}`);
const pagoElite = getPago({
  ...t2roster,
  tierRango: "elite",
  racha: { ...t2roster.racha, horasMesAprobadas: 120 },
  horasTier2Api: 0,
  ajusteManual: null,
});
ok("getPago Tier 2 Elite con 120h = $420 (120 × $3.50)",
  cerca(pagoElite.pagoTotal, 420), `$${pagoElite.pagoTotal}`);

// Degradado (tierBase 2, tier efectivo 1): paga la escalera Tier 1 sobre SUS
// horas, sin duplicar el ajuste que getHorasMes ya incluyó.
const pagoDegradado = getPago({
  ...t2roster,
  tier: 1,
  racha: { ...t2roster.racha, horasMesAprobadas: 100 },
  horasTier2Api: 0,
});
// horas = 100 (aprobadas) + 0 TTAI + 5 ajuste = 105 → T1: 100×$2.50 + 5×$3.33
ok("getPago degradado a T1: escalera Tier 1 sobre sus horas (sin doble ajuste)",
  cerca(pagoDegradado.pagoTotal, 250 + 5 * 3.33), `$${pagoDegradado.pagoTotal}`);

// Tier 1 puro: el ajuste en horas entra al cálculo (una sola vez) y los
// dólares se suman aparte.
const pagoT1 = getPago({
  tier: 1,
  horas_aprobadas: "100",
  prev_month: null,
  racha: { enRacha: false, mesConDatos: true, horasMesAprobadas: 100 },
  ajusteManual: { ajuste_manual_monto: 2, ajuste_manual_dolares: 7 },
});
// 102h: 100×$2.50 + 2×$3.33 = $256.66 + $7 dólares
ok("getPago T1 con ajuste: horas + dólares sumados una vez",
  cerca(pagoT1.pagoTotal, 250 + 2 * 3.33 + 7), `$${pagoT1.pagoTotal}`);

// ============================================================
// 5. Copy: Pro/Elite hablan de la meta 101h y el umbral 115h
// ============================================================
const copyPro = getMotivationalCopy(110, null, 2, null, "pro");
ok("copy Pro: menciona 115h y Elite",
  copyPro.includes("115") && copyPro.includes("Elite"), `"${copyPro}"`);
const copyElite = getMotivationalCopy(50, null, 2, null, "elite");
ok("copy Elite: pide conservar con 101h",
  copyElite.includes("101"), `"${copyElite}"`);
const infoPro = getCompensationInfo({
  horas_aprobadas: 120,
  prev_month: 0,
  racha: { enRacha: false, mesConDatos: true, horasMesAprobadas: 120 },
  tier: 2,
  tierRango: "pro",
});
ok("badge Pro con 120h: etiqueta Tier 2 Pro y tarifa $3.50/h",
  infoPro.label === "Tier 2 Pro" && cerca(infoPro.rate, 3.5),
  `${infoPro.label} @ $${infoPro.rate}`);

console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLOS`);
process.exit(fallos === 0 ? 0 : 1);
