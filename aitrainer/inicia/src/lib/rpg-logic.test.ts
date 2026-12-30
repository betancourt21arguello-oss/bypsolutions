import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { BONUS_TASKS } from "./rules.ts";
import {
  MISIONES,
  atributos,
  bovedaVista,
  misionesAgrupadas,
  simularGanancias,
  caminoDesdeRespuestas,
  tarifasVisibles,
} from "./rpg-logic.ts";

describe("simulador", () => {
  test("VANGUARDIA mes 1: 100 h × $2.00 = $200", () => {
    assert.equal(simularGanancias({ camino: "VANGUARDIA", horas: 100 }).total, 200);
  });

  test("OVERCLOCK mes 1 >100 h usa tarifa marginal de $3.33 (USD)", () => {
    // 100 h × $2.50 + 1 h × $3.33 = 253.33 (ver rules.test.ts)
    assert.equal(simularGanancias({ camino: "OVERCLOCK", horas: 101 }).total, 253.33);
  });

  test("OVERCLOCK con 101 h en el mes anterior pasa a Nivel 2", () => {
    const r = simularGanancias({ camino: "OVERCLOCK", horas: 60, horasMesAnterior: 101 });
    assert.equal(r.etiqueta, "Nivel 2");
    assert.equal(r.total, 144); // 60 × $2.40 (tramo 51–100)
  });

  test("STRIKER sin bonus: 10 h × $2.00 = $20", () => {
    assert.equal(simularGanancias({ camino: "STRIKER", horas: 10, horasBonus: 0 }).total, 20);
  });

  test("STRIKER: las horas bonus se pagan con tarifa de bonus del tramo", () => {
    // 10 h normales × 2.00 + 10 h bonus × 2.75 = 47.50 (total 20 h → tramo ≤20)
    assert.equal(simularGanancias({ camino: "STRIKER", horas: 20, horasBonus: 10 }).total, 47.5);
  });

  test("las horas se limitan a 0–200", () => {
    assert.equal(simularGanancias({ camino: "VANGUARDIA", horas: 999 }).horas, 200);
    assert.equal(simularGanancias({ camino: "VANGUARDIA", horas: -5 }).horas, 0);
  });
});

describe("bóveda", () => {
  test("el monto simulado queda EN VALIDACIÓN y DISPONIBLE es 0", () => {
    const v = bovedaVista(120);
    assert.equal(v.enValidacion, 120);
    assert.equal(v.disponible, 0);
    assert.equal(v.puedeExtraer, false);
  });
});

describe("atributos", () => {
  test("todas las barras quedan entre 0 y 100", () => {
    for (const c of ["VANGUARDIA", "OVERCLOCK", "STRIKER"] as const) {
      const a = atributos(c, 150, 30);
      for (const v of [a.estabilidad, a.potencial, a.liquidez]) {
        assert.ok(v >= 0 && v <= 100, `${c}: ${v}`);
      }
    }
  });
});

describe("misiones", () => {
  test("cada tarea de BONUS_TASKS tiene título en español y categoría", () => {
    for (const nombre of BONUS_TASKS) {
      assert.ok(MISIONES[nombre], `falta traducción para ${nombre}`);
    }
  });

  test("el agrupado incluye todas las misiones exactamente una vez", () => {
    const total = misionesAgrupadas().reduce((n, g) => n + g.misiones.length, 0);
    assert.equal(total, BONUS_TASKS.length);
  });
});

describe("tarifas visibles (desde rules.ts)", () => {
  test("VANGUARDIA muestra $2.00 y $2.25", () => {
    const t = tarifasVisibles("VANGUARDIA").join(" ");
    assert.ok(t.includes("$2.00/h"));
    assert.ok(t.includes("$2.25/h"));
    assert.ok(!t.includes("$2.50"));
  });
  test("OVERCLOCK muestra 101 h, $3.33 y Nivel 2 ($2.40 / $2.90)", () => {
    const t = tarifasVisibles("OVERCLOCK").join(" ");
    assert.ok(t.includes("101"));
    assert.ok(t.includes("$3.33/h"));
    assert.ok(t.includes("$2.40/h"));
    assert.ok(t.includes("$2.90/h"));
  });
  test("STRIKER muestra 3 tramos y la Bóveda sobre bonus", () => {
    const lineas = tarifasVisibles("STRIKER");
    assert.equal(lineas.filter((l) => /normal \/ .* bonus/.test(l)).length, 3);
    assert.ok(lineas.some((l) => l.includes("ganancias bonus")));
    assert.ok(!lineas.some((l) => l.includes("81")));
  });
});

describe("encrucijada", () => {
  test("seguro + 1 cuenta → VANGUARDIA; seguro + 2 cuentas → OVERCLOCK; bonus → STRIKER", () => {
    const base = { edad18: true, camara: "0.5x" as const, horas: "100_mas" as const };
    assert.equal(caminoDesdeRespuestas({ ...base, prioridad: "seguro", cuentas: 1 }), "VANGUARDIA");
    assert.equal(caminoDesdeRespuestas({ ...base, prioridad: "seguro", cuentas: 2 }), "OVERCLOCK");
    assert.equal(caminoDesdeRespuestas({ ...base, prioridad: "bonus", cuentas: 1 }), "STRIKER");
    // 2–3 cuentas nunca van a STRIKER (admite 1 cuenta): enruta a OVERCLOCK.
    assert.equal(caminoDesdeRespuestas({ ...base, prioridad: "bonus", cuentas: 2 }), "OVERCLOCK");
  });
});
