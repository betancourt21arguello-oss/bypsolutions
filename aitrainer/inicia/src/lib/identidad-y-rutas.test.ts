import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { assignPath, reglaCamino, type HeadmountLab } from "./rules.ts";
import { necesitaPrioridad, RANGOS_HORAS } from "./lab-3d-flow.ts";
import { caminoIdentidad, destinoReanudacion, type EstadoCedula } from "./identidad-flow.ts";
import { choiceDetectado, fraseChoice, pistaEquipo, type DeviceDetection } from "./device-check.ts";

describe("Modelo de los 3 caminos · consistencia completa", () => {
  test("reglaCamino y assignPath siempre coinciden y explican la ruta", () => {
    const entradas = [
      { headmount: "comodato" as const, horas: 40, cocinar: false, cuentas: 1 as const },
      { headmount: "comodato" as const, horas: 51, cocinar: true, cuentas: "2-3" as const },
      { headmount: "propio" as const, horas: 75, cocinar: false, cuentas: 1 as const },
      { headmount: "propio" as const, horas: 75, cocinar: false, cuentas: 1 as const, prioridad: "bonus" as const },
      { headmount: "propio" as const, horas: 75, cocinar: false, cuentas: 1 as const, prioridad: "seguro" as const },
      { headmount: "propio" as const, horas: 75, cocinar: false, cuentas: 1 as const, experienciaPrevia: true },
      { headmount: "compra" as const, horas: 120, cocinar: false, cuentas: 1 as const },
      { headmount: "compra" as const, horas: 40, cocinar: false, cuentas: 1 as const, enfoque: "STRIKER" as const },
    ];
    for (const entrada of entradas) {
      const res = reglaCamino(entrada);
      assert.equal(res.camino, assignPath(entrada));
      assert.ok(res.motivo.length > 10);
    }
  });

  test("los 108 escenarios reales del perfil nunca dejan una ruta sin definir ni contradictoria", () => {
    const actividades = [
      { enfoque: "STRIKER" as const, cocinar: false },
      { enfoque: "VANGUARDIA" as const, cocinar: true },
      { enfoque: "OVERCLOCK" as const, cocinar: false },
    ];
    const vistos = new Set<string>();
    let casos = 0;

    for (const headmount of ["propio", "compra", "comodato"] as HeadmountLab[]) {
      for (const rango of RANGOS_HORAS) {
        const horas = rango.horas;
        for (const cuentas of [1, "2-3"] as const) {
          for (const experienciaPrevia of [false, true]) {
            for (const { enfoque, cocinar } of actividades) {
              const base = { headmount, horas, cuentas, experienciaPrevia, enfoque, cocinar };
              const pidePrioridad = necesitaPrioridad(base);
              const sinPrioridad = assignPath(base);
              const bonus = assignPath({ ...base, prioridad: "bonus" });
              const seguro = assignPath({ ...base, prioridad: "seguro" });

              // Pedir prioridad debe ser exactamente la condición que resuelve un null
              // mediante las dos opciones de prioridad.
              assert.equal(pidePrioridad, sinPrioridad === null && bonus !== seguro);
              // Con prioridad respondida (si aplica), siempre hay un camino;
              // el único bloqueo legítimo es comodato por debajo de 51 h.
              const comodatoBloqueado = headmount === "comodato" && horas < 51;
              if (comodatoBloqueado) assert.equal(bonus, null);
              else assert.ok(bonus && seguro);
              if (bonus) vistos.add(bonus);
              casos++;
            }
          }
        }
      }
    }
    assert.equal(casos, 108);
    assert.deepEqual([...vistos].sort(), ["OVERCLOCK", "STRIKER", "VANGUARDIA"]);
  });

  test("cada respuesta del perfil incide en algún resultado (ningún step es peso muerto)", () => {
    const base = { headmount: "propio" as const, horas: 75, cocinar: false, cuentas: 1 as const };
    // horasDia + dias (rango)
    assert.notEqual(assignPath({ ...base, horas: 40 }), assignPath({ ...base, horas: 120 }));
    // ayudaFamiliar (cuentas)
    assert.notEqual(assignPath({ ...base, horas: 40, cuentas: 1 }), assignPath({ ...base, horas: 40, cuentas: "2-3" }));
    // headmount
    assert.notEqual(assignPath({ ...base, horas: 40, headmount: "propio" }), assignPath({ ...base, horas: 40, headmount: "compra" }));
    assert.notEqual(assignPath({ ...base, horas: 75, headmount: "comodato" }), assignPath(base));
    // actividad (enfoque / cocinar)
    assert.notEqual(assignPath({ ...base, horas: 40, enfoque: "STRIKER" }), assignPath({ ...base, horas: 40 }));
    assert.notEqual(assignPath({ ...base, horas: 75, cocinar: true }), assignPath({ ...base, horas: 75 }));
    // experiencia previa
    assert.notEqual(assignPath({ ...base, experienciaPrevia: true, enfoque: "VANGUARDIA" }), assignPath({ ...base, enfoque: "VANGUARDIA" }));
    // prioridad condicional
    assert.notEqual(assignPath({ ...base, prioridad: "bonus" }), assignPath({ ...base, prioridad: "seguro" }));
  });
});

describe("Identidad y reanudación", () => {
  test("la cédula decide entre registro nuevo, reanudación y solicitud finalizada", () => {
    const estados: [EstadoCedula, string][] = [
      [null, "nuevo"],
      ["en_progreso", "reanudar"],
      ["finalizado", "finalizado"],
    ];
    for (const [estado, esperado] of estados) assert.equal(caminoIdentidad(estado), esperado);
  });

  test("retoma el primer paso que falta según lo guardado", () => {
    const r1 = destinoReanudacion({ headmountChoice: null, equipo: null, equipoVerificado: false, mayor18: false });
    assert.equal(r1.paso, "gate");
    assert.equal(r1.gatePaso, "equipo");
    const r2 = destinoReanudacion({ headmountChoice: null, equipo: "iphone", equipoVerificado: true, mayor18: false });
    assert.ok(r2.paso === "gate" && r2.gatePaso === "edad");
    const r3 = destinoReanudacion({ headmountChoice: null, equipo: "iphone", equipoVerificado: true, mayor18: true });
    assert.ok(r3.paso === "gate" && r3.gatePaso === "residencia");
    assert.equal(
      destinoReanudacion({ headmountChoice: "propio", equipo: "iphone", equipoVerificado: true, mayor18: true }).paso,
      "identidad",
    );
  });
});

describe("Pista y sub-step de error del celular", () => {
  const iphone: DeviceDetection = { plataforma: "iphone", modelo: "iPhone16,2", fuente: "navegador", modeloOculto: false };
  const pc: DeviceDetection = { plataforma: "otro", modelo: "", fuente: "", modeloOculto: false };
  const pixel: DeviceDetection = { plataforma: "android", modelo: "Pixel 8", fuente: "navegador", modeloOculto: false };

  test("fraseChoice y choiceDetectado solo ofrecen confirmar un celular compatible", () => {
    assert.equal(fraseChoice("iphone"), "un iPhone");
    assert.equal(fraseChoice("samsung"), "un Samsung Galaxy");
    assert.equal(fraseChoice("pixel"), "un Google Pixel");
    assert.equal(choiceDetectado(iphone), "iphone");
    assert.equal(choiceDetectado(pixel), "pixel");
    assert.equal(choiceDetectado(pc), null);
  });

  test("la pista aparece antes del error cuando el dispositivo es compatible", () => {
    assert.match(pistaEquipo(iphone) ?? "", /Parece que estás en un iPhone/);
    assert.equal(pistaEquipo(pc), null);
  });
});
