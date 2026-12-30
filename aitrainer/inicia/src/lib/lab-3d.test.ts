/**
 * Pruebas del laboratorio /lab-3d: assignPath (precedencia 1→5),
 * bono único Equipamiento Legendario y ruteo post-conversión.
 * Ejecutar: npm test
 */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { assignPath, bonoLegendarioElegible, HEADMOUNT_LEGENDARIO } from "./rules.ts";
import { HORAS_DEL_RANGO, ruteoPostConversion, veredictoGate } from "./lab-3d-flow.ts";

describe("assignPath · precedencia 1→5", () => {
  test("1 · comodato es OVERCLOCK exclusivo, aunque cocine o tenga pocas horas", () => {
    assert.equal(assignPath({ headmount: "comodato", horas: 40, cocinar: false }), "OVERCLOCK");
    assert.equal(assignPath({ headmount: "comodato", horas: 40, cocinar: true }), "OVERCLOCK");
    assert.equal(assignPath({ headmount: "comodato", horas: 75, cocinar: false }), "OVERCLOCK");
  });

  test("2 · 101 h o más es OVERCLOCK, incluso si cocina o compró", () => {
    assert.equal(assignPath({ headmount: "compra", horas: 101, cocinar: false }), "OVERCLOCK");
    assert.equal(assignPath({ headmount: "propio", horas: 120, cocinar: true }), "OVERCLOCK");
    assert.equal(assignPath({ headmount: "compra", horas: 120, cocinar: true }), "OVERCLOCK");
  });

  test("3 · cocinar (y < 101 h) es VANGUARDIA, aunque haya compra", () => {
    assert.equal(assignPath({ headmount: "compra", horas: 75, cocinar: true }), "VANGUARDIA");
    assert.equal(assignPath({ headmount: "propio", horas: 40, cocinar: true }), "VANGUARDIA");
    assert.equal(assignPath({ headmount: "compra", horas: 100, cocinar: true }), "VANGUARDIA");
  });

  test("4 · compra (≤ 100 h, sin cocinar) es STRIKER", () => {
    assert.equal(assignPath({ headmount: "compra", horas: 40, cocinar: false }), "STRIKER");
    assert.equal(assignPath({ headmount: "compra", horas: 100, cocinar: false }), "STRIKER");
  });

  test("5 · propio ≤ 50 h es VANGUARDIA, sin necesitar prioridad", () => {
    assert.equal(assignPath({ headmount: "propio", horas: 40, cocinar: false }), "VANGUARDIA");
    assert.equal(assignPath({ headmount: "propio", horas: 50, cocinar: false }), "VANGUARDIA");
  });

  test("5 · propio 51–100 h depende de la prioridad", () => {
    assert.equal(assignPath({ headmount: "propio", horas: 75, cocinar: false }), null);
    assert.equal(
      assignPath({ headmount: "propio", horas: 75, cocinar: false, prioridad: "bonus" }),
      "STRIKER",
    );
    assert.equal(
      assignPath({ headmount: "propio", horas: 75, cocinar: false, prioridad: "seguro" }),
      "VANGUARDIA",
    );
  });

  test("la precedencia gana: comodato > 101 h > cocinar > compra", () => {
    assert.equal(assignPath({ headmount: "comodato", horas: 120, cocinar: true }), "OVERCLOCK");
    assert.equal(assignPath({ headmount: "compra", horas: 101, cocinar: true }), "OVERCLOCK");
  });

  test("rangos representativos caen en la regla esperada", () => {
    assert.equal(
      assignPath({ headmount: "propio", horas: HORAS_DEL_RANGO.le50, cocinar: false }),
      "VANGUARDIA",
    );
    assert.equal(
      assignPath({ headmount: "propio", horas: HORAS_DEL_RANGO["101mas"], cocinar: false }),
      "OVERCLOCK",
    );
  });
});

describe("Equipamiento Legendario · bono único +$20", () => {
  test("el monto es 20 USD con 50 h mínimas", () => {
    assert.equal(HEADMOUNT_LEGENDARIO.bonoUsd, 20);
    assert.equal(HEADMOUNT_LEGENDARIO.horasMinimasMes, 50);
  });

  test("sin código legendario no hay bono", () => {
    const r = bonoLegendarioElegible({
      esLegendario: false,
      yaCobrado: false,
      horasAprobadasPorMes: { "2026-03": 90 },
    });
    assert.deepEqual(r, { monto: 0, mes: null });
  });

  test("si ya se cobró (una sola vez por código) no paga de nuevo", () => {
    const r = bonoLegendarioElegible({
      esLegendario: true,
      yaCobrado: true,
      horasAprobadasPorMes: { "2026-03": 90, "2026-04": 120 },
    });
    assert.deepEqual(r, { monto: 0, mes: null });
  });

  test("49.9 h no alcanzan; 50 h sí", () => {
    assert.equal(
      bonoLegendarioElegible({ esLegendario: true, yaCobrado: false, horasAprobadasPorMes: { "2026-05": 49.9 } }).monto,
      0,
    );
    assert.deepEqual(
      bonoLegendarioElegible({ esLegendario: true, yaCobrado: false, horasAprobadasPorMes: { "2026-05": 50 } }),
      { monto: 20, mes: "2026-05" },
    );
  });

  test("usa el primer mes calendario que llega a 50 h, sin importar el orden de las claves", () => {
    const r = bonoLegendarioElegible({
      esLegendario: true,
      yaCobrado: false,
      horasAprobadasPorMes: { "2026-07": 60, "2026-04": 52, "2026-03": 30 },
    });
    assert.deepEqual(r, { monto: 20, mes: "2026-04" });
  });
});

describe("ruteo post-conversión (vista previa del lab)", () => {
  test("propio → zero-touch", () => {
    assert.equal(ruteoPostConversion({ headmount: "propio", codigoValidado: false }).destino, "zero-touch");
  });

  test("compra con código validado → zero-touch; sin código → pool", () => {
    assert.equal(ruteoPostConversion({ headmount: "compra", codigoValidado: true }).destino, "zero-touch");
    assert.equal(ruteoPostConversion({ headmount: "compra", codigoValidado: false }).destino, "pool");
  });

  test("comodato → pool como head-mount en comodato", () => {
    assert.equal(ruteoPostConversion({ headmount: "comodato", codigoValidado: false }).destino, "pool");
  });
});

describe("gate del paso 1 (simulado)", () => {
  test("sin las tres respuestas está incompleto", () => {
    assert.equal(veredictoGate({ equipo: null, mayor18: true, camara: "0.5x" }).estado, "incompleto");
    assert.equal(veredictoGate({ equipo: "iphone", mayor18: null, camara: "0.5x" }).estado, "incompleto");
    assert.equal(veredictoGate({ equipo: "iphone", mayor18: true, camara: null }).estado, "incompleto");
  });

  test("sin equipo compatible sale con 'no'", () => {
    assert.equal(veredictoGate({ equipo: "ninguno", mayor18: true, camara: "0.6x" }).estado, "no");
  });

  test("menor de 18 sale con 'no'", () => {
    assert.equal(veredictoGate({ equipo: "pixel", mayor18: false, camara: "0.5x" }).estado, "no");
  });

  test("equipo compatible, 18+ y cámara elegida dan 'ok'", () => {
    for (const equipo of ["iphone", "samsung", "pixel"] as const) {
      assert.equal(veredictoGate({ equipo, mayor18: true, camara: "0.5x" }).estado, "ok");
    }
  });
});
