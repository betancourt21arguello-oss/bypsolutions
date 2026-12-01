/**
 * ============================================================================
 * LOGIN DE HOY — lecturas de red (Panel / Mi equipo)
 * ============================================================================
 * Dos lecturas, ambas degradando en vez de romper: si una falla se avisa por
 * consola y se sigue con la otra. El criterio de "entró hoy" y los contadores
 * NO viven aquí: están en src/lib/loginHoy.ts (puro y testeado).
 *
 * Patrón copiado de aitrainer/informediario/src/supabase.ts:60-84.
 *
 * El roster (regularTeam) y el global (useEquipoGlobal) los trae quien ya los
 * tiene: este hook solo lee los datos de HOY y los expone como Map indexados
 * por nombre normalizado, para que el cruce lo haga el consumidor.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './useSupabaseAuth';
import { normalizarNombre, parseHoras } from '../lib/racha';
import { claveDiaOperativo } from '../lib/loginHoy';

interface PodioHoyRow {
  nombre: string;
  horas_del_dia: number | string | null;
}

interface InformeDiaRow {
  agente: string;
  checkin_at?: string | null;
}

/**
 * Fila de public.get_minute_login_dia(p_fecha): el login automático contra la
 * API de Minute (segunda fuente). `confiable=false` significa que Minute no
 * respondió o la lectura fue parcial: esa fila NO se usa para pintar rojo.
 */
interface MinuteLoginRow {
  agente_nombre: string | null;
  logged_in: boolean;
  confiable: boolean;
  minutos: number | string | null;
  sesiones: number | string | null;
  checked_at?: string | null;
}

export interface LoginHoyData {
  /** 'YYYY-MM-DD' (día operativo de Caracas) del día que se leyó. */
  fecha: string;
  /** horas del día por nombre normalizado. */
  horasPorNombre: Map<string, number>;
  /** check-in de hoy por nombre normalizado. */
  checkinPorNombre: Map<string, boolean>;
  /** login automático confirmado por Minute, por nombre normalizado. */
  loginAutoPorNombre: Map<string, boolean>;
  /** false si get_informe_rango no respondió: entonces solo hay producción. */
  hayCheckins: boolean;
  /** false si get_minute_login_dia no respondió: no hay respaldo de Minute. */
  autoOk: boolean;
  /** Cuántas cuentas el chequeo automático confirmó con actividad hoy. */
  autoConLogin: number;
  /** Nombres normalizados presentes en al menos una de las tres fuentes. */
  vistos: Set<string>;
}

/**
 * Las RPC que devuelven jsonb llegan como array plano o envueltas en
 * { <nombre_rpc>: [...] } según la versión de PostgREST. Copiado de
 * aitrainer/informediario/src/supabase.ts:23-30 para que el llamador no tenga
 * que distinguirlo.
 */
function desempaquetarRpc<T>(data: unknown, nombreRpc: string): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === 'object' && nombreRpc in (data as object)) {
    const envuelto = (data as Record<string, T[]>)[nombreRpc];
    return Array.isArray(envuelto) ? envuelto : [];
  }
  return [];
}

function vacio(fecha: string, hayCheckins: boolean): LoginHoyData {
  return {
    fecha,
    horasPorNombre: new Map(),
    checkinPorNombre: new Map(),
    loginAutoPorNombre: new Map(),
    hayCheckins,
    autoOk: false,
    autoConLogin: 0,
    vistos: new Set(),
  };
}

/**
 * `podio_hoy` es una VISTA y se lee directo con la anon key (verificado en vivo
 * por informedediario el 2026-09-29). OJO: solo trae filas de HOY.
 */
async function fetchPodioHoy(): Promise<PodioHoyRow[]> {
  try {
    const { data, error } = await supabase
      .from('podio_hoy')
      .select('nombre,horas_del_dia')
      .limit(2000);
    if (error) {
      console.warn('[login-hoy] podio_hoy no disponible:', error.message);
      return [];
    }
    return (data || []) as PodioHoyRow[];
  } catch (e) {
    console.warn('[login-hoy] no se pudo leer podio_hoy:', e);
    return [];
  }
}

/**
 * Check-in de hoy, del parte guardado (public.informe_diario vía
 * get_informe_rango). Puede NO estar permitida para el rol autenticado: si
 * falla, el hook lo declara con `hayCheckins: false` y la tarjeta cuenta solo
 * producción, en vez de mentir.
 */
async function fetchCheckins(fecha: string): Promise<{ filas: InformeDiaRow[]; ok: boolean }> {
  try {
    const { data, error } = await supabase.rpc('get_informe_rango', {
      p_desde: fecha,
      p_hasta: fecha,
    });
    if (error) {
      console.warn('[login-hoy] get_informe_rango no disponible:', error.message);
      return { filas: [], ok: false };
    }
    return { filas: desempaquetarRpc<InformeDiaRow>(data, 'get_informe_rango'), ok: true };
  } catch (e) {
    console.warn('[login-hoy] no se pudo leer el parte de check-in:', e);
    return { filas: [], ok: false };
  }
}

/**
 * Segunda fuente: el chequeo automático que corre 2 veces al día contra la API
 * de Minute (functions/aitrainer/login/api). Va por RPC SECURITY DEFINER porque
 * minute_login_dia no tiene policies para anon/authenticated.
 */
async function fetchLoginMinute(
  fecha: string
): Promise<{ filas: MinuteLoginRow[]; ok: boolean }> {
  try {
    const { data, error } = await supabase.rpc('get_minute_login_dia', {
      p_fecha: fecha,
    });
    if (error) {
      console.warn('[login-hoy] get_minute_login_dia no disponible:', error.message);
      return { filas: [], ok: false };
    }
    return {
      filas: desempaquetarRpc<MinuteLoginRow>(data, 'get_minute_login_dia'),
      ok: true,
    };
  } catch (e) {
    console.warn('[login-hoy] no se pudo leer el login automático de Minute:', e);
    return { filas: [], ok: false };
  }
}

/**
 * La fecha se calcula en CADA reload, no en useState al montar:
 * informedediario/src/App.tsx:33 congela la fecha y deja la pantalla obsoleta al
 * día siguiente, que es exactamente el fallo a no copiar en un panel que se
 * consulta durante el turno.
 *
 * La fecha es el DÍA OPERATIVO de Venezuela (8:01 pm -> 8:00 pm), no el día
 * calendario: a las 8:30 pm los check-ins y el login automático ya pertenecen
 * al día siguiente, y el panel tiene que reflejarlo.
 *
 * Además refresca solo (sin cambiar de día ni recargar) cuando se cruza el
 * corte de las 8:01 pm o la medianoche: si no, alguien que abre el panel a las
 * 7pm y lo mira a las 9pm sigue viendo el resumen del día anterior.
 */
export function useLoginHoy() {
  const [data, setData] = useState<LoginHoyData>(() => vacio(claveDiaOperativo(new Date()), false));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const timerRef = useRef<number | null>(null);

  const reload = useCallback(async () => {
    const fecha = claveDiaOperativo(new Date());
    setLoading(true);
    try {
      const [podio, checkins, loginMinute] = await Promise.all([
        fetchPodioHoy(),
        fetchCheckins(fecha),
        fetchLoginMinute(fecha),
      ]);

      const horasPorNombre = new Map<string, number>();
      for (const r of podio) {
        const k = normalizarNombre(r.nombre);
        if (!k) continue;
        // `horas_del_dia` llega como number o string ("8.2"); parseHoras de
        // racha.ts es el parseador canónico del proyecto.
        horasPorNombre.set(k, parseHoras(r.horas_del_dia as string | null));
      }

      const checkinPorNombre = new Map<string, boolean>();
      for (const r of checkins.filas) {
        const k = normalizarNombre(r.agente);
        if (!k) continue;
        checkinPorNombre.set(k, Boolean(r.checkin_at));
      }

      // Solo las filas confiables aportan evidencia. Una fila con
      // confiable=false es un fallo de Minute, no un "no hizo login".
      const loginAutoPorNombre = new Map<string, boolean>();
      let autoConLogin = 0;
      for (const r of loginMinute.filas) {
        const k = normalizarNombre(r.agente_nombre ?? '');
        if (!k) continue;
        const confirmado = r.confiable !== false && r.logged_in === true;
        if (confirmado) {
          if (!loginAutoPorNombre.get(k)) autoConLogin++;
          loginAutoPorNombre.set(k, true);
        } else if (!loginAutoPorNombre.has(k)) {
          loginAutoPorNombre.set(k, false);
        }
      }

      const vistos = new Set<string>([
        ...horasPorNombre.keys(),
        ...checkinPorNombre.keys(),
        ...loginAutoPorNombre.keys(),
      ]);
      setData({
        fecha,
        horasPorNombre,
        checkinPorNombre,
        loginAutoPorNombre,
        hayCheckins: checkins.ok,
        autoOk: loginMinute.ok,
        autoConLogin,
        vistos,
      });
      setError('');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  // Vigilancia del cambio de día operativo (8:01 pm) y de la medianoche. No se
  // recarga cada minuto: solo cuando la etiqueta cambia.
  useEffect(() => {
    const check = () => {
      if (claveDiaOperativo(new Date()) !== data.fecha) reload();
    };
    const INTERVALO_MS = 60_000;
    timerRef.current = window.setInterval(check, INTERVALO_MS) as unknown as number;
    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
    };
  }, [data.fecha, reload]);

  return { data, loading, error, reload };
}