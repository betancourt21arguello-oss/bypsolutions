-- ============================================================================
-- Migration: RPC get_podio_comercios_asignados
--
-- Devuelve los comercios (filas mas recientes de podio_comercios por nombre)
-- asignados a un supervisor, para que el supervisor vea su produccion al entrar
-- al dashboard (@portal-app y @aitrainer/podio).
--
-- Patrón: SECURITY DEFINER (saltea RLS de podio_comercios, que no tiene
-- políticas de lectura para anon), search_path = public, grant a
-- anon + authenticated. Mismo patrón que get_equipo (migracion ...0023).
--
-- Columnas devueltas: nombre_comercio, supervisor_nombre, horas_del_dia,
-- total_horas, promedio_14d, mejor_dia_horas, mejor_dia_fecha,
-- dias_con_produccion, empresa_id, fecha (la de la fila mas reciente).
--
-- Nota: podio_comercios no tiene PK unica sobre (nombre, fecha); el RPC toma la
-- última fila por fecha DESC, created_at DESC LIMIT 1 (ver Migration B y notas
-- del plan).
-- ============================================================================

DROP FUNCTION IF EXISTS public.get_podio_comercios_asignados(uuid);

CREATE OR REPLACE FUNCTION public.get_podio_comercios_asignados(p_supervisor_id uuid)
RETURNS TABLE (
  nombre_comercio      text,
  supervisor_nombre    text,
  horas_del_dia        numeric,
  total_horas          numeric,
  promedio_14d         numeric,
  mejor_dia_horas      numeric,
  mejor_dia_fecha      date,
  dias_con_produccion  integer,
  empresa_id           uuid,
  fecha                date
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
    pc.fecha
  FROM public.podio_comercios_asignado a
  JOIN LATERAL (
    SELECT *
    FROM public.podio_comercios pc2
    WHERE pc2.nombre = a.nombre_comercio
    ORDER BY pc2.fecha DESC NULLS LAST, pc2.created_at DESC NULLS LAST
    LIMIT 1
  ) pc ON true
  WHERE a.supervisor_id = p_supervisor_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_podio_comercios_asignados(uuid) TO anon, authenticated;

COMMENT ON FUNCTION public.get_podio_comercios_asignados(uuid) IS
  'Devuelve los comercios asignados a un supervisor con su fila mas reciente de podio_comercios (horas hoy, total, promedio 14d, mejor dia, empresa). SECURITY DEFINER: ejecutable por anon/authenticated. p_supervisor_id = id del supervisor en public.recruiters.';
