/**
 * Tipos del portal Informe Diario de Rendimiento.
 *
 * Esta copia se trae de aitrainer/informediario para que el bundle del portal
 * quede autocontenido.
 */

import type { MinuteDia } from "./lib/minute";

export interface AgenteRoster {
  nombre: string;
  supervisor: string | null;
  suppervisot_id: string | null;
  estado: string | null;
  head_mount: string | null;
  elegible: boolean;
  motivo_exclusion: string | null;
  whatsapp: string | null;
  correo_institucional: string | null;
  participante_id: string | null;
  buzon_creado: boolean | null;
  clave_lista: boolean | null;
  que_falta: string | null;
  horas_aprobadas: string | null;
  no_aprobadas: string | null;
  prev_month: string | null;
  updated_at: string | null;
}

export interface PodioHoyRow {
  nombre: string;
  fecha: string;
  horas_del_dia: number | string;
  rank_dia: number | null;
  personas_activas_dia: number | null;
  mediana_equipo_dia: number | string | null;
  mediana_activa_dia: number | string | null;
  ratio_vs_mediana_activa_dia: number | string | null;
  delta_vs_mediana_dia: number | string | null;
  promedio_ventana_14d: number | string | null;
  promedio_periodo_sitio: string | null;
  ratio_periodo_sitio: string | null;
  clasificacion: string | null;
  es_provisional: boolean | null;
}

export interface PodioDiaRow {
  nombre: string;
  fecha: string;
  horas_del_dia: number | string;
  qc_efectivo?: number | string | null;
  horas_aprobadas_dia?: number | string | null;
  qc_ultima_fecha?: string | null;
  verificado?: boolean | null;
  es_provisional?: boolean | null;
}

export type MinuteDiaRow = MinuteDia;

/**
 * Fila de public.get_minute_login_dia(p_fecha): login automático contra la API
 * de Minute (segunda fuente de verdad cuando el scraper horario no pasó).
 * `confiable=false` = lectura fallida/parcial, no se usa para pintar rojo.
 */
export interface MinuteLoginRow {
  agente_nombre: string | null;
  fecha?: string;
  logged_in: boolean;
  confiable: boolean;
  minutos: number | string | null;
  sesiones: number | string | null;
  videos: number | string | null;
  checked_at?: string | null;
}

export interface InformeDiaRow {
  fecha: string;
  agente: string;
  recolector_raw: string | null;
  hora_inicio: string | null;
  horas_proyectadas: number | string | null;
  tareas_proyectadas: number | string | null;
  checkin_at: string | null;
  fuente: string;
  justificacion: string | null;
  justificacion_at: string | null;
  justificacion_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface CheckinCrudo {
  recolector: string;
  horaInicio: string | null;
  horasProyectadas: number | null;
  tareasProyectadas: number | null;
  fechaDeclarada: string | null;
  remitente: string | null;
  horaMensaje: string | null;
  crudo: string;
  faltantes: string[];
  esCheckOut: boolean;
}

export type EstadoResolucion = "resuelto" | "ambiguo" | "desconocido";

export interface CheckinResuelto extends CheckinCrudo {
  estado: EstadoResolucion;
  agente: string | null;
  candidatos: string[];
  nivel: number | null;
}

export type Semaforo = "verde" | "rojo";

export interface CapturaHoy {
  hay: boolean;
  fecha: string;
  ultimaDisponible: string | null;
  provisional: boolean;
}

export interface FilaAgente {
  nombre: string;
  supervisor: string;
  estado: string;
  semaforo: Semaforo;
  tieneCheckin: boolean;
  tieneHoras: boolean;
  /** Login automático confirmado por la API de Minute (fuente de respaldo). */
  tieneLoginMinute: boolean;
  minuteLoginAt: string | null;
  horasHoy: number;
  horasProyectadas: number | null;
  tareasProyectadas: number | null;
  horaInicio: string | null;
  checkinAt: string | null;
  recolectorRaw: string | null;
  justificacion: string | null;
  justificacionAt: string | null;
  horasSemana: number;
  diasSemana: number;
  diasSinCheckin7: number;
  rankHoy: number | null;
  qcHoy: number | null;
  provisional: boolean;
  sinConfirmar: boolean;
  whatsapp: string | null;
  minuteMinutos: number | null;
  minuteVideos: number | null;
  minuteFlagged: number | null;
  minuteAprobados: number | null;
  minuteLabel: string | null;
}

export interface Kpis {
  fecha: string;
  total: number;
  verdes: number;
  rojos: number;
  rojosJustificados: number;
  rojosSinJustificar: number;
  rojosSinConfirmar: number;
  horasHechas: number;
  horasHechasReportaron: number;
  horasProyectadas: number;
  tareasProyectadas: number;
  conCheckin: number;
  cumplenMetaDiaria: number;
  cumplenMetaSemanal: number;
  enRiesgoSemanal: number;
  deficitSemanal: number;
  brechaDiaria: number;
  metaDiariaTotal: number;
  pctCumplimiento: number;
  excluidosInactivo: number;
  excluidosDebeEntregar: number;
  excluidosSinHeadmount: number;
  rosterTotal: number;
  minuteOk: boolean;
  minuteConActividad: number;
  minuteCuentas: number;
  minuteMinutos: number;
  minuteFlagged: number;
  /** Lectura del login automático de Minute disponible. */
  minuteLoginOk: boolean;
  /** Agentes que entraron solo por el login automático (sin check-in ni horas). */
  conLoginAuto: number;
  /** Cuentas con actividad en Minute en la ventana operativa. */
  minuteLoginConActividad: number;
}

export interface FilaSupervisor {
  supervisor: string;
  total: number;
  verdes: number;
  rojos: number;
  horasHechas: number;
  horasProyectadas: number;
  pctCheckin: number;
}
