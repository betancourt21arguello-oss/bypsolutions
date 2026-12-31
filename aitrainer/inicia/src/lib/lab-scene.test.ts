import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  CHIP_MARCAS,
  conexionSuficiente,
  NIVEL_CONEXION,
  nivelConexion,
  tipoEscena,
} from "./lab-scene.ts";
import { OPCIONES_INTERNET } from "./survey-questions.ts";

describe("Escenas integradas por paso", () => {
  test("cada requisito del portal tiene su propia escena", () => {
    assert.equal(tipoEscena({ paso: "gate", gatePaso: "equipo" }), "chip");
    assert.equal(tipoEscena({ paso: "gate", gatePaso: "edad" }), "terminos");
    assert.equal(tipoEscena({ paso: "gate", gatePaso: "residencia" }), "mapa");
    assert.equal(tipoEscena({ paso: "gate", gatePaso: "fibra" }), "medidor");
  });

  test("portal abierto, bloqueado y resto del flujo usan el avatar", () => {
    assert.equal(tipoEscena({ paso: "gate", gatePaso: "abierto" }), "robot");
    assert.equal(tipoEscena({ paso: "gate", gatePaso: "bloqueado" }), "robot");
    assert.equal(tipoEscena({ paso: "calibracion" }), "robot");
    assert.equal(tipoEscena({ paso: "encrucijada" }), "robot");
    assert.equal(tipoEscena({ paso: "compra" }), "robot");
    assert.equal(tipoEscena({ paso: "identidad" }), "robot");
    assert.equal(tipoEscena({ paso: "resultado" }), "robot");
    assert.equal(tipoEscena({ paso: "hero" }), "robot");
  });
});

describe("Medidor de conexión", () => {
  test("fibra por encima del mínimo y el resto por debajo", () => {
    assert.ok(nivelConexion("fibra_casa") >= 0.8);
    assert.ok(nivelConexion("fibra_edificio") >= 0.8);
    assert.equal(conexionSuficiente("fibra_casa"), true);
    assert.equal(conexionSuficiente("fibra_edificio"), true);
    assert.equal(conexionSuficiente("cable_satelital"), false);
    assert.equal(conexionSuficiente("datos_moviles"), false);
    assert.equal(conexionSuficiente("compartida"), false);
    assert.equal(conexionSuficiente(null), false);
    assert.equal(nivelConexion(null), 0);
  });

  test("todos los niveles son crecientes y están acotados a 0–1", () => {
    for (const opcion of OPCIONES_INTERNET) {
      const nivel = NIVEL_CONEXION[opcion.id];
      assert.ok(nivel > 0 && nivel <= 1, `nivel fuera de rango para ${opcion.id}`);
      assert.equal(opcion.fibra, conexionSuficiente(opcion.id));
    }
    assert.ok(NIVEL_CONEXION.fibra_casa > NIVEL_CONEXION.cable_satelital);
    assert.ok(NIVEL_CONEXION.cable_satelital > NIVEL_CONEXION.datos_moviles);
    assert.ok(NIVEL_CONEXION.datos_moviles > NIVEL_CONEXION.compartida);
  });
});

describe("Chips de terminal", () => {
  test("cada marca tiene etiqueta y color propio", () => {
    const colores = new Set<string>();
    for (const marca of ["iphone", "samsung", "pixel"] as const) {
      const chip = CHIP_MARCAS[marca];
      assert.ok(chip.etiqueta.length > 0);
      assert.match(chip.color, /^#[0-9A-Fa-f]{6}$/);
      colores.add(chip.color.toUpperCase());
    }
    assert.equal(colores.size, 3, "los tres chips deben distinguirse por color");
  });
});
