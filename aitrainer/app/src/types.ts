export interface AppSession {
  email: string;
  idToken: string;
  refreshToken: string | null;
  expiresAt: number | null;
}

export interface MinuteBucket {
  recorded_hours: number;
  approved_hours: number;
  rejected_hours: number;
  pending_hours: number;
  sessions: number;
  videos: number;
  approved_sessions: number;
  rejected_sessions: number;
  pending_sessions: number;
}

export interface DailyPoint {
  fecha: string;
  recorded_hours: number;
  approved_hours: number;
  rejected_hours: number;
  pending_hours: number;
  sessions: number;
}

export interface MinuteSession {
  id: string;
  recorded_at: string | null;
  task: string;
  workplace: string;
  duration_seconds: number;
  videos: number;
  status: 'approved' | 'pending' | 'rejected';
  synced_at?: string | null;
}

export interface TtaiSession {
  id: string;
  recorded_date: string | null;
  recorded_at: string | null;
  accepted_at: string | null;
  hours: number;
  status: "accepted" | "pending" | "rejected";
  organization: "commercial" | "residential" | string;
  invite_code: string | null;
  workplace: string | null;
  task: string | null;
  agent_rate_usd: number;
  agent_rate_label: string;
  agent_amount_usd: number;
}

export interface BreakdownLine {
  kind: "ttai" | "manual";
  key: string;
  id?: string | null;
  organization?: string;
  label: string;
  sublabel: string;
  hours: number;
  rate_usd: number;
  amount_usd: number;
  sessions_count?: number;
  fecha?: string | null;
  nota?: string | null;
}

export interface ValidationInfo {
  status: "matched" | "pending_sync" | "ttai_ahead" | "reviewing" | "minute_offline" | "empty";
  title: string;
  detail: string;
  tolerance_hours: number;
  minute_ok: boolean;
  minute_recorded_hours: number;
  minute_approved_hours: number;
  minute_pending_hours: number;
  minute_rejected_hours: number;
  ttai_approved_hours: number;
  ttai_pending_hours: number;
  diff_approved_hours: number;
  last_synced_at: string | null;
}

export interface DashboardData {
  generated_at: string;
  month: string;
  current_month: string;
  is_current_month: boolean;
  available_months: string[];
  user: {
    email: string;
    first_name: string;
    full_name: string;
    has_alias: boolean;
    empresa: string | null;
    telefono: string | null;
    linked_emails: string[];
    organizations: string[];
    primary_rate_usd: number;
    primary_rate_label: string;
  };
  minute: {
    ok: boolean;
    error: string | null;
    month: MinuteBucket;
    week: MinuteBucket | null;
    day: MinuteBucket | null;
    daily_history: DailyPoint[];
    sessions: MinuteSession[];
    sessions_source?: 'live' | 'cached' | 'none';
    sessions_truncated?: boolean;
  };
  ttai: {
    ok: boolean;
    month: {
      approved_hours: number;
      pending_hours: number;
      rejected_hours: number;
      approved_sessions: number;
      pending_sessions: number;
      rejected_sessions: number;
      total_sessions: number;
      pending_amount_usd: number;
      last_synced_at: string | null;
    };
    week: {
      approved_hours: number;
      pending_hours: number;
      rejected_hours: number;
      approved_sessions: number;
      pending_sessions: number;
    } | null;
    day: {
      approved_hours: number;
      pending_hours: number;
      rejected_hours: number;
      approved_sessions: number;
      pending_sessions: number;
    } | null;
    sessions: TtaiSession[];
  };
  validation: ValidationInfo;
  finance: {
    currency: string;
    ttai_approved_hours: number;
    ttai_pending_hours: number;
    ttai_amount_usd: number;
    ttai_pending_amount_usd: number;
    manual_hours: number;
    manual_amount_usd: number;
    payable_hours: number;
    total_usd: number;
    payout_status?: "standard" | "podio" | "podio_unavailable";
    breakdown: BreakdownLine[];
    manual_items: BreakdownLine[];
  };
}

export interface ApiAuthResponse {
  ok: true;
  session: AppSession;
  data: DashboardData;
}

export interface DailyCheckin {
  id: string;
  fecha: string;
  email_norm: string;
  podio_agent: string | null;
  login_at: string;
  logout_at: string | null;
  projected_hours: number;
  actual_hours: number | null;
  note: string | null;
  status: "active" | "closed";
  updated_at: string;
}

export interface TodayShiftResponse {
  fecha: string;
  suggested_hours: number;
  record: DailyCheckin | null;
}

export type ActiveTab = "inicio" | "sesiones" | "perfil";
export type PeriodTab = "month" | "week" | "day";
