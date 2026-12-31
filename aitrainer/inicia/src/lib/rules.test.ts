import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  assignPath,
  bonoLegendarioElegible,
  caminoRecomendado,
  codigoHeadmountValido,
  COMODATO_MIN_HORAS,
  HEADMOUNT_LEGENDARIO,
  normalizarCodigoHeadmount,
  overclockFechaPago,
  OVERCLOCK,
  strikerFechaCorte,
  strikerFechaPago,
  strikerPago as strikerPagoDirecto,
  STRIKER_BOVEDA,
  STRIKER_RETIRO_MINIMO_USD,
  strikerTarifasEfectivas,
  STRIKER_EXPERIENCIA_FACTOR,
  STRIKER_TRAMOS,
  TEXTO_PAGO,
  CICLO_PAGO,
  vanguardiaFechaPago,
} from "./rules.ts";
import { tarifasVisibles } from "./rpg-logic.ts";

describe("assignPath · precedencia estricta 1 → 7", () => {
  test("Regla 1 · comodato desde 51 h es OVERCLOCK; < 51 h bloquea con null", () => {
    assert.equal(assignPath({ headmount: "comodato", horas: 51, cocinar: false, cuentas: 1 }), "OVERCLOCK");
    assert.equal(assignPath({ headmount: "comodato", horas: 75, cocinar: true, cuentas: 1, experienciaPrevia: true }), "OVERCLOCK");
    assert.equal(assignPath({ headmount: "comodato", horas: 101, cocinar: true, cuentas: "2-3", experienciaPrevia: true }), "OVERCLOCK");
    assert.equal(assignPath({ headmount: "comodato", horas: 50, cocinar: false, cuentas: 1 }), null);
    assert.equal(assignPath({ headmount: "comodato", horas: 49.9, cocinar: true, cuentas: 1 }), null);
    assert.equal(COMODATO_MIN_HORAS, 51);
  });

  test("Regla 2 · 2–3 cuentas gana sobre experiencia, 101 h, cocina, compra y propio ≤50", () => {
    assert.equal(assignPath({ headmount: "propio", horas: 40, cocinar: false, cuentas: "2-3", experienciaPrevia: true }), "OVERCLOCK");
    assert.equal(assignPath({ headmount: "compra", horas: 75, cocinar: true, cuentas: "2-3", experienciaPrevia: true }), "OVERCLOCK");
    assert.equal(assignPath({ headmount: "propio", horas: 75, cocinar: false, cuentas: "2-3" }), "OVERCLOCK");
    assert.equal(assignPath({ headmount: "compra", horas: 120, cocinar: false, cuentas: "2-3" }), "OVERCLOCK");
  });

  test("Regla 3 · experiencia previa + 1 cuenta → STRIKER antes de 101 h y cocinar", () => {
    assert.equal(assignPath({ headmount: "propio", horas: 50, cocinar: false, cuentas: 1, experienciaPrevia: true }), "STRIKER");
    assert.equal(assignPath({ headmount: "propio", horas: 75, cocinar: false, cuentas: 1, experienciaPrevia: true }), "STRIKER");
    assert.equal(assignPath({ headmount: "propio", horas: 120, cocinar: true, cuentas: 1, experienciaPrevia: true }), "STRIKER");
    assert.equal(assignPath({ headmount: "compra", horas: 100, cocinar: true, cuentas: 1, experienciaPrevia: true }), "STRIKER");
    // Sin cuentas=1 explícito no dispara la regla 3.
    assert.equal(assignPath({ headmount: "propio", horas: 120, cocinar: true, experienciaPrevia: true }), "OVERCLOCK");
  });

  test("Regla 4 · horas ≥101 → OVERCLOCK si no aplicó experiencia", () => {
    assert.equal(assignPath({ headmount: "propio", horas: 101, cocinar: true, cuentas: 1 }), "OVERCLOCK");
    assert.equal(assignPath({ headmount: "compra", horas: 120, cocinar: true, cuentas: 1 }), "OVERCLOCK");
    assert.equal(assignPath({ headmount: "compra", horas: 101, cocinar: false, cuentas: 1 }), "OVERCLOCK");
  });

  test("Regla 5 · cocinar y <101 h → VANGUARDIA, incluso si compró", () => {
    assert.equal(assignPath({ headmount: "compra", horas: 40, cocinar: true, cuentas: 1 }), "VANGUARDIA");
    assert.equal(assignPath({ headmount: "compra", horas: 100, cocinar: true, cuentas: 1 }), "VANGUARDIA");
    assert.equal(assignPath({ headmount: "propio", horas: 75, cocinar: true, cuentas: 1 }), "VANGUARDIA");
  });

  test("Regla 6 · compra ≤100 h sin cocinar → STRIKER", () => {
    assert.equal(assignPath({ headmount: "compra", horas: 40, cocinar: false, cuentas: 1 }), "STRIKER");
    assert.equal(assignPath({ headmount: "compra", horas: 100, cocinar: false, cuentas: 1 }), "STRIKER");
  });

  test("Regla 7 · propio: ≤50 h VANGUARDIA; 51–100 h requiere prioridad", () => {
    assert.equal(assignPath({ headmount: "propio", horas: 50, cocinar: false, cuentas: 1 }), "VANGUARDIA");
    assert.equal(assignPath({ headmount: "propio", horas: 75, cocinar: false, cuentas: 1 }), null);
    assert.equal(assignPath({ headmount: "propio", horas: 75, cocinar: false, cuentas: 1, prioridad: "bonus" }), "STRIKER");
    assert.equal(assignPath({ headmount: "propio", horas: 75, cocinar: false, cuentas: 1, prioridad: "seguro" }), "VANGUARDIA");
  });

  test("caminoRecomendado conserva su comportamiento de respaldo", () => {
    assert.equal(caminoRecomendado("seguro", 1), "VANGUARDIA");
    assert.equal(caminoRecomendado("volumen", 1), "OVERCLOCK");
    assert.equal(caminoRecomendado("bonus", 1), "STRIKER");
    assert.equal(caminoRecomendado("seguro", 3), "OVERCLOCK");
  });
});

describe("STRIKER · factor +10% por experiencia previa", () => {
  test("constante y tarifas efectivas en los tres tramos", () => {
    assert.equal(STRIKER_EXPERIENCIA_FACTOR, 1.1);
    const [base1, base2, base3] = STRIKER_TRAMOS;
    const [exp1, exp2, exp3] = strikerTarifasEfectivas(true);
    assert.equal(exp1.normal, 2.2);
    assert.equal(exp1.bonus, 3.025);
    assert.equal(exp2.normal, 2.42);
    assert.equal(exp2.bonus, 3.575);
    assert.equal(exp3.normal, 2.64);
    assert.equal(exp3.bonus, 4.125);
    assert.ok(exp1.normal > base1.normal && exp1.bonus > base1.bonus);
    assert.ok(exp2.normal > base2.normal && exp2.bonus > base2.bonus);
    assert.ok(exp3.normal > base3.normal && exp3.bonus > base3.bonus);
    assert.match(tarifasVisibles("STRIKER", true).join(" "), /experiencia previa/);
    assert.doesNotMatch(tarifasVisibles("STRIKER", true).join(" "), /10%/);
  });

  test("aplica +10% a horas normales y bonus en 1–20, 21–50 y 51+", () => {
    const cases = [
      { horas: 20, normal: 10, bonus: 10, expectedNormal: 22, expectedBonus: 30.25 },
      { horas: 50, normal: 25, bonus: 25, expectedNormal: 60.5, expectedBonus: 89.38 },
      { horas: 100, normal: 40, bonus: 60, expectedNormal: 105.6, expectedBonus: 247.5 },
    ];
    for (const c of cases) {
      const resultado = strikerPagoDirecto({
        horasNormalesAprobadas: c.normal,
        horasBonusAprobadas: c.bonus,
        retirosDelMes: [],
        experienciaPrevia: true,
      });
      assert.equal(resultado.horasTotales, c.horas);
      assert.equal(resultado.pagoNormal, c.expectedNormal);
      assert.equal(resultado.pagoBonus, c.expectedBonus);
      assert.equal(resultado.subtotal, Math.round((c.expectedNormal + c.expectedBonus) * 100) / 100);
      assert.deepEqual(resultado, strikerPagoDirecto({
        horasNormalesAprobadas: c.normal,
        horasBonusAprobadas: c.bonus,
        retirosDelMes: [],
        experienciaPrevia: true,
      }));
    }
  });

  test("Bóveda +15% se calcula solo sobre la ganancia bonus ya ajustada (+10%)", () => {
    assert.equal(STRIKER_BOVEDA.porcentaje, 0.15);
    const sinExp = strikerPagoDirecto({ horasNormalesAprobadas: 0, horasBonusAprobadas: 40, retirosDelMes: [100] });
    const conExp = strikerPagoDirecto({ horasNormalesAprobadas: 0, horasBonusAprobadas: 40, retirosDelMes: [100], experienciaPrevia: true });
    assert.equal(sinExp.pagoBonus, 130);
    assert.equal(sinExp.bonoBoveda, 19.5);
    assert.equal(conExp.pagoBonus, 143);
    assert.equal(conExp.bonoBoveda, 21.45);
    assert.equal(conExp.bovedaAplicada, true);
    const sinRetiro = strikerPagoDirecto({ horasNormalesAprobadas: 0, horasBonusAprobadas: 40, retirosDelMes: [99.99] });
    assert.equal(sinRetiro.bonoBoveda, 0);
  });
});

describe("Equipamiento Legendario · bono único desde 51 h en el mismo mes", () => {
  test("constantes de precio, reembolso y umbral", () => {
    assert.equal(HEADMOUNT_LEGENDARIO.precioEtiqueta, "$20 BCV");
    assert.equal(HEADMOUNT_LEGENDARIO.reembolsoEtiqueta, "$20 USDT");
    assert.equal(HEADMOUNT_LEGENDARIO.horasMinimasMes, 51);
    assert.equal(HEADMOUNT_LEGENDARIO.bonoUsd, 20);
    assert.match(HEADMOUNT_LEGENDARIO.enlaceMercadoLibre, /^https:\/\/articulo\.mercadolibre\.com\.ve\//);
  });

  test("49.9 h y 50 h NO califican; 51 h sí califica una sola vez", () => {
    const base = { esLegendario: true, yaCobrado: false };
    assert.deepEqual(bonoLegendarioElegible({ ...base, horasAprobadasPorMes: { "2026-03": 49.9 } }), { monto: 0, mes: null });
    assert.deepEqual(bonoLegendarioElegible({ ...base, horasAprobadasPorMes: { "2026-03": 50 } }), { monto: 0, mes: null });
    assert.deepEqual(bonoLegendarioElegible({ ...base, horasAprobadasPorMes: { "2026-03": 51 } }), { monto: 20, mes: "2026-03" });
    assert.deepEqual(bonoLegendarioElegible({ ...base, yaCobrado: true, horasAprobadasPorMes: { "2026-03": 120 } }), { monto: 0, mes: null });
    assert.deepEqual(bonoLegendarioElegible({ ...base, esLegendario: false, horasAprobadasPorMes: { "2026-03": 90 } }), { monto: 0, mes: null });
  });

  test("no suma horas de meses calendarios distintos", () => {
    assert.deepEqual(
      bonoLegendarioElegible({
        esLegendario: true,
        yaCobrado: false,
        horasAprobadasPorMes: { "2026-03": 30, "2026-04": 21 },
      }),
      { monto: 0, mes: null },
    );
  });
});

describe("Código de Equipamiento Legendario", () => {
  test("normaliza a mayúsculas y valida ^[0-9A-F]{4}-[0-9A-F]{4}$", () => {
    assert.equal(normalizarCodigoHeadmount("a1b2c3d4"), "A1B2-C3D4");
    assert.equal(normalizarCodigoHeadmount(" a1b2- c3d4 "), "A1B2-C3D4");
    assert.equal(codigoHeadmountValido("a1b2-C3d4"), true);
    assert.equal(codigoHeadmountValido("A1B2-C3D4"), true);
    assert.equal(codigoHeadmountValido("A1B2-C3G4"), false);
    assert.equal(codigoHeadmountValido("A1B2C3D4"), false);
    assert.equal(codigoHeadmountValido("A1B2-C3D45"), false);
    assert.equal(codigoHeadmountValido(""), false);
  });
});

describe("Calendario de pagos actualizado (VANGUARDIA, OVERCLOCK, STRIKER)", () => {
  test("OVERCLOCK · corte del 1 al último día del mes, pago día 12 del mes siguiente", () => {
    assert.equal(OVERCLOCK.diaPago, 12);
    assert.equal(overclockFechaPago("2026-03"), "2026-04-12");
    assert.equal(overclockFechaPago("2026-12"), "2027-01-12");
    assert.match(CICLO_PAGO.OVERCLOCK, /12/);
    assert.match(TEXTO_PAGO.OVERCLOCK, /12/);
  });

  test("VANGUARDIA · aprobado 20–4 se paga el 15; aprobado 5–19 se paga el 30 (último día en febrero)", () => {
    assert.equal(vanguardiaFechaPago("2026-03-04"), "2026-03-15");
    assert.equal(vanguardiaFechaPago("2026-02-20"), "2026-03-15");
    assert.equal(vanguardiaFechaPago("2026-12-25"), "2027-01-15");
    assert.equal(vanguardiaFechaPago("2026-03-05"), "2026-03-30");
    assert.equal(vanguardiaFechaPago("2026-03-19"), "2026-03-30");
    assert.equal(vanguardiaFechaPago("2026-02-10"), "2026-02-28");
    assert.equal(vanguardiaFechaPago("2024-02-19"), "2024-02-29");
    assert.match(CICLO_PAGO.VANGUARDIA, /15.*30/);
  });

  test("STRIKER · mínimo $10 USDT, corte jueves a medianoche (antes del viernes), pago miércoles siguiente", () => {
    assert.equal(STRIKER_RETIRO_MINIMO_USD, 10);
    // Jueves 2026-04-02 23:30 VET (2026-04-03T03:30:00Z) entra al corte del 2026-04-02 y cobra el miércoles 2026-04-08
    const juevesNoche = new Date("2026-04-03T03:30:00Z");
    assert.equal(strikerFechaCorte(juevesNoche), "2026-04-02");
    assert.equal(strikerFechaPago(juevesNoche), "2026-04-08");
    assert.equal(new Date(`${strikerFechaPago(juevesNoche)}T12:00:00Z`).getUTCDay(), 3);

    // Viernes 2026-04-03 00:05 VET (2026-04-03T04:05:00Z) pasa al corte siguiente y cobra el miércoles 2026-04-15
    const viernesMadrugada = new Date("2026-04-03T04:05:00Z");
    assert.equal(strikerFechaCorte(viernesMadrugada), "2026-04-09");
    assert.equal(strikerFechaPago(viernesMadrugada), "2026-04-15");
    assert.equal(new Date(`${strikerFechaPago(viernesMadrugada)}T12:00:00Z`).getUTCDay(), 3);

    assert.match(CICLO_PAGO.STRIKER, /miércoles/i);
    assert.match(TEXTO_PAGO.STRIKER, /\$10 USDT/);
    assert.match(TEXTO_PAGO.STRIKER, /Binance Pay/i);
  });
});
