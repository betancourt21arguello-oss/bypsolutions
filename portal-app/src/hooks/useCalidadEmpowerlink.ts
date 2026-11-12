/**
 * ============================================================================
 * CALIDAD EMPOWERLINK — feedback de calidad para supervisores (Mi equipo)
 * ============================================================================
 * Lee public.empowerlink_calidad donde notificado = false. El filtro por
 * supervisor (solo filas de su propio equipo, match exacto por nombre contra
 * public.equipo_empowerlink) se resuelve con RLS en el servidor, no en el
 * cliente: el frontend no necesita traer la lista de nombres del equipo.
 *
 * Degrada en vez de romper: si la lectura falla, se avisa por consola y no se
 * pinta ninguna alerta (es mejor no alertar que alertar a quien no le toca).
 *
 * `marcarNotificado(dataId)` llama a la RPC SECURITY DEFINER
 * `rpc_marcar_calidad_notificado`, que valida supervisor y pertenencia de
 * equipo antes de escribir. Si tiene éxito, la fila se elimina del estado
 * local para que desaparezca sin recargar.
 */

import { useCallback, useEffect, useState } from 'react';
import { supabase } from './useSupabaseAuth';

type Role = 'supervisor' | 'reclutador' | 'admin' | null;

export interface CalidadEmpowerlinkRow {
  data_id: string;
  nombre: string;
  categoria: string | null;
  avisos_numero: number | null;
  avisos_limite: number | null;
  aviso_expira: string | null;
  aviso_cliente: string | null;
  detalle_mejora: string | null;
  tendencia: string | null;
  contexto: string | null;
  html_crudo: string | null;
  creado_at: string | null;
  actualizado_at: string | null;
  notificado: boolean | null;
  notificado_at: string | null;
  notificado_by: string | null;
}

export interface UseCalidadEmpowerlinkReturn {
  calidad: CalidadEmpowerlinkRow[];
  loading: boolean;
  error: string | null;
  marcarNotificado: (dataId: string) => Promise<void>;
}

export function useCalidadEmpowerlink(
  recruiterId: string | undefined,
  role: Role | null,
): UseCalidadEmpowerlinkReturn {
  const [calidad, setCalidad] = useState<CalidadEmpowerlinkRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    // Solo supervisores ven esta sección: si no hay id ni rol de supervisor,
    // no se lee nada y no se pinta nada.
    if (!recruiterId || !recruiterId.trim() || (role !== 'supervisor' && role !== 'admin')) {
      setCalidad([]);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await supabase
        .from('empowerlink_calidad')
        .select('*')
        .eq('notificado', false)
        .order('creado_at', { ascending: false });

      if (err) throw err;
      setCalidad((data || []) as CalidadEmpowerlinkRow[]);
    } catch (e: any) {
      console.warn('[calidad-empowerlink] no se pudo leer:', e);
      setError(e.message || 'No se pudieron cargar las alertas de calidad');
      setCalidad([]);
    } finally {
      setLoading(false);
    }
  }, [recruiterId, role]);

  useEffect(() => {
    reload();
  }, [reload]);

  const marcarNotificado = useCallback(async (dataId: string) => {
    if (!dataId) return;
    // Solo supervisores y admins pueden llamar a esta RPC, comprobación previa para
    // evitar errores de permisos innecesarios.
    if (role !== 'supervisor' && role !== 'admin') {
      console.warn('[calidad-empowerlink] el usuario no tiene permiso para marcar como notificado, rol:', role);
      return;
    }
    const anterior = calidad;
    setCalidad(calidad.filter((c) => c.data_id !== dataId));
    try {
      const { error: err } = await supabase.rpc(
        'rpc_marcar_calidad_notificado',
        { p_data_id: dataId },
      );
      if (err) throw err;
    } catch (e: any) {
      // Revertir: la marca no se guardó, la fila debe volver a mostrarse.
      setCalidad(anterior);
      console.error('[calidad-empowerlink] no se pudo notificar:', e);
      alert(
        'No se pudo marcar como notificada. Revisa tu conexión e intentá de nuevo.',
      );
      throw e;
    }
  }, [calidad, role]);

  return { calidad, loading, error, marcarNotificado };
}
