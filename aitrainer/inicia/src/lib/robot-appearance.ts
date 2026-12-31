/** Contrato visual compartido entre la escena Three.js y el avatar SVG. */
import { CAMINO_META, type Camino, type HeadmountLab } from "./rules.ts";
import type { PhoneChoice } from "./device-check.ts";
import type { RangoHoras } from "./lab-3d-flow.ts";
import type { EscenaTipo } from "./lab-scene.ts";
import type { ActividadId } from "./survey-questions.ts";

export type RobotAccesorio = "ninguno" | "halo" | "drones" | "cuchillas";

export type RobotAvatarState = {
  dispositivo: PhoneChoice | null;
  anillosGate: number;
  portalActivo: boolean;
  gateFallido: boolean;
  rangoHoras: RangoHoras | null;
  cuentas: 1 | "2-3" | null;
  headmount: HeadmountLab | null;
  cocinar: boolean | null;
  experienciaPrevia: boolean | null;
  prioridad: "seguro" | "bonus" | null;
  camino: Camino | null;
  headmountValidado: boolean;
  contratoFirmado: boolean;
  selloActivacion: boolean;
  /** Marca confirmada por la verificación del navegador (chip insertado). */
  chipValidado: boolean;
  /** Confirmación legal aceptada (sello del documento). */
  terminosAceptados: boolean | null;
  /** Firma dibujada en el pad del contrato. */
  firmaContrato: string | null;
  /** Ciudad elegida: enciende el marcador del mapa. */
  ciudadElegida: boolean;
  /** Nombre de la ciudad elegida para posicionar el pin geográfico real. */
  ciudadNombre: string | null;
  /** Actividad principal elegida (accesorio en el pecho y en la mano). */
  actividad: ActividadId | null;
  /** Bono Bóveda activo (aro dorado y candado). */
  bovedaActiva: boolean;
  /** Experiencia validada con correo y código de organización (sello con check). */
  experienciaValidada: boolean;
  /** Flujo comercial de oficios: casco de obra y aros dorados. */
  comercial: boolean;
};

export type RobotSceneModel = {
  color: string;
  accesorio: RobotAccesorio;
  avatar: RobotAvatarState;
  animar: boolean;
  escena: EscenaTipo;
  /** Nivel de conexión 0–1 para la escena del medidor. */
  nivelConexion: number;
};

export const COLOR_BASE_ROBOT = "#7FB0DC";
export const COLOR_BLOQUEO = "#E9A6B6";
export const COLOR_COMERCIAL = "#E8B25F";

export function accesorioPorCamino(camino: Camino | null): RobotAccesorio {
  if (camino === "VANGUARDIA") return "halo";
  if (camino === "OVERCLOCK") return "drones";
  if (camino === "STRIKER") return "cuchillas";
  return "ninguno";
}

export function avatarInicial(): RobotAvatarState {
  return {
    dispositivo: null,
    anillosGate: 0,
    portalActivo: false,
    gateFallido: false,
    rangoHoras: null,
    cuentas: null,
    headmount: null,
    cocinar: null,
    experienciaPrevia: null,
    prioridad: null,
    camino: null,
    headmountValidado: false,
    contratoFirmado: false,
    selloActivacion: false,
    chipValidado: false,
    terminosAceptados: null,
    firmaContrato: null,
    ciudadElegida: false,
    ciudadNombre: null,
    actividad: null,
    bovedaActiva: false,
    experienciaValidada: false,
    comercial: false,
  };
}

export function modeloRobot(
  avatar: RobotAvatarState,
  animar: boolean,
  escena: EscenaTipo = "robot",
  nivelConexion = 1,
): RobotSceneModel {
  const color = avatar.gateFallido
    ? COLOR_BLOQUEO
    : avatar.comercial
      ? COLOR_COMERCIAL
      : avatar.camino
        ? CAMINO_META[avatar.camino].color
        : COLOR_BASE_ROBOT;
  return {
    color,
    accesorio: accesorioPorCamino(avatar.camino),
    avatar,
    animar,
    escena,
    nivelConexion,
  };
}
