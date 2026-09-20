/// <reference types="vite/client" />
import { createClient } from "@supabase/supabase-js";
import { EquipoMember, Recruit, SnapshotRow } from "./types";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "";
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || "";

export const supabase =
  SUPABASE_URL && SUPABASE_ANON_KEY
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

/**
 * Limpia la tabla recruits: cuando un referido alcanza ≥100 horas aprobadas
 * en equipo_empowerlink, se ponen refer_id y referred_by en NULL. Esto hace
 * que el referido "se complete" y ya no aparezca en el tracker del referidor.
 * Idempotente — no rompe nada si ya fue ejecutado antes.
 */
export const cleanupReferrals = async (): Promise<void> => {
  if (!supabase) return;
  try {
    const { error } = await supabase.rpc("cleanup_completed_referrals");
    if (error) console.warn("[podio] cleanup_completed_referrals RPC:", error.message);
  } catch (e) {
    // La RPC puede no existir aún — no bloqueamos la carga
    console.warn("[podio] cleanup_completed_referrals no disponible:", e);
  }
};

// IMPORTANTE: equipo_empowerlink y recruits tienen RLS cuya única política
// SELECT es para usuarios `authenticated`. Este dashboard público consulta con
// la clave anon (sin sesión), por lo que un .from() directo devuelve [] sin
// error (página vacía). Leemos vía RPC SECURITY DEFINER
// (migración 20240101000031_podio_public_read.sql) — mismo patrón que
// get_leaderboard / get_ranking / get_equipo_count.
export const fetchMembersFromSupabase = async (): Promise<EquipoMember[]> => {
  if (!supabase) {
    throw new Error(
      "Faltan variables VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en .env"
    );
  }

  const { data, error } = await supabase.rpc("get_podio_equipo");

  if (error) throw error;
  return (data || []) as EquipoMember[];
};

export const fetchRecruitsFromSupabase = async (): Promise<Recruit[]> => {
  if (!supabase) {
    return [];
  }

  const { data, error } = await supabase.rpc("get_podio_recruits");

  if (error) throw error;
  return (data || []) as Recruit[];
};

/**
 * Snapshots diarios del equipo (public.equipo_snapshot) para reconstruir la
 * RACHA SEMANAL: 25h por semana (domingo 8:01 pm → domingo 8:00 pm).
 *
 * `horas_aprobadas` del snapshot es el ACUMULADO del mes al momento del export
 * (~01:13 hora Caracas), por eso la racha se mide por diferencias entre bordes
 * de semana (ver utils/racha.ts) y no sumando la columna.
 *
 * La tabla tiene RLS sin policies, así que se lee por la RPC SECURITY DEFINER
 * get_podio_snapshots() (migración 20240101000043_podio_snapshots_racha.sql).
 * Si la RPC aún no está aplicada se devuelve [] y el podio sigue funcionando:
 * la racha queda "en evaluación" en lugar de romper la página.
 */
export const fetchSnapshotsFromSupabase = async (
  dias = 60
): Promise<SnapshotRow[]> => {
  if (!supabase) return [];

  try {
    const { data, error } = await supabase.rpc("get_podio_snapshots", { p_dias: dias });
    if (error) {
      console.warn("[podio] get_podio_snapshots no disponible:", error.message);
      return [];
    }
    return (data || []) as SnapshotRow[];
  } catch (e) {
    console.warn("[podio] no se pudieron cargar los snapshots de racha:", e);
    return [];
  }
};

