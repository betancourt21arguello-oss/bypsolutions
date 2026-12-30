/**
 * Pruebas del laboratorio /lab-3d: assignPath (precedencia y cuentas 2–3),
 * bloqueo de comodato bajo 50 h, bono único Equipamiento Legendario, gate y
 * ruteo post-conversión.
 * Ejecutar: npm test
 */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { assignPath, bonoLegendarioElegible, COMODATO_MIN_HORAS, HEADMOUNT_LEGENDARIO } from "./rules.ts";
import { HORAS_DEL_RANGO, ruteoPostConversion, veredictoGate } from "./lab-3d-flow.ts";

describe("assignPath · precedencia 1→6", () => {
  test("1 · comodato es OVERCLOCK exclusivo desde 51 h, aunque cocine", () => {
    assert.equal(assignPath({ headmount: "comodato", horas: 51, cocinar: false }), "OVERCLOCK");
    assert.equal(assignPath({ headmount: "comodato", horas: 75, cocinar: true }), "OVERCLOCK");
    assert.equal(assignPath({ headmount: "comodato", horas: 75, cocinar: false }), "OVERCLOCK");
  });

  test("3 · 101 h o más es OVERCLOCK, incluso si cocina o compró", () => {
    assert.equal(assignPath({ headmount: "compra", horas: 101, cocinar: false }), "OVERCLOCK");
    assert.equal(assignPath({ headmount: "propio", horas: 120, cocinar: true }), "OVERCLOCK");
    assert.equal(assignPath({ headmount: "compra", horas: 120, cocinar: true }), "OVERCLOCK");
  });

  test("4 · cocinar (y < 101 h) es VANGUARDIA, aunque haya compra", () => {
    assert.equal(assignPath({ headmount: "compra", horas: 75, cocinar: true }), "VANGUARDIA");
    assert.equal(assignPath({ headmount: "propio", horas: 40, cocinar: true }), "VANGUARDIA");
    assert.equal(assignPath({ headmount: "compra", horas: 100, cocinar: true }), "VANGUARDIA");
  });

  test("5 · compra (≤ 100 h, sin cocinar) es STRIKER", () => {
    assert.equal(assignPath({ headmount: "compra", horas: 40, cocinar: false }), "STRIKER");
    assert.equal(assignPath({ headmount: "compra", horas: 100, cocinar: false }), "STRIKER");
  });

  test("6 · propio ≤ 50 h es VANGUARDIA, sin necesitar prioridad", () => {
    assert.equal(assignPath({ headmount: "propio", horas: 40, cocinar: false }), "VANGUARDIA");
    assert.equal(assignPath({ headmount: "propio", horas: 50, cocinar: false }), "VANGUARDIA");
  });

  test("6 · propio 51–100 h depende de la prioridad", () => {
    assert.equal(assignPath({ headmount: "propio", horas: 75, cocinar: false }), null);
    assert.equal(assignPath({ headmount: "propio", horas: 75, cocinar: false, prioridad: "bonus" }), "STRIKER");
    assert.equal(assignPath({ headmount: "propio", horas: 75, cocinar: false, prioridad: "seguro" }), "VANGUARDIA");
  });

  test("la precedencia gana: comodato > 101 h > cocinar > compra", () => {
    assert.equal(assignPath({ headmount: "comodato", horas: 120, cocinar: true }), "OVERCLOCK");
    assert.equal(assignPath({ headmount: "compra", horas: 101, cocinar: true }), "OVERCLOCK");
  });

  test("rangos representativos caen en la regla esperada", () => {
    assert.equal(assignPath({ headmount: "propio", horas: HORAS_DEL_RANGO.le50, cocinar: false }), "VANGUARDIA");
    assert.equal(assignPath({ headmount: "propio", horas: HORAS_DEL_RANGO["101mas"], cocinar: false }), "OVERCLOCK");
  });
});

describe("cuentas: 2–3 fuerza OVERCLOCK (VANGUARDIA y STRIKER son de 1 cuenta)", () => {
  test("'2-3' gana sobre propio ≤ 50 h (que sería VANGUARDIA)", () => {
    assert.equal(assignPath({ headmount: "propio", horas: 40, cocinar: false, cuentas: "2-3" }), "OVERCLOCK");
  });

  test("'2-3' gana sobre cocinar (que sería VANGUARDIA)", () => {
    assert.equal(assignPath({ headmount: "compra", horas: 75, cocinar: true, cuentas: "2-3" }), "OVERCLOCK");
  });

  test("'2-3' gana sobre compra ≤ 100 h (que sería STRIKER)", () => {
    assert.equal(assignPath({ headmount: "compra", horas: 40, cocinar: false, cuentas: "2-3" }), "OVERCLOCK");
  });

  test("'2-3' no pide prioridad en propio 51–100 h: ya es OVERCLOCK", () => {
    assert.equal(assignPath({ headmount: "propio", horas: 75, cocinar: false, cuentas: "2-3" }), "OVERCLOCK");
  });

  test("'2-3' con comodato desde 50 h sigue siendo OVERCLOCK", () => {
    assert.equal(assignPath({ headmount: "comodato", horas: 75, cocinar: false, cuentas: "2-3" }), "OVERCLOCK");
  });

  test("cuentas 1 o sin dato no cambian la ruta de antes", () => {
    assert.equal(assignPath({ headmount: "propio", horas: 40, cocinar: false, cuentas: 1 }), "VANGUARDIA");
    assert.equal(assignPath({ headmount: "compra", horas: 40, cocinar: false, cuentas: 1 }), "STRIKER");
    assert.equal(assignPath({ headmount: "propio", horas: 40, cocinar: false }), "VANGUARDIA");
  });

  test("con 2–3 cuentas nunca sale VANGUARDIA ni STRIKER, en ninguna combinación", () => {
    for (const headmount of ["propio", "compra", "comodato"] as const) {
      for (const horas of [20, 40, 50, 75, 100, 120]) {
        for (const cocinar of [true, false]) {
          for (const prioridad of [undefined, "seguro", "bonus"] as const) {
            const r = assignPath({ headmount, horas, cocinar, cuentas: "2-3", prioridad });
            assert.ok(r === null || r === "OVERCLOCK", `${headmount} ${horas} ${cocinar} ${prioridad} -> ${r}`);
          }
        }
      }
    }
  });
});

describe("comodato bloqueado bajo 50 h/mes", () => {
  test("el umbral es 51 h", () => {
    assert.equal(COMODATO_MIN_HORAS, 51);
  });

  test("bajo 50 h no hay ruta de comodato (null)", () => {
    assert.equal(assignPath({ headmount: "comodato", horas: 40, cocinar: false }), null);
    assert.equal(assignPath({ headmount: "comodato", horas: 0, cocinar: true }), null);
    assert.equal(assignPath({ headmount: "comodato", horas: 49.9, cocinar: false, cuentas: 1 }), null);
    assert.equal(assignPath({ headmount: "comodato", horas: 50, cocinar: false }), null);
  });

  test("desde 51 h sí hay comodato (OVERCLOCK)", () => {
    assert.equal(assignPath({ headmount: "comodato", horas: 51, cocinar: false }), "OVERCLOCK");
  });

  test("el bloqueo aplica aunque haya 2–3 cuentas", () => {
    assert.equal(assignPath({ headmount: "comodato", horas: 40, cocinar: false, cuentas: "2-3" }), null);
  });

  test("bajo 50 h, propio y compra siguen funcionando normalmente", () => {
    assert.equal(assignPath({ headmount: "propio", horas: 40, cocinar: false }), "VANGUARDIA");
    assert.equal(assignPath({ headmount: "compra", horas: 40, cocinar: false }), "STRIKER");
  });
});

describe("Equipamiento Legendario · bono único +$20", () => {
  test("el monto es 20 USD con 50 h mínimas", () => {
    assert.equal(HEADMOUNT_LEGENDARIO.bonoUsd, 20);
    assert.equal(HEADMOUNT_LEGENDARIO.horasMinimasMes, 50);
  });

  test("sin código legendario no hay bono", () => {
    const r = bonoLegendarioElegible({ esLegendario: false, yaCobrado: false, horasAprobadasPorMes: { "2026-03": 90 } });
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
