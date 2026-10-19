/// <reference types="vite/client" />
import { createClient } from "@supabase/supabase-js";
import type { AsesorRow } from "./types";

const SUPABASE_URL = import.meta.env?.VITE_SUPABASE_URL || process.env.VITE_SUPABASE_URL || "";
const SUPABASE_ANON_KEY =
  import.meta.env?.VITE_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || "";

/**
 * El panel es una pagina PUBLICA: lee con la clave anon, igual que hacen
 * `podio_hoy` y el resto de portales del sitio. Para eso la tabla
 * `asesores_comerciales` tiene una politica SELECT publica de solo lectura
 * (ver supabase/migrations/20240101000065_create_asesores_comerciales.sql).
 */
export const supabase =
  SUPABASE_URL && SUPABASE_ANON_KEY
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

export const TABLA = "asesores_comerciales";

const COLUMNAS =
  "asesor,asesor_email,asesor_nombre,empresa_nombre,row_type,fecha," +
  "horas,horas_aprobadas,personas,nombre,horas_rechazadas,horas_en_espera,ajuste_manual_minutos," +
  "falta_capacitacion,falta_examen,falta_firma,falta_datos_bancarios," +
  "horas_totales,personas_total,faltan_capacitacion,faltan_examen," +
  "faltan_firma,faltan_datos_bancarios,scraped_at";

/** Todas las filas de un asesor. Sin `.limit()`: son pocas y hacen falta todas. */
export const fetchAsesor = async (asesor: string): Promise<AsesorRow[]> => {
  if (!supabase) {
    throw new Error("Faltan VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en .env");
  }
  const { data, error } = await supabase
    .from(TABLA)
    .select(COLUMNAS)
    .eq("asesor", asesor)
    .order("fecha", { ascending: false, nullsFirst: false });
  if (error) throw error;
  return (data || []) as unknown as AsesorRow[];
};

/** Asesores que ya tienen datos, para el selector cuando no viene ?asesor. */
export const fetchAsesores = async (): Promise<string[]> => {
  if (!supabase) return [];
  const { data, error } = await supabase.from(TABLA).select("asesor").limit(1000);
  if (error) {
    console.error("[empresas] lista de asesores:", error.message);
    return [];
  }
  return [...new Set((data || []).map((r) => r.asesor as string).filter(Boolean))].sort();
};
