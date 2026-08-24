import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/* ────────────────────────────────────────────────────────────────
   CONFIGURACIÓN SUPABASE
   Opción A (recomendada): crea un archivo .env en la raíz con:
     VITE_SUPABASE_URL=https://TU-PROYECTO.supabase.co
     VITE_SUPABASE_ANON_KEY=eyJ...
   Opción B: pega directamente los valores abajo.
   Tablas usadas:
     · public."formulario-aitrainer"  → registros de esta ficha
     · public.equipo_empowerlink      → contador "en vivo" del equipo
──────────────────────────────────────────────────────────────── */
const SUPABASE_URL: string =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? "";
const SUPABASE_ANON_KEY: string =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? "";

export const isSupabaseConfigured =
  /^https:\/\//.test(SUPABASE_URL) && SUPABASE_ANON_KEY.length > 20;

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

/* Lead insertado en public."formulario-aitrainer" */
export interface LeadPayload {
  nombre: string;
  whatsapp: string;
  dispositivo: string;
  disponibilidad_100h: string;
  confirmo_venezuela: boolean;
  confirmo_fibra: boolean;
  confirmo_calidad: boolean;
  confirmo_sin_caras: boolean;
  confirmo_headmount: boolean;
  fit_score: number;
  disqualified?: boolean;
  disqualified_at?: string | null;
  disqualified_by?: string | null;
  disqualified_by_email?: string | null;
  disqualification_reason?: string | null;
}

/** Cuenta registros únicos (nombre = PK) en equipo_empowerlink.
 *  Usa la RPC pública get_equipo_count() (SECURITY DEFINER) porque la tabla
 *  tiene RLS habilitado y el sitio web consulta con la clave anon: un SELECT
 *  directo devolvería 0 por la política supervisor_read_own_team. La RPC solo
 *  expone el número, nunca las filas subyacentes. */
export async function countEquipo(): Promise<number | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("get_equipo_count");
  if (error) throw new Error(error.message);
  return typeof data === "number" ? data : 0;
}

/** Guarda la solicitud en "formulario-aitrainer". */
export async function insertLead(lead: LeadPayload): Promise<void> {
  if (!supabase) throw new Error("SUPABASE_NO_CONFIGURED");
  const { error } = await supabase.from("formulario-aitrainer").insert(lead);
  if (error) throw new Error(error.message);
}
