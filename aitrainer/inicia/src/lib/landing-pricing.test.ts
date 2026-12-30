/**
 * Pruebas de src/lib/landing-pricing.ts (datos de la landing de tarifas).
 * Ejecutar: npm test
 */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  calcularEstimado,
  ejemplosLanding,
  filasTarifas,
  fichasCamino,
  horasMesDesdeSemana,
  usd,
} from "./landing-pricing.ts";

describe("calculadora de la landing", () => {
  test("horas por semana → horas por mes con 4.33", () => {
    assert.equal(horasMesDesdeSemana(20), 87);
    assert.equal(horasMesDesdeSemana(-3), 0);
  });

  test("VANGUARDIA mes 1: 87 h × $2.00", () => {
    assert.equal(calcularEstimado({ camino: "VANGUARDIA", horasSemana: 20 }).principal, 174);
  });

  test("OVERCLOCK nivel 1 y nivel 2 usan reglas distintas", () => {
    // 87 h en nivel 1 → 87 × $2.00 = $174
    assert.equal(calcularEstimado({ camino: "OVERCLOCK", horasSemana: 20 }).principal, 174);
    // 87 h en nivel 2 (51–100) → 87 × $2.40 = $208.80
    assert.equal(calcularEstimado({ camino: "OVERCLOCK", horasSemana: 20, nivel2: true }).principal, 208.8);
  });

  test("STRIKER da rango normal → bonus (87 h: 2.40 vs 3.75)", () => {
    const e = calcularEstimado({ camino: "STRIKER", horasSemana: 20 });
    assert.equal(e.principal, 208.8);
    assert.equal(e.max, 326.25);
  });
});

describe("tabla de tarifas (filas desde rules.ts)", () => {
  const filas = filasTarifas();
  const texto = JSON.stringify(filas);

  test("usa las tarifas aprobadas", () => {
    for (const v of ["$2.00", "$2.25", "$2.50 / $3.33", "$2.40", "$2.90", "$2.20", "$2.75", "$3.25", "$3.75"]) {
      assert.ok(texto.includes(v), `falta ${v}`);
    }
  });

  test("no quedan tarifas viejas", () => {
    for (const v of ["$4.00", "$3.50", "$3.00", "$2.50\"", "Operador", "Tier", "Academia"]) {
      assert.ok(!texto.includes(v), `sobra ${v}`);
    }
  });
});

describe("ejemplos y fichas", () => {
  test("VANGUARDIA 100 h mes 1 = $200.00; OVERCLOCK 120 h nivel 1 = $316.60", () => {
    const ej = ejemplosLanding();
    assert.equal(ej[0].total, 200);
    assert.equal(ej[1].total, 316.6);
    assert.equal(ej[2].total, 288);
  });

  test("STRIKER tiene 1 cuenta; OVERCLOCK hasta 3", () => {
    const f = fichasCamino();
    assert.match(f.find((x) => x.camino === "STRIKER")!.cuentas, /^1 cuenta/);
    assert.match(f.find((x) => x.camino === "OVERCLOCK")!.cuentas, /^Hasta 3/);
  });

  test("usd formatea con dos decimales", () => {
    assert.equal(usd(316.6), "$316.60");
  });
});
