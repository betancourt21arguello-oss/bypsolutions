-- Vinculación de referidos: exponer los campos que permiten cruces robustos
-- entre registros de `recruits` y fichas de roster.
--
-- Caso reportado (Florimelda Sánchez Sánchez): su referido "AMARILIS CAROLINA
-- VALERA PEREZ" mostraba 0h porque el registro de recruits lleva un nombre
-- abreviado y la ficha del roster el nombre completo. El panel y el pago
-- solo hacían match por nombre exacto, así que el referido nunca se vinculaba
-- y Florimelda no cobraba el bono.
--
-- Con estos campos exponemos:
--   get_podio_equipo:  recruit_id (FK de la ficha a recruits),
--                      correo_institucional (para cruce por email).
--   get_podio_recruits: email, minute_email (para cruce por email).
-- El frontend y calcularPagoPodio aplican, en orden y solo con unicidad:
--   recruit_id > nombre exacto > email > conjunto de tokens (containment).
-- Una coincidencia ambigua (dos candidatos) NO vincula: no se asume identidad.

-- 1) get_podio_equipo(): agregar recruit_id + correo_institucional.
--    La función es SECURITY DEFINER SQL; se reconstruye con los mismos filtros
--    y lógica, agregando las dos columnas (NULL en la rama Tier 2, cuya tabla
--    no tiene ambas). PostgreSQL no permite alterar RETURNS TABLE con
--    CREATE OR REPLACE: hay que DROP y luego CREATE.
DROP FUNCTION IF EXISTS public.get_podio_equipo();

CREATE OR REPLACE FUNCTION public.get_podio_equipo()
 RETURNS TABLE(nombre text, horas_aprobadas text, no_aprobadas text, supervisor text, flag text, suppervisot_id uuid, updated_at timestamp with time zone, prev_month text, tier integer, email text, miembro_key text, headmount_propio boolean, tier2_horas_aprobadas text, tier2_no_aprobadas text, emails text[], recruit_id text, correo_institucional text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    ) AS emails,
    e.recruit_id::text AS recruit_id,
    e.correo_institucional AS correo_institucional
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
    ) AS emails,
    NULL::text AS recruit_id,
    NULL::text AS correo_institucional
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
$function$
;

-- 2) get_podio_recruits(): agregar email + minute_email para cruce por correo.
DROP FUNCTION IF EXISTS public.get_podio_recruits();

CREATE OR REPLACE FUNCTION public.get_podio_recruits()
 RETURNS TABLE(id uuid, full_name text, phone_model text, status text, created_at timestamp with time zone, refer_id text, estado text, municipio text, email text, minute_email text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT id, full_name, phone_model, status, created_at, refer_id, estado, municipio,
         email, minute_email
  FROM public.recruits;
$function$
;

-- 3) FK explícita para Amarilis Carolina Valera Valera Perez: su registro de
--    recruits (el que Florimelda Sánchez Sánchez refirió) lleva el nombre
--    abreviado "AMARILIS CAROLINA VALERA PEREZ". Con la FK asignada, el cruce
--    de referidos por recruit_id es definitivo (la regla de tokenset ya lo
--    resolvería, pero la FK evita depender de la heurística).
UPDATE public.equipo_empowerlink
SET recruit_id = '6d939ce4-c564-41fd-95c0-682658f58ce6'
WHERE nombre = 'Amarilis Carolina Valera Valera Perez'
  AND (recruit_id IS NULL OR recruit_id <> '6d939ce4-c564-41fd-95c0-682658f58ce6');
