import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  ACTIVIDADES_COTIDIANAS,
  CIUDADES_VENEZUELA,
  derivarCocinar,
  derivarCuentas,
  derivarFibra,
  derivarResidencia,
  enfoqueDeActividad,
  esActividadComercial,
  estimarHorasMes,
  OPCION_FUERA,
  OPCIONES_HOGAR,
  OPCIONES_INTERNET,
  rangoDesdeHoras,
  rangoDesdeRutina,
  SEMANAS_POR_MES,
} from "./survey-questions.ts";

describe("Ritmo real → rango oficial de horas (sin solapes)", () => {
  test("rutina diaria y días por semana producen horas mensuales", () => {
    assert.equal(estimarHorasMes("h1", "d23"), 11);
    assert.equal(rangoDesdeRutina("h1", "d23"), "le50");
    assert.equal(estimarHorasMes("h2", "d45"), 39);
    assert.equal(rangoDesdeRutina("h2", "d45"), "le50");
    assert.equal(estimarHorasMes("h3", "d45"), 58);
    assert.equal(rangoDesdeRutina("h3", "d45"), "51a100");
    assert.equal(rangoDesdeRutina("h4", "d67"), "101mas");
    assert.equal(rangoDesdeRutina(null, "d45"), null);
    assert.equal(estimarHorasMes(null, null), 0);
    assert.equal(SEMANAS_POR_MES, 4.33);
  });

  test("rangoDesdeHoras respeta los cortes exactos ≤50 · 51–100 · 101+", () => {
    assert.equal(rangoDesdeHoras(0), "le50");
    assert.equal(rangoDesdeHoras(50), "le50");
    assert.equal(rangoDesdeHoras(51), "51a100");
    assert.equal(rangoDesdeHoras(100), "51a100");
    assert.equal(rangoDesdeHoras(101), "101mas");
  });
});

describe("Residencia por ciudad → requisito viveVenezuela", () => {
  test("ciudad venezolana aprueba y precarga la ciudad del contacto", () => {
    assert.equal(CIUDADES_VENEZUELA.includes("Maracay"), true);
    const maracay = derivarResidencia("Maracay");
    assert.equal(maracay.viveVenezuela, true);
    assert.equal(maracay.ciudad, "Maracay");
    const otra = derivarResidencia("Otra ciudad de Venezuela");
    assert.equal(otra.viveVenezuela, true);
    assert.equal(otra.ciudad, "");
  });

  test("vivir fuera no aprueba y no inventa ciudad", () => {
    const fuera = derivarResidencia(OPCION_FUERA);
    assert.equal(fuera.viveVenezuela, false);
    assert.equal(fuera.ciudad, "");
    assert.deepEqual(derivarResidencia(null), { viveVenezuela: null, ciudad: "" });
  });
});

describe("Conexión del hogar → requisito fibraOptica", () => {
  test("solo las dos variantes de fibra aprueban", () => {
    assert.equal(derivarFibra("fibra_casa"), true);
    assert.equal(derivarFibra("fibra_edificio"), true);
    assert.equal(derivarFibra("cable_satelital"), false);
    assert.equal(derivarFibra("datos_moviles"), false);
    assert.equal(derivarFibra("compartida"), false);
    assert.equal(derivarFibra(null), null);
    assert.equal(OPCIONES_INTERNET.length, 5);
  });
});

describe("Ayuda familiar → cuentas 1 o 2-3", () => {
  test("mapeo exacto al modelo canónico", () => {
    assert.equal(derivarCuentas("solo_yo"), 1);
    assert.equal(derivarCuentas("con_ayuda"), "2-3");
    assert.equal(derivarCuentas(null), null);
    assert.equal(OPCIONES_HOGAR.length, 2);
  });
});

describe("Actividad principal · selección única", () => {
  test("hay exactamente cuatro actividades y solo oficios es comercial", () => {
    assert.equal(ACTIVIDADES_COTIDIANAS.length, 4);
    assert.equal(ACTIVIDADES_COTIDIANAS.filter((a) => a.comercial).length, 1);
    assert.equal(esActividadComercial("oficios"), true);
    assert.equal(esActividadComercial("hogar"), false);
    assert.equal(esActividadComercial(null), false);
  });

  test("cada actividad no comercial prioriza su camino", () => {
    assert.equal(enfoqueDeActividad("diligencias"), "STRIKER");
    assert.equal(enfoqueDeActividad("hogar"), "VANGUARDIA");
    assert.equal(enfoqueDeActividad("mantenimiento"), "OVERCLOCK");
    assert.equal(enfoqueDeActividad("oficios"), null);
    assert.equal(enfoqueDeActividad(null), null);
  });

  test("solo la categoría Hogar, cocina y organización marca cocinar", () => {
    assert.equal(derivarCocinar(null), null);
    assert.equal(derivarCocinar("hogar"), true);
    assert.equal(derivarCocinar("diligencias"), false);
    assert.equal(derivarCocinar("mantenimiento"), false);
    assert.equal(derivarCocinar("oficios"), false);
  });
});
