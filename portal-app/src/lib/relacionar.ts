import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabaseClient';

/** Cuenta creada con sufijo en /aitrainer/create-account que falta marcar. */
export interface CasoRelacionar {
  id: string;
  email_base: string;
  email_nuevo: string;
  org: string;
  org_titulo: string | null;
  podio_agent: string | null;
  created_at: string;
}

export interface Relacionar {
  casos: CasoRelacionar[];
  cargando: boolean;
  error: unknown;
  recargar: () => Promise<void>;
  marcar: (id: string) => Promise<void>;
}

/**
 * Casos pendientes de "Relacionar". Una sola lista para el contador del menú y
 * el panel; se refresca al volver a la pestaña y cada minuto.
 */
export function useRelacionar(activo: boolean): Relacionar {
  const [casos, setCasos] = useState<CasoRelacionar[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const recargar = useCallback(async () => {
    const { data, error: rpcError } = await supabase.rpc('get_minute_relacionar');
    setCargando(false);
    setError(rpcError);
    if (!rpcError) setCasos((data as CasoRelacionar[] | null) ?? []);
  }, []);

  const marcar = useCallback(async (id: string) => {
    const { error: rpcError } = await supabase.rpc('minute_marcar_relacionado', { p_id: id });
    if (rpcError) throw rpcError;
    setCasos((prev) => prev.filter((c) => c.id !== id));
  }, []);

  useEffect(() => {
    if (!activo) return;
    const cargar = () => void recargar();
    cargar();
    const intervalo = window.setInterval(() => {
      if (document.visibilityState === 'visible') cargar();
    }, 60_000);
    window.addEventListener('focus', cargar);
    return () => {
      window.clearInterval(intervalo);
      window.removeEventListener('focus', cargar);
    };
  }, [activo, recargar]);

  return { casos, cargando, error, recargar, marcar };
}
