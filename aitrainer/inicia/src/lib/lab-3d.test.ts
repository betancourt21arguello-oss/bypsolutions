import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { clasificarEquipo, verificarSeleccion, type DeviceDetection } from "./device-check.ts";
import { fullNameFromCedulaVE, type CedulaVEData } from "./cedula-ve.ts";
import { duplicateFieldsFromError } from "./lead-errors.ts";
import { necesitaPrioridad, ruteoPostConversion, veredictoGate } from "./lab-3d-flow.ts";
import { misionesAgrupadas } from "./rpg-logic.ts";
import { contratoConDatos, hashContratoFirmado, validarTrazosFirma } from "./firma-contrato.ts";

describe("Gate de 4 requisitos en secuencia", () => {
  const aprobado = {
    equipo: "iphone" as const,
    verificacionEquipo: {
      veredicto: "ok" as const,
      verificacion: "no_verificable" as const,
      detectadoMarca: "iphone" as const,
      detalle: "iPhone",
    },
    mayor18: true,
    viveVenezuela: true,
    fibraOptica: true,
  };

  test("abre el portal solo cuando pasan los 4 y enciende 4 anillos", () => {
    const v = veredictoGate(aprobado);
    assert.equal(v.estado, "ok");
    assert.equal(v.anillos, 4);
  });

  test("cada requisito fallido bloquea o queda incompleto con el motivo exacto", () => {
    const sinEquipo = veredictoGate({ ...aprobado, equipo: null, verificacionEquipo: null });
    assert.equal(sinEquipo.estado, "incompleto");
    assert.equal(sinEquipo.anillos, 0);

    const sinVerificar = veredictoGate({ ...aprobado, verificacionEquipo: null });
    assert.equal(sinVerificar.estado, "incompleto");
    assert.equal(sinVerificar.anillos, 0);

    const menor = veredictoGate({ ...aprobado, mayor18: false });
    assert.equal(menor.estado, "bloqueado");
    assert.equal(menor.anillos, 0);
    assert.match(menor.motivo, /18 años/);

    const exterior = veredictoGate({ ...aprobado, viveVenezuela: false });
    assert.equal(exterior.estado, "bloqueado");
    assert.equal(exterior.anillos, 0);
    assert.match(exterior.motivo, /Venezuela/);

    const sinFibra = veredictoGate({ ...aprobado, fibraOptica: false });
    assert.equal(sinFibra.estado, "bloqueado");
    assert.equal(sinFibra.anillos, 0);
    assert.match(sinFibra.motivo, /fibra óptica/);

    const parcial = veredictoGate({ ...aprobado, fibraOptica: null });
    assert.equal(parcial.estado, "incompleto");
    assert.equal(parcial.anillos, 3);
  });
});

describe("Verificación real del equipo", () => {
  test("clasifica Pixel 6 como compatible y Pixel 5 como incompatible", () => {
    assert.equal(clasificarEquipo("Pixel 6", false).clase, "ok");
    assert.equal(clasificarEquipo("Pixel 5", false).clase, "incompatible");
  });

  test("clasifica la familia Samsung S21+ y rechaza S20", () => {
    assert.equal(clasificarEquipo("SM-G991B", false).clase, "ok");
    assert.equal(clasificarEquipo("SM-G981B", false).clase, "incompatible");
  });

  test("cualquier iPhone pasa como plataforma iPhone", () => {
    const det: DeviceDetection = { plataforma: "iphone", modelo: "", fuente: "navegador", modeloOculto: true };
    const res = verificarSeleccion("iphone", det);
    assert.equal(res.veredicto, "ok");
  });

  test("computador bloquea y contradicción de plataforma bloquea", () => {
    const pc: DeviceDetection = { plataforma: "otro", modelo: "", fuente: "navegador", modeloOculto: true };
    assert.equal(verificarSeleccion("iphone", pc).veredicto, "bloqueo");
    assert.equal(verificarSeleccion("iphone", pc).motivo, "computador");
    const androidPixel5: DeviceDetection = {
      plataforma: "android",
      modelo: "Pixel 5",
      fuente: "navegador",
      modeloOculto: false,
    };
    assert.equal(verificarSeleccion("pixel", androidPixel5).veredicto, "bloqueo");
    assert.equal(verificarSeleccion("pixel", androidPixel5).motivo, "incompatible");
  });
});

describe("Identidad validada por el CNE", () => {
  test("compone el nombre completo a partir de los cuatro campos del padrón", () => {
    const data: CedulaVEData = {
      nacionalidad: "V",
      cedula: "12345678",
      rif: "",
      primer_nombre: "María",
      segundo_nombre: "Alejandra",
      primer_apellido: "González",
      segundo_apellido: "Pérez",
      cne: { estado: "", municipio: "", parroquia: "", centro_electoral: "" },
      request_date: "",
    };
    assert.equal(fullNameFromCedulaVE(data), "María Alejandra González Pérez");
  });
});

describe("Prioridad condicional", () => {
  test("solo aparece con propio, 1 cuenta, 51–100 h y sin cocinar", () => {
    const base = { headmount: "propio" as const, horas: 75, cuentas: 1 as const, cocinar: false };
    assert.equal(necesitaPrioridad(base), true);
    assert.equal(necesitaPrioridad({ ...base, horas: 50 }), false);
    assert.equal(necesitaPrioridad({ ...base, horas: 101 }), false);
    assert.equal(necesitaPrioridad({ ...base, cuentas: "2-3" }), false);
    assert.equal(necesitaPrioridad({ ...base, cocinar: true }), false);
    assert.equal(necesitaPrioridad({ ...base, headmount: "compra" }), false);
  });
});

describe("Duplicados reales", () => {
  test("reconoce errores 23505 de producción para mensajes por campo", () => {
    assert.deepEqual(
      duplicateFieldsFromError('duplicate key value violates unique constraint "formulario_aitrainer_email"'),
      ["email"],
    );
  });
});

describe("Contrato de comodato con firma", () => {
  test("valida trazos suficientes y genera una huella SHA-256 estable", async () => {
    assert.equal(validarTrazosFirma([[[1, 1]]]), false);
    const trazo = Array.from({ length: 35 }, (_, i) => [i, i] as const);
    assert.equal(validarTrazosFirma([trazo]), true);

    const { comodatario, resumen } = contratoConDatos({
      nombre: "María González",
      nacionalidad: "V",
      numeroCedula: "12345678",
      ciudad: "Maracay",
    });
    assert.match(resumen, /María González/);
    assert.equal(comodatario.cedula, "V-12345678");
    const fecha = new Date("2026-12-31T12:00:00.000Z");
    const a = await hashContratoFirmado({ comodatario, firmaDataUrl: "data:image/png;base64,AAA", fecha });
    const b = await hashContratoFirmado({ comodatario, firmaDataUrl: "data:image/png;base64,AAA", fecha });
    assert.match(a.hash, /^[0-9a-f]{64}$/);
    assert.equal(a.hash, b.hash);
    assert.equal(a.firmadoAt, "2026-12-31T12:00:00.000Z");
  });
});

describe("Ruteo final y misiones", () => {
  test("propio y compra con código → zero-touch; comodato y compra sin código → pool", () => {
    assert.equal(ruteoPostConversion({ headmount: "propio", codigoValidado: false }).destino, "zero-touch");
    assert.equal(ruteoPostConversion({ headmount: "compra", codigoValidado: true }).destino, "zero-touch");
    assert.equal(ruteoPostConversion({ headmount: "compra", codigoValidado: false }).destino, "pool");
    assert.equal(ruteoPostConversion({ headmount: "comodato", codigoValidado: false }).destino, "pool");
  });

  test("misionesAgrupadas agrupa 10 misiones en español", () => {
    const grupos = misionesAgrupadas();
    assert.equal(grupos.reduce((acc, g) => acc + g.misiones.length, 0), 10);
    assert.ok(grupos.some((g) => g.categoria === "Vehículo" && g.misiones.some((m) => m.titulo === "Cargar gasolina")));
  });
});
