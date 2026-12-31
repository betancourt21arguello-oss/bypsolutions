/**
 * Lógica pura del flujo Inicia. Sin React, sin Three.js, sin red ni escrituras.
 * Las tarifas y el motor de ruta viven en rules.ts; el detector en device-check.ts.
 */
import type { EquipoVeredicto, PhoneChoice } from "./device-check.ts";
import { COMODATO_MIN_HORAS, type Camino, type HeadmountLab } from "./rules.ts";

export type RangoHoras = "le50" | "51a100" | "101mas";

export const RANGOS_HORAS: readonly {
  id: RangoHoras;
  etiqueta: string;
  detalle: string;
  horas: number;
}[] = [
  { id: "le50", etiqueta: "50 horas o menos al mes", detalle: "Hasta 50 h aprobadas · ritmo modular", horas: 40 },
  {
    id: "51a100",
    etiqueta: "Entre 51 y 100 horas al mes",
    detalle: "51–100 h aprobadas · despliegue extendido",
    horas: 75,
  },
  { id: "101mas", etiqueta: "101 horas o más al mes", detalle: "101+ h aprobadas · operación élite", horas: 120 },
];

export function horasDeRango(rango: RangoHoras): number {
  return RANGOS_HORAS.find((r) => r.id === rango)?.horas ?? 0;
}

export type GateInput = {
  equipo: PhoneChoice | null;
  verificacionEquipo: EquipoVeredicto | null;
  mayor18: boolean | null;
  viveVenezuela: boolean | null;
  fibraOptica: boolean | null;
};

export type GateVeredicto = {
  estado: "incompleto" | "bloqueado" | "ok";
  anillos: number;
  motivo: string;
};

/** Veredicto secuencial de los 4 requisitos del portal. */
export function veredictoGate(input: GateInput): GateVeredicto {
  if (input.equipo === null || input.verificacionEquipo?.veredicto !== "ok") {
    return {
      estado: "incompleto",
      anillos: 0,
      motivo: "Selecciona tu equipo y verifica que sea compatible desde este dispositivo.",
    };
  }
  let anillos = 1;
  if (input.mayor18 === null) {
    return { estado: "incompleto", anillos, motivo: "Confirma que tienes 18 años o más." };
  }
  if (!input.mayor18) {
    return { estado: "bloqueado", anillos: 0, motivo: "Acceso restringido: debes tener 18 años o más." };
  }
  anillos = 2;
  if (input.viveVenezuela === null) {
    return { estado: "incompleto", anillos, motivo: "Confirma si actualmente vives en Venezuela." };
  }
  if (!input.viveVenezuela) {
    return {
      estado: "bloqueado",
      anillos: 0,
      motivo: "Este programa está disponible para residentes actuales en Venezuela.",
    };
  }
  anillos = 3;
  if (input.fibraOptica === null) {
    return { estado: "incompleto", anillos, motivo: "Indica si cuentas con internet de fibra óptica." };
  }
  if (!input.fibraOptica) {
    return {
      estado: "bloqueado",
      anillos: 0,
      motivo: "Se requiere conexión de fibra óptica para la transferencia de video.",
    };
  }
  return { estado: "ok", anillos: 4, motivo: "Los 4 requisitos están verificados." };
}

export type PrioridadRuta = "seguro" | "bonus";

/** Prioridad condicional estricta: propio, 1 cuenta, 51–100 h y sin cocinar. */
export function necesitaPrioridad(input: {
  headmount: HeadmountLab | null;
  horas: number;
  cuentas: 1 | "2-3" | null;
  cocinar: boolean | null;
  experienciaPrevia?: boolean | null;
  enfoque?: Camino | null;
}): boolean {
  if (input.enfoque) return false;
  return (
    input.headmount === "propio" &&
    input.cuentas === 1 &&
    input.horas >= 51 &&
    input.horas <= 100 &&
    input.cocinar === false &&
    input.experienciaPrevia !== true
  );
}

export function comodatoDisponible(rango: RangoHoras | null): boolean {
  return rango !== null && horasDeRango(rango) >= COMODATO_MIN_HORAS;
}

export type DestinoRuteo = "zero-touch" | "pool";

/** Ruteo real: propio o compra con código validado → zero-touch; comodato o compra sin código → pool. */
export function ruteoPostConversion(input: {
  headmount: HeadmountLab;
  codigoValidado: boolean;
}): { destino: DestinoRuteo; motivo: string } {
  if (input.headmount === "propio") {
    return { destino: "zero-touch", motivo: "Traes tu propio headmount: activación directa." };
  }
  if (input.headmount === "compra") {
    return input.codigoValidado
      ? { destino: "zero-touch", motivo: "Compra con código validado: activación directa." }
      : { destino: "pool", motivo: "Compra sin código validado: revisión de equipo." };
  }
  return { destino: "pool", motivo: "Comodato: coordinación de entrega y contrato." };
}
