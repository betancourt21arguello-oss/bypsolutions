-- ============================================================================
-- 20261216130000_podio_tier0_alias_match_exacto.sql
-- TIER 0 — fix del cruce de alias: match EXACTO para decidir el tier
-- ----------------------------------------------------------------------------
-- La migración 20261215120000 decidía si una ficha es Tier 0 con
-- `_podio_es_tier0_nombre`, que cruza por nombre normalizado exacto O por
-- subconjunto de tokens. El subconjunto es correcto para OCULTAR una fila
-- Tier 2 suelta ("Maite chacon" ⊆ "Maite Lorena Chacon Macias"), pero para
-- decidir el tier de una ficha da falsos positivos: el lead de origen apply
-- "maria rodriguez" (nombre corto y genérico) quedó como Tier 0 porque sus
-- tokens son subconjunto de "maría guadalupe ledezma rodríguez".
--
-- Fix:
--   · `_podio_es_tier0_nombre`          → match EXACTO (nombre normalizado).
--   · `_podio_es_tier0_nombre_amplio`   → exacto o subconjunto de tokens;
--                                          solo se usa para excluir filas
--                                          Tier 2 sueltas en get_podio_equipo.
--   · Revertir el nivel bronce que el match amplio puso a fichas 'apply' que
--     no son Tier 0 (solo ese caso: origen apply, nivel bronce y sin alias).
--   · Recalcular el mes corriente y limpiar las filas huérfanas que dejó el
--     cálculo anterior (Tier 0 falsos y duplicados Tier 2 ya fusionados).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) Helpers
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._podio_es_tier0_nombre(p_nombre text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  SELECT EXISTS (
    SELECT 1
    FROM public.ttai_collector_alias a
    WHERE a.activo
      AND a.nombre_norm = public._byp_norm(unaccent(COALESCE(p_nombre, '')))
  );
$fn$;

CREATE OR REPLACE FUNCTION public._podio_es_tier0_nombre_amplio(p_nombre text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  SELECT EXISTS (
    SELECT 1
    FROM public.ttai_collector_alias a
    WHERE a.activo
      AND (
        a.nombre_norm = public._byp_norm(unaccent(COALESCE(p_nombre, '')))
        OR public._podio_tokens_subset(a.nombre_norm, public._byp_norm(unaccent(COALESCE(p_nombre, ''))))
        OR public._podio_tokens_subset(public._byp_norm(unaccent(COALESCE(p_nombre, ''))), a.nombre_norm)
      )
  );
$fn$;

-- ----------------------------------------------------------------------------
-- 2) get_podio_equipo(): la exclusión de la fila Tier 2 suelta usa el match
--    AMPLIO (Maite chacon ⊆ Maite Lorena Chacon Macias); el tier de la ficha
--    sigue con el EXACTO.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_podio_equipo()
RETURNS TABLE(
  nombre                 text,
  horas_aprobadas        text,
  no_aprobadas           text,
  supervisor             text,
  flag                   text,
  suppervisot_id         uuid,
  updated_at             timestamptz,
  prev_month             text,
  tier                   int,
  email                  text,
  miembro_key            text,
  headmount_propio       boolean,
  tier2_horas_aprobadas  text,
  tier2_no_aprobadas     text,
  emails                 text[]
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $body$
  WITH links AS (
    SELECT
      lower(btrim(l.podio_agent))    AS agent_key,
      lower(btrim(l.tier2_email))    AS email_key,
      l.created_at,
      t.horas_aprobadas,
      t.no_aprobadas,
      t.headmount_propio,
      t.updated_at
    FROM public.podio_roster_links l
    LEFT JOIN public.equipo_tier2 t
      ON lower(btrim(t.email)) = lower(btrim(l.tier2_email))
     AND t.status = 'complete'
  ),
  links_agg AS (
    SELECT
      agent_key,
      count(*)::int AS cuentas,
      (array_agg(email_key ORDER BY created_at))[1] AS email_principal,
      coalesce(sum(public._podio_horas_num(horas_aprobadas)), 0) AS horas,
      coalesce(sum(public._podio_horas_num(no_aprobadas)), 0)    AS no_aprobadas,
      bool_or(coalesce(headmount_propio, false))                 AS headmount_propio,
      max(updated_at)                                            AS updated_at
    FROM links
    GROUP BY agent_key
  )
  SELECT
    e.nombre,
    CASE WHEN public._podio_es_tier0_nombre(e.nombre) THEN e.horas_aprobadas
         WHEN a.agent_key IS NOT NULL THEN round(a.horas, 2)::text
         ELSE e.horas_aprobadas
    END AS horas_aprobadas,
    CASE WHEN public._podio_es_tier0_nombre(e.nombre) THEN e.no_aprobadas
         WHEN a.agent_key IS NOT NULL THEN round(a.no_aprobadas, 2)::text
         ELSE e.no_aprobadas
    END AS no_aprobadas,
    e.supervisor,
    e.flag,
    e.suppervisot_id,
    CASE WHEN a.agent_key IS NOT NULL AND NOT public._podio_es_tier0_nombre(e.nombre)
      THEN coalesce(a.updated_at, e.updated_at)
      ELSE e.updated_at
    END AS updated_at,
    CASE WHEN a.agent_key IS NOT NULL AND NOT public._podio_es_tier0_nombre(e.nombre)
      THEN NULL
      ELSE e.prev_month
    END AS prev_month,
    CASE WHEN public._podio_es_tier0_nombre(e.nombre) THEN 0
         WHEN a.agent_key IS NOT NULL THEN 2
         ELSE 1
    END AS tier,
    CASE WHEN a.agent_key IS NOT NULL AND NOT public._podio_es_tier0_nombre(e.nombre)
      THEN a.email_principal
      ELSE e.email
    END AS email,
    't1:' || coalesce(e.id::text, e.nombre) AS miembro_key,
    CASE WHEN a.agent_key IS NOT NULL AND NOT public._podio_es_tier0_nombre(e.nombre)
      THEN a.headmount_propio
      ELSE false
    END AS headmount_propio,
    CASE WHEN a.agent_key IS NOT NULL AND NOT public._podio_es_tier0_nombre(e.nombre)
      THEN round(a.horas, 2)::text
      ELSE NULL
    END AS tier2_horas_aprobadas,
    CASE WHEN a.agent_key IS NOT NULL AND NOT public._podio_es_tier0_nombre(e.nombre)
      THEN round(a.no_aprobadas, 2)::text
      ELSE NULL
    END AS tier2_no_aprobadas,
    (
      SELECT array_agg(DISTINCT lower(btrim(alias.minute_email)) ORDER BY lower(btrim(alias.minute_email)))
      FROM public.eod_agent_aliases alias
      WHERE lower(btrim(alias.podio_agent)) = lower(btrim(e.nombre))
        AND btrim(coalesce(alias.minute_email, '')) <> ''
    ) AS emails
  FROM public.equipo_empowerlink e
  LEFT JOIN links_agg a
    ON lower(btrim(e.nombre)) = a.agent_key
  WHERE (
      COALESCE(e.origen, 'equipo') <> 'apply'
      OR public._podio_es_tier0_nombre(e.nombre)
    )
    AND lower(btrim(coalesce(e.fuente, ''))) <> 'empresa'
    AND e.nombre !~* '(^|\s)comercial(\s|$)'

  UNION ALL

  SELECT
    coalesce(t.full_name, t.email) AS nombre,
    CASE WHEN a.agent_key IS NOT NULL
      THEN round(a.horas, 2)::text
      ELSE t.horas_aprobadas
    END AS horas_aprobadas,
    CASE WHEN a.agent_key IS NOT NULL
      THEN round(a.no_aprobadas, 2)::text
      ELSE t.no_aprobadas
    END AS no_aprobadas,
    coalesce(t.supervisor, t.reclutador_alias) AS supervisor,
    t.flag,
    t.recruiter_id AS suppervisot_id,
    CASE WHEN a.agent_key IS NOT NULL
      THEN coalesce(a.updated_at, t.updated_at)
      ELSE t.updated_at
    END AS updated_at,
    CASE WHEN a.agent_key IS NOT NULL
      THEN NULL
      ELSE t.prev_month
    END AS prev_month,
    2 AS tier,
    CASE WHEN a.agent_key IS NOT NULL
      THEN a.email_principal
      ELSE t.email
    END AS email,
    't2:' || t.id::text AS miembro_key,
    CASE WHEN a.agent_key IS NOT NULL
      THEN a.headmount_propio
      ELSE t.headmount_propio
    END AS headmount_propio,
    CASE WHEN a.agent_key IS NOT NULL
      THEN round(a.horas, 2)::text
      ELSE NULL
    END AS tier2_horas_aprobadas,
    CASE WHEN a.agent_key IS NOT NULL
      THEN round(a.no_aprobadas, 2)::text
      ELSE NULL
    END AS tier2_no_aprobadas,
    (
      SELECT array_agg(DISTINCT lower(btrim(alias.minute_email)) ORDER BY lower(btrim(alias.minute_email)))
      FROM public.eod_agent_aliases alias
      WHERE lower(btrim(alias.podio_agent)) = lower(btrim(coalesce(t.full_name, t.email)))
        AND btrim(coalesce(alias.minute_email, '')) <> ''
    ) AS emails
  FROM public.equipo_tier2 t
  LEFT JOIN links_agg a
    ON lower(btrim(coalesce(t.full_name, t.email))) = a.agent_key
  WHERE t.status = 'complete'
    AND NOT public._podio_es_tier0_nombre_amplio(coalesce(t.full_name, t.email))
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
$body$;

GRANT EXECUTE ON FUNCTION public.get_podio_equipo() TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3) Revertir el nivel bronce que el match amplio puso a fichas 'apply' que
--    no son Tier 0 (antes de la migración no había ninguna ficha bronce:
--    el único caso es el lead "maria rodriguez"). Solo origen 'apply'.
-- ----------------------------------------------------------------------------
UPDATE public.equipo_empowerlink e
SET nivel = NULL,
    updated_at = now()
WHERE e.origen = 'apply'
  AND e.nivel = 'bronce'
  AND NOT public._podio_es_tier0_nombre(e.nombre);

-- ----------------------------------------------------------------------------
-- 4) Recalcular el mes corriente y limpiar filas huérfanas del cálculo previo
--    (Tier 0 falsos y filas de personas que ya no están en get_podio_equipo,
--    p. ej. una fila Tier 2 duplicada de alguien fusionado). Las manuales no
--    se tocan.
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_mes text := to_char((now() AT TIME ZONE 'America/Caracas')::date, 'YYYY-MM');
BEGIN
  PERFORM public.podio_calcular_tier_mes(v_mes);

  DELETE FROM public.podio_tier_mes t
  WHERE t.mes = v_mes
    AND t.manual = false
    AND NOT EXISTS (
      SELECT 1
      FROM public.get_podio_equipo() e
      WHERE public._byp_norm(unaccent(e.nombre)) = t.nombre_norm
    );
END
$$;
