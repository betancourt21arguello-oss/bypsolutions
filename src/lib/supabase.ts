import { createClient } from '@supabase/supabase-js';

// Configure these via environment variables (Vite) or replace with your project values.
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const supabase = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

export interface LeadInsert {
  full_name: string;
  email: string;
  whatsapp?: string | null;
  industry: string;
  team_size?: string | null;
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  status?: 'partial' | 'completed';
}

export interface LeadUpdate {
  quiz_answers?: Record<string, number>;
  score?: number;
  operational_status?: 'healthy' | 'opportunity' | 'bottleneck';
  status?: 'completed';
  team_size?: string | null;
  lead_info?: Record<string, unknown>;
  diagnostic_results?: Record<string, unknown>;
  sales_intelligence?: Record<string, unknown>;
  raw_votes?: Record<string, unknown>;
  raw_answers?: Record<string, number>;
}

export interface Lead extends LeadInsert {
  id: string;
  created_at: string;
  updated_at: string;
}
