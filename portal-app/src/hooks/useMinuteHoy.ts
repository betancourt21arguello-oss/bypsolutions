/**
 * ============================================================================
 * MINUTE HOY — lecturas de red (Panel / "Asesores Comerciales activos")
 * ============================================================================
 * Una sola lectura, degradando en vez de romper: si get_minute_dia falla o no
 * está la migración, el panel sigue mostrando los asesores SIN la línea de
 * Minute en vez de desaparecer. Es el mismo criterio que useLoginHoy.
 *
 * Patrón copiado de useLoginHoy.ts:148-176.
 *
 * La fecha se calcula en CADA reload, no al montar: alguien que abre el panel a
 * las 11pm y lo mira a las 8am tiene que ver el resumen de HOY, no el de
 * ayer.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './useSupabaseAuth';
import { claveCaracas } from '../lib/racha';
import { num, type MinuteDia } from '../lib/minute';

export interface MinuteHoyData {
  /** 'YYYY-MM-DD' (Caracas) del día que se leyó. */
  fecha: string;
  /** Filas de Minute de ese día. */
  filas: MinuteDia[];
  /**
   * false si get_minute_dia no respondió: entonces NO hay dato de Minute y
   * hay que decirlo, no pintar ceros.
   */
  ok: boolean;
}

/**
 * Las RPC que devuelven jsonb llegan como array plano o envueltas en
 * { <nombre_rpc>: [...] } según la versión de PostgREST. Copiado de
 * aitrainer/informediario/src/supabase.ts:23-30.
 */
function desempaquetarRpc<T>(data: unknown, nombreRpc: string): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === 'object' && nombreRpc in (data as object)) {
    const envuelto = (data as Record<string, T[]>)[nombreRpc];
    return Array.isArray(envuelto) ? envuelto : [];
  }
  return [];
}

/**
 * Normaliza la fila cruda a MinuteDia.
 *
 * Todo pasa por num(): las columnas numeric de Postgres pueden llegar como
 * texto según cómo las serialice PostgREST, y un `undefined` pintado en la
 * tarjeta se lee como un dato roto.
 */
function normalizar(f: Record<string, unknown>): MinuteDia {
  return {
    posicion: num(f.posicion),
    user_label: (f.user_label as string) ?? null,
    organizacion: (f.organizacion as string) ?? null,
    video_date: (f.video_date as string) ?? '',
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
  };
}

/**
 * `get_minute_dia(p_fecha)` es SECURITY DEFINER porque minute_scrapper tiene
 * RLS sin policies para anon/authenticated (migración ...061). Con la sesión de
 * portal-app (`authenticated`) tampoco hay lectura directa: va por RPC.
 */
async function fetchMinute(fecha: string): Promise<{ filas: MinuteDia[]; ok: boolean }> {
  try {
    const { data, error } = await supabase.rpc('get_minute_dia', { p_fecha: fecha });
    if (error) {
      console.warn('[minute] get_minute_dia no disponible:', error.message);
      return { filas: [], ok: false };
    }
    const crudas = desempaquetarRpc<Record<string, unknown>>(data, 'get_minute_dia');
    return { filas: crudas.map(normalizar), ok: true };
  } catch (e) {
    console.warn('[minute] no se pudo leer la actividad de Minute:', e);
    return { filas: [], ok: false };
  }
}

export function useMinuteHoy() {
  const [data, setData] = useState<MinuteHoyData>(() => ({
    fecha: claveCaracas(new Date()),
    filas: [],
    ok: false,
  }));
  const [loading, setLoading] = useState(true);
  const timerRef = useRef<number | null>(null);

  const reload = useCallback(async () => {
    const fecha = claveCaracas(new Date());
    setLoading(true);
    try {
      const r = await fetchMinute(fecha);
      // Un día sin actividad devuelve [] con ok=true. Eso NO es lo mismo que
      // fallar: [] significa "hoy nadie subió videos", y el panel lo dice.
      setData({ fecha, filas: r.filas, ok: r.ok });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  // Vigilancia del cambio de día (no del de reloj): solo al pasar la medianoche
  // de Caracas se vuelve a pedir el resumen.
  useEffect(() => {
    const check = () => {
      if (claveCaracas(new Date()) !== data.fecha) reload();
    };
    const INTERVALO_MS = 60_000;
    timerRef.current = window.setInterval(check, INTERVALO_MS) as unknown as number;
    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
    };
  }, [data.fecha, reload]);

  return { data, loading, reload };
}
