-- ============================================================================
-- EoD Empresas: reflejar TODAS las empresas/cuentas activas (con o sin reporte)
-- ----------------------------------------------------------------------------
-- Problema: get_empresas_eod hacia INNER JOIN con eod_minute_residencial, asi
-- que una cuenta configurada en eod_agent_aliases (note LIKE 'empresa-%') no
-- aparecia en /aitrainer/empresas hasta tener filas diarias. Por eso faltaban
-- "Buen clima Caracas" (Juan Carlos Prado Music) y Juan Carlos Rodriguez
-- Marrero, aunque ya estan asignados a Francisco Campos.
--
-- Ademas se normalizan los nombres de empresa de las cuentas EoD para que
-- coincidan con podio_comercios:
--   * 'Juan Carlos Prado Music' -> 'Buen clima Caracas'
--   * 'MECA GARAGE'             -> 'MecaGarage'
--
-- Se cambia el INNER JOIN por CROSS JOIN rango + LEFT JOIN, de modo que cada
-- cuenta devuelve al menos una fila (fecha NULL, horas 0) cuando no tiene
-- reportes en el rango. El frontend ya agrupa por telefono/cuenta y muestra
-- el dispositivo como "Sin reporte".
--
-- Idempotente.
-- ============================================================================

BEGIN;

UPDATE public.eod_agent_aliases
   SET empresa = 'Buen clima Caracas'
 WHERE minute_email = 'juan.carlos5@empowerlinkbpo.net';

UPDATE public.eod_agent_aliases
   SET empresa = 'MecaGarage'
 WHERE lower(btrim(coalesce(empresa, ''))) = 'meca garage';

CREATE OR REPLACE FUNCTION public.get_empresas_eod(
  p_desde date DEFAULT NULL,
  p_hasta date DEFAULT NULL
)
RETURNS TABLE (
  minute_email          text,
  podio_agent           text,
  empresa               text,
  empresa_modo          text,
  telefono              text,
  supervisor_nombre     text,
  fecha                 date,
  horas_grabadas        numeric,
  horas_validas         numeric,
  horas_rechazadas      numeric,
  videos                integer,
  sesiones              integer,
  estado                text,
  horas_semana_snapshot numeric,
  horas_mes_snapshot    numeric,
  updated_at            timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH rango AS (
    SELECT coalesce(p_desde, (current_date - 62)) AS desde,
           coalesce(p_hasta, current_date)        AS hasta
  ),
  base AS (
    SELECT a.minute_email                                  AS email,
           coalesce(nullif(btrim(a.podio_agent), ''), a.minute_email) AS agente,
           a.note                                          AS modo,
           nullif(btrim(a.telefono), '')                   AS telefono,
           coalesce(
             nullif(btrim(a.empresa), ''),
             (
               SELECT p.empresa
                 FROM public.podio_comercios p
                WHERE btrim(coalesce(p.empresa, '')) <> ''
                  AND public._byp_norm2(p.nombre) = public._byp_norm2(a.podio_agent)
                ORDER BY p.fecha DESC NULLS LAST
                LIMIT 1
             )
           ) AS empresa_nombre
      FROM public.eod_agent_aliases a
     WHERE lower(btrim(coalesce(a.note, ''))) LIKE 'empresa-%'
  ),
  filas AS (
    SELECT b.email,
           b.agente,
           b.modo,
           b.telefono,
           b.empresa_nombre,
           s.fecha,
           coalesce(
             nullif(s.horas_grabadas, 0),
             s.minutos_grabados_exactos / 60.0,
             s.minutos_grabados / 60.0,
             0
           )::numeric AS grabadas,
           greatest(
             0,
             coalesce(
               nullif(s.horas_grabadas, 0),
               s.minutos_grabados_exactos / 60.0,
               s.minutos_grabados / 60.0,
               0
             ) - coalesce(s.minutos_rechazados, 0) / 60.0
           )::numeric AS validas,
           coalesce(s.minutos_rechazados, 0) / 60.0 AS rechazadas,
           coalesce(s.videos_subidos, 0)::integer  AS videos,
           coalesce(s.sesiones_grabadas, 0)::integer AS sesiones,
           coalesce(s.estado_aprobado_hoy, 'sin actividad') AS estado,
           s.horas_pagables_semana,
           s.horas_pagables_mes,
           s.updated_at
      FROM base b
      CROSS JOIN rango r
      LEFT JOIN public.eod_minute_residencial s
        ON lower(btrim(s.email_minute)) = lower(btrim(b.email))
       AND s.fecha >= r.desde
       AND s.fecha <= r.hasta
  )
  SELECT f.email,
         f.agente,
         f.empresa_nombre,
         f.modo,
         f.telefono,
         (
           SELECT asg.supervisor_nombre
             FROM public.podio_comercios_asignado asg
            WHERE public._byp_norm2(asg.nombre_comercio) = public._byp_norm2(f.agente)
            ORDER BY asg.created_at DESC
            LIMIT 1
         ) AS supervisor_nombre,
         f.fecha,
         round(f.grabadas, 2),
         round(f.validas, 2),
         round(f.rechazadas, 2),
         f.videos,
         f.sesiones,
         f.estado,
         f.horas_pagables_semana,
         f.horas_pagables_mes,
         f.updated_at
    FROM filas f
   ORDER BY f.telefono NULLS LAST, f.agente, f.fecha DESC NULLS LAST;
$$;

COMMENT ON FUNCTION public.get_empresas_eod(date, date) IS
  'Filas diarias EoD de los correos marcados como empresa (note LIKE empresa-%). Incluye telefono para agrupar cuentas que comparten dispositivo. Devuelve al menos una fila (fecha NULL, horas 0) por cuenta aunque no tenga reportes en el rango.';

GRANT EXECUTE ON FUNCTION public.get_empresas_eod(date, date) TO anon, authenticated;

COMMIT;

-- Verificacion
SELECT minute_email, podio_agent, empresa, telefono
  FROM public.eod_agent_aliases
 WHERE lower(btrim(coalesce(note, ''))) LIKE 'empresa-%'
 ORDER BY empresa, minute_email;
