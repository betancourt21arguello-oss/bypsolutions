/**
 * Lógica pura de las escenas integradas del laboratorio.
 * Cada paso del portal tiene su propia escena 3D; aquí se decide cuál mostrar
 * y con qué intensidad, sin depender de Three.js ni de React.
 */
import type { PhoneChoice } from "./device-check.ts";
import type { InternetOpcion } from "./survey-questions.ts";

export type EscenaTipo = "chip" | "terminos" | "mapa" | "medidor" | "robot";

/** Chip que se inserta en el pecho del robot según la marca declarada. */
export const CHIP_MARCAS: Record<PhoneChoice, { etiqueta: string; color: string }> = {
  iphone: { etiqueta: "Chip iPhone", color: "#7FB0DC" },
  samsung: { etiqueta: "Chip Samsung", color: "#B6A8E8" },
  pixel: { etiqueta: "Chip Pixel", color: "#8FCFB6" },
};

/** Nivel de conexión (0–1) que muestra la escena del medidor. */
export const NIVEL_CONEXION: Record<InternetOpcion, number> = {
  fibra_casa: 1,
  fibra_edificio: 0.82,
  cable_satelital: 0.45,
  datos_moviles: 0.25,
  compartida: 0.18,
};

export function nivelConexion(opcion: InternetOpcion | null): number {
  return opcion ? NIVEL_CONEXION[opcion] : 0;
}

/** ¿La conexión declarada alcanza el mínimo de fibra? (usado por la escena y el gate) */
export function conexionSuficiente(opcion: InternetOpcion | null): boolean {
  return nivelConexion(opcion) >= 0.8;
}

/**
 * Escena 3D que acompaña a cada paso.
 *  - chip:    insertar el chip del terminal en el robot
 *  - terminos: el robot sostiene la confirmación legal
 *  - mapa:    mapa de Venezuela con marcador de ciudad
 *  - medidor: medición de conexión estilo varilla de aceite
 *  - robot:   avatar evolutivo (perfil, ruta, identidad y resultado)
 */
export function tipoEscena(input: { paso: string; gatePaso?: string }): EscenaTipo {
  if (input.paso === "gate") {
    switch (input.gatePaso) {
      case "equipo":
      case "equipo_error":
        return "chip";
      case "edad":
        return "terminos";
      case "residencia":
        return "mapa";
      case "fibra":
        return "medidor";
      default:
        return "robot";
    }
  }
  return "robot";
}
