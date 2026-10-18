-- ============================================================================
-- Migration: get_podio_comercios_asignados incluye ajuste_manual_minutos
--
-- Extiende la RPC get_podio_comercios_asignados para que, además de las horas
-- del scraper (podio_comercios), devuelva también los minutos de ajuste manual
-- del mes actual (zona Caracas) de public.ajustes_manuales, vinculados por
-- nombre (nombre_comercio = ajustes_manuales.nombre).
--
-- Así el portal-app ("Asesores Comerciales activos") puede mostrar y sumar el
-- ajuste manual de minutos por asesor comercial.
-- ============================================================================

DROP FUNCTION IF EXISTS public.get_podio_comercios_asignados(uuid);

CREATE OR REPLACE FUNCTION public.get_podio_comercios_asignados(p_supervisor_id uuid)
RETURNS TABLE (
  nombre_comercio        text,
  supervisor_nombre      text,
  horas_del_dia          numeric,
  total_horas            numeric,
  promedio_14d           numeric,
  mejor_dia_horas        numeric,
  mejor_dia_fecha        date,
  dias_con_produccion    integer,
  empresa_id             text,
  fecha                  date,
  ajuste_manual_minutos  numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mes_inicio date := date_trunc('month', (now() AT TIME ZONE 'America/Caracas')::timestamp)::date;
  v_mes_fin    date := (date_trunc('month', (now() AT TIME ZONE 'America/Caracas')::timestamp) + interval '1 month')::date;
BEGIN
  RETURN QUERY
  SELECT
    a.nombre_comercio,
    a.supervisor_nombre,
    pc.horas_del_dia,
    pc.total_horas,
    pc.promedio_14d,
    pc.mejor_dia_horas,
    pc.mejor_dia_fecha,
    pc.dias_con_produccion,
    pc.empresa_id,
    pc.fecha,
    COALESCE(am.ajuste_manual_minutos, 0) AS ajuste_manual_minutos
  FROM public.podio_comercios_asignado a
  JOIN LATERAL (
    SELECT nombre, pc2.fecha AS fecha, pc2.created_at AS created_at, pc2.horas_del_dia, pc2.total_horas, pc2.promedio_14d,
           pc2.mejor_dia_horas, pc2.mejor_dia_fecha, pc2.dias_con_produccion, pc2.empresa_id
    FROM public.podio_comercios pc2
    WHERE pc2.nombre = a.nombre_comercio
    ORDER BY pc2.fecha DESC NULLS LAST, pc2.created_at DESC NULLS LAST
    LIMIT 1
  ) pc ON true
  LEFT JOIN LATERAL (
    SELECT am.ajuste_manual_minutos
    FROM public.ajustes_manuales am
    WHERE am.nombre = a.nombre_comercio
      AND am.ajuste_manual_fecha >= v_mes_inicio
      AND am.ajuste_manual_fecha < v_mes_fin
    ORDER BY am.ajuste_manual_fecha DESC NULLS LAST, am.created_at DESC NULLS LAST
    LIMIT 1
  ) am ON true
  WHERE a.supervisor_id = p_supervisor_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_podio_comercios_asignados(uuid) TO anon, authenticated;

COMMENT ON FUNCTION public.get_podio_comercios_asignados(uuid) IS
  'Devuelve los comercios asignados a un supervisor con su fila mas reciente de podio_comercios (horas hoy, total, promedio 14d, mejor dia, empresa) más el ajuste manual de minutos del mes actual (ajustes_manuales). SECURITY DEFINER: ejecutable por anon/authenticated. p_supervisor_id = id del supervisor en public.recruiters.';
