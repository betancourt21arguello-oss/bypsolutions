-- ============================================================================
-- Rooster interno: vinculos Podio (Tier 2) -> cuentas de Train Them AI
-- ----------------------------------------------------------------------------
-- Cada fila del rooster asocia una URL de Podio (?agente=NOMBRE) con UN correo
-- Tier 2. Varias filas pueden apuntar a la misma URL: las horas de todas esas
-- cuentas se suman en la ficha de Podio del agente.
--
-- Reglas:
--   * Un correo Tier 2 solo puede contribuir a UNA URL (indice unico). Asi se
--     evita que la misma cuenta sume en dos metas distintas.
--   * El nombre del agente se guarda canonico (tal cual esta en la BD) para que
--     get_podio_equipo() lo cruce sin depender de mayusculas ni espacios.
--   * La tabla queda con RLS y sin policies: la usa el backend de /rooster con
--     service_role y la RPC SECURITY DEFINER. El navegador nunca la escribe.
--
-- get_podio_equipo() ahora devuelve dos columnas extra:
--   tier2_horas_aprobadas / tier2_no_aprobadas
-- El frontend ya las usa (utils/horas.ts) cuando tier = 2, de modo que la paga
-- se calcula con la suma de las cuentas vinculadas y no con las horas Tier 1.
-- ============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Tabla de vinculos
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.podio_roster_links (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  podio_url    text NOT NULL,
  podio_agent  text NOT NULL,
  tier2_email  text NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  created_by   text
);

COMMENT ON TABLE public.podio_roster_links IS
  'Rooster interno: une una URL de Podio con una cuenta Tier 2 (Train Them AI). Varias cuentas por URL suman horas.';
COMMENT ON COLUMN public.podio_roster_links.podio_agent IS
  'Nombre canonico del agente en Podio (el mismo que usa ?agente=).';
COMMENT ON COLUMN public.podio_roster_links.tier2_email IS
  'Correo de la cuenta Tier 2 (equipo_tier2.email). Un correo solo puede estar en una URL.';

-- Un correo Tier 2 no puede sumar a dos metas distintas.
CREATE UNIQUE INDEX IF NOT EXISTS podio_roster_links_email_key
  ON public.podio_roster_links (lower(btrim(tier2_email)));

CREATE INDEX IF NOT EXISTS podio_roster_links_agent_idx
  ON public.podio_roster_links (lower(btrim(podio_agent)));

ALTER TABLE public.podio_roster_links ENABLE ROW LEVEL SECURITY;
-- Sin policies: solo service_role (Pages Function /rooster) y las funciones
-- SECURITY DEFINER de este archivo pueden leer o escribir la tabla.

-- ---------------------------------------------------------------------------
-- 2. Parser de horas (TEXT, admite coma decimal)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._podio_horas_num(p_valor text)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  WITH limpio AS (
    SELECT
      CASE
        WHEN position(',' in coalesce(p_valor, '')) > 0
         AND position('.' in coalesce(p_valor, '')) > 0
          THEN replace(replace(coalesce(p_valor, ''), '.', ''), ',', '.')
        ELSE replace(coalesce(p_valor, ''), ',', '.')
      END AS v
  )
  SELECT COALESCE(
    NULLIF(regexp_replace(v, '[^0-9.\-]', '', 'g'), ''),
    '0'
  )::numeric
  FROM limpio;
$$;

-- ---------------------------------------------------------------------------
-- 3. get_podio_equipo(): Tier 1 + Tier 2 + cuentas vinculadas
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_podio_equipo();

DO $migration$
DECLARE
  v_col text;
BEGIN
  SELECT c.column_name INTO v_col
  FROM information_schema.columns c
  WHERE c.table_schema = 'public'
    AND c.table_name   = 'equipo_empowerlink'
    AND lower(c.column_name) = 'prev_month'
  ORDER BY (c.column_name = 'prev_month') DESC
  LIMIT 1;

  IF v_col IS NULL THEN
    ALTER TABLE public.equipo_empowerlink ADD COLUMN prev_month text;
    v_col := 'prev_month';
  END IF;

  EXECUTE format($fmt$
    CREATE OR REPLACE FUNCTION public.get_podio_equipo()
    RETURNS TABLE (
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
        CASE WHEN a.agent_key IS NOT NULL
          THEN round(a.horas, 2)::text
          ELSE e.horas_aprobadas
        END AS horas_aprobadas,
        CASE WHEN a.agent_key IS NOT NULL
          THEN round(a.no_aprobadas, 2)::text
          ELSE e.no_aprobadas
        END AS no_aprobadas,
        e.supervisor,
        e.flag,
        e.suppervisot_id,
        CASE WHEN a.agent_key IS NOT NULL
          THEN coalesce(a.updated_at, e.updated_at)
          ELSE e.updated_at
        END AS updated_at,
        CASE WHEN a.agent_key IS NOT NULL
          THEN NULL
          ELSE e.%I
        END AS prev_month,
        CASE WHEN a.agent_key IS NOT NULL THEN 2 ELSE 1 END AS tier,
        CASE WHEN a.agent_key IS NOT NULL
          THEN a.email_principal
          ELSE e.email
        END AS email,
        't1:' || coalesce(e.id::text, e.nombre) AS miembro_key,
        CASE WHEN a.agent_key IS NOT NULL
          THEN a.headmount_propio
          ELSE false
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
          WHERE lower(btrim(alias.podio_agent)) = lower(btrim(e.nombre))
            AND btrim(coalesce(alias.minute_email, '')) <> ''
        ) AS emails
      FROM public.equipo_empowerlink e
      LEFT JOIN links_agg a
        ON lower(btrim(e.nombre)) = a.agent_key
      WHERE COALESCE(e.origen, 'equipo') <> 'apply'
        -- Personas comerciales: no son agentes de produccion.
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
        -- Una cuenta vinculada se oculta como ficha suelta: sus horas ya se
        -- sumaron en la ficha base. La excepcion es la propia ficha base
        -- Tier 2 (su full_name es el agente de la URL).
        AND (
          a.agent_key IS NOT NULL
          OR NOT EXISTS (
            SELECT 1
            FROM public.podio_roster_links l
            WHERE lower(btrim(l.tier2_email)) = lower(btrim(t.email))
          )
        )
        -- Si la ficha base es Tier 1 y esta vinculada, su antigua fila Tier 2
        -- no debe aparecer tambien.
        AND NOT EXISTS (
          SELECT 1
          FROM links_agg a1
          JOIN public.equipo_empowerlink e2
            ON lower(btrim(e2.nombre)) = a1.agent_key
          WHERE a1.agent_key = lower(btrim(coalesce(t.full_name, t.email)))
        );
    $body$;
  $fmt$, v_col);
END
$migration$;

GRANT EXECUTE ON FUNCTION public.get_podio_equipo() TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Vinculos iniciales solicitados
--    Jonathan Jose Ruiz Perez (URL de Podio) recibe las horas de sus dos
--    cuentas Tier 2: Jonathan Ruiz y Niuvelis Patricia Mora Rodriguez.
-- ---------------------------------------------------------------------------
INSERT INTO public.podio_roster_links (podio_url, podio_agent, tier2_email)
VALUES
  (
    'https://bypsolutionsbpo.com/aitrainer/podio/?agente=Jonathan+Jose+Ruiz+Perez',
    'Jonathan Jose Ruiz Perez',
    'jjruizperezd05@gmail.com'
  ),
  (
    'https://bypsolutionsbpo.com/aitrainer/podio/?agente=Jonathan+Jose+Ruiz+Perez',
    'Jonathan Jose Ruiz Perez',
    'pgandresaristi24@gmail.com'
  )
ON CONFLICT DO NOTHING;

COMMIT;
