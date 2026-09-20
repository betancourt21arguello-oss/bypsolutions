export interface EquipoMember {
  nombre: string;
  horas_aprobadas: string | null;
  no_aprobadas: string | null;
  supervisor: string | null;
  flag: string | null;
  updated_at?: string;
  suppervisot_id?: string | null;
  prev_month?: string | null;
  /**
   * Racha y meta del mes calculadas en el cliente desde `equipo_snapshot`
   * (NUNCA vienen de Supabase). Se adjuntan en App.tsx con `construirRachaMap()`
   * para que cualquier vista pueda leer el estado sin recalcularlo.
   */
  racha?: RachaInfo | null;
}

export interface SupervisorStat {
  nombre: string;
  total_aprobadas: number;
  total_no_aprobadas: number;
  avg_aprobadas: number;
  total_miembros: number;
  ratio_aprobacion: number;
  miembros: EquipoMember[];
}

export type PerformanceTier = 'Apex Legend' | 'Elite Master' | 'Senior Pro' | 'Contender' | 'New Recruit';

export interface GamifiedStats {
  tier: PerformanceTier;
  puntos: number;
  nivel: number;
  color: string;
}

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  connected: boolean;
  useLiveDb: boolean;
}

// --- NEW COMPENSATION SYSTEM ---
export type CompensationLevel = 0 | 1 | 2 | 3;

export interface CompensationInfo {
  level: CompensationLevel;
  label: string;
  subLabel: string;
  rate: number;
  payment: number;
  horas: number;
  nextLevelAt: number | null;
  progressPercent: number; // 0-100 to next level
  hoursToNext: number;
  color: {
    bg: string;
    border: string;
    text: string;
    badgeBg: string;
    glow: string;
    gradient: string;
  };
  emoji: string;
}

// --- RACHAS (semanas de 25h) Y SALARIO ---

/** Fila cruda de public.equipo_snapshot vía RPC get_podio_snapshots(). */
export interface SnapshotRow {
  nombre: string;
  /** 'YYYY-MM-DD' (zona Caracas del exportador). */
  fecha: string;
  horas_aprobadas: string | null;
  /** Cuándo se insertó la fila en Supabase. Sirve para des-duplicar cuando
   *  el exportador corre múltiples veces por día. */
  created_at?: string | null;
}

/** Rango semanal en el que se evalúa la racha (domingo 20:01 → domingo 20:00). */
export interface RangoSemana {
  /** 'YYYY-MM-DD' del domingo de apertura (20:01). */
  inicio: string;
  /** 'YYYY-MM-DD' del domingo de cierre (20:00). */
  fin: string;
  cierraMs: number;
  abreMs: number;
}

/** Una semana ya cerrada, con las horas aprobadas computadas para la racha. */
export interface SemanaRacha {
  inicio: string;
  fin: string;
  horas: number;
  cumple: boolean;
  evaluable: boolean;
  /** El cierre se leyó del valor en vivo (aún sin snapshot del lunes). */
  preliminar: boolean;
  /** Se contabilizó por suma de deltas diarios (cambio de mes / correcciones). */
  porDeltas: boolean;
  esDelMes: boolean;
}

/** Estado diario dentro de la semana en curso (para la racha diaria). */
export interface DiaRacha {
  /** 'YYYY-MM-DD' */
  fecha: string;
  horas: number;
  esHoy: boolean;
  esFuturo: boolean;
}

export interface RachaInfo {
  /** ¿Cumple la meta semanal HOY? Define la tarifa ($2.50 vs $2.00). */
  enRacha: boolean;
  /** Semanas cerradas consecutivas con 25h+ (la cadena de la racha). */
  semanasEnRacha: number;
  historialSuficiente: boolean;
  estadoSemana: "racha" | "sin-racha" | "sin-datos";

  // --- Semana en curso ---
  semana: RangoSemana;
  horasSemana: number;
  metaSemanal: number;
  faltanSemana: number;
  pctSemana: number;
  evaluableSemana: boolean;

  // --- Racha diaria ---
  horasHoy: number;
  metaDiaria: number;
  promedioDiario: number;
  ritmoNecesario: number;
  objetivoHoy: number;
  diasTranscurridos: number;
  diasRestantes: number;
  requiereFinDeSemana: boolean;
  dias: DiaRacha[];

  // --- Mes / verdes ---
  verdes: number;
  verdesMeta: number;
  semanasCerradas: SemanaRacha[];
  semanasMes: SemanaRacha[];
  horasMes: number;
  metaMensual: number;
  metaMensualAlcanzada: boolean;

  /** Texto corto para la tarjeta ("Cierra el dom 20/09 a las 8:00 pm"). */
  cierraTexto: string;
}

/** Resultado del cálculo del pago de horas aprobadas. */
export interface PagoInfo {
  horas: number;
  enRacha: boolean;
  metaAlcanzada: boolean;
  /** $/h de las primeras 100h del mes. */
  tarifaBase: number;
  horasBase: number;
  pagoBase: number;
  horasExcedente: number;
  tarifaExcedente: number;
  pagoExcedente: number;
  pagoTotal: number;
  /** pagoTotal / horas (0 si aún no hay horas). */
  tarifaEfectiva: number;
}

// --- RECRUITS & REFERRALS ---
export interface Recruit {
  id: string;
  full_name: string;
  phone_model?: string | null;
  status?: string | null;
  created_at?: string;
  refer_id?: string | null;
  estado?: string | null;
  municipio?: string | null;
  // Mock hours for demo / bonus calculation
  horas_aprobadas_mock?: number;
  // Optional link to equipo member
  linked_equipo_nombre?: string | null;
}

export interface ReferralStat {
  referrerId: string;
  referrerName: string;
  referrerFullName: string;
  totalReferidos: number;
  referidosCalificados: number; // >=100h
  bonusTotal: number; // $20 per qualified
  referidos: Recruit[];
  bonusPotential: number;
}
