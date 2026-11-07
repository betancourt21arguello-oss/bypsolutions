-- ============================================================================
-- Fix get_equipo_global() to return current month net hours (horas_aprobadas - prev_month)
-- and apply links_agg logic for Tier 2 like get_podio_equipo() does
-- ============================================================================

DROP FUNCTION IF EXISTS public.get_equipo_global();

CREATE OR REPLACE FUNCTION public.get_equipo_global()
RETURNS TABLE (
  nombre                  text,
  horas_aprobadas         text,
  no_aprobadas            text,
  supervisor              text,
  flag                    text,
  suppervisot_id          uuid,
  participante_id         text,
  fuente                  text,
  created_at              timestamptz,
  updated_at              timestamptz,
  tiene_headmount         boolean,
  justificacion           text,
  justificacion_at        timestamptz,
  justificacion_by        uuid,
  estado                  text,
  inactivados             boolean,
  estado_devolucion_headmount text,
  guia_devolucion_headmount text,
  reingreso_recomendado   boolean,
  comentario_reingreso    text,
  motivo_inactivacion     text,
  tiene_minute            boolean,
  es_tier2                boolean
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  WITH links AS (
    SELECT
      lower(btrim(l.podio_agent))    AS agent_key,
      lower(btrim(l.tier2_email))    AS email_key,
      l.created_at,
      t.horas_aprobadas,
      t.no_aprobadas,
      t.prev_month,
      t.headmount_propio,
      t.updated_at
    FROM public.podio_roster_links l
    LEFT JOIN public.equipo_tier2 t
      ON lower(btrim(t.email)) = lower(btrim(l.tier2_email))
     AND t.status = 'complete'
       AND t.aprobacion_status = 'aprobado'
  ),
  links_agg AS (
    SELECT
      agent_key,
      count(*)::int AS cuentas,
      (array_agg(email_key ORDER BY created_at))[1] AS email_principal,
      coalesce(sum(public._podio_horas_num(horas_aprobadas)), 0) AS horas,
      coalesce(sum(public._podio_horas_num(no_aprobadas)), 0)    AS no_aprobadas,
      coalesce(sum(public._podio_horas_num(prev_month)), 0)      AS prev_month,
      bool_or(coalesce(headmount_propio, false))                 AS headmount_propio,
      max(updated_at)                                            AS updated_at
    FROM links
    GROUP BY agent_key
  )
  SELECT
    e.nombre,
    CASE WHEN a.agent_key IS NOT NULL
      THEN round(greatest(a.horas - a.prev_month, 0), 2)::text
      ELSE round(greatest(public._podio_horas_num(e.horas_aprobadas) - public._podio_horas_num(e.prev_month), 0), 2)::text
    END AS horas_aprobadas,
    CASE WHEN a.agent_key IS NOT NULL
      THEN round(a.no_aprobadas, 2)::text
      ELSE e.no_aprobadas
    END AS no_aprobadas,
    e.supervisor,
    e.flag,
    e.suppervisot_id,
    't1:' || coalesce(e.id::text, e.nombre) AS participante_id,
    'Tier 1'::text AS fuente,
    e.created_at,
    CASE WHEN a.agent_key IS NOT NULL
      THEN coalesce(a.updated_at, e.updated_at)
      ELSE e.updated_at
    END AS updated_at,
    e.tiene_headmount,
    e.justificacion,
    e.justificacion_at,
    e.justificacion_by,
    e.estado,
    COALESCE(e.inactivados, false),
    e.estado_devolucion_headmount,
    e.guia_devolucion_headmount,
    e.reingreso_recomendado,
    e.comentario_reingreso,
    e.motivo_inactivacion,
    false AS tiene_minute,
    false AS es_tier2
  FROM public.equipo_empowerlink e
  LEFT JOIN links_agg a
    ON lower(btrim(e.nombre)) = a.agent_key
  WHERE COALESCE(e.origen, 'equipo') <> 'apply'
    AND lower(btrim(coalesce(e.fuente, ''))) <> 'empresa'
    AND e.nombre !~* '(^|\s)comercial(\s|$)'

  UNION ALL

  SELECT
    coalesce(t.full_name, t.email) AS nombre,
    CASE WHEN a.agent_key IS NOT NULL
      THEN round(greatest(a.horas - a.prev_month, 0), 2)::text
      ELSE round(greatest(public._podio_horas_num(t.horas_aprobadas) - public._podio_horas_num(t.prev_month), 0), 2)::text
    END AS horas_aprobadas,
    CASE WHEN a.agent_key IS NOT NULL
      THEN round(a.no_aprobadas, 2)::text
      ELSE t.no_aprobadas
    END AS no_aprobadas,
    coalesce(t.supervisor, t.reclutador_alias) AS supervisor,
    t.flag,
    t.recruiter_id AS suppervisot_id,
    't2:' || t.id::text AS participante_id,
    'Tier 2'::text AS fuente,
    t.created_at,
    CASE WHEN a.agent_key IS NOT NULL
      THEN coalesce(a.updated_at, t.updated_at)
      ELSE t.updated_at
    END AS updated_at,
    COALESCE(t.headmount_propio, false) OR COALESCE(t.headmount_contract_signed, false) AS tiene_headmount,
    NULL::text AS justificacion,
    NULL::timestamptz AS justificacion_at,
    NULL::uuid AS justificacion_by,
    NULL::text AS estado,
    false AS inactivados,
    NULL::text AS estado_devolucion_headmount,
    NULL::text AS guia_devolucion_headmount,
    NULL::boolean AS reingreso_recomendado,
    NULL::text AS comentario_reingreso,
    NULL::text AS motivo_inactivacion,
    (m.equipo_tier2_id IS NOT NULL) AS tiene_minute,
    true AS es_tier2
  FROM public.equipo_tier2 t
  LEFT JOIN links_agg a
    ON lower(btrim(coalesce(t.full_name, t.email))) = a.agent_key
  LEFT JOIN public.minute_credentials m ON m.equipo_tier2_id = t.id
  WHERE t.status = 'complete'
    AND t.aprobacion_status = 'aprobado'
    AND (
      a.agent_key IS NOT NULL
      OR NOT EXISTS (
        SELECT 1
        FROM public.podio_roster_links l
        WHERE lower(btrim(l.tier2_email)) = lower(btrim(t.email))
      )
    )
    AND NOT EXISTS (
      SELECT 1
      FROM links_agg a1
      JOIN public.equipo_empowerlink e2
        ON lower(btrim(e2.nombre)) = a1.agent_key
      WHERE a1.agent_key = lower(btrim(coalesce(t.full_name, t.email)))
    );
$$;

GRANT EXECUTE ON FUNCTION public.get_equipo_global() TO authenticated;

COMMENT ON FUNCTION public.get_equipo_global() IS
  'Equipo global (Tier 1 + Tier 2 aprobado) con horas netas del mes actual: horas_aprobadas - prev_month. Para Tier 2 vinculados via podio_roster_links, suma horas de todas las cuentas vinculadas.';