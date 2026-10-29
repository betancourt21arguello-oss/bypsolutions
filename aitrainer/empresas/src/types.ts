export interface AsesorRow {
  asesor: string;
  asesor_email: string | null;
  asesor_nombre: string | null;
  empresa_nombre: string | null;
  row_type: "diario" | "persona" | "resumen";
  fecha: string | null;
  horas: number | null;
  horas_aprobadas: number | null;
  personas: number | null;
  nombre: string | null;
  horas_rechazadas: number | null;
  horas_en_espera: number | null;
  ajuste_manual_minutos: number | null;
  falta_capacitacion: boolean | null;
  falta_examen: boolean | null;
  falta_firma: boolean | null;
  falta_datos_bancarios: boolean | null;
  horas_totales: number | null;
  personas_total: number | null;
  faltan_capacitacion: number | null;
  faltan_examen: number | null;
  faltan_firma: number | null;
  faltan_datos_bancarios: number | null;
  scraped_at: string | null;
}

export interface Cifras {
  dias: number;
  horas: number;
  horasAprobadas: number;
  horasRechazadas: number;
  horasEspera: number;
  produccionUltimos3: number;
  ultimos3: { fecha: string; horas: number; aprobadas: number }[];
  resumen: {
    personas: number;
    horas: number;
    horasAprobadas: number;
    horasRechazadas: number;
    horasEspera: number;
  } | null;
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

export const VALOR_HORA = 3;

export interface PersonaEmpresa {
  nombre: string;
  horas_producidas_14d: number;
  horas_aprobadas_14d: number;
}

export interface CuentaCalidad {
  etiqueta: string | null;
  es_actual: boolean;
  estado: string | null;
  horas_subidas: number | null;
  horas_aceptadas: number | null;
  horas_pendientes: number | null;
  horas_rechazadas: number | null;
  porcentaje_rechazado: string | null;
  rechazos_14d: number | null;
  ultima_actividad: string | null;
}

export interface FeedbackDetalle {
  titulo: string | null;
  lo_que_pide_cliente: string | null;
}

export interface FeedbackCalidad {
  data_id: string;
  nombre: string;
  categoria: string | null;
  feedback_titulo: string | null;
  lo_que_pide_cliente: string | null;
  feedback_detalles: FeedbackDetalle[];
  aviso_cliente: string | null;
  detalle_mejora: string | null;
  tendencia: string | null;
  avisos_numero: number | null;
  avisos_limite: number | null;
  aviso_expira: string | null;
  actualizado_at: string | null;
  cuentas: CuentaCalidad[];
}

export interface EmpresaDashboard {
  empresa_id: string | null;
  empresa: string;
  agentes: number;
  horas_producidas_14d: number;
  horas_aprobadas_14d: number;
  personas: PersonaEmpresa[];
  feedback: FeedbackCalidad[];
}
