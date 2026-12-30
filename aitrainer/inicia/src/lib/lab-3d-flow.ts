/**
 * Lógica pura del laboratorio /lab-3d (sin React, sin Three.js).
 * Usa rules.ts como única fuente de tarifas y de la ruta del robot.
 */
import type { HeadmountLab } from "./rules.ts";

export type RangoHoras = "le50" | "51a100" | "101mas";

/** Horas representativas de cada rango elegido en la calibración. */
export const HORAS_DEL_RANGO: Record<RangoHoras, number> = {
  le50: 40,
  "51a100": 75,
  "101mas": 120,
};

export type DestinoRuteo = "zero-touch" | "pool";

/**
 * Ruteo post-conversión (vista previa, espejo de onboarding-submit v9):
 *  - propio                      → zero-touch
 *  - compra con código validado  → zero-touch
 *  - compra sin código           → pool
 *  - comodato                    → pool (se envía como head-mount en comodato)
 */
export function ruteoPostConversion(input: {
  headmount: HeadmountLab;
  codigoValidado: boolean;
}): { destino: DestinoRuteo; motivo: string } {
  if (input.headmount === "propio") {
    return { destino: "zero-touch", motivo: "Equipo propio: cierra zero-touch." };
  }
  if (input.headmount === "compra") {
    return input.codigoValidado
      ? { destino: "zero-touch", motivo: "Compra con código validado: zero-touch." }
      : { destino: "pool", motivo: "Compra sin código: va al pool." };
  }
  return { destino: "pool", motivo: "Comodato: va al pool como head-mount en comodato." };
}

export type EquipoLab = "iphone" | "samsung" | "pixel" | "ninguno";

/**
 * Veredicto del gate del paso 1 (simulado en el lab: el equipo se declara,
 * no se detecta). "incompleto" hasta tener las tres respuestas.
 */
export function veredictoGate(input: {
  equipo: EquipoLab | null;
  mayor18: boolean | null;
  camara: "0.5x" | "0.6x" | null;
}): { estado: "ok" | "no" | "incompleto"; motivo: string } {
  if (input.equipo === null || input.mayor18 === null || input.camara === null) {
    return { estado: "incompleto", motivo: "Completa las tres respuestas para verificar el acceso." };
  }
  if (input.equipo === "ninguno") {
    return { estado: "no", motivo: "Sin equipo compatible no podemos continuar por ahora." };
  }
  if (!input.mayor18) {
    return { estado: "no", motivo: "Necesitas tener 18 años o más para continuar." };
  }
  return { estado: "ok", motivo: "Acceso concedido. El núcleo de visión se enciende." };
}
