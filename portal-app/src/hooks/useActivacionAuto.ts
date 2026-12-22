import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from './useSupabaseAuth';
import {
  computeActivacion,
  type ActivacionMiembro,
  type DiaActivacion,
  type MiembroConHoras,
} from '../lib/activacionAuto';
import { computeActividad, type FilaMinuteDia } from '../lib/actividad';
import { fetchActividad, DIAS_ACTIVIDAD } from './useActividadMinute';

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

/** Trae los últimos N días de `informediario_ttai` para complementar la activación de Tier 2. */
async function fetchDailyTTAI(dias: number): Promise<DiaActivacion[]> {
  try {
    const hasta = new Date();
    const desde = new Date(hasta);
    desde.setDate(desde.getDate() - dias + 1);
    const fmt = (d: Date) => d.toISOString().slice(0, 10);
    const { data, error } = await supabase.rpc('get_informediario_ttai', {
      p_desde: fmt(desde),
      p_hasta: fmt(hasta),
    });
    if (error) {
      console.warn('[activacion-auto] get_informediario_ttai:', error.message);
      return [];
    }
    if (!data) return [];
    const raw: any[] = Array.isArray(data)
      ? data
      : Array.isArray((data as any)?.get_informediario_ttai)
        ? (data as any).get_informediario_ttai
        : [];
    return raw.map((f: any) => ({
      nombre: String(f.nombre ?? ''),
      fecha: String(f.fecha ?? '').slice(0, 10),
      horasDelDia: (f.horas_enviadas ?? 0) > 0 ? Number(f.horas_enviadas) : (f.horas_aprobadas ?? 0) > 0 ? Number(f.horas_aprobadas) : Number(f.horas_del_dia ?? 0),
    }));
  } catch {
    return [];
  }
}

/** Combina dos arrays de DiaActivacion: los datos de TTAI sobreescriben los de Podio para el mismo (nombre, fecha). */
function mergeDailyData(podio: DiaActivacion[], ttai: DiaActivacion[]): DiaActivacion[] {
  const map = new Map<string, DiaActivacion>();
  for (const d of podio) map.set(`${d.nombre}|${d.fecha}`, d);
  for (const d of ttai) {
    if (d.horasDelDia > 0) map.set(`${d.nombre}|${d.fecha}`, d);
  }
  return [...map.values()];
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
      const [filasPodio, filasTTAI, filasMinute] = await Promise.all([
        fetchDailyPodio(),
        fetchDailyTTAI(DIAS_HISTORIAL),
        fetchActividad(DIAS_ACTIVIDAD).catch(() => [] as FilaMinuteDia[]),
      ]);
      const filas = mergeDailyData(filasPodio, filasTTAI);
      // Actividad de Minute (7/15 días): si hay cobertura, sus reglas mandan
      // sobre las de horas; sin cobertura se mantienen las de horas.
      const actividad = computeActividad(
        actuales.map((m) => m.nombre),
        filasMinute,
      );
      const resultado = computeActivacion(actuales, filas, new Date(), actividad);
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
