/// <reference types="vite/client" />
import { createClient } from "@supabase/supabase-js";
import { EquipoMember, PodioDiaRow, PodioMesRow, Recruit } from "./types";
import { DIAS_HISTORIAL_DAILY } from "./utils/rachaDaily";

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
 * Horas REALES por día (public.daily_podio vía RPC get_podio_daily) para
 * reconstruir la RACHA SEMANAL: 25h por semana.
 *
 * A diferencia de get_podio_snapshots, acá cada fila ES un día: `horas_del_dia`
 * no es un acumulado, así que no hay que restar bordes ni tolerar que el
 * exportador corra a la 01:13. Además trae el desglose de QC (`qc_efectivo`) y
 * `qc_ultima_fecha`, que antes no existía y era la causa de que días con
 * producción real se mostraran como 0.0h.
 *
 * SECURITY DEFINER en la RPC (migración 20240101000051): daily_podio tiene RLS
 * habilitado sin policies, así que un .from() con la clave anon devolvería 0
 * filas sin error. Si la RPC no estuviera, se devuelve [] y el podio sigue
 * funcionando con la racha "en evaluación".
 *
 * OJO con el formato: la RPC devuelve UN jsonb (un array dentro de una fila),
 * no un table. Antes devolvía SETOF y PostgREST lo cortaba en 1000 filas, lo
 * que hacía desaparecer los días más viejos en silencio (140 personas x 30
 * días = 4200 filas). Ver migración 20240101000052.
 */
export const fetchDailyPodio = async (
  dias = DIAS_HISTORIAL_DAILY
): Promise<PodioDiaRow[]> => {
  if (!supabase) return [];

  try {
    const { data, error } = await supabase.rpc("get_podio_daily", { p_dias: dias });
    if (error) {
      console.warn("[podio] get_podio_daily no disponible:", error.message);
      return [];
    }
    // La RPC devuelve jsonb: puede venir como array (scalar jsonb) o envuelto
    // en { get_podio_daily: [...] } según la versión de PostgREST.
    const crudo = data as unknown;
    if (Array.isArray(crudo)) return crudo as PodioDiaRow[];
    if (crudo && typeof crudo === "object" && "get_podio_daily" in (crudo as object)) {
      const envuelto = (crudo as { get_podio_daily: PodioDiaRow[] }).get_podio_daily;
      return Array.isArray(envuelto) ? envuelto : [];
    }
    return [];
  } catch (e) {
    console.warn("[podio] no se pudieron cargar las horas diarias:", e);
    return [];
  }
};

/**
 * Totales del mes por agente (RPC get_podio_mes), con el QC desglosado.
 *
 * `mes_cubierto` indica si daily_podio cubre el mes completo. En producción
 * arranca el 13/09, no el día 1: mientras sea false, `horas_mes` es un piso y
 * NO debe usarse para calcular el pago (utils/rachaDaily.ts lo respeta).
 */
export const fetchPodioMes = async (): Promise<PodioMesRow[]> => {
  if (!supabase) return [];

  try {
    const { data, error } = await supabase.rpc("get_podio_mes");
    if (error) {
      console.warn("[podio] get_podio_mes no disponible:", error.message);
      return [];
    }
    return (data || []) as PodioMesRow[];
  } catch (e) {
    console.warn("[podio] no se pudieron cargar los totales del mes:", e);
    return [];
  }
};

