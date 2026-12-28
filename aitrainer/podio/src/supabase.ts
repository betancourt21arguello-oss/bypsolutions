/// <reference types="vite/client" />
import { createClient } from "@supabase/supabase-js";
import {
  AjusteManual,
  CalidadFicha,
  EodSemanaDia,
  EodSnapshot,
  EquipoMember,
  PagoOverride,
  PodioDiaRow,
  PodioEquipoFuenteDailyRow,
  PodioMesRow,
  PodioSemanalResumenRow,
  PodioSemanalRow,
  PodioTierMesRow,
  Recruit,
} from "./types";
import { DIAS_HISTORIAL_DAILY } from "./utils/rachaDaily";
import { normalizarNombre } from "./utils/racha";
import type {
  TtapiContributorTotals,
  TtapiRejectedEntry,
} from "./utils/ttapi";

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
export interface ExternalPodioMember {
  nombre: string;
  email: string | null;
  emails: string[];
  fuente: string;
}

/** Agentes TTAI/FieldMotion que no existen aún en equipo_empowerlink/Tier 2. */
export const fetchExternalPodioRoster = async (): Promise<ExternalPodioMember[]> => {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase.rpc('get_podio_external_roster');
    if (error) throw error;
    return desempaquetarRpc<ExternalPodioMember>(data, 'get_podio_external_roster')
      .filter((row) => Boolean(row.nombre && (row.email || row.emails?.length)))
      .map((row) => ({
        nombre: String(row.nombre).trim(),
        email: row.email ? String(row.email).trim().toLowerCase() : null,
        emails: Array.from(new Set((row.emails || []).map((email) => String(email).trim().toLowerCase()).filter(Boolean))),
        fuente: String(row.fuente || ''),
      }));
  } catch (e) {
    console.warn('[podio] roster externo TTAI/FieldMotion no disponible:', e);
    return [];
  }
};

export const fetchMembersFromSupabase = async (): Promise<EquipoMember[]> => {
  if (!supabase) {
    throw new Error(
      "Faltan variables VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en .env"
    );
  }

  try {
    const { data, error } = await supabase.rpc("get_podio_equipo");

    if (error) throw error;
    return ((data || []) as EquipoMember[])
      .filter((m) => !/barbara.*mata.*lanza|carolina.*mata.*lanza/i.test(String(m.nombre || "")))
      .map((m) => ({
        ...m,
        tier: m.tier ?? 1,
      }));
  } catch (e) {
    console.warn("[podio] get_podio_equipo falló, devolviendo lista vacía:", e);
    return [];
  }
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
    const raw = desempaquetarRpc<PodioDiaRow>(data, "get_podio_daily");
    // Blindaje anti-duplicados: la llave real es (persona, fecha). Aunque dos
    // fuentes reporten el mismo día, se cuenta UNA sola vez. Sumar la misma
    // jornada dos veces inflaría horas, QC y conciliación.
    const vistos = new Set<string>();
    return raw
      .filter((r) => {
        const fecha = String(r.fecha || "").slice(0, 10);
        const clave = `${normalizarNombre(r.nombre)}|${fecha}`;
        if (vistos.has(clave)) return false;
        vistos.add(clave);
        return true;
      })
      .map((r) => ({ ...r, fuente: (r.fuente as PodioDiaRow["fuente"] ?? "tier_1") }));
  } catch (e) {
    console.warn("[podio] no se pudieron cargar las horas diarias:", e);
    return [];
  }
};

/**
 * Foto SEMANAL por persona desde public.podio_semanal (RPC get_podio_semanal).
 *
 * Respaldo de la racha: el motor calcula las semanas desde las filas diarias
 * (lun→dom, 7 filas, sin solape — la misma fuente del total del mes) y solo
 * cae a esta tabla para semanas que las filas ya no cubren, validando que la
 * fila venga en la ventana corregida (inicio en lunes). Una fila vieja
 * dom→dom de 8 días se ignora: contaba dos veces la jornada del domingo.
 *
 * SECURITY DEFINER en la RPC (migración 20240101000056): podio_semanal tiene
 * RLS habilitado sin policies, así que un .from() con la clave anon devolvería
 * 0 filas sin error. Si la RPC no estuviera, se devuelve [] y el motor usa
 * solo el cálculo diario, que es la vía normal.
 *
 * OJO con el formato: devuelve UN jsonb (un array dentro de una fila), no un
 * table, porque PostgREST corta las respuestas en 1000 filas y 149 personas ×
 * 8 semanas las supera.
 */
export const fetchPodioSemanal = async (
  semanas = 8,
  nombre?: string
): Promise<PodioSemanalRow[]> => {
  if (!supabase) return [];

  try {
    const { data, error } = await supabase.rpc("get_podio_semanal", {
      p_semanas: semanas,
      p_nombre: nombre ?? null,
    });
    if (error) {
      console.warn("[podio] get_podio_semanal no disponible:", error.message);
      return [];
    }
    return desempaquetarRpc<PodioSemanalRow>(data, "get_podio_semanal");
  } catch (e) {
    console.warn("[podio] no se pudo cargar la foto semanal:", e);
    return [];
  }
};

/**
 * Agregado por semana del equipo (RPC get_podio_semanal_resumen). Alimenta el
 * encabezado de RachaResumen sin que el cliente sume 149 objetos de racha.
 */
export const fetchPodioSemanalResumen = async (
  semanas = 8
): Promise<PodioSemanalResumenRow[]> => {
  if (!supabase) return [];

  try {
    const { data, error } = await supabase.rpc("get_podio_semanal_resumen", {
      p_semanas: semanas,
    });
    if (error) {
      console.warn("[podio] get_podio_semanal_resumen no disponible:", error.message);
      return [];
    }
    return desempaquetarRpc<PodioSemanalResumenRow>(
      data,
      "get_podio_semanal_resumen"
    );
  } catch (e) {
    console.warn("[podio] no se pudo cargar el resumen semanal:", e);
    return [];
  }
};

/**
 * Las RPC que devuelven jsonb llegan como array plano (SETOF) o envueltas en
 * { <nombre_rpc>: [...] } según la versión de PostgREST. Cuando PostgREST envuelve
 * un jsonb en una fila, el resultado es [{ <nombre_rpc>: [...]} ]; cuando devuelve
 * SETOF, es directamente el array de filas. Se normalizan ambas formas.
 */
function desempaquetarRpc<T>(data: unknown, nombreRpc: string): T[] {
  if (Array.isArray(data)) {
    // PostgREST envuelve jsonb como [{ <func>: [...] }]: desempaquetar el primer
    // elemento si trae la clave del RPC.
    if (data.length > 0 && typeof data[0] === "object" && data[0] !== null && nombreRpc in (data[0] as object)) {
      const envuelto = (data[0] as Record<string, T[]>)[nombreRpc];
      return Array.isArray(envuelto) ? envuelto : [];
    }
    return data as T[];
  }
  if (data && typeof data === "object" && nombreRpc in (data as object)) {
    const envuelto = (data as Record<string, T[]>)[nombreRpc];
    return Array.isArray(envuelto) ? envuelto : [];
  }
  return [];
}
/**
 * Totales del mes por agente (RPC get_podio_mes).
 *
 * `mes` es 'YYYY-MM'. Si se omite, la RPC usa el mes corriente (Caracas). Se
 * pasa explícito para el archivo de un mes pasado (`?noviembre2026`), que debe
 * leer los totales de ESE mes y no los del corriente.
 */
export const fetchPodioMes = async (mes?: string | null): Promise<PodioMesRow[]> => {
  if (!supabase) return [];

  try {
    const args = mes ? { p_mes: `${mes}-01` } : {};
    const { data, error } = await supabase.rpc("get_podio_mes", args);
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

/**
 * Lee las fichas de calidad de public.empowerlink_calidad (aviso_cliente,
 * categoria, detalle_mejora, etc.) una por miembro del equipo.
 *
 * El scraper unificado las escribe con upsertPorLotes('empowerlink_calidad',
 * fichas, 'data_id'). Al igual que las otras tablas con RLS sin políticas de
 * lectura para el rol anon, se lee vía RPC SECURITY DEFINER.
 * Se espera una RPC llamada `get_podio_calidad` que devuelva un jsonb array.
 * Si no existe, se devuelve [] y la UI simplemente no muestra feedback de
 * calidad (no bloquea la carga).
 */
export const fetchCalidadFromSupabase = async (): Promise<CalidadFicha[]> => {
  if (!supabase) return [];

  try {
    const { data, error } = await supabase.rpc("get_podio_calidad");
    if (error) {
      console.warn("[podio] get_podio_calidad no disponible:", error.message);
      return [];
    }
    return desempaquetarRpc<CalidadFicha>(data, "get_podio_calidad");
  } catch (e) {
    console.warn("[podio] no se pudieron cargar las fichas de calidad:", e);
    return [];
  }
};

/**
 * Ajustes manuales del mes actual (zona Caracas) para todos los agentes, o
 * para un agente cuando se pasa p_nombre. Devuelve [] si la RPC no existe
 * (migracion 20260101000070 no aplicada aun), para no bloquear la carga.
 */
export const fetchAjustesManualesFromSupabase = async (): Promise<AjusteManual[]> => {
  if (!supabase) return [];

  try {
    const { data, error } = await supabase.rpc("get_podio_ajustes_manuales");
    if (error) {
      console.warn("[podio] get_podio_ajustes_manuales no disponible:", error.message);
      return [];
    }
    return (data || []) as AjusteManual[];
  } catch (e) {
    console.warn("[podio] no se pudieron cargar los ajustes manuales:", e);
    return [];
  }
};

/**
 * Ajustes manuales de un mes específico ('YYYY-MM') para el cálculo del tier
 * efectivo (utils/tierEstado.ts): un ajuste en horas del mes cerrado cuenta
 * para las 101h de cierre.
 *
 * La migración que agrega el parámetro p_mes (supabase/migrations/
 * 20261211000000_podio_tier_mes.sql) puede no estar aplicada: en ese caso
 * PostgREST responde error y devolvemos [] (se ignora el ajuste histórico,
 * que es raro). Sin p_mes la RPC sigue devolviendo el mes corriente.
 */
export const fetchAjustesManualesMes = async (mes: string): Promise<AjusteManual[]> => {
  if (!supabase || !mes) return [];

  try {
    const { data, error } = await supabase.rpc("get_podio_ajustes_manuales", {
      p_mes: mes,
    });
    if (error) {
      // Sin p_mes (migración pendiente) o RPC ausente: no bloquear la carga.
      return [];
    }
    return (data || []) as AjusteManual[];
  } catch (e) {
    console.warn("[podio] ajustes manuales del mes", mes, "no disponibles:", e);
    return [];
  }
};

/**
 * Tier efectivo calculado en la BD para un rango de meses ('YYYY-MM' a
 * 'YYYY-MM'), fila por mes y persona (public.podio_tier_mes, migración
 * 20261211000000_podio_tier_mes.sql + cron del día 1).
 *
 * Devuelve [] si la migración aún no se aplicó: el podio entonces resuelve el
 * tier localmente con resolverEstadoMes() y el resultado es el mismo.
 */
export const fetchPodioTierMes = async (
  desde: string,
  hasta: string
): Promise<PodioTierMesRow[]> => {
  if (!supabase) return [];

  try {
    const { data, error } = await supabase.rpc("get_podio_tier_mes", {
      p_desde: desde,
      p_hasta: hasta,
    });
    if (error) {
      console.warn("[podio] get_podio_tier_mes no disponible:", error.message);
      return [];
    }
    return (data || []) as PodioTierMesRow[];
  } catch (e) {
    console.warn("[podio] no se pudo cargar podio_tier_mes:", e);
    return [];
  }
};

/**
 * Snapshots diarios Tier 2 desde public.equipo_tier2_daily (RPC get_podio_tier2_daily).
 *
 * La tabla se alimenta con el cron tier2-sync-cron.sql que llama a la Edge
 * Function tier2-partner (sync), la cual consulta GET /api/v1/partner/contributors/daily
 * de Train Them AI y guarda los deltas diarios por email y fecha.
 *
 * Las filas se devuelven mapeadas a PodioDiaRow para que el motor de racha
 * (construirRachaDailyMap) las procese igual que las de Tier 1.
 *
 * `approved_hours` es signed (puede ser negativo si QC revierte horas) y es
 * el delta real del dia: se usa como `horas_del_dia` y `horas_aprobadas_dia`.
 * `pending_hours` se mapea a `qc_efectivo` para el desglose de QC.
 *
 * SECURITY DEFINER en la RPC (migracion 20261105000001): equipo_tier2_daily tiene
 * RLS habilitado sin policies, asi que se lee via RPC igual que daily_podio.
 */
export const fetchTier2DailyPodio = async (
  dias = DIAS_HISTORIAL_DAILY
): Promise<PodioDiaRow[]> => {
  if (!supabase) return [];

  try {
    const { data, error } = await supabase.rpc("get_podio_tier2_daily", { p_dias: dias });
    if (error) {
      console.warn("[podio] get_podio_tier2_daily no disponible:", error.message);
      return [];
    }
    const raw = desempaquetarRpc<Record<string, unknown>>(data, "get_podio_tier2_daily");
    // Blindaje anti-duplicados: la llave real de una fila Tier 2 es
    // (correo, fecha). Se procesa una sola vez aunque la RPC repita la fila.
    const vistos = new Set<string>();
    const salida: PodioDiaRow[] = [];
    for (const r of raw) {
      const fecha = String(r.fecha || "").slice(0, 10);
      const email = String(r.email || "").trim().toLowerCase();
      if (email && fecha) {
        const clave = `${email}|${fecha}`;
        if (vistos.has(clave)) continue;
        vistos.add(clave);
      }
      const approved = numRow(r.approved_hours);
      const pending = numRow(r.pending_hours);
      salida.push({
        nombre: String(r.nombre || ""),
        email: email || null,
        fecha,
        horas_del_dia: approved,
        qc_efectivo: pending,
        qc_ultima_fecha: null,
        horas_aprobadas_dia: approved,
        ventana_14d_calculada: null,
        dias_produccion_14d: null,
        mediana_activa_dia: null,
        mediana_equipo_dia: null,
        total_equipo_dia: null,
        rank_dia: null,
        es_provisional: false,
        fuente: "tier_2" as PodioDiaRow["fuente"],
      });
    }
    return salida;
  } catch (e) {
    console.warn("[podio] no se pudieron cargar las horas diarias Tier 2:", e);
    return [];
  }
};

function numRow(v: unknown): number {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
}

async function fetchEquipoFuenteDaily(
  rpcName: "get_podio_ttai_daily" | "get_podio_fieldmotion_daily",
  dias = DIAS_HISTORIAL_DAILY
): Promise<PodioEquipoFuenteDailyRow[]> {
  if (!supabase) return [];

  try {
    const { data, error } = await supabase.rpc(rpcName, { p_dias: dias });
    if (error) {
      console.warn(`[podio] ${rpcName} no disponible:`, error.message);
      return [];
    }
    const raw = desempaquetarRpc<Record<string, unknown>>(data, rpcName);
    const vistos = new Set<string>();
    const salida: PodioEquipoFuenteDailyRow[] = [];
    for (const r of raw) {
      const fecha = String(r.fecha || "").slice(0, 10);
      const email = String(r.email || "").trim().toLowerCase();
      if (!fecha || !email) continue;
      const clave = `${email}|${fecha}`;
      if (vistos.has(clave)) continue;
      vistos.add(clave);
      salida.push({
        nombre: r.nombre != null && String(r.nombre).trim() ? String(r.nombre).trim() : null,
        email,
        fecha,
        approved_seconds: numRow(r.approved_seconds),
        pending_seconds: numRow(r.pending_seconds),
        rejected_seconds: numRow(r.rejected_seconds),
        approved_hours: numRow(r.approved_hours),
        pending_hours: numRow(r.pending_hours),
        rejected_hours: numRow(r.rejected_hours),
        approved_count: Math.round(numRow(r.approved_count)),
        pending_count: Math.round(numRow(r.pending_count)),
        rejected_count: Math.round(numRow(r.rejected_count)),
        total_recordings: Math.round(numRow(r.total_recordings)),
        amount_usd: numRow(r.amount_usd),
        invite_code: r.invite_code != null ? String(r.invite_code) : null,
        organization: r.organization != null ? String(r.organization) : null,
      });
    }
    return salida;
  } catch (e) {
    console.warn(`[podio] no se pudieron cargar las horas diarias de ${rpcName}:`, e);
    return [];
  }
}

/** Resumen diario de public.equipo_ttai (API TTAI New Codes, por recorded_date). */
export const fetchTtaiDailyPodio = (dias = DIAS_HISTORIAL_DAILY) =>
  fetchEquipoFuenteDaily("get_podio_ttai_daily", dias);

/** Resumen diario de public.equipo_fieldmotion (solo lectura; 0 mientras esté vacío). */
export const fetchFieldmotionDailyPodio = (dias = DIAS_HISTORIAL_DAILY) =>
  fetchEquipoFuenteDaily("get_podio_fieldmotion_daily", dias);

/**
 * Roster de Train Them AI leido desde public.ttai_contributors (RPC
 * get_podio_ttai_contributors). Lo alimenta la Edge Function `tier2-partner`
 * cada hora (GitHub Action + cron de Supabase).
 *
 * Devuelve un mapa email (lowercase) -> {accepted, pending, rejected}.
 * Si la RPC o la tabla aun no existen, devuelve un mapa vacio y el Podio
 * simplemente no muestra la seccion de TTAI (no bloquea la carga).
 */
export const fetchTtapiContributorsFromSupabase = async (): Promise<
  Map<string, TtapiContributorTotals>
> => {
  const map = new Map<string, TtapiContributorTotals>();
  if (!supabase) return map;

  try {
    const { data, error } = await supabase.rpc("get_podio_ttai_contributors");
    if (error) {
      console.warn("[podio] get_podio_ttai_contributors no disponible:", error.message);
      return map;
    }
    const rows = desempaquetarRpc<Record<string, unknown>>(
      data,
      "get_podio_ttai_contributors"
    );
    for (const r of rows) {
      const email = String(r.email || "").trim().toLowerCase();
      if (!email) continue;
      map.set(email, {
        accepted: numRow(r.accepted_hours),
        pending: numRow(r.pending_hours),
        rejected: numRow(r.rejected_hours),
      });
    }
  } catch (e) {
    console.warn("[podio] no se pudo cargar el roster TTAI:", e);
  }
  return map;
};

/**
 * Clips rechazados de Train Them AI leidos desde
 * public.ttai_rejected_recordings (RPC get_podio_ttai_rejected).
 *
 * Devuelve un mapa email (lowercase) -> {clips, feedback_rejected}.
 */
export const fetchTtapiRejectedFromSupabase = async (): Promise<
  Map<string, TtapiRejectedEntry>
> => {
  const map = new Map<string, TtapiRejectedEntry>();
  if (!supabase) return map;

  try {
    const { data, error } = await supabase.rpc("get_podio_ttai_rejected");
    if (error) {
      console.warn("[podio] get_podio_ttai_rejected no disponible:", error.message);
      return map;
    }
    const rows = desempaquetarRpc<Record<string, unknown>>(data, "get_podio_ttai_rejected");
    for (const r of rows) {
      const email = String(r.email || "").trim().toLowerCase();
      if (!email) continue;
      const entry = map.get(email) || { clips: [], feedback_rejected: null };
      entry.clips.push({
        recording_id: String(r.recording_id || ""),
        file_name: String(r.file_name || ""),
        duration_seconds:
          r.duration_seconds != null ? numRow(r.duration_seconds) : null,
        duration_hours: r.duration_hours != null ? numRow(r.duration_hours) : null,
        rejection_reason: (r.rejection_reason as string | null) ?? null,
        rejection_code: (r.rejection_code as string | null) ?? null,
        reviewed_at: (r.reviewed_at as string | null) ?? null,
      });
      const reason = (r.rejection_reason as string | null) ?? null;
      if (reason && !entry.feedback_rejected) entry.feedback_rejected = reason;
      map.set(email, entry);
    }
  } catch (e) {
    console.warn("[podio] no se pudieron cargar los clips rechazados TTAI:", e);
  }
  return map;
};



/**
 * Excepciones de pago del mes configuradas en Supabase
 * (public.pagos_override_mensuales via RPC get_podio_pago_overrides).
 *
 * Devuelve un mapa nombre-normalizado -> override. La RPC solo trae el mes
 * calendario actual (America/Caracas): la excepcion deja de aplicar sola al
 * cambiar de mes. No toca horas ni al resto del equipo.
 */
export const fetchPagoOverridesFromSupabase = async (): Promise<
  Map<string, PagoOverride>
> => {
  const map = new Map<string, PagoOverride>();
  if (!supabase) return map;

  try {
    const { data, error } = await supabase.rpc("get_podio_pago_overrides");
    if (error) {
      console.warn("[podio] get_podio_pago_overrides no disponible:", error.message);
      return map;
    }
    const rows = desempaquetarRpc<PagoOverride>(data, "get_podio_pago_overrides");
    for (const row of rows) {
      if (!row?.nombre) continue;
      map.set(normalizarNombre(row.nombre), row);
    }
  } catch (e) {
    console.warn("[podio] no se pudieron cargar los overrides de pago:", e);
  }
  return map;
};

/**
 * Ultimo reporte EoD guardado por el panel EoD (RPC get_podio_eod).
 *
 * La RPC resuelve el agente por nombre canonico y/o por los correos conocidos
 * del roster fusionado (p_emails), porque `agente_nombre` puede venir NULL
 * cuando el correo de Minute no coincide con equipo_empowerlink.email.
 * Devuelve null si el agente aun no tiene reportes o si la RPC no existe.
 */
export const fetchEodFromSupabase = async (
  nombre: string,
  emails: string[] = []
): Promise<EodSnapshot | null> => {
  if (!supabase || !nombre) return null;

  try {
    const limpios = emails
      .map((e) => String(e || "").trim().toLowerCase())
      .filter(Boolean);
    const { data, error } = await supabase.rpc("get_podio_eod", {
      p_nombre: nombre,
      p_emails: limpios,
    });
    if (error) {
      console.warn("[podio] get_podio_eod no disponible:", error.message);
      return null;
    }
    return unwrapEodSnapshot(data);
  } catch (e) {
    console.warn("[podio] no se pudo cargar el ultimo reporte EoD:", e);
    return null;
  }
};

export interface MinuteMonthSummary {
  recorded_hours: number;
  approved_hours: number;
  rejected_hours: number;
  pending_hours: number;
  synced_at: string;
}

export async function fetchMinuteMonth(nombre: string, mes: string): Promise<MinuteMonthSummary | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("get_podio_minute_month", {
    p_nombre: nombre,
    p_mes: `${mes}-01`,
  });
  if (error) return null;
  return desempaquetarRpc<MinuteMonthSummary>(data, "get_podio_minute_month")[0] ?? null;
}

/** La RPC devuelve un jsonb (objeto), a veces envuelto por PostgREST. */
function unwrapEodSnapshot(data: unknown): EodSnapshot | null {
  let value: unknown = data;
  if (Array.isArray(value)) {
    if (value.length === 0) return null;
    value = value[0];
  }
  if (
    value &&
    typeof value === "object" &&
    "get_podio_eod" in (value as Record<string, unknown>)
  ) {
    value = (value as Record<string, unknown>).get_podio_eod;
    if (Array.isArray(value)) value = value[0];
  }
  if (!value || typeof value !== "object") return null;
  const snap = value as EodSnapshot;
  return snap.fecha ? snap : null;
}

/**
 * Horas EoD por dia en un rango arbitrario (RPC get_podio_eod_semana).
 *
 * La RPC ya es genérica: el nombre histórico `_semana` viene de su primer uso
 * (la rejilla semanal), pero acepta cualquier `p_desde`/`p_hasta`. El libro
 * mayor del mes la reutiliza con el rango mensual para no crear otra fuente de
 * verdad. Devuelve [] si la RPC no existe o falla.
 */
export const fetchEodRangoFromSupabase = async (
  nombre: string,
  emails: string[] = [],
  desde: string,
  hasta: string
): Promise<EodSemanaDia[]> => {
  if (!supabase || !nombre) return [];

  try {
    const limpios = emails
      .map((e) => String(e || "").trim().toLowerCase())
      .filter(Boolean);
    const { data, error } = await supabase.rpc("get_podio_eod_semana", {
      p_nombre: nombre,
      p_emails: limpios,
      p_desde: desde,
      p_hasta: hasta,
    });
    if (error) {
      console.warn("[podio] get_podio_eod_semana no disponible:", error.message);
      return [];
    }
    return desempaquetarRpc<EodSemanaDia>(data, "get_podio_eod_semana").filter(
      (d) => d && typeof d.fecha === "string"
    );
  } catch (e) {
    console.warn("[podio] no se pudieron cargar las horas EoD del rango:", e);
    return [];
  }
};

/**
 * Horas EoD por dia de la semana en curso. Alias de `fetchEodRangoFromSupabase`
 * con el rango explícito de la rejilla semanal.
 */
export const fetchEodSemanaFromSupabase = async (
  nombre: string,
  emails: string[] = [],
  desde: string,
  hasta: string
): Promise<EodSemanaDia[]> => fetchEodRangoFromSupabase(nombre, emails, desde, hasta);
