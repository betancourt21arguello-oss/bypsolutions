-- ============================================================================
-- Horas por MES CALENDARIO (cierre) para el selector de mes del portal.
--
-- Residencial (tipo = 'residencial'):
--   equipo_snapshot.horas_aprobadas es el ACUMULADO DEL MES al momento del
--   export (~01:13 Caracas). Se toma el MAX por agente de los snapshots con
--   fecha > día 1 del mes y <= día 1 del mes siguiente. El día 1 del mes M se
--   excluye porque puede traer todavía el cierre de M-1; el día 1 de M+1 se
--   incluye: si no hubo reset es el cierre de M, y si hubo reset su valor es
--   menor y el MAX lo ignora. El acumulado es monótono dentro del mes, así que
--   perder la fila del día 1 no pierde horas.
--   Los agentes se atribuyen al supervisor vía equipo_empowerlink (incluye
--   inactivados), así que agentes ya fuera del equipo vivo siguen apareciendo
--   mientras su fila exista.
--
-- Comercial (tipo = 'comercial'):
--   Misma regla que get_podio_comercios_asignados pero para el mes pedido:
--   SUM(horas_del_dia) medida 'apr' deduplicado por (empresa, asesor, fecha).
--   Una fila por comercio asignado al supervisor, con el total de su empresa.
-- ============================================================================

DROP FUNCTION IF EXISTS public.get_horas_mes(text, integer, integer);

CREATE FUNCTION public.get_horas_mes(
  p_supervisor_id text,
  p_anio          integer,
  p_mes           integer
)
RETURNS TABLE (
  tipo           text,
  nombre         text,
  empresa_id     text,
  horas          numeric,
  empresa_horas  numeric
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH m AS (
    SELECT make_date(p_anio, p_mes, 1) AS ini,
           (make_date(p_anio, p_mes, 1) + interval '1 month')::date AS fin
  ),
  equipo AS (
    SELECT DISTINCT lower(btrim(e.nombre)) AS clave
      FROM public.equipo_empowerlink e
     WHERE e.suppervisot_id::text = p_supervisor_id
       AND COALESCE(e.origen, 'equipo') <> 'apply'
       AND e.nombre IS NOT NULL
  ),
  snap AS (
    SELECT s.nombre,
           NULLIF(regexp_replace(replace(btrim(s.horas_aprobadas::text), ',', '.'),
                                 '[^0-9.\-]', '', 'g'), '')::numeric AS h
      FROM public.equipo_snapshot s, m
     WHERE s.fecha > m.ini
       AND s.fecha <= m.fin            -- incluye el día 1 del mes siguiente
       AND lower(btrim(s.nombre)) IN (SELECT clave FROM equipo)
  ),
  residencial AS (
    SELECT 'residencial'::text AS tipo,
           max(sn.nombre)      AS nombre,
           NULL::text          AS empresa_id,
           round(coalesce(max(sn.h), 0), 2) AS horas,
           NULL::numeric       AS empresa_horas
      FROM snap sn
     GROUP BY lower(btrim(sn.nombre))
  ),
  horas_asesor AS (
    SELECT d.empresa_id, d.nombre,
           round(coalesce(sum(d.horas_del_dia) FILTER (WHERE d.medida = 'apr'), 0), 2) AS horas_mes
      FROM (
        SELECT p.empresa_id, p.nombre, p.fecha, p.medida,
               max(p.horas_del_dia) AS horas_del_dia
          FROM public.podio_comercios p, m
         WHERE p.fecha >= m.ini
           AND p.fecha <  m.fin
         GROUP BY p.empresa_id, p.nombre, p.fecha, p.medida
      ) d
     GROUP BY d.empresa_id, d.nombre
  ),
  horas_empresa AS (
    SELECT h.empresa_id, round(sum(h.horas_mes), 2) AS total
      FROM horas_asesor h
     GROUP BY h.empresa_id
  ),
  asignados AS (
    SELECT a.nombre_comercio,
           (SELECT p.empresa_id FROM public.podio_comercios p
             WHERE p.nombre = a.nombre_comercio
             ORDER BY p.fecha DESC NULLS LAST, p.created_at DESC NULLS LAST
             LIMIT 1) AS empresa_id
      FROM public.podio_comercios_asignado a
     WHERE a.supervisor_id::text = p_supervisor_id
  ),
  comercial AS (
    SELECT 'comercial'::text,
           s.nombre_comercio,
           s.empresa_id,
           coalesce(ha.horas_mes, 0),
           coalesce(he.total, 0)
      FROM asignados s
      LEFT JOIN horas_asesor ha
             ON ha.empresa_id IS NOT DISTINCT FROM s.empresa_id
            AND ha.nombre = s.nombre_comercio
      LEFT JOIN horas_empresa he
             ON he.empresa_id IS NOT DISTINCT FROM s.empresa_id
  )
  SELECT * FROM residencial
  UNION ALL
  SELECT * FROM comercial;
$$;

GRANT EXECUTE ON FUNCTION public.get_horas_mes(text, integer, integer) TO anon, authenticated;

COMMENT ON FUNCTION public.get_horas_mes(text, integer, integer) IS
  'Horas de cierre de un mes calendario para un supervisor: residencial (max acumulado de equipo_snapshot en el mes + día 1 siguiente) y comercial (podio_comercios deduplicado por asesor/fecha, con total de empresa).';
