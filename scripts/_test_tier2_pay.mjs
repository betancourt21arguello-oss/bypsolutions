// Banco de pruebas de la paga Tier 2 y del override de horas.
//
// Uso: node scripts/_test_tier2_pay.mjs
//
// Se importan los modulos puros (sin imports de runtime) para que Node pueda
// ejecutarlos con su type-stripping sin bundler.
import { calcPago, getTarifaTier2 } from "../aitrainer/podio/src/utils/tarifas.ts";
import { getHorasMes } from "../aitrainer/podio/src/utils/horas.ts";

let fallos = 0;
const ok = (nombre, cond, extra = "") => {
  if (!cond) fallos++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${nombre}${extra ? " :: " + extra : ""}`);
};

const cerca = (a, b) => Math.abs(a - b) < 0.0001;

// ============================================================
// 1. Tarifa Tier 2: tarifa unica sobre el total del mes
// ============================================================
ok("0h -> tarifa 0", getTarifaTier2(0) === 0);
ok("1h -> $2.50", getTarifaTier2(1) === 2.5);
ok("50h -> $2.50", getTarifaTier2(50) === 2.5);
ok("51h -> $3.00", getTarifaTier2(51) === 3.0);
ok("80h -> $3.00", getTarifaTier2(80) === 3.0);
ok("81h -> $3.50", getTarifaTier2(81) === 3.5);
ok("100h -> $3.50", getTarifaTier2(100) === 3.5);

const casos = [
  [0, 0],
  [1, 2.5],
  [50, 125],
  [51, 153],
  [80, 240],
  [81, 283.5],
  [100, 350],
];
for (const [horas, esperado] of casos) {
  const pago = calcPago(horas, false, 2);
  ok(`Tier 2 · ${horas}h = $${esperado}`, cerca(pago.pagoTotal, esperado), `$${pago.pagoTotal}`);
  ok(`Tier 2 · ${horas}h no usa excedente`, pago.horasExcedente === 0 && pago.pagoExcedente === 0);
  ok(`Tier 2 · ${horas}h guarda tier=2`, pago.tier === 2);
}
ok("Tier 2 · meta alcanzada recien a 81h", !calcPago(80, false, 2).metaAlcanzada && calcPago(81, false, 2).metaAlcanzada);

// ============================================================
// 2. Tier 1 sigue igual
// ============================================================
const t1_50 = calcPago(50, false, 1);
ok("Tier 1 · 50h = $100", cerca(t1_50.pagoTotal, 100), `$${t1_50.pagoTotal}`);
const t1_99 = calcPago(99, true, 1);
ok("Tier 1 · la racha no cambia la tarifa", cerca(t1_99.tarifaBase, 2.0) && cerca(t1_99.pagoTotal, 198));
const t1_100 = calcPago(100, false, 1);
ok("Tier 1 · 100h = $250", cerca(t1_100.pagoTotal, 250) && t1_100.metaAlcanzada);
const t1_101 = calcPago(101, false, 1);
ok("Tier 1 · 101h = $253.3344", cerca(t1_101.pagoTotal, 253.3344), `$${t1_101.pagoTotal}`);
ok("Tier 1 · guarda tier=1", t1_101.tier === 1);
ok("sin tier explicito se asume Tier 1", calcPago(50, false).tier === 1);

// ============================================================
// 3. getHorasMes: override Tier 2
// ============================================================
const fusionado = {
  tier: 2,
  horas_aprobadas: "999",
  prev_month: null,
  tier2_horas_aprobadas: "60",
  racha: { enRacha: true, mesConDatos: true, horasMes: 0 },
};
ok("Tier 2 fusionado usa tier2_horas_aprobadas, no el 0 de daily_podio", getHorasMes(fusionado) === 60);

const ceroReal = { ...fusionado, tier2_horas_aprobadas: "0" };
ok("Tier 2 con 0 real conserva el 0", getHorasMes(ceroReal) === 0);

const sinHorasT2 = { ...fusionado, tier2_horas_aprobadas: null };
ok("sin tier2_horas_aprobadas cae a las horas normales (mesConDatos)", getHorasMes(sinHorasT2) === 0);

const tier1 = {
  tier: 1,
  horas_aprobadas: "40",
  prev_month: "10",
  racha: { enRacha: false, mesConDatos: false },
};
ok("Tier 1 no cambia: 40 - prev_month 10 = 30", getHorasMes(tier1) === 30);

console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLOS`);
process.exit(fallos === 0 ? 0 : 1);
