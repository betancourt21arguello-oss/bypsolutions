import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL?.trim();
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export const isSupabaseConfigured = !!(SUPABASE_URL && SUPABASE_ANON_KEY);

export const supabase =
  isSupabaseConfigured && SUPABASE_URL && SUPABASE_ANON_KEY
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

export type FormSubmission = {
  nombre_completo_propietario: string;
  nombre_comercial: string;
  rif_comercial: string;
  cantidad_empleados: number;
  cantidad_trabajadores_interesados: number;
  actividades_seleccionadas: string[];
  horas_por_persona: number;
  direccion_negocio: string;
  motivacion: string;
  created_at?: string;
};