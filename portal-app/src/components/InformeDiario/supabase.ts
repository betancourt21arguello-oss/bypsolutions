import { supabase } from "../../lib/supabaseClient";
import { num } from "./lib/minute";
import type {
  AgenteRoster,
  InformeDiaRow,
  MinuteDiaRow,
  MinuteLoginRow,
  PodioDiaRow,
  PodioHoyRow,
} from "./types";

export { supabase };

function desempaquetarRpc<T>(data: unknown, nombreRpc: string): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === "object" && nombreRpc in (data as object)) {
    const envuelto = (data as Record<string, T[]>)[nombreRpc];
    return Array.isArray(envuelto) ? envuelto : [];
  }
  return [];
}

export const fetchRoster = async (): Promise<AgenteRoster[]> => {
  if (!supabase) {
    throw new Error("Faltan VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en .env");
  }
  const { data, error } = await supabase.rpc("get_informe_roster");
  if (error) throw error;
  return desempaquetarRpc<AgenteRoster>(data, "get_informe_roster");
};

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
    return (data || []) as unknown as PodioHoyRow[];
  } catch (e) {
    console.warn("[informe] no se pudo leer podio_hoy:", e);
    return [];
  }
};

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

export const fetchMinuteDia = async (
  fecha: string
): Promise<{ ok: boolean; filas: MinuteDiaRow[] }> => {
  if (!supabase) return { ok: false, filas: [] };
  try {
    const { data, error } = await supabase.rpc("get_minute_dia", { p_fecha: fecha });
    if (error) {
      console.warn("[informe] get_minute_dia no disponible:", error.message);
      return { ok: false, filas: [] };
    }
    const crudas = desempaquetarRpc<Record<string, unknown>>(data, "get_minute_dia");
    const filas = crudas.map((f) => ({
      posicion: num(f.posicion),
      user_label: (f.user_label as string) ?? null,
      organizacion: (f.organizacion as string) ?? null,
      video_date: (f.video_date as string) ?? "",
      minutos: num(f.minutos),
      sesiones: num(f.sesiones),
      videos: num(f.videos),
      aprobados: num(f.aprobados),
      flagged: num(f.flagged),
      bonus: num(f.bonus),
      tareas: num(f.tareas),
      minutos_video: num(f.minutos_video),
      calidad: (f.calidad as string) ?? null,
      logged_in_today: Boolean(f.logged_in_today),
      last_activity_at: (f.last_activity_at as string) ?? null,
    }));
    return { ok: true, filas };
  } catch (e) {
    console.warn("[informe] no se pudo leer la actividad de Minute:", e);
    return { ok: false, filas: [] };
  }
};

/**
 * Segunda fuente: login automático contra la API de Minute. Es independiente
 * del scraper horario; si no está disponible (migración sin aplicar), el
 * informe sigue funcionando con el scraper + check-in.
 */
export const fetchMinuteLoginDia = async (
  fecha: string
): Promise<{ ok: boolean; filas: MinuteLoginRow[] }> => {
  if (!supabase) return { ok: false, filas: [] };
  try {
    const { data, error } = await supabase.rpc("get_minute_login_dia", {
      p_fecha: fecha,
    });
    if (error) {
      console.warn("[informe] get_minute_login_dia no disponible:", error.message);
      return { ok: false, filas: [] };
    }
    return {
      ok: true,
      filas: desempaquetarRpc<MinuteLoginRow>(data, "get_minute_login_dia"),
    };
  } catch (e) {
    console.warn("[informe] no se pudo leer el login automático de Minute:", e);
    return { ok: false, filas: [] };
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

export const guardarCheckins = async (
  fecha: string,
  items: unknown[]
): Promise<ResumenGuardado> => {
  if (!supabase) throw new Error("Supabase no está configurado");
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

export const guardarJustificacion = async (
  fecha: string,
  agente: string,
  justificacion: string
): Promise<ResumenJustificacion> => {
  if (!supabase) throw new Error("Supabase no está configurado");
  const { data, error } = await supabase.rpc("set_informe_justificacion", {
    p_fecha: fecha,
    p_agente: agente,
    p_justificacion: justificacion,
  });
  if (error) throw error;
  return data as ResumenJustificacion;
};
