/** Fila cruda de la tabla `asesores_comerciales`. */
export interface AsesorRow {
  asesor: string;
  asesor_email: string | null;
  asesor_nombre: string | null;
  empresa_nombre: string | null;
  row_type: "diario" | "persona" | "resumen";
  fecha: string | null;

  // row_type = 'diario'
  horas: number | null;
  horas_aprobadas: number | null;
  personas: number | null;

  // row_type = 'persona'
  nombre: string | null;
  horas_rechazadas: number | null;
  horas_en_espera: number | null;
  ajuste_manual_minutos: number | null;
  falta_capacitacion: boolean | null;
  falta_examen: boolean | null;
  falta_firma: boolean | null;
  falta_datos_bancarios: boolean | null;

  // row_type = 'resumen'
  horas_totales: number | null;
  personas_total: number | null;
  faltan_capacitacion: number | null;
  faltan_examen: number | null;
  faltan_firma: number | null;
  faltan_datos_bancarios: number | null;

  scraped_at: string | null;
}

/** Cifras ya agregadas del periodo elegido. */
export interface Cifras {
  /** Dias con al menos una hora producida. */
  dias: number;
  horas: number;
  horasAprobadas: number;
  horasRechazadas: number;
  horasEspera: number;
  /** Suma por dia de (producidas - aprobadas): lo que subio y no se aprobo aun. */
  produccionUltimos3: number;
  /** Ultimos 3 dias con datos, del mas reciente al mas antiguo. */
  ultimos3: { fecha: string; horas: number; aprobadas: number }[];
  /** Fila de 'resumen' mas reciente dentro del periodo (si hay). */
  resumen: {
    personas: number;
    horas: number;
    horasAprobadas: number;
    horasRechazadas: number;
    horasEspera: number;
  } | null;
  /** Desglose por asesor del equipo (solo hay para el scrape mas reciente). */
  equipo: {
    nombre: string;
    horasAprobadas: number;
    horasRechazadas: number;
    horasEspera: number;
    ajusteManualMinutos: number;
    horasTotales: number;
  }[];
}

export interface Periodo {
  v: string;
  t: string;
}

/** Valor de la tarifa por hora, en USD. */
export const VALOR_HORA = 3;
