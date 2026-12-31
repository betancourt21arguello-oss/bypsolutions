import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { assignPath, STRIKER_BOVEDA, strikerPago } from "./rules.ts";
import { necesitaPrioridad } from "./lab-3d-flow.ts";
import { enfoqueDeActividad } from "./survey-questions.ts";

describe("Enfoque de actividad · prioriza el camino sin romper reglas 1–4", () => {
  test("diligencias prioriza STRIKER, incluso en propio ≤50 h y en 51–100 h sin pedir prioridad", () => {
    assert.equal(assignPath({ headmount: "propio", horas: 40, cocinar: false, cuentas: 1, enfoque: "STRIKER" }), "STRIKER");
    assert.equal(assignPath({ headmount: "propio", horas: 75, cocinar: false, cuentas: 1, enfoque: "STRIKER" }), "STRIKER");
  });

  test("hogar prioriza VANGUARDIA, también con propio 51–100 h sin prioridad", () => {
    assert.equal(assignPath({ headmount: "compra", horas: 40, cocinar: true, cuentas: 1, enfoque: "VANGUARDIA" }), "VANGUARDIA");
    assert.equal(assignPath({ headmount: "propio", horas: 75, cocinar: true, cuentas: 1, enfoque: "VANGUARDIA" }), "VANGUARDIA");
  });

  test("mantenimiento prioriza OVERCLOCK", () => {
    assert.equal(assignPath({ headmount: "compra", horas: 40, cocinar: false, cuentas: 1, enfoque: "OVERCLOCK" }), "OVERCLOCK");
    assert.equal(assignPath({ headmount: "propio", horas: 30, cocinar: false, cuentas: 1, enfoque: "OVERCLOCK" }), "OVERCLOCK");
  });

  test("el enfoque no salta comodato, 2–3 cuentas, experiencia con 1 cuenta ni volumen ≥101 h", () => {
    assert.equal(assignPath({ headmount: "comodato", horas: 40, cocinar: false, cuentas: 1, enfoque: "STRIKER" }), null);
    assert.equal(assignPath({ headmount: "propio", horas: 40, cocinar: false, cuentas: "2-3", enfoque: "STRIKER" }), "OVERCLOCK");
    assert.equal(assignPath({ headmount: "propio", horas: 40, cocinar: true, cuentas: 1, experienciaPrevia: true, enfoque: "VANGUARDIA" }), "STRIKER");
    assert.equal(assignPath({ headmount: "propio", horas: 120, cocinar: false, cuentas: 1, enfoque: "STRIKER" }), "OVERCLOCK");
  });

  test("sin enfoque, la regla de cocina sigue igual", () => {
    assert.equal(assignPath({ headmount: "compra", horas: 75, cocinar: true, cuentas: 1 }), "VANGUARDIA");
    assert.equal(assignPath({ headmount: "propio", horas: 75, cocinar: false, cuentas: 1 }), null);
  });

  test("con enfoque no se pregunta prioridad", () => {
    const base = { headmount: "propio" as const, horas: 75, cuentas: 1 as const, cocinar: false };
    assert.equal(necesitaPrioridad(base), true);
    assert.equal(necesitaPrioridad({ ...base, enfoque: "STRIKER" }), false);
  });

  test("cada actividad mapea al camino de su categoría", () => {
    assert.equal(enfoqueDeActividad("diligencias"), "STRIKER");
    assert.equal(enfoqueDeActividad("hogar"), "VANGUARDIA");
    assert.equal(enfoqueDeActividad("mantenimiento"), "OVERCLOCK");
  });
});

describe("Bóveda · +15% y umbral de retiro", () => {
  test("el porcentaje canónico es 15% y el retiro mínimo es $100", () => {
    assert.equal(STRIKER_BOVEDA.porcentaje, 0.15);
    assert.equal(STRIKER_BOVEDA.retiroMinimo, 100);
  });

  test("un solo retiro de $100 o más activa el bono; dos retiros no", () => {
    const uno = strikerPago({ horasNormalesAprobadas: 0, horasBonusAprobadas: 40, retirosDelMes: [100] });
    const dos = strikerPago({ horasNormalesAprobadas: 0, horasBonusAprobadas: 40, retirosDelMes: [100, 50] });
    assert.equal(uno.bovedaAplicada, true);
    assert.equal(dos.bovedaAplicada, false);
    assert.equal(dos.bonoBoveda, 0);
  });
});
