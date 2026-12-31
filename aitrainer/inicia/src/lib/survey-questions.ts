/**
 * Preguntas de campo del laboratorio: formulación sutil y sociológica.
 *
 * Traduce respuestas cotidianas a los valores canónicos que ya usan `rules.ts`
 * y `lab-3d-flow.ts` (rango de horas, cuentas, cocina, residencia, fibra y el
 * enfoque de la actividad principal). No cambia el motor de reglas.
 */
import type { Camino } from "./rules.ts";
import type { RangoHoras } from "./lab-3d-flow.ts";

/** Semanas por mes usadas en todo el programa. */
export const SEMANAS_POR_MES = 4.33;

// ---------------------------------------------------------------------------
// 1 · Tiempo diario y días por semana → horas al mes
// ---------------------------------------------------------------------------

export type HorasPorDia = "h1" | "h2" | "h3" | "h4";
export type DiasPorSemana = "d23" | "d45" | "d67";

export const HORAS_POR_DIA: readonly { id: HorasPorDia; etiqueta: string; horas: number }[] = [
  { id: "h1", etiqueta: "Una hora o menos", horas: 1 },
  { id: "h2", etiqueta: "Alrededor de 2 horas", horas: 2 },
  { id: "h3", etiqueta: "Alrededor de 3 horas", horas: 3 },
  { id: "h4", etiqueta: "4 horas o más", horas: 4.5 },
];

export const DIAS_POR_SEMANA: readonly { id: DiasPorSemana; etiqueta: string; dias: number }[] = [
  { id: "d23", etiqueta: "2 o 3 días", dias: 2.5 },
  { id: "d45", etiqueta: "4 o 5 días", dias: 4.5 },
  { id: "d67", etiqueta: "Casi todos los días", dias: 6.5 },
];

/** Estimación mensual de horas de grabación según la rutina declarada. */
export function estimarHorasMes(dia: HorasPorDia | null, semana: DiasPorSemana | null): number {
  if (!dia || !semana) return 0;
  const horas = HORAS_POR_DIA.find((h) => h.id === dia)?.horas ?? 0;
  const dias = DIAS_POR_SEMANA.find((d) => d.id === semana)?.dias ?? 0;
  return Math.round(horas * dias * SEMANAS_POR_MES);
}

/** Convierte horas estimadas al rango oficial exacto (≤50 · 51–100 · 101+). */
export function rangoDesdeHoras(horas: number): RangoHoras {
  if (horas <= 50) return "le50";
  if (horas <= 100) return "51a100";
  return "101mas";
}

/** Rango oficial derivado de la rutina; null si falta alguna de las dos respuestas. */
export function rangoDesdeRutina(dia: HorasPorDia | null, semana: DiasPorSemana | null): RangoHoras | null {
  if (!dia || !semana) return null;
  return rangoDesdeHoras(estimarHorasMes(dia, semana));
}

export const ETIQUETA_RANGO: Record<RangoHoras, string> = {
  le50: "50 horas o menos al mes",
  "51a100": "Entre 51 y 100 horas al mes",
  "101mas": "101 horas o más al mes",
};

// ---------------------------------------------------------------------------
// 2 · Residencia (por ciudad)
// ---------------------------------------------------------------------------

export const CIUDADES_VENEZUELA: readonly string[] = [
  "Caracas",
  "Maracay",
  "Valencia",
  "Maracaibo",
  "Barquisimeto",
  "Puerto La Cruz",
  "Barcelona",
  "Mérida",
  "San Cristóbal",
  "Punto Fijo",
  "Otra ciudad de Venezuela",
];

export const OPCION_FUERA = "fuera_de_venezuela";
export type ResidenciaOpcion = string;

/** Deriva el requisito de residencia y precarga la ciudad del contacto. */
export function derivarResidencia(opcion: ResidenciaOpcion | null): {
  viveVenezuela: boolean | null;
  ciudad: string;
} {
  if (!opcion) return { viveVenezuela: null, ciudad: "" };
  if (opcion === OPCION_FUERA) return { viveVenezuela: false, ciudad: "" };
  return {
    viveVenezuela: true,
    ciudad: opcion === "Otra ciudad de Venezuela" ? "" : opcion,
  };
}

// ---------------------------------------------------------------------------
// 3 · Conexión del hogar (requisito fibraOptica)
// ---------------------------------------------------------------------------

export type InternetOpcion =
  | "fibra_casa"
  | "fibra_edificio"
  | "datos_moviles"
  | "cable_satelital"
  | "compartida";

export const OPCIONES_INTERNET: readonly {
  id: InternetOpcion;
  etiqueta: string;
  detalle: string;
  fibra: boolean;
}[] = [
  { id: "fibra_casa", etiqueta: "Fibra óptica contratada en casa", detalle: "Router propio con plan de fibra.", fibra: true },
  {
    id: "fibra_edificio",
    etiqueta: "Fibra en el edificio con router propio",
    detalle: "Llega fibra al edificio y tengo mi router.",
    fibra: true,
  },
  { id: "cable_satelital", etiqueta: "Internet por cable o satelital", detalle: "Servicio distinto a fibra óptica.", fibra: false },
  { id: "datos_moviles", etiqueta: "Solo datos móviles o 4G", detalle: "Grabaría y subiría todo por el celular.", fibra: false },
  { id: "compartida", etiqueta: "Internet compartido o prestado", detalle: "Red de un vecino o familiar, sin contrato propio.", fibra: false },
];

export function derivarFibra(opcion: InternetOpcion | null): boolean | null {
  if (!opcion) return null;
  return OPCIONES_INTERNET.find((o) => o.id === opcion)?.fibra ?? null;
}

// ---------------------------------------------------------------------------
// 4 · Ayuda familiar (cuentas 1 o 2-3)
// ---------------------------------------------------------------------------

export type HogarOpcion = "solo_yo" | "con_ayuda";

export const OPCIONES_HOGAR: readonly { id: HogarOpcion; etiqueta: string; detalle: string }[] = [
  {
    id: "solo_yo",
    etiqueta: "No, nadie en mi hogar estaría interesado en grabar su rutina",
    detalle: "Se abre una cuenta individual a tu nombre.",
  },
  {
    id: "con_ayuda",
    etiqueta: "Sí, es posible que haya personas en mi hogar interesadas en ayudarme a grabar algunas tareas",
    detalle: "Se abren de 2 a 3 cuentas familiares con un solo titular de cobro.",
  },
];

export function derivarCuentas(opcion: HogarOpcion | null): 1 | "2-3" | null {
  if (opcion === "solo_yo") return 1;
  if (opcion === "con_ayuda") return "2-3";
  return null;
}

// ---------------------------------------------------------------------------
// 5 · Actividad principal (selección única)
// ---------------------------------------------------------------------------

export type ActividadId = "diligencias" | "hogar" | "mantenimiento" | "oficios";

export type ActividadDef = {
  id: ActividadId;
  etiqueta: string;
  detalle: string;
  /** Camino que esta actividad prioriza. null en el flujo comercial. */
  enfoque: Camino | null;
  /** Oficios técnicos: sale del flujo actual y entra al flujo comercial. */
  comercial: boolean;
};

export const ACTIVIDADES_COTIDIANAS: readonly ActividadDef[] = [
  {
    id: "diligencias",
    etiqueta: "Diligencias, vehículo, aire libre y en equipo",
    detalle:
      "Echar gasolina, cambiar filtro de aire, cargar el carro, preparar hieleras, empacar envíos, recibir paquetes, parrilladas, piscina, mangueras, camping, y ocasionalmente tareas sociales o acompañado.",
    enfoque: "STRIKER",
    comercial: false,
  },
  {
    id: "hogar",
    etiqueta: "Hogar, cocina y organización",
    detalle: "Cocinar, fregar, lavar, ordenar espacios.",
    enfoque: "VANGUARDIA",
    comercial: false,
  },
  {
    id: "mantenimiento",
    etiqueta: "Mantenimiento, exteriores y mascotas",
    detalle: "Limpieza profunda, jardín, patio, cuidado de animales.",
    enfoque: "OVERCLOCK",
    comercial: false,
  },
  {
    id: "oficios",
    etiqueta: "Oficios técnicos y trabajo de campo",
    detalle: "Plomería, construcción, mecánica, electricidad, agricultura o ganadería.",
    enfoque: null,
    comercial: true,
  },
];

/** Camino que prioriza la actividad elegida (null si no prioriza ninguno). */
export function enfoqueDeActividad(id: ActividadId | null): Camino | null {
  if (!id) return null;
  return ACTIVIDADES_COTIDIANAS.find((a) => a.id === id)?.enfoque ?? null;
}

export function esActividadComercial(id: ActividadId | null): boolean {
  if (!id) return false;
  return ACTIVIDADES_COTIDIANAS.find((a) => a.id === id)?.comercial ?? false;
}

/** Señal canónica de cocina: solo la categoría Hogar, cocina y organización. */
export function derivarCocinar(id: ActividadId | null): boolean | null {
  if (!id) return null;
  return id === "hogar";
}
