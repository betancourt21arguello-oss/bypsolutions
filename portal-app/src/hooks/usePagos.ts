/**
 * ============================================================================
 * PAGOS — lectura de red del chip "faltan datos de pago" (Panel / Mi equipo)
 * ============================================================================
 * Una sola lectura: `list_payment_methods`. El criterio de "falta" y el armado
 * del link viven en src/lib/pagos.ts (puro y testeado), acá solo se lee.
 *
 * Se lee con `p_only_pending: false` a propósito. Con `true` la RPC filtra
 * `status <> 'submitted'` (migración 00049:670) y entonces una persona que ya
 * envió sus datos desaparece del resultado: el panel la volvería a marcar como
 * "faltan datos de pago" justo cuando ya están resueltos. El chip se decide en
 * el cliente justamente para poder distinguir "no hay fila" de "hay fila
 * pendiente".
 *
 * Degrada en vez de romper, igual que useLoginHoy: si la RPC no responde se
 * avisa por consola y el chip no se pinta. Es la decisión correcta acá porque
 * marcar a todo el equipo con "faltan datos de pago" por un fallo de red sería
 * peor que no marcar a nadie.
 */

import { useCallback, useEffect, useState } from 'react';
import { supabase } from './useSupabaseAuth';
import type { PaymentMethodFila } from '../lib/pagos';

export interface PagosData {
  filas: PaymentMethodFila[];
  /** false si list_payment_methods no respondió: entonces no se pinta ningún chip. */
  ok: boolean;
}

/**
 * La RPC puede devolver jsonb como array plano o envuelto en
 * { <nombre_rpc>: [...] } según la versión de PostgREST. Mismo rodeo que
 * useLoginHoy.ts:49-56, para que el llamador no tenga que distinguirlo.
 */
function desempaquetarRpc<T>(data: unknown, nombreRpc: string): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === 'object' && nombreRpc in (data as object)) {
    const envuelto = (data as Record<string, T[]>)[nombreRpc];
    return Array.isArray(envuelto) ? envuelto : [];
  }
  return [];
}

async function fetchPaymentMethods(): Promise<{ filas: PaymentMethodFila[]; ok: boolean }> {
  try {
    const { data, error } = await supabase.rpc('list_payment_methods', {
      p_only_pending: false,
    });
    if (error) {
      console.warn('[pagos] list_payment_methods no disponible:', error.message);
      return { filas: [], ok: false };
    }
    return {
      filas: desempaquetarRpc<PaymentMethodFila>(data, 'list_payment_methods'),
      ok: true,
    };
  } catch (e) {
    console.warn('[pagos] no se pudieron leer los métodos de pago:', e);
    return { filas: [], ok: false };
  }
}

export function usePagos() {
  const [data, setData] = useState<PagosData>({ filas: [], ok: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchPaymentMethods();
      setData(res);
      setError('');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, loading, error, reload };
}