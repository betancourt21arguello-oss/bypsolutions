import { useCallback, useEffect, useState } from 'react';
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
      horasAprobadasDia:
        f.horas_aprobadas_dia == null ? null : Number(f.horas_aprobadas_dia) || 0,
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

  const reload = useCallback(async (): Promise<ActivacionMiembro[]> => {
    if (miembros.length === 0) {
      setActivaciones([]);
      setLoading(false);
      setOk(true);
      return [];
    }

    setLoading(true);
    setError(null);

    try {
      const filas = await fetchDailyPodio();
      const resultado = computeActivacion(miembros, filas);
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
  }, [miembros]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { activaciones, loading, ok, error, reload };
}
