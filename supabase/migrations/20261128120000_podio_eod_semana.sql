-- ============================================================================
-- Podio -> EoD: horas reportadas por dia de la semana en curso
-- ----------------------------------------------------------------------------
-- El semanario de la ficha del agente (?agente=NOMBRE) pinta las horas
-- APROBADAS por dia segun el scraper de EmpowerLink, y marca con un punto
-- ambar las que siguen en QC. Cuando el exportador todavia NO corrio un dia
-- (p.ej. hoy, viernes, que el agente ya cerro su EoD pero EmpowerLink aun no
-- publica el QC), la rejilla muestra "sin datos": un hueco que no dice nada.
--
-- El EoD, en cambio, YA sabe cuantas horas giro ese dia y cuantas le
-- rechazaron (datos_qa.daily / minutos_rechazados). Esta RPC expone esa cifra
-- POR FECHA para que el podio pueda pintarla en azul como estimacion
-- provisional. Cuando EmpowerLink publique el dia, la cifra real (aprobada +
-- QC) reemplaza a la azul: el cliente solo usa la azul para los dias que
-- siguen `sinDatos`.
--
-- La identidad se resuelve igual que get_podio_eod (p_nombre + p_emails), para
-- que el EoD guardado con el correo de Minute encuentre al agente del roster.
--
-- Devuelve un jsonb array de { fecha, grabadas, rechazadas, validas } con una
-- fila por fecha del rango pedido. `validas` = grabadas - rechazadas, que es lo
-- que se pinta en azul (reportado y no rechazado).
-- ============================================================================

BEGIN;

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
    -- Un agente puede tener varias filas el mismo dia si varias de sus cuentas
    -- de correo reportaron. Se queda la de mas horas para no doblar el dia.
    SELECT DISTINCT ON (fecha) fecha, grabadas, rechazadas
    FROM filas
    ORDER BY fecha, grabadas DESC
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

COMMENT ON FUNCTION public.get_podio_eod_semana(text, text[], date, date) IS
  'Horas reportadas por dia en el EoD (grabadas - rechazadas) para el semanario del Podio; rellena en azul los dias que EmpowerLink aun no capturo.';

GRANT EXECUTE ON FUNCTION public.get_podio_eod_semana(text, text[], date, date) TO anon, authenticated;

COMMIT;
