-- ============================================================================
-- Podio -> EoD: unificacion de reportes cuando un agente tiene varios correos
-- ----------------------------------------------------------------------------
-- Si un agente reporta EoD desde varias cuentas de Minute, la ficha del Podio
-- debe sumar todas sus filas del mismo dia (no quedarse con la ultima ni con la
-- de mas horas). Lo mismo para la rejilla semanal.
-- ============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.get_podio_eod(
  p_nombre text,
  p_emails text[] DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $fn$
  WITH p AS (
    SELECT lower(btrim(coalesce(p_nombre, ''))) AS nombre
  ),
  emails AS (
    SELECT lower(btrim(e)) AS email
    FROM unnest(coalesce(p_emails, ARRAY[]::text[])) AS e
    WHERE btrim(coalesce(e, '')) <> ''

    UNION

    SELECT lower(btrim(a.minute_email))
    FROM public.eod_agent_aliases a, p
    WHERE lower(btrim(a.podio_agent)) = p.nombre
      AND btrim(coalesce(a.minute_email, '')) <> ''

    UNION

    SELECT lower(btrim(eq.email))
    FROM public.equipo_empowerlink eq, p
    WHERE lower(btrim(eq.nombre)) = p.nombre
      AND btrim(coalesce(eq.email, '')) <> ''

    UNION

    SELECT lower(btrim(eq.correo_institucional))
    FROM public.equipo_empowerlink eq, p
    WHERE lower(btrim(eq.nombre)) = p.nombre
      AND btrim(coalesce(eq.correo_institucional, '')) <> ''

    UNION

    SELECT lower(btrim(t2.email))
    FROM public.equipo_tier2 t2, p
    WHERE lower(btrim(t2.full_name)) = p.nombre
      AND btrim(coalesce(t2.email, '')) <> ''

    UNION

    SELECT lower(btrim(l.tier2_email))
    FROM public.podio_roster_links l, p
    WHERE lower(btrim(l.podio_agent)) = p.nombre
      AND btrim(coalesce(l.tier2_email, '')) <> ''

    UNION

    SELECT lower(btrim(ri.email))
    FROM public.rooster_interno ri, p
    WHERE lower(btrim(ri.nombre)) = p.nombre
      AND btrim(coalesce(ri.email, '')) <> ''

    UNION

    SELECT lower(btrim(r.email))
    FROM public.recruits r, p
    WHERE lower(btrim(r.full_name)) = p.nombre
      AND btrim(coalesce(r.email, '')) <> ''

    UNION

    SELECT lower(btrim(em.email_minute))
    FROM public.eod_minute_residencial em, p
    WHERE lower(btrim(em.agente_nombre)) = p.nombre
      AND btrim(coalesce(em.email_minute, '')) <> ''
  ),
  filas AS (
    SELECT x.*
    FROM public.eod_minute_residencial x, p
    WHERE
      (
        p.nombre <> ''
        AND lower(btrim(coalesce(x.agente_nombre, ''))) = p.nombre
      )
      OR lower(btrim(coalesce(x.email_minute, ''))) IN (SELECT email FROM emails)
  ),
  latest AS (
    SELECT max(fecha) AS fecha FROM filas
  ),
  qa_daily AS (
    SELECT coalesce(jsonb_build_object(
      'sessions', coalesce(sum((x.datos_qa->'daily'->>'sessions')::numeric), 0),
      'videos', coalesce(sum((x.datos_qa->'daily'->>'videos')::numeric), 0),
      'minutes', coalesce(sum((x.datos_qa->'daily'->>'minutes')::numeric), 0),
      'approvedMinutes', coalesce(sum((x.datos_qa->'daily'->>'approvedMinutes')::numeric), 0),
      'rejectedMinutes', coalesce(sum((x.datos_qa->'daily'->>'rejectedMinutes')::numeric), 0),
      'pendingMinutes', coalesce(sum((x.datos_qa->'daily'->>'pendingMinutes')::numeric), 0),
      'approvedVideos', coalesce(sum((x.datos_qa->'daily'->>'approvedVideos')::numeric), 0),
      'rejectedVideos', coalesce(sum((x.datos_qa->'daily'->>'rejectedVideos')::numeric), 0),
      'pendingVideos', coalesce(sum((x.datos_qa->'daily'->>'pendingVideos')::numeric), 0),
      'approvedCount', coalesce(sum((x.datos_qa->'daily'->>'approvedCount')::numeric), 0),
      'rejectedCount', coalesce(sum((x.datos_qa->'daily'->>'rejectedCount')::numeric), 0),
      'pendingCount', coalesce(sum((x.datos_qa->'daily'->>'pendingCount')::numeric), 0),
      'tasks', coalesce(sum((x.datos_qa->'daily'->>'tasks')::numeric), 0),
      'flagged', coalesce(sum((x.datos_qa->'daily'->>'flagged')::numeric), 0)
    ), '{}'::jsonb) AS j
    FROM filas x, latest l
    WHERE x.fecha = l.fecha
  ),
  qa_weekly AS (
    SELECT coalesce(jsonb_build_object(
      'sessions', coalesce(sum((x.datos_qa->'weekly'->>'sessions')::numeric), 0),
      'videos', coalesce(sum((x.datos_qa->'weekly'->>'videos')::numeric), 0),
      'minutes', coalesce(sum((x.datos_qa->'weekly'->>'minutes')::numeric), 0),
      'approvedMinutes', coalesce(sum((x.datos_qa->'weekly'->>'approvedMinutes')::numeric), 0),
      'rejectedMinutes', coalesce(sum((x.datos_qa->'weekly'->>'rejectedMinutes')::numeric), 0),
      'pendingMinutes', coalesce(sum((x.datos_qa->'weekly'->>'pendingMinutes')::numeric), 0),
      'approvedVideos', coalesce(sum((x.datos_qa->'weekly'->>'approvedVideos')::numeric), 0),
      'rejectedVideos', coalesce(sum((x.datos_qa->'weekly'->>'rejectedVideos')::numeric), 0),
      'pendingVideos', coalesce(sum((x.datos_qa->'weekly'->>'pendingVideos')::numeric), 0),
      'approvedCount', coalesce(sum((x.datos_qa->'weekly'->>'approvedCount')::numeric), 0),
      'rejectedCount', coalesce(sum((x.datos_qa->'weekly'->>'rejectedCount')::numeric), 0),
      'pendingCount', coalesce(sum((x.datos_qa->'weekly'->>'pendingCount')::numeric), 0),
      'tasks', coalesce(sum((x.datos_qa->'weekly'->>'tasks')::numeric), 0),
      'flagged', coalesce(sum((x.datos_qa->'weekly'->>'flagged')::numeric), 0)
    ), '{}'::jsonb) AS j
    FROM filas x, latest l
    WHERE x.fecha = l.fecha
  ),
  qa_monthly AS (
    SELECT coalesce(jsonb_build_object(
      'sessions', coalesce(sum((x.datos_qa->'monthly'->>'sessions')::numeric), 0),
      'videos', coalesce(sum((x.datos_qa->'monthly'->>'videos')::numeric), 0),
      'minutes', coalesce(sum((x.datos_qa->'monthly'->>'minutes')::numeric), 0),
      'approvedMinutes', coalesce(sum((x.datos_qa->'monthly'->>'approvedMinutes')::numeric), 0),
      'rejectedMinutes', coalesce(sum((x.datos_qa->'monthly'->>'rejectedMinutes')::numeric), 0),
      'pendingMinutes', coalesce(sum((x.datos_qa->'monthly'->>'pendingMinutes')::numeric), 0),
      'approvedVideos', coalesce(sum((x.datos_qa->'monthly'->>'approvedVideos')::numeric), 0),
      'rejectedVideos', coalesce(sum((x.datos_qa->'monthly'->>'rejectedVideos')::numeric), 0),
      'pendingVideos', coalesce(sum((x.datos_qa->'monthly'->>'pendingVideos')::numeric), 0),
      'approvedCount', coalesce(sum((x.datos_qa->'monthly'->>'approvedCount')::numeric), 0),
      'rejectedCount', coalesce(sum((x.datos_qa->'monthly'->>'rejectedCount')::numeric), 0),
      'pendingCount', coalesce(sum((x.datos_qa->'monthly'->>'pendingCount')::numeric), 0),
      'tasks', coalesce(sum((x.datos_qa->'monthly'->>'tasks')::numeric), 0),
      'flagged', coalesce(sum((x.datos_qa->'monthly'->>'flagged')::numeric), 0)
    ), '{}'::jsonb) AS j
    FROM filas x, latest l
    WHERE x.fecha = l.fecha
  ),
  agg AS (
    SELECT
      l.fecha,
      max(x.created_at) AS created_at,
      string_agg(DISTINCT x.email_minute, ', ' ORDER BY x.email_minute) AS email_minute,
      (array_agg(x.agente_nombre ORDER BY x.created_at DESC))[1] AS agente_nombre,
      coalesce(sum(x.minutos_grabados), 0)::int AS minutos_grabados,
      coalesce(sum(x.minutos_grabados_exactos), 0)::numeric AS minutos_grabados_exactos,
      coalesce(sum(x.minutos_rechazados), 0)::numeric AS minutos_rechazados,
      coalesce(sum(x.videos_subidos), 0)::int AS videos_subidos,
      coalesce(sum(x.sesiones_grabadas), 0)::int AS sesiones_grabadas,
      coalesce(sum(x.tareas_distintas), 0)::int AS tareas_distintas,
      coalesce(sum(x.marcados_rechazados), 0)::int AS marcados_rechazados,
      (array_agg(x.estado_aprobado_hoy ORDER BY x.created_at DESC))[1] AS estado_aprobado_hoy,
      (SELECT j FROM qa_daily) AS qa_daily,
      (SELECT j FROM qa_weekly) AS qa_weekly,
      (SELECT j FROM qa_monthly) AS qa_monthly
    FROM filas x, latest l
    WHERE x.fecha = l.fecha
    GROUP BY l.fecha
  ),
  meta AS (
    SELECT m.*
    FROM public.eod_metas_usuario m
    WHERE lower(btrim(m.email_minute)) IN (SELECT email FROM emails)
    ORDER BY m.updated_at DESC NULLS LAST
    LIMIT 1
  )
  SELECT coalesce(
    (
      SELECT jsonb_build_object(
        'fecha', a.fecha::text,
        'created_at', a.created_at,
        'email_minute', a.email_minute,
        'agente_nombre', a.agente_nombre,
        'estado_aprobado_hoy', a.estado_aprobado_hoy,
        'minutos_grabados', a.minutos_grabados,
        'videos_subidos', a.videos_subidos,
        'sesiones_grabadas', a.sesiones_grabadas,
        'tareas_distintas', a.tareas_distintas,
        'marcados_rechazados', a.marcados_rechazados,
        'datos_qa', jsonb_build_object(
          'source', 'minute-api',
          'daily', a.qa_daily,
          'weekly', a.qa_weekly,
          'monthly', a.qa_monthly
        ),
        'goals', CASE
          WHEN m.email_minute IS NULL THEN NULL
          ELSE jsonb_build_object(
            'daily', m.meta_diaria_horas,
            'weekly', m.meta_semanal_horas,
            'monthly', m.meta_mensual_horas,
            'usar_meta_personal', m.usar_meta_personal
          )
        END
      )
      FROM agg a
      LEFT JOIN meta m ON true
    ),
    '{}'::jsonb
  );
$fn$;

CREATE OR REPLACE FUNCTION public.get_podio_eod_semana(
  p_nombre text,
  p_emails text[] DEFAULT NULL,
  p_desde date DEFAULT NULL,
  p_hasta date DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $fn$
  WITH p AS (
    SELECT lower(btrim(coalesce(p_nombre, ''))) AS nombre
  ),
  emails AS (
    SELECT lower(btrim(e)) AS email
    FROM unnest(coalesce(p_emails, ARRAY[]::text[])) AS e
    WHERE btrim(coalesce(e, '')) <> ''

    UNION

    SELECT lower(btrim(a.minute_email))
    FROM public.eod_agent_aliases a, p
    WHERE lower(btrim(a.podio_agent)) = p.nombre
      AND btrim(coalesce(a.minute_email, '')) <> ''

    UNION

    SELECT lower(btrim(eq.email))
    FROM public.equipo_empowerlink eq, p
    WHERE lower(btrim(eq.nombre)) = p.nombre
      AND btrim(coalesce(eq.email, '')) <> ''

    UNION

    SELECT lower(btrim(eq.correo_institucional))
    FROM public.equipo_empowerlink eq, p
    WHERE lower(btrim(eq.nombre)) = p.nombre
      AND btrim(coalesce(eq.correo_institucional, '')) <> ''

    UNION

    SELECT lower(btrim(t2.email))
    FROM public.equipo_tier2 t2, p
    WHERE lower(btrim(t2.full_name)) = p.nombre
      AND btrim(coalesce(t2.email, '')) <> ''

    UNION

    SELECT lower(btrim(l.tier2_email))
    FROM public.podio_roster_links l, p
    WHERE lower(btrim(l.podio_agent)) = p.nombre
      AND btrim(coalesce(l.tier2_email, '')) <> ''

    UNION

    SELECT lower(btrim(ri.email))
    FROM public.rooster_interno ri, p
    WHERE lower(btrim(ri.nombre)) = p.nombre
      AND btrim(coalesce(ri.email, '')) <> ''

    UNION

    SELECT lower(btrim(r.email))
    FROM public.recruits r, p
    WHERE lower(btrim(r.full_name)) = p.nombre
      AND btrim(coalesce(r.email, '')) <> ''

    UNION

    SELECT lower(btrim(em.email_minute))
    FROM public.eod_minute_residencial em, p
    WHERE lower(btrim(em.agente_nombre)) = p.nombre
      AND btrim(coalesce(em.email_minute, '')) <> ''
  ),
  rango AS (
    SELECT
      coalesce(p_desde, current_date - 7) AS desde,
      coalesce(p_hasta, current_date)     AS hasta
  ),
  filas AS (
    SELECT
      s.fecha,
      coalesce(
        nullif(s.horas_grabadas, 0),
        s.minutos_grabados_exactos / 60.0,
        s.minutos_grabados / 60.0,
        0
      )::numeric AS grabadas,
      (coalesce(s.minutos_rechazados, 0) / 60.0)::numeric AS rechazadas
    FROM public.eod_minute_residencial s, p, rango r
    WHERE (
        (
          p.nombre <> ''
          AND lower(btrim(coalesce(s.agente_nombre, ''))) = p.nombre
        )
        OR lower(btrim(coalesce(s.email_minute, ''))) IN (SELECT email FROM emails)
      )
      AND s.fecha >= r.desde
      AND s.fecha <= r.hasta
  ),
  por_dia AS (
    SELECT
      fecha,
      coalesce(sum(grabadas), 0)::numeric AS grabadas,
      coalesce(sum(rechazadas), 0)::numeric AS rechazadas
    FROM filas
    GROUP BY fecha
  )
  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'fecha', d.fecha::text,
        'grabadas', round(d.grabadas, 2),
        'rechazadas', round(greatest(d.rechazadas, 0), 2),
        'validas', round(greatest(d.grabadas - d.rechazadas, 0), 2)
      )
      ORDER BY d.fecha
    ),
    '[]'::jsonb
  )
  FROM por_dia d;
$fn$;

COMMENT ON FUNCTION public.get_podio_eod(text, text[]) IS
  'Ultimo reporte EoD de un agente del Podio, unificando todas sus cuentas de Minute.';
COMMENT ON FUNCTION public.get_podio_eod_semana(text, text[], date, date) IS
  'Horas reportadas por dia en el EoD, sumando todas las cuentas de Minute del agente.';

GRANT EXECUTE ON FUNCTION public.get_podio_eod(text, text[]) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_podio_eod_semana(text, text[], date, date) TO anon, authenticated;

COMMIT;
