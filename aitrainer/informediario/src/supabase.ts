/// <reference types="vite/client" />
import { createClient } from "@supabase/supabase-js";
import type {
  AgenteRoster,
  InformeDiaRow,
  PodioDiaRow,
  PodioHoyRow,
} from "./types";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "";
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || "";

export const supabase =
  SUPABASE_URL && SUPABASE_ANON_KEY
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

/**
 * Las RPC que devuelven jsonb llegan como array plano o envueltas en
 * { <nombre_rpc>: [...] } segun la version de PostgREST. Se normalizan aca para
 * que el llamador no tenga que distinguir (misma funcion que usa aitrainer/podio).
 */
function desempaquetarRpc<T>(data: unknown, nombreRpc: string): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === "object" && nombreRpc in (data as object)) {
    const envuelto = (data as Record<string, T[]>)[nombreRpc];
    return Array.isArray(envuelto) ? envuelto : [];
  }
  return [];
}

/**
 * Padron del informe: equipo_empowerlink completo, con el flag `elegible` y el
 * motivo de exclusion calculados en el servidor.
 *
 * Va por RPC y no por .from(): equipo_empowerlink tiene RLS y su unica politica
 * SELECT es TO authenticated, asi que con la clave anon un .from() devuelve 0
 * filas SIN error (el bug que dejo vacia la pagina del podio, ver migracion
 * 20240101000031).
 */
export const fetchRoster = async (): Promise<AgenteRoster[]> => {
  if (!supabase) {
    throw new Error("Faltan VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en .env");
  }
  const { data, error } = await supabase.rpc("get_informe_roster");
  if (error) throw error;
  return (data || []) as AgenteRoster[];
};

/**
 * Lo que hizo HOY cada agente, desde public.podio_hoy (VISTA).
 *
 * Esta SI se puede leer directo con la clave anon: verificado en vivo el
 * 2026-09-29 (HTTP 206, Content-Range 0-0/154). No se crea un RPC para
 * envolverla porque no agregaria ninguna seguridad.
 *
 * OJO: la vista solo trae filas de HOY (la fecha del ultimo snapshot). Para los
 * dias anteriores esta fetchPodioDaily().
 */
export const fetchPodioHoy = async (): Promise<PodioHoyRow[]> => {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase
      .from("podio_hoy")
      .select(
        "nombre,fecha,horas_del_dia,rank_dia,personas_activas_dia,mediana_equipo_dia," +
          "mediana_activa_dia,ratio_vs_mediana_activa_dia,delta_vs_mediana_dia," +
          "promedio_ventana_14d,promedio_periodo_sitio,ratio_periodo_sitio," +
          "clasificacion,es_provisional"
      )
      .limit(2000);
    if (error) {
      console.warn("[informe] podio_hoy no disponible:", error.message);
      return [];
    }
    // `as unknown` porque supabase-js no puede inferir el tipo de un .select()
    // con 14 columnas y sin el schema generado; lo que importa es que si hubo
    // error ya se salio arriba.
    return (data || []) as unknown as PodioHoyRow[];
  } catch (e) {
    console.warn("[informe] no se pudo leer podio_hoy:", e);
    return [];
  }
};

/**
 * Horas REALES por dia (public.v_daily_podio via get_podio_daily). Es lo que
 * permite medir la meta SEMANAL de 25h: podio_hoy solo habla de hoy.
 */
export const fetchPodioDaily = async (dias = 30): Promise<PodioDiaRow[]> => {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase.rpc("get_podio_daily", { p_dias: dias });
    if (error) {
      console.warn("[informe] get_podio_daily no disponible:", error.message);
      return [];
    }
    return desempaquetarRpc<PodioDiaRow>(data, "get_podio_daily");
  } catch (e) {
    console.warn("[informe] no se pudieron cargar las horas diarias:", e);
    return [];
  }
};

/**
 * Parte diario guardado (public.informe_diario via get_informe_rango), como UN
 * jsonb. Si fuera SETOF, PostgREST cortaria en 1000 filas y con 71 agentes x 15
 * dias (1065) los dias mas viejos desapareceran en silencio.
 */
export const fetchInformeRango = async (
  desde: string,
  hasta: string
): Promise<InformeDiaRow[]> => {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase.rpc("get_informe_rango", {
      p_desde: desde,
      p_hasta: hasta,
    });
    if (error) {
      console.warn("[informe] get_informe_rango no disponible:", error.message);
      return [];
    }
    return desempaquetarRpc<InformeDiaRow>(data, "get_informe_rango");
  } catch (e) {
    console.warn("[informe] no se pudo cargar el parte guardado:", e);
    return [];
  }
};

export interface ResumenGuardado {
  ok: boolean;
  fecha: string;
  guardados: number;
  ignorados: { entrada: string; motivo: string }[];
  detalle: {
    agente: string;
    horas_proyectadas: number | null;
    tareas_proyectadas: number | null;
  }[];
}

/**
 * Guarda los check-in pegados. El lote NO se aborta por un item malo: la base
 * descarta los nombres que no resuelve y los devuelve en `ignorados` con el
 * motivo, para poder avisarlo en pantalla sin perder los otros 9.
 */
export const guardarCheckins = async (
  fecha: string,
  items: unknown[]
): Promise<ResumenGuardado> => {
  if (!supabase) throw new Error("Supabase no esta configurado");
  const { data, error } = await supabase.rpc("upsert_informe_checkins", {
    p_fecha: fecha,
    p_items: items,
  });
  if (error) throw error;
  return data as ResumenGuardado;
};

export interface ResumenJustificacion {
  ok: boolean;
  fecha: string;
  agente: string;
  justificacion: string | null;
  justificacion_at: string | null;
}

/** Escribe la justificacion del dia. Texto vacio = borrar la justificacion. */
export const guardarJustificacion = async (
  fecha: string,
  agente: string,
  justificacion: string
): Promise<ResumenJustificacion> => {
  if (!supabase) throw new Error("Supabase no esta configurado");
  const { data, error } = await supabase.rpc("set_informe_justificacion", {
    p_fecha: fecha,
    p_agente: agente,
    p_justificacion: justificacion,
  });
  if (error) throw error;
  return data as ResumenJustificacion;
};

