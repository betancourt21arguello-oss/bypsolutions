import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from './useSupabaseAuth';
import {
  computeActivacion,
  type ActivacionMiembro,
  type DiaActivacion,
  type MiembroConHoras,
} from '../lib/activacionAuto';

export interface ActivacionAutoData {
  activaciones: ActivacionMiembro[];
  loading: boolean;
  ok: boolean;
  error: string | null;
}

const DIAS_HISTORIAL = 30;

async function fetchDailyPodio(): Promise<DiaActivacion[]> {
  try {
    const { data, error } = await supabase.rpc('get_podio_daily', { p_dias: DIAS_HISTORIAL });
    if (error) {
      return [];
    }
    if (!data) return [];

    const raw: any[] = Array.isArray(data)
      ? data
      : Array.isArray((data as any)?.get_podio_daily)
        ? (data as any).get_podio_daily
        : [];

    return raw.map((f: any) => ({
      nombre: String(f.nombre ?? ''),
      fecha: String(f.fecha ?? '').slice(0, 10),
      horasDelDia: Number(f.horas_del_dia ?? 0) || 0,
    }));
  } catch {
    return [];
  }
}

export function useActivacionAuto(miembros: MiembroConHoras[] = []) {
  const [activaciones, setActivaciones] = useState<ActivacionMiembro[]>([]);
  const [loading, setLoading] = useState(true);
  const [ok, setOk] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // El padre puede pasar un array nuevo en cada render. Guardamos la version
  // mas reciente en un ref y usamos una firma estable como dependencia para no
  // re-lanzar get_podio_daily en bucle.
  const miembrosRef = useRef(miembros);
  miembrosRef.current = miembros;

  const firma = useMemo(
    () => miembros.map((m) => `${m.nombre}|${m.horasAprobadas ?? ''}`).join('~'),
    [miembros]
  );

  const reload = useCallback(async (): Promise<ActivacionMiembro[]> => {
    const actuales = miembrosRef.current;
    if (actuales.length === 0) {
      setActivaciones([]);
      setLoading(false);
      setOk(true);
      return [];
    }

    setLoading(true);
    setError(null);

    try {
      const filas = await fetchDailyPodio();
      const resultado = computeActivacion(actuales, filas);
      setActivaciones(resultado);
      setOk(true);
      return resultado;
    } catch (e: any) {
      setError(e?.message || 'Error al calcular activación automática');
      setActivaciones([]);
      setOk(false);
      return [];
    } finally {
      setLoading(false);
    }
  }, [firma]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { activaciones, loading, ok, error, reload };
}
