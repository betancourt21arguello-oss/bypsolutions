import { createClient } from "@supabase/supabase-js";
import { ComercioRow } from "./types";

/// <reference types="vite/client" />

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "";
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || "";

export const supabase =
  SUPABASE_URL && SUPABASE_ANON_KEY
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

export interface ComercioFilters {
  empresa?: string;
  medida?: "prod" | "apr";
  dias?: number;
}

function hoyCaracas(ahora = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Caracas",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(ahora);
}

function fechaHaceDias(dias: number): string {
  const d = new Date();
  d.setDate(d.getDate() - dias);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Caracas",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/**
 * Lee filas de public.podio_comercios.
 *
 * El scraper unificado (D:\sincronizador\unified_scraper.js) escribe en esta
 * tabla con upsert por lotes cada vez que ejecuta procesarComercios():
 *   - vista = 'empresa', medida = 'prod'  (Producidas)
 *   - vista = 'empresa', medida = 'apr'   (Aprobadas)
 * Clave primaria: (fecha, nombre, vista, medida) - conserva histórico día a día.
 *
 * La tabla tiene RLS habilitada sin politica de lectura para el rol anon, por
 * lo que un .from() directo con la clave anon devuelve 0 filas sin error. Se
 * lee PRIMARIO via la RPC SECURITY DEFINER `get_podio_comercios` (creada en
 * la migracion 0057), que saltea RLS al ejecutarse con privilegios del dueño.
 * Si la RPC no existe, se cae al .from() directo (devuelve [] sin bloquear).
 */
export const fetchComerciosRows = async (
  filtros: ComercioFilters = {}
): Promise<ComercioRow[]> => {
  if (!supabase) {
    throw new Error(
      "Faltan variables VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en .env"
    );
  }

  const medida = filtros.medida ?? "prod";
  const dias = filtros.dias ?? 14;
  const empresa = filtros.empresa;

  try {
    const { data, error } = await supabase.rpc("get_podio_comercios", {
      p_empresa: empresa ?? null,
      p_medida: medida,
      p_dias: dias,
    });
    if (error) {
      console.warn(
        "[podio-empresas] get_podio_comercios RPC no disponible, cayendo a .from():",
        error.message
      );
      return fetchComerciosDirecto({ empresa, medida, dias });
    }
    return desempaquetarRpc<ComercioRow>(data, "get_podio_comercios");
  } catch (e) {
    console.warn("[podio-empresas] RPC falló, cayendo a .from():", e);
    return fetchComerciosDirecto({ empresa, medida, dias });
  }
};

async function fetchComerciosDirecto(filtros: {
  empresa?: string;
  medida: "prod" | "apr";
  dias: number;
}): Promise<ComercioRow[]> {
  if (!supabase) return [];

  const medida = filtros.medida;
  const dias = filtros.dias;
  const empresa = filtros.empresa;
  const desde = fechaHaceDias(dias);

  try {
    let query = supabase
      .from("podio_comercios")
      .select("*")
      .eq("vista", "empresa")
      .eq("medida", medida)
      .gte("fecha", desde)
      .order("fecha", { ascending: true });

    if (empresa) {
      query = query.eq("empresa", empresa);
    }

    const { data, error } = await query;
    if (error) {
      console.warn("[podio-empresas] lectura directa falló:", error.message);
      return [];
    }
    return (data || []) as ComercioRow[];
  } catch (e) {
    console.warn("[podio-empresas] error leyendo podio_comercios:", e);
    return [];
  }
}

function desempaquetarRpc<T>(data: unknown, nombreRpc: string): T[] {
  if (Array.isArray(data)) {
    if (
      data.length > 0 &&
      typeof data[0] === "object" &&
      data[0] !== null &&
      nombreRpc in (data[0] as object)
    ) {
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
 * Obtiene la lista de empresas únicas disponibles en podio_comercios
 * para poblar el dropdown del filtro.
 */
export const fetchEmpresasDisponibles = async (): Promise<string[]> => {
  if (!supabase) return [];

  try {
    const { data, error } = await supabase
      .from("podio_comercios")
      .select("empresa")
      .eq("vista", "empresa")
      .order("empresa", { ascending: true });

    if (error) return [];

    const unicas = new Set<string>();
    for (const row of data || []) {
      if (row.empresa) unicas.add(row.empresa);
    }
    return Array.from(unicas);
  } catch {
    return [];
  }
};

export { hoyCaracas };

export const TARIFA_EMPRESA = 3;
export const MONEDA = "USD";

/**
 * Lee filas de public.empowerlink_calidad (alertas de calidad de "Cómo va su gente").
 * Usa la RPC SECURITY DEFINER get_empowerlink_calidad (migracion 0062) para saltar RLS.
 * p_contexto filtra por contexto/empresa (ej: "ByP Solutions BPO", "Gente directa").
 */
export const fetchCalidadRows = async (
  contexto?: string,
  dias: number = 14
): Promise<any[]> => {
  if (!supabase) return [];

  try {
    const { data, error } = await supabase.rpc("get_empowerlink_calidad", {
      p_contexto: contexto ?? null,
      p_dias: dias,
    });
    if (error) {
      console.warn("[podio-empresas] get_empowerlink_calidad RPC falló:", error.message);
      return [];
    }
    return desempaquetarRpc<any>(data, "get_empowerlink_calidad");
  } catch (e) {
    console.warn("[podio-empresas] error leyendo empowerlink_calidad:", e);
    return [];
  }
};

/**
 * Obtiene los contextos (empresas) únicos disponibles en empowerlink_calidad
 * para poblar el filtro de calidad.
 */
export const fetchCalidadContextos = async (): Promise<string[]> => {
  if (!supabase) return [];

  try {
    const { data, error } = await supabase
      .from("empowerlink_calidad")
      .select("contexto")
      .order("contexto", { ascending: true });

    if (error) return [];

    const unicas = new Set<string>();
    for (const row of data || []) {
      if (row.contexto) unicas.add(row.contexto);
    }
    return Array.from(unicas);
  } catch {
    return [];
  }
};

/**
 * Ajuste manual de minutos para una persona del podio/empresas (mes actual,
 * zona Caracas). Lee todas las filas del mes actual de public.ajustes_manuales
 * via la RPC SECURITY DEFINER get_podio_ajustes_manuales.
 */
export interface AjusteManual {
  id: string;
  nombre: string;
  ajuste_manual_monto: number;
  ajuste_manual_minutos: number;
  ajuste_manual_concepto: string;
  ajuste_manual_fecha: string;
  created_at?: string;
  updated_at?: string;
}

export const fetchAjustesManuales = async (): Promise<AjusteManual[]> => {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase.rpc("get_podio_ajustes_manuales");
    if (error) {
      console.warn(
        "[podio-empresas] get_podio_ajustes_manuales no disponible:",
        error.message
      );
      return [];
    }
    return (data || []) as AjusteManual[];
  } catch (e) {
    console.warn("[podio-empresas] no se pudieron cargar los ajustes manuales:", e);
    return [];
  }
};

/**
 * Guarda (inserta o actualiza el mes actual) el ajuste manual de minutos de
 * una persona via la RPC SECURITY DEFINER guardar_ajuste_manual_podio.
 */
export const guardarAjusteManual = async (
  nombre: string,
  minutos: number,
  concepto = "Ajuste manual minutos (podio empresas)"
): Promise<{ ok: boolean; error?: string }> => {
  if (!supabase) {
    return { ok: false, error: "Faltan credenciales de Supabase" };
  }
  try {
    const { error } = await supabase.rpc("guardar_ajuste_manual_podio", {
      p_nombre: nombre,
      p_minutos: minutos,
      p_concepto: concepto,
    });
    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: e.message || "Error guardando ajuste manual" };
  }
};

