export interface ComercioRow {
  fecha: string;
  nombre: string;
  vista: "directo" | "empresa";
  medida: "prod" | "apr";
  horas_del_dia: number;
  horas_por_dia: string | null;
  frente_al_resto: string | null;
  clasificacion: string | null;
  empresa: string | null;
  empresa_id: string | null;
  total_horas: number | null;
  promedio_14d: number | null;
  mejor_dia_horas: number | null;
  mejor_dia_fecha: string | null;
  dias_con_produccion: number | null;
  periodo_dias: number | null;
  periodo_total_horas: number | null;
  agente_id: string | null;
  supervisor_id: string | null;
  supervisor_nombre: string | null;
}

export interface EmpresaResumen {
  empresa: string;
  empresa_id: string | null;
  supervisor_id: string | null;
  supervisor_nombre: string | null;
  referido_id: string | null;
  referido_nombre: string | null;
  producidas: number;
  aprobadas: number;
  personas: number;
  filas: ComercioRow[];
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

export interface EmpresaEodRow {
  minute_email: string;
  podio_agent: string | null;
  empresa: string | null;
  empresa_modo: string | null;
  telefono: string | null;
  supervisor_nombre: string | null;
  fecha: string | null;
  horas_grabadas: number | null;
  horas_validas: number | null;
  horas_rechazadas: number | null;
  videos: number | null;
  sesiones: number | null;
  estado: string | null;
  horas_semana_snapshot: number | null;
  horas_mes_snapshot: number | null;
  updated_at: string | null;
}

export const META_DIARIA = 3;
export const META_SEMANAL = 15;
export const TARIFA_EMPRESA = 3;
