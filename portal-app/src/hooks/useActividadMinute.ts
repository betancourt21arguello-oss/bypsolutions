// Carga la actividad de Minute de los últimos `DIAS` días (una llamada a
// `get_minute_login_dia` por fecha, en paralelo) y la convierte en un mapa
// nombre-normalizado → ActividadAgente para el roster indicado.
//
// El resultado se cachea a nivel de módulo (5 minutos y siempre re-fetch al
// cambiar el día operativo) para que el Panel y la vista Global compartan la
// misma lectura sin duplicar 15 llamadas RPC.
import { useEffect, useMemo, useState } from 'react';
import { supabase } from './useSupabaseAuth';
import { claveCaracas, sumarDias } from '../lib/racha';
import {
  computeActividad,
  type ActividadAgente,
  type FilaMinuteDia,
} from '../lib/actividad';

export const DIAS_ACTIVIDAD = 15;

interface CacheEntry {
  dia: string;
  ts: number;
  filas: FilaMinuteDia[];
}

const TTL_MS = 5 * 60_000;
let cache: CacheEntry | null = null;
let enCurso: Promise<FilaMinuteDia[]> | null = null;

function desempaquetar(data: unknown, fn: string): any[] {
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object') {
    const envuelto = (data as Record<string, unknown>)[fn];
    if (Array.isArray(envuelto)) return envuelto;
  }
  return [];
}

/** Lee (con cache compartido) las últimas `dias` fechas de Minute. */
export async function fetchActividad(dias: number): Promise<FilaMinuteDia[]> {
  const ahora = new Date();
  const hoyKey = claveCaracas(ahora);
  const vivo = cache && cache.dia === hoyKey && Date.now() - cache.ts < TTL_MS;
  if (vivo) return cache!.filas;
  if (enCurso) return enCurso;

  const fechas: string[] = [];
  for (let i = dias - 1; i >= 0; i--) fechas.push(sumarDias(hoyKey, -i));

  enCurso = (async () => {
    try {
      const resultados = await Promise.all(
        fechas.map(async (fecha) => {
          try {
            const { data, error } = await supabase.rpc('get_minute_login_dia', {
              p_fecha: fecha,
            });
            if (error) {
              console.warn('[actividad] get_minute_login_dia', fecha, error.message);
              return [] as FilaMinuteDia[];
            }
            return desempaquetar(data, 'get_minute_login_dia').map((r: any): FilaMinuteDia => ({
              fecha: String(r.fecha ?? fecha).slice(0, 10),
              nombre: String(r.agente_nombre ?? ''),
              minutos: Number(r.minutos ?? 0) || 0,
              logged_in: r.logged_in === true,
              confiable: r.confiable !== false,
            }));
          } catch (e) {
            console.warn('[actividad] get_minute_login_dia', fecha, e);
            return [] as FilaMinuteDia[];
          }
        }),
      );
      const filas = resultados.flat();
      cache = { dia: hoyKey, ts: Date.now(), filas };
      return filas;
    } finally {
      enCurso = null;
    }
  })();
  return enCurso;
}

export interface UseActividadMinute {
  actividad: Map<string, ActividadAgente>;
  loading: boolean;
  /** true si al menos una fecha trajo filas (hay cobertura de Minute). */
  ok: boolean;
}

/**
 * @param nombres roster a indexar. El array puede ser nuevo en cada render:
 *                se usa su contenido (join) como dependencia estable.
 */
export function useActividadMinute(nombres: readonly string[]): UseActividadMinute {
  const [filas, setFilas] = useState<FilaMinuteDia[]>([]);
  const [loading, setLoading] = useState(true);
  const [ok, setOk] = useState(false);

  useEffect(() => {
    let vivo = true;
    fetchActividad(DIAS_ACTIVIDAD)
      .then((f) => {
        if (!vivo) return;
        setFilas(f);
        setOk(f.length > 0);
        setLoading(false);
      })
      .catch((e) => {
        console.warn('[actividad] no se pudo cargar:', e);
        if (!vivo) return;
        setOk(false);
        setLoading(false);
      });
    return () => {
      vivo = false;
    };
  }, []);

  const firma = nombres.join('|');
  const actividad = useMemo(() => {
    const lista = firma ? firma.split('|') : [];
    return computeActividad(lista, filas);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firma, filas]);

  return { actividad, loading, ok };
}
