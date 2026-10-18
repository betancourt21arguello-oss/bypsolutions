export interface ComercioRow {
  fecha: string;
  nombre: string;
  empresa: string;
  empresa_id?: string | null;
  vista: string;
  medida: string;
  horas_del_dia: number;
  horas_por_dia?: string | null;
  frente_al_resto?: string | null;
  clasificacion?: string | null;
  total_horas?: number | null;
  promedio_14d?: number | null;
  mejor_dia_horas?: number | null;
  mejor_dia_fecha?: string | null;
  dias_con_produccion?: number | null;
  periodo_dias?: number | null;
  periodo_total_horas?: number | null;
  created_at?: string;
  updated_at?: string;
}

export interface ComercioAgregado {
  empresa: string;
  totalPersonas: number;
  totalHoras: number;
  promedioHorasPorPersona: number;
  totalPago: number;
  mejorPersona: string | null;
  mejorHoras: number;
  ultimaFecha: string;
  sparkline: { fecha: string; horas: number }[];
  personas: ComercioPersona[];
}

export interface ComercioPersona {
  nombre: string;
  horas: number;
  horasPorDia?: string | null;
  frenteAlResto?: string | null;
  clasificacion?: string | null;
}

export interface FiltroEstado {
  empresaSeleccionada: string;
  medida: "prod" | "apr";
  soloConDatos: boolean;
}

export interface RateInfo {
  tarifa: number;
  moneda: string;
  descripcion: string;
}
