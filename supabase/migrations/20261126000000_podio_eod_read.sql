-- ============================================================================
-- Podio -> EoD: lectura del ultimo reporte de jornada de un agente
-- ----------------------------------------------------------------------------
-- El dashboard Podio (?agente=NOMBRE) muestra el bloque "Reportes diarios (EoD)"
-- con el ultimo snapshot guardado por el panel EoD en eod_minute_residencial.
--
-- La identidad no es trivial: el EoD se autentica con el correo de Minute,
-- mientras que Podio usa el nombre canonico del roster. `agente_nombre` suele
-- venir NULL cuando ese correo no esta en equipo_empowerlink.email. Por eso la
-- RPC busca por DOS vias:
--   1. agente_nombre = p_nombre (match directo)
--   2. email_minute en los correos candidatos del agente, resolviendo el nombre
--      hacia atras en las mismas fuentes de eod_identity_names()
--      (aliases, equipo_empowerlink, equipo_tier2, roster_links, rooster,
--      recruits e historial EoD). El cliente tambien puede enviar p_emails con
--      los correos que ya conoce del roster fusionado.
--
-- Devuelve UN jsonb (objeto) con el ultimo snapshot + metas personales. Un
-- objeto vacio {} significa que el agente aun no tiene reportes.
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
    ORDER BY (x.datos_qa IS NOT NULL) DESC, x.fecha DESC, x.created_at DESC
    LIMIT 1
  )
  SELECT coalesce(
    (
      SELECT jsonb_build_object(
        'fecha', f.fecha::text,
        'created_at', f.created_at,
        'email_minute', f.email_minute,
        'agente_nombre', f.agente_nombre,
        'estado_aprobado_hoy', f.estado_aprobado_hoy,
        'minutos_grabados', f.minutos_grabados,
        'videos_subidos', f.videos_subidos,
        'sesiones_grabadas', f.sesiones_grabadas,
        'tareas_distintas', f.tareas_distintas,
        'marcados_rechazados', f.marcados_rechazados,
        'datos_qa', f.datos_qa,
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
      FROM filas f
      LEFT JOIN public.eod_metas_usuario m
        ON lower(btrim(m.email_minute)) = lower(btrim(f.email_minute))
    ),
    '{}'::jsonb
  );
$fn$;

COMMENT ON FUNCTION public.get_podio_eod(text, text[]) IS
  'Ultimo reporte EoD de un agente del Podio (por nombre canonico y/o correos) para la ficha ?agente=.';

CREATE INDEX IF NOT EXISTS idx_eod_minute_residencial_agente_nombre_norm
  ON public.eod_minute_residencial (lower(btrim(agente_nombre)));

GRANT EXECUTE ON FUNCTION public.get_podio_eod(text, text[]) TO anon, authenticated;

COMMIT;
