/**
 * Pruebas de src/lib/rules.ts (fuente única de tarifas y reglas de Inicia).
 * Ejecutar: npm test  (node:test + type-stripping, sin dependencias extra).
 */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  BONUS_TASKS,
  CAMINOS,
  CICLO_PAGO,
  CUENTAS_MAX,
  OVERCLOCK,
  STRIKER_TRAMOS,
  caminoRecomendado,
  cuentasPermitidas,
  esTareaBonus,
  horasBucket,
  overclockFechaPago,
  overclockNivel,
  overclockPago,
  overclockPagoMes1,
  overclockPagoNivel2,
  overclockTarifaNivel2,
  strikerBovedaAplica,
  strikerFechaCorte,
  strikerFechaPago,
  strikerPago,
  strikerSaldo,
  strikerTramo,
  vanguardiaAdelanto,
  vanguardiaFechaPago,
  vanguardiaPago,
  vanguardiaTarifa,
} from "./rules.ts";

// ----------------------------------------------------------------- encrucijada
describe("caminoRecomendado (matriz confirmada)", () => {
  test("seguro quincenal con 1 cuenta → VANGUARDIA", () => {
    assert.equal(caminoRecomendado("seguro", 1), "VANGUARDIA");
  });
  test("seguro quincenal con 2–3 cuentas → OVERCLOCK", () => {
    assert.equal(caminoRecomendado("seguro", 2), "OVERCLOCK");
    assert.equal(caminoRecomendado("seguro", 3), "OVERCLOCK");
  });
  test("escalar por volumen → OVERCLOCK", () => {
    assert.equal(caminoRecomendado("volumen", 1), "OVERCLOCK");
    assert.equal(caminoRecomendado("volumen", 3), "OVERCLOCK");
  });
  test("bonus + viernes → STRIKER", () => {
    assert.equal(caminoRecomendado("bonus", 1), "STRIKER");
  });
  test("2–3 cuentas + bonus → OVERCLOCK (STRIKER admite 1 cuenta)", () => {
    assert.equal(caminoRecomendado("bonus", 2), "OVERCLOCK");
    assert.equal(caminoRecomendado("bonus", 3), "OVERCLOCK");
  });
  test("ningún caso con 2–3 cuentas devuelve STRIKER ni VANGUARDIA", () => {
    for (const prioridad of ["seguro", "volumen", "bonus"] as const) {
      for (const cuentas of [2, 3] as const) {
        assert.equal(caminoRecomendado(prioridad, cuentas), "OVERCLOCK", `${prioridad} ${cuentas}`);
      }
    }
  });
  test("solo existen tres caminos con sus nombres finales", () => {
    assert.deepEqual([...CAMINOS], ["VANGUARDIA", "OVERCLOCK", "STRIKER"]);
  });
});

describe("cuentas por camino", () => {
  test("VANGUARDIA y STRIKER: 1 cuenta; OVERCLOCK: hasta 3", () => {
    assert.equal(CUENTAS_MAX.VANGUARDIA, 1);
    assert.equal(CUENTAS_MAX.STRIKER, 1);
    assert.equal(CUENTAS_MAX.OVERCLOCK, 3);
  });
  test("cuentasPermitidas rechaza 0, decimales y excesos", () => {
    assert.equal(cuentasPermitidas("OVERCLOCK", 3), true);
    assert.equal(cuentasPermitidas("OVERCLOCK", 4), false);
    assert.equal(cuentasPermitidas("VANGUARDIA", 2), false);
    assert.equal(cuentasPermitidas("STRIKER", 0), false);
    assert.equal(cuentasPermitidas("OVERCLOCK", 1.5), false);
  });
});

describe("horasBucket (Paso 2)", () => {
  test("<50, 50–99, 100+", () => {
    assert.equal(horasBucket(0), "menos_50");
    assert.equal(horasBucket(49.9), "menos_50");
    assert.equal(horasBucket(50), "50_99");
    assert.equal(horasBucket(99.9), "50_99");
    assert.equal(horasBucket(100), "100_mas");
  });
  test("valores negativos o NaN se tratan como 0", () => {
    assert.equal(horasBucket(-5), "menos_50");
    assert.equal(horasBucket(Number.NaN), "menos_50");
  });
});

// ------------------------------------------------------------- VANGUARDIA (C1)
describe("VANGUARDIA · tarifa y pago", () => {
  test("$2.00/h el primer mes y $2.25/h desde el segundo", () => {
    assert.equal(vanguardiaTarifa(1), 2.0);
    assert.equal(vanguardiaTarifa(2), 2.25);
    assert.equal(vanguardiaTarifa(12), 2.25);
  });
  test("pago = horas aprobadas × tarifa del mes", () => {
    assert.equal(vanguardiaPago(40, 1), 80);
    assert.equal(vanguardiaPago(40, 2), 90); // 40 × 2.25
    assert.equal(vanguardiaPago(0, 2), 0);
    assert.equal(vanguardiaPago(-3, 2), 0);
  });
  test("adelanto 40% sobre horas aprobadas al día 15", () => {
    assert.equal(vanguardiaAdelanto(20, 1), 16); // 20 × 2.00 × 0.40
    assert.equal(vanguardiaAdelanto(20, 2), 18); // 20 × 2.25 × 0.40
  });
});

describe("VANGUARDIA · fecha de pago (quincena de desfase)", () => {
  test("1 al 15 → último día del mismo mes", () => {
    assert.equal(vanguardiaFechaPago("2026-12-01"), "2026-12-31");
    assert.equal(vanguardiaFechaPago("2026-12-15"), "2026-12-31");
    assert.equal(vanguardiaFechaPago("2027-01-10"), "2027-01-31");
    assert.equal(vanguardiaFechaPago("2027-04-03"), "2027-04-30"); // abril tiene 30
  });
  test("febrero: 28 o 29 según el año", () => {
    assert.equal(vanguardiaFechaPago("2027-02-02"), "2027-02-28");
    assert.equal(vanguardiaFechaPago("2028-02-02"), "2028-02-29");
  });
  test("16 al fin de mes → día 15 del mes siguiente", () => {
    assert.equal(vanguardiaFechaPago("2026-12-16"), "2027-01-15");
    assert.equal(vanguardiaFechaPago("2026-12-31"), "2027-01-15");
    assert.equal(vanguardiaFechaPago("2027-01-16"), "2027-02-15");
    assert.equal(vanguardiaFechaPago("2027-06-30"), "2027-07-15");
  });
  test("rechaza fechas inexistentes o mal formadas", () => {
    assert.throws(() => vanguardiaFechaPago("2027-02-30"), RangeError);
    assert.throws(() => vanguardiaFechaPago("2027-13-01"), RangeError);
    assert.throws(() => vanguardiaFechaPago("31/12/2026"), RangeError);
  });
});

// --------------------------------------------------------------- OVERCLOCK (C2)
describe("OVERCLOCK · Mes 1 (salto a 101 h)", () => {
  test("1–100 h a $2.00/h en todas", () => {
    assert.equal(overclockPagoMes1(1), 2);
    assert.equal(overclockPagoMes1(50), 100);
    assert.equal(overclockPagoMes1(99), 198);
    assert.equal(overclockPagoMes1(100), 200);
  });
  test("101 h: primeras 100 h a $2.50 ($250) + 1 h a $3.33", () => {
    assert.equal(overclockPagoMes1(101), 253.33);
  });
  test("salto de 100 h → 101 h (marginal $3.33)", () => {
    assert.equal(Math.round((overclockPagoMes1(101) - overclockPagoMes1(100)) * 100) / 100, 53.33);
  });
  test("más de 101 h: $3.33 por cada hora adicional desde la 101", () => {
    assert.equal(overclockPagoMes1(120), 316.6); // 250 + 20 × 3.33
  });
  test("cero horas y negativos no pagan", () => {
    assert.equal(overclockPagoMes1(0), 0);
    assert.equal(overclockPagoMes1(-10), 0);
  });
});

describe("OVERCLOCK · Nivel 2 (tramos que aplican a todas las horas)", () => {
  test("límites de cada tramo: 1–50 $2.00 · 51–100 $2.40 · 101+ $2.90", () => {
    assert.equal(overclockTarifaNivel2(1), 2.0);
    assert.equal(overclockTarifaNivel2(50), 2.0);
    assert.equal(overclockTarifaNivel2(51), 2.4);
    assert.equal(overclockTarifaNivel2(100), 2.4);
    assert.equal(overclockTarifaNivel2(101), 2.9);
  });
  test("el tramo aplica a todas las horas, no es escalonado", () => {
    assert.equal(overclockPagoNivel2(120), 348); // 120 × 2.90
    assert.equal(overclockPagoNivel2(60), 144); // 60 × 2.40
  });
});

describe("OVERCLOCK · evaluación mensual de nivel", () => {
  test("mes anterior ≥101 h → Nivel 2", () => {
    assert.equal(overclockNivel(101), 2);
    assert.equal(overclockNivel(250), 2);
  });
  test("mes anterior <101 h (incluido 100) → vuelve a Nivel 1", () => {
    assert.equal(overclockNivel(100), 1);
    assert.equal(overclockNivel(0), 1);
  });
  test("overclockPago usa el nivel del mes anterior", () => {
    assert.equal(overclockPago(120, 100), overclockPagoMes1(120)); // baja a Nivel 1
    assert.equal(overclockPago(120, 101), overclockPagoNivel2(120)); // se mantiene en Nivel 2
  });
});

describe("OVERCLOCK · fecha de pago", () => {
  test("día 10 del mes siguiente al trabajado", () => {
    assert.equal(overclockFechaPago("2026-12"), "2027-01-10");
    assert.equal(overclockFechaPago("2027-01"), "2027-02-10");
    assert.equal(OVERCLOCK.diaPago, 10);
  });
  test("rechaza meses inválidos", () => {
    assert.throws(() => overclockFechaPago("2026-13"), RangeError);
    assert.throws(() => overclockFechaPago("2026/12"), RangeError);
  });
});

// ----------------------------------------------------------------- STRIKER (C3)
describe("STRIKER · tramos por volumen mensual aprobado", () => {
  test("límites 20 / 21 / 50 / 51 (3 tramos, sin tramo 81+)", () => {
    assert.equal(strikerTramo(20).normal, 2.0);
    assert.equal(strikerTramo(21).normal, 2.2);
    assert.equal(strikerTramo(50).normal, 2.2);
    assert.equal(strikerTramo(51).normal, 2.4);
    assert.equal(strikerTramo(81).normal, 2.4);
    assert.equal(STRIKER_TRAMOS.length, 3);
  });
  test("tarifas bonus por tramo: 2.75 / 3.25 / 3.75", () => {
    assert.deepEqual(
      STRIKER_TRAMOS.map((t) => t.bonus),
      [2.75, 3.25, 3.75],
    );
  });
});

describe("STRIKER · pago mensual", () => {
  test("normal y bonus se pagan con el tramo del total de horas", () => {
    const r = strikerPago({
      horasNormalesAprobadas: 15,
      horasBonusAprobadas: 10,
      retirosDelMes: [],
    });
    assert.equal(r.horasTotales, 25);
    assert.equal(r.tramo.hastaHoras, 50);
    assert.equal(r.pagoNormal, 33); // 15 × 2.20
    assert.equal(r.pagoBonus, 32.5); // 10 × 3.25
    assert.equal(r.total, 65.5);
    assert.equal(r.bovedaAplicada, false);
  });
  test("Bóveda: +5% solo sobre ganancias BONUS (no sobre horas normales)", () => {
    const r = strikerPago({
      horasNormalesAprobadas: 60,
      horasBonusAprobadas: 40,
      retirosDelMes: [150],
    });
    assert.equal(r.tramo.hastaHoras, Number.POSITIVE_INFINITY); // 100 h → tramo 51+
    assert.equal(r.pagoNormal, 144); // 60 × 2.40
    assert.equal(r.pagoBonus, 150); // 40 × 3.75
    assert.equal(r.subtotal, 294);
    assert.equal(r.bonoBoveda, 7.5); // 5% de 150, no de 294
    assert.equal(r.bovedaAplicada, true);
    assert.equal(r.total, 301.5);
  });
  test("Bóveda sin horas bonus no suma nada", () => {
    const r = strikerPago({
      horasNormalesAprobadas: 100,
      horasBonusAprobadas: 0,
      retirosDelMes: [150],
    });
    assert.equal(r.bovedaAplicada, true);
    assert.equal(r.bonoBoveda, 0);
    assert.equal(r.total, 240); // 100 × 2.40
  });
  test("Bóveda no aplica con dos retiros aunque sumen ≥ $100", () => {
    assert.equal(strikerBovedaAplica([60, 60]), false);
  });
  test("Bóveda no aplica con un retiro menor de $100", () => {
    assert.equal(strikerBovedaAplica([99.99]), false);
  });
  test("Bóveda no aplica sin retiros", () => {
    assert.equal(strikerBovedaAplica([]), false);
  });
});

describe("STRIKER · saldo dual (solo se retira lo aprobado)", () => {
  test("EN VALIDACIÓN y DISPONIBLE se separan", () => {
    const s = strikerSaldo([
      { monto: 40, estado: "validando" },
      { monto: 25.5, estado: "aprobado" },
      { monto: 100, estado: "retirado" },
      { monto: 10, estado: "validando" },
    ]);
    assert.deepEqual(s, { enValidacion: 50, disponible: 25.5 });
  });
  test("un movimiento retirado ya no cuenta como disponible", () => {
    assert.deepEqual(strikerSaldo([{ monto: 30, estado: "retirado" }]), {
      enValidacion: 0,
      disponible: 0,
    });
  });
});

describe("STRIKER · corte del jueves 11:59 p.m. y pago el viernes (hora de Venezuela)", () => {
  // Venezuela = UTC-4. Miércoles 30-dic-2026 10:00 (VET) = 14:00 UTC.
  test("miércoles → corte jueves 31-dic, pago viernes 01-ene", () => {
    const t = new Date("2026-12-30T14:00:00Z");
    assert.equal(strikerFechaCorte(t), "2026-12-31");
    assert.equal(strikerFechaPago(t), "2027-01-01");
  });
  test("jueves 11:59 p.m. (aún dentro del corte) → mismo jueves", () => {
    const t = new Date("2027-01-01T03:59:00Z"); // jue 31-dic 23:59 VET
    assert.equal(strikerFechaCorte(t), "2026-12-31");
    assert.equal(strikerFechaPago(t), "2027-01-01");
  });
  test("viernes → corte del jueves siguiente y pago el viernes siguiente", () => {
    const t = new Date("2027-01-01T13:00:00Z"); // vie 01-ene 09:00 VET
    assert.equal(strikerFechaCorte(t), "2027-01-07");
    assert.equal(strikerFechaPago(t), "2027-01-08");
  });
  test("sábado y domingo → corte del jueves siguiente", () => {
    assert.equal(strikerFechaCorte(new Date("2027-01-02T15:00:00Z")), "2027-01-07");
    assert.equal(strikerFechaCorte(new Date("2027-01-03T15:00:00Z")), "2027-01-07");
  });
});

// ------------------------------------------------------------------ bonus list
describe("lista blanca bonus (no usa el flag isBonusRate del catálogo)", () => {
  test("son exactamente 10 tareas, sin duplicados", () => {
    assert.equal(BONUS_TASKS.length, 10);
    assert.equal(new Set(BONUS_TASKS).size, 10);
  });
  test("las tareas listadas son bonus (sin distinguir mayúsculas ni espacios)", () => {
    assert.equal(esTareaBonus("Pump Gas"), true);
    assert.equal(esTareaBonus("  pump   gas "), true);
    assert.equal(esTareaBonus("Receive a Delivery at the Door"), true);
    assert.equal(esTareaBonus("Pack a Cooler"), true);
  });
  test("las tareas de 2+ personas NO son bonus por defecto", () => {
    assert.equal(
      esTareaBonus("Teach me first, then repeat: Bedroom Clean & Tidy (2+ people required)"),
      false,
    );
    assert.equal(esTareaBonus("Shopping"), false);
  });
});

// ----------------------------------------------------------------- textos
describe("textos compartidos", () => {
  test("cada camino tiene ciclo de pago definido", () => {
    for (const c of CAMINOS) assert.ok(CICLO_PAGO[c].length > 0);
  });
});
