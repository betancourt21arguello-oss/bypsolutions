export interface EquipoMember {
  nombre: string;
  horas_aprobadas: string | null;
  no_aprobadas: string | null;
  supervisor: string | null;
  flag: string | null;
  updated_at?: string;
  suppervisot_id?: string | null;
  prev_month?: string | null;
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
