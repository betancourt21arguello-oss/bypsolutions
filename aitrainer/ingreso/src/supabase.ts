import { createClient } from "@supabase/supabase-js";
import type { AgenteActivoPayload } from "./types";

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || "").trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || "").trim();

export const HAS_SUPABASE = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = HAS_SUPABASE
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  : null;

/** Tabla que acumula los agentes que aceptaron su oferta laboral. */
export const TABLA_AGENTES = "agentes_activos_bpo";

/**
 * Guarda la oferta firmada.
 *
 * Es un INSERT anónimo (política RLS de solo inserción): no se pide
 * representación de vuelta para no exponer datos personales de otros agentes,
 * por eso el folio se genera en el cliente y se envía como columna.
 */
export async function guardarAgenteActivo(payload: AgenteActivoPayload): Promise<void> {
  if (!supabase) {
    throw new Error(
      "Falta configurar VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY para guardar la oferta."
    );
  }
  const { error } = await supabase.from(TABLA_AGENTES).insert([payload]);
  if (error) {
    throw new Error(error.message || "No se pudo guardar la oferta en Supabase.");
  }
}