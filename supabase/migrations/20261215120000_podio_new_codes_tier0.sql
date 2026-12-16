-- ============================================================================
-- 20261215120000_podio_new_codes_tier0.sql
-- TIER 0 — TTAI "New Codes" (collector por alias propio)
-- ----------------------------------------------------------------------------
-- Reglas de negocio (decisión 2026-12-15):
--   · Tier 0 = tarifa plana $2.00/h sobre TODAS las horas del mes. No hay
--     meta de 100h ni tramos: el plan es "tarifa plana".
--   · Las horas del mes de un Tier 0 = horas normales del podio (aprobadas
--     Tier 1 de daily_podio) + horas ACEPTADAS de New Codes del mes (la fecha
--     que manda es `recorded_date`).
--   · La identidad del colector se resuelve por una tabla propia de alias
--     (ttai_collector_alias): la API de TTAI no trae roster de New Codes y
--     el `collector` de cada sesión es el correo de la cuenta.
--   · Tier 0 MANDA sobre el Tier 2 forzado (_podio_es_tier2_forzado) y sobre
--     la transición automática de tier: un Tier 0 nunca asciende ni degrada.
--   · La sincronización de las sesiones la hace la Edge Function
--     `ttai-new-codes-sync` (cron horario, ver bloque pg_cron al final).
--
-- Tablas nuevas:
--   · ttai_new_codes_sessions  — una fila por sesión (`ns_*`) de la API.
--   · ttai_collector_alias     — collector (correo) → nombre de la ficha.
--
-- RPC nuevas:
--   · get_podio_new_codes_daily(p_dias) — accepted/pending por persona y día.
--   · get_podio_new_codes_mes(p_mes)    — aceptadas del mes por persona.
--
-- RPC reemplazadas:
--   · get_podio_equipo()       — Tier 0 (tier = 0), incluye fichas origen
--                                'apply' con alias T0 (match exacto) y excluye
--                                las filas Tier 2 sueltas de personas Tier 0
--                                (match amplio por tokens).
--   · get_podio_tier_mes()     — devuelve también tier_base y manual.
--   · podio_calcular_tier_mes  — tier_base 0 = Tier 0 (sin transición).
--   · podio_set_tier_manual    — un manual Tier 0 deja tier_base = 0.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) Tablas
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ttai_new_codes_sessions (
  id               text PRIMARY KEY,                 -- ns_*
  status           text NOT NULL DEFAULT 'pending',
  hours            numeric(10,4) NOT NULL DEFAULT 0,
  accepted_at      timestamptz,
  collector        text NOT NULL,
  collector_norm   text NOT NULL,
  organization     text,
  workplace        text,
  task             text,
  invite_code      text,
  recorded_date    date,
  uploaded_date    date,
  recorded_at      timestamptz,
  rate_usd         numeric(10,4),
  amount_usd       numeric(12,4),
  flag             jsonb,
  raw              jsonb,
  synced_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ttai_new_codes_sessions_status_chk
    CHECK (status IN ('accepted', 'pending', 'rejected'))
);

COMMENT ON TABLE public.ttai_new_codes_sessions IS
  'Sesiones de TTAI New Codes (GET /new-codes/sessions). La sincroniza la Edge Function ttai-new-codes-sync. El mes de pago se define por recorded_date.';

CREATE INDEX IF NOT EXISTS ttai_new_codes_sessions_fecha_idx
  ON public.ttai_new_codes_sessions (recorded_date);
CREATE INDEX IF NOT EXISTS ttai_new_codes_sessions_collector_idx
  ON public.ttai_new_codes_sessions (collector_norm, recorded_date);
CREATE INDEX IF NOT EXISTS ttai_new_codes_sessions_status_idx
  ON public.ttai_new_codes_sessions (status);

-- RLS sin policies: solo service_role (Edge Function) y las RPC SECURITY
-- DEFINER de este archivo pueden leer/escribir.
ALTER TABLE public.ttai_new_codes_sessions ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.ttai_collector_alias (
  collector    text PRIMARY KEY,        -- correo del collector en minúsculas
  nombre       text NOT NULL,           -- nombre de la ficha en el podio
  nombre_norm  text NOT NULL,           -- _byp_norm(unaccent(nombre))
  activo       boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.ttai_collector_alias IS
  'Alias collector (correo de cuenta TTAI New Codes) → ficha del podio. Quien tiene alias aquí es Tier 0 (tier_base = 0).';

ALTER TABLE public.ttai_collector_alias ENABLE ROW LEVEL SECURITY;

-- Normaliza collector y nombre_norm en cada alta/edición.
CREATE OR REPLACE FUNCTION public._ttai_collector_alias_norm()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
BEGIN
  NEW.collector := lower(btrim(COALESCE(NEW.collector, '')));
  NEW.nombre_norm := public._byp_norm(unaccent(COALESCE(NEW.nombre, '')));
  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS trg_ttai_collector_alias_norm ON public.ttai_collector_alias;
CREATE TRIGGER trg_ttai_collector_alias_norm
  BEFORE INSERT OR UPDATE ON public.ttai_collector_alias
  FOR EACH ROW
  EXECUTE FUNCTION public._ttai_collector_alias_norm();

-- ----------------------------------------------------------------------------
-- 2) Alias iniciales (colectores reales vistos en la API 2026-12-16)
--    Los `deleted_*@anonymized.internal` se ignoran y los correos sin
--    persona identificada (oficinadecobranzavelacredit) no se mapean.
-- ----------------------------------------------------------------------------
INSERT INTO public.ttai_collector_alias (collector, nombre) VALUES
  ('adrianbarboza90@gmail.com',             'Luis Adrián Barboza Gaviria'),
  ('anastasiadelarosa2711@hotmail.com',     'Anastasia De La Rosa'),
  ('marialupitalr04@gmail.com',             'María Guadalupe Ledezma Rodríguez'),
  ('bleymerjoseperdomo+amador@gmail.com',   'Bleymer Jose Amador Perdomo'),
  ('nicole.aroba.2008@gmail.com',           'Nicole Rodríguez'),
  ('andreshutchings95@gmail.com',           'Andres Eduardo Hutchings Hernandez'),
  ('baby-princess143018@hotmail.com',       'Grace Karen Millan Hernandez'),
  ('mariapaulinaporrascp@gmail.com',        'Maria Paulina Porras Rios'),
  ('mchaconmacias@gmail.com',               'Maite Lorena Chacon Macias'),
  ('trabajarytrabajarmh@gmail.com',         'Manuel Hernandez Martinez')
ON CONFLICT (collector) DO UPDATE
  SET nombre   = EXCLUDED.nombre,
      activo   = true;

-- Ficha de Bleymer: aún no existía en equipo_empowerlink.
INSERT INTO public.equipo_empowerlink
  (nombre, email, estado, nivel, origen, fuente, supervisor)
VALUES
  ('Bleymer Jose Amador Perdomo', 'bleymerjoseperdomo@gmail.com', 'activo', 'bronce',
   'equipo', 'New Codes', 'Sin supervisor')
ON CONFLICT (nombre) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 3) Helpers: ¿el nombre es de una persona Tier 0?
--    · _podio_es_tier0_nombre        — EXACTO (nombre normalizado igual al del
--                                      alias). Es el que decide si una ficha es
--                                      Tier 0 (roster y filas de admin).
--    · _podio_es_tier0_nombre_amplio — exacto o subconjunto de tokens (así
--                                      "Maite chacon" ⊆ "Maite Lorena Chacon
--                                      Macias"). Solo se usa para ocultar filas
--                                      Tier 2 sueltas de una persona Tier 0:
--                                      con nombres cortos y genéricos (p. ej.
--                                      "maria rodriguez" de un lead) el subconjunto
--                                      daría falsos positivos si se usara para
--                                      decidir el tier de una ficha.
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

-- El nivel del roster (que usa el portal en "Mi equipo") se alinea a bronce
-- (= Tier 0) para las personas con alias New Codes.
UPDATE public.equipo_empowerlink e
SET nivel = 'bronce',
    updated_at = now()
WHERE public._podio_es_tier0_nombre(e.nombre)
  AND COALESCE(e.nivel, 'plata') <> 'bronce';

-- ----------------------------------------------------------------------------
-- 4) podio_tier_mes: tier_base ahora admite 0 (Tier 0)
-- ----------------------------------------------------------------------------
ALTER TABLE public.podio_tier_mes DROP CONSTRAINT IF EXISTS podio_tier_mes_base_chk;
ALTER TABLE public.podio_tier_mes
  ADD CONSTRAINT podio_tier_mes_base_chk CHECK (tier_base IN (0, 1, 2));

-- ----------------------------------------------------------------------------
-- 5) get_podio_equipo(): Tier 0 = 0; incluye origen 'apply' con alias T0;
--    excluye filas Tier 2 sueltas de personas Tier 0.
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
-- 6) get_podio_tier_mes(): agrega tier_base y manual
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_podio_tier_mes(text, text);

CREATE FUNCTION public.get_podio_tier_mes(
  p_desde text DEFAULT NULL,
  p_hasta text DEFAULT NULL
)
RETURNS TABLE (
  mes          text,
  nombre       text,
  nombre_norm  text,
  tier_base    smallint,
  tier         smallint,
  rango        text,
  horas_cierre numeric,
  con_datos    boolean,
  calculado_en timestamptz,
  manual       boolean
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $fn$
  SELECT t.mes, t.nombre, t.nombre_norm, t.tier_base, t.tier, t.rango,
         t.horas_cierre, t.con_datos, t.calculado_en, t.manual
  FROM public.podio_tier_mes t
  WHERE (p_desde IS NULL OR t.mes >= p_desde)
    AND (p_hasta IS NULL OR t.mes <= p_hasta)
  ORDER BY t.mes, t.nombre;
$fn$;

GRANT EXECUTE ON FUNCTION public.get_podio_tier_mes(text, text) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 7) RPC New Codes
-- ----------------------------------------------------------------------------

-- accepted/pending por persona y día de grabación (recorded_date).
-- `nombre` es el nombre de la ficha (alias). Los collectors sin alias salen
-- con su correo como nombre: el frontend no los cruza con nadie.
CREATE OR REPLACE FUNCTION public.get_podio_new_codes_daily(p_dias integer DEFAULT 90)
RETURNS jsonb
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
SET statement_timeout TO '60s'
AS $fn$
  WITH base AS (
    SELECT
      COALESCE(a.nombre, s.collector_norm) AS nombre,
      string_agg(DISTINCT s.collector_norm, ',') AS collector,
      s.recorded_date                     AS fecha,
      SUM(CASE WHEN s.status = 'accepted' THEN s.hours ELSE 0 END)::numeric(10,4) AS aceptadas,
      SUM(CASE WHEN s.status = 'pending'  THEN s.hours ELSE 0 END)::numeric(10,4) AS pendientes
    FROM public.ttai_new_codes_sessions s
    LEFT JOIN public.ttai_collector_alias a
      ON a.collector = s.collector_norm
     AND a.activo
    WHERE s.recorded_date IS NOT NULL
      AND s.recorded_date >= ((now() AT TIME ZONE 'America/Caracas')::date
                              - GREATEST(COALESCE(p_dias, 90), 1))
    GROUP BY 1, 3
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'nombre',                 nombre,
        'collector',              collector,
        'fecha',                  fecha,
        'horas_del_dia',          aceptadas,
        'horas_aprobadas_dia',    aceptadas,
        'horas_pendientes_dia',   pendientes
      )
      ORDER BY fecha, nombre
    ),
    '[]'::jsonb
  )
  FROM base;
$fn$;

GRANT EXECUTE ON FUNCTION public.get_podio_new_codes_daily(integer) TO anon, authenticated;

-- Aceptadas (y pendientes) del MES por persona. `p_mes` = primer día del mes;
-- sin parámetro usa el mes corriente en Caracas.
CREATE OR REPLACE FUNCTION public.get_podio_new_codes_mes(p_mes date DEFAULT NULL)
RETURNS TABLE (
  nombre               text,
  collector            text,
  horas_aprobadas_mes  numeric,
  horas_pendientes     numeric,
  dias                 integer
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $fn$
  WITH rango AS (
    SELECT COALESCE(
      date_trunc('month', p_mes)::date,
      date_trunc('month', (now() AT TIME ZONE 'America/Caracas')::timestamp)::date
    ) AS ini
  )
  SELECT
    COALESCE(a.nombre, s.collector_norm) AS nombre,
    string_agg(DISTINCT s.collector_norm, ',') AS collector,
    SUM(CASE WHEN s.status = 'accepted' THEN s.hours ELSE 0 END)::numeric(10,4) AS horas_aprobadas_mes,
    SUM(CASE WHEN s.status = 'pending'  THEN s.hours ELSE 0 END)::numeric(10,4) AS horas_pendientes,
    COUNT(DISTINCT s.recorded_date) FILTER (WHERE s.status = 'accepted')::int   AS dias
  FROM public.ttai_new_codes_sessions s
  CROSS JOIN rango r
  LEFT JOIN public.ttai_collector_alias a
    ON a.collector = s.collector_norm
   AND a.activo
  WHERE s.recorded_date >= r.ini
    AND s.recorded_date < (r.ini + interval '1 month')::date
  GROUP BY 1
  ORDER BY 1;
$fn$;

GRANT EXECUTE ON FUNCTION public.get_podio_new_codes_mes(date) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 8) podio_calcular_tier_mes(): tier_base 0 = Tier 0 (sin transición,
--    manda sobre el Tier 2 forzado)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.podio_calcular_tier_mes(p_mes text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_mes_prev text;
  v_reg record;
  v_cierre record;
  v_tier_prev smallint;
  v_rango_prev text;
  v_tier_new smallint;
  v_rango_new text;
  v_emails text[];
  v_n integer := 0;
BEGIN
  IF p_mes IS NULL OR p_mes !~ '^\d{4}-\d{2}$' THEN
    RAISE EXCEPTION 'podio_calcular_tier_mes: p_mes inválido (%)', p_mes;
  END IF;

  -- Mes anterior al que entra el estado (la transición usa su cierre).
  v_mes_prev := CASE
    WHEN split_part(p_mes, '-', 2) = '01'
      THEN lpad((substr(p_mes, 1, 4)::int - 1)::text, 4, '0') || '-12'
    ELSE substr(p_mes, 1, 4) || '-' || lpad((split_part(p_mes, '-', 2)::int - 1)::text, 2, '0')
  END;

  FOR v_reg IN
    WITH equipo AS (
      -- Fichas ya fusionadas por podio_roster_links (get_podio_equipo).
      -- tier = 0 identifica a las personas Tier 0 (New Codes).
      SELECT e.nombre,
             public._byp_norm(unaccent(e.nombre)) AS nombre_norm,
             e.tier::smallint AS tier_rpc,
             lower(btrim(COALESCE(e.email, ''))) AS email,
             COALESCE(
               (SELECT array_agg(DISTINCT lower(btrim(x)))
                  FROM unnest(COALESCE(e.emails, ARRAY[]::text[])) AS x
                 WHERE btrim(COALESCE(x, '')) <> ''),
               ARRAY[]::text[]
             ) AS emails
      FROM public.get_podio_equipo() e
      WHERE btrim(COALESCE(e.nombre, '')) <> ''
    ),
    -- Pareo adicional t2→t1 que la RPC no resolvió (espejo mergeTierMembers:
    -- email exacto, nombre normalizado igual o pareja parTier2).
    pareos AS (
      SELECT t.nombre_norm AS t2_norm, m.nombre_norm AS t1_norm
      FROM equipo t
      JOIN equipo m ON m.tier_rpc = 1
      WHERE t.tier_rpc = 2
        AND (
          (t.email <> '' AND t.email = m.email)
          OR t.nombre_norm = m.nombre_norm
          OR (public._podio_par_tier2(t.nombre_norm) IS NOT NULL
              AND public._podio_par_tier2(t.nombre_norm) = public._podio_par_tier2(m.nombre_norm))
        )
    ),
    personas AS (
      SELECT eq.nombre,
             eq.nombre_norm,
             eq.email,
             eq.emails,
             (CASE
               -- Tier 0 MANDA sobre todo (incluido Tier 2 forzado).
               WHEN eq.tier_rpc = 0 THEN 0
               WHEN eq.tier_rpc = 2 THEN 2
               WHEN EXISTS (SELECT 1 FROM pareos p WHERE p.t1_norm = eq.nombre_norm) THEN 2
               WHEN public._podio_es_tier2_forzado(eq.nombre_norm) THEN 2
               ELSE 1
             END)::smallint AS tier_base,
             eq.tier_rpc
      FROM equipo eq
    ),
    -- Set de emails TTAI de la ficha (mismo criterio de siempre).
    emails_p AS (
      SELECT p.nombre_norm,
             ARRAY(
               SELECT DISTINCT lower(btrim(z.x))
               FROM unnest(
                 ARRAY(
                   SELECT lower(btrim(u))
                   FROM unnest(
                     p.email
                     || COALESCE((
                          SELECT array_agg(DISTINCT t2.email)
                          FROM pareos pr
                          JOIN equipo t2 ON t2.nombre_norm = pr.t2_norm
                          WHERE pr.t1_norm = p.nombre_norm AND t2.email <> ''
                        ), ARRAY[]::text[])
                     || CASE
                          WHEN public._podio_es_tier2_forzado(p.nombre_norm) AND p.tier_base <> 0 THEN
                            COALESCE((
                              SELECT array_agg(DISTINCT t2.email)
                              FROM equipo t2
                              WHERE t2.tier_rpc = 2
                                AND t2.email <> ''
                                AND t2.nombre_norm <> p.nombre_norm
                                AND public._podio_tokens_subset(t2.nombre_norm, p.nombre_norm)
                            ), ARRAY[]::text[])
                          ELSE ARRAY[]::text[]
                        END
                   ) AS u
                   WHERE btrim(COALESCE(u, '')) <> ''
                 )
                 ||
                 ARRAY(
                   SELECT lower(btrim(v))
                   FROM unnest(p.emails || public._podio_emails_alias(p.nombre_norm)) AS v
                   WHERE btrim(COALESCE(v, '')) <> ''
                     AND NOT EXISTS (
                       SELECT 1 FROM equipo o
                       WHERE o.nombre_norm <> p.nombre_norm
                         AND o.email = lower(btrim(v))
                         AND o.nombre_norm NOT IN (
                           SELECT pr.t2_norm FROM pareos pr WHERE pr.t1_norm = p.nombre_norm
                         )
                     )
                 )
               ) AS z(x)
               WHERE btrim(COALESCE(z.x, '')) <> ''
             ) AS emails
      FROM personas p
    )
    SELECT pe.nombre, pe.nombre_norm, pe.tier_base, ep.emails
    FROM personas pe
    JOIN emails_p ep ON ep.nombre_norm = pe.nombre_norm
  LOOP
    v_emails := COALESCE(v_reg.emails, ARRAY[]::text[]);

    -- Cierre del mes ANTERIOR (insumo de la transición).
    SELECT * INTO v_cierre
    FROM public.podio_cierre_mes(v_reg.nombre_norm, v_emails, v_mes_prev);

    -- Estado previo: fila del mes anterior; sin fila → semilla = roster.
    SELECT t.tier, t.rango INTO v_tier_prev, v_rango_prev
    FROM public.podio_tier_mes t
    WHERE t.mes = v_mes_prev AND t.nombre_norm = v_reg.nombre_norm;

    IF FOUND THEN
      SELECT tt.tier, tt.rango INTO v_tier_new, v_rango_new
      FROM public.podio_transicion_tier(
        v_tier_prev, v_rango_prev, v_cierre.con_datos, v_cierre.horas
      ) tt;
    ELSE
      v_tier_new := v_reg.tier_base;
      v_rango_new := 'base';
    END IF;

    -- TIER 0: tarifa plana, nunca asciende ni degrada. Manda sobre el
    -- Tier 2 forzado y sobre la transición.
    IF v_reg.tier_base = 0 THEN
      v_tier_new := 0;
      v_rango_new := 'base';
    END IF;

    -- Personas forzadas Tier 2: su asignación manda y NUNCA degradan a
    -- Tier 1 por horas (salvo que sean Tier 0).
    IF v_reg.tier_base <> 0
       AND public._podio_es_tier2_forzado(v_reg.nombre_norm)
       AND v_tier_new = 1 THEN
      v_tier_new := 2;
      v_rango_new := 'base';
    END IF;

    INSERT INTO public.podio_tier_mes
      (mes, nombre, nombre_norm, tier_base, tier, rango, horas_cierre, con_datos, calculado_en)
    VALUES
      (p_mes, v_reg.nombre, v_reg.nombre_norm, v_reg.tier_base,
       v_tier_new, v_rango_new,
       CASE WHEN v_cierre.con_datos THEN v_cierre.horas ELSE NULL END,
       v_cierre.con_datos, now())
    ON CONFLICT (mes, nombre_norm) DO UPDATE
      SET tier_base    = EXCLUDED.tier_base,
          tier         = EXCLUDED.tier,
          rango        = EXCLUDED.rango,
          horas_cierre = EXCLUDED.horas_cierre,
          con_datos    = EXCLUDED.con_datos,
          calculado_en = now()
    -- Las filas fijadas manualmente desde /admin no se recalculan.
    WHERE public.podio_tier_mes.manual = false;

    v_n := v_n + 1;
  END LOOP;

  RETURN v_n;
END;
$fn$;

COMMENT ON FUNCTION public.podio_calcular_tier_mes(text) IS
  'ESPEJO de resolverEstadoMes() en aitrainer/podio/src/utils/tierEstado.ts. SYNC si cambian las reglas allá. Parches 20261212 (forzados no degradan, respeta filas manual) + 20261215 (tier_base 0 = Tier 0, sin transición y manda sobre el forzado).';

-- ----------------------------------------------------------------------------
-- 9) podio_set_tier_manual(): un Tier 0 manual deja tier_base = 0
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.podio_set_tier_manual(text, integer, text);

CREATE OR REPLACE FUNCTION public.podio_set_tier_manual(
  p_nombre text,
  p_tier   integer,
  p_rango  text DEFAULT 'base'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_norm   text;
  v_mes    text;
  v_tier   smallint;
  v_rango  text;
  v_base   smallint;
  v_nombre text;
BEGIN
  IF p_nombre IS NULL OR btrim(p_nombre) = '' THEN
    RAISE EXCEPTION 'podio_set_tier_manual: p_nombre vacío';
  END IF;

  v_tier := CASE WHEN COALESCE(p_tier, 1) IN (0, 1, 2) THEN p_tier::smallint ELSE 1::smallint END;
  v_rango := CASE WHEN p_rango IN ('base', 'pro', 'elite') THEN p_rango ELSE 'base' END;
  IF v_tier <> 2 THEN
    v_rango := 'base';
  END IF;

  v_norm := public._byp_norm(public.unaccent(p_nombre));
  v_mes  := to_char((now() AT TIME ZONE 'America/Caracas')::date, 'YYYY-MM');

  SELECT t.nombre, t.tier_base INTO v_nombre, v_base
  FROM public.podio_tier_mes t
  WHERE t.nombre_norm = v_norm
  ORDER BY t.mes DESC
  LIMIT 1;

  IF v_nombre IS NULL THEN
    SELECT e.nombre INTO v_nombre
    FROM public.equipo_empowerlink e
    WHERE public._byp_norm(public.unaccent(e.nombre)) = v_norm
    LIMIT 1;
  END IF;

  IF v_nombre IS NULL THEN
    SELECT t.nombre INTO v_nombre
    FROM public.podio_tier_mes t
    WHERE public._podio_tokens_subset(v_norm, t.nombre_norm)
       OR public._podio_tokens_subset(t.nombre_norm, v_norm)
    ORDER BY t.mes DESC
    LIMIT 1;
  END IF;

  v_nombre := COALESCE(v_nombre, p_nombre);

  -- tier_base = 0 (fuente de horas New Codes) cuando el admin fija Tier 0 o
  -- cuando la persona tiene alias de colector. Un Tier 1/2 manual vuelve a
  -- tomar la fuente del roster (historial / forzado).
  IF v_tier = 0 OR public._podio_es_tier0_nombre(v_nombre) THEN
    v_base := 0;
  ELSIF v_base IS NULL OR v_base = 0 THEN
    v_base := CASE
      WHEN public._podio_es_tier2_forzado(v_norm) THEN 2
      WHEN v_tier = 2 THEN 2
      ELSE 1
    END;
  END IF;
  IF v_base NOT IN (0, 1, 2) THEN
    v_base := 1;
  END IF;

  INSERT INTO public.podio_tier_mes
    (mes, nombre, nombre_norm, tier_base, tier, rango, horas_cierre, con_datos, calculado_en, manual)
  VALUES
    (v_mes, v_nombre, v_norm, v_base, v_tier, v_rango, NULL, false, now(), true)
  ON CONFLICT (mes, nombre_norm) DO UPDATE
    SET tier         = EXCLUDED.tier,
        rango        = EXCLUDED.rango,
        tier_base    = EXCLUDED.tier_base,
        manual       = true,
        calculado_en = now();
END;
$fn$;

GRANT EXECUTE ON FUNCTION public.podio_set_tier_manual(text, integer, text) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 10) Recalcular el mes corriente (aplica Tier 0 a las filas existentes y
--     crea las de las fichas nuevas) y limpiar filas Tier 0 huérfanas de este
--     mismo cálculo (p. ej. un lead que dejó de cruzar como Tier 0). Las filas
--     manuales del admin no se tocan.
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_mes text := to_char((now() AT TIME ZONE 'America/Caracas')::date, 'YYYY-MM');
BEGIN
  PERFORM public.podio_calcular_tier_mes(v_mes);

  DELETE FROM public.podio_tier_mes t
  WHERE t.mes = v_mes
    AND t.tier_base = 0
    AND t.manual = false
    AND NOT EXISTS (
      SELECT 1
      FROM public.get_podio_equipo() e
      WHERE e.tier = 0
        AND public._byp_norm(unaccent(e.nombre)) = t.nombre_norm
    );
END
$$;

-- ----------------------------------------------------------------------------
-- 11) pg_cron horario: llamar la Edge Function ttai-new-codes-sync
--     Guardado con IF: en el harness de pruebas (PGlite) pg_cron no existe.
-- ----------------------------------------------------------------------------
DO $job$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'ttai_new_codes_sync') THEN
      PERFORM cron.unschedule('ttai_new_codes_sync');
    END IF;
    PERFORM cron.schedule(
      'ttai_new_codes_sync',
      '10 * * * *',
      $cmd$
        SELECT net.http_post(
          url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'tier2_project_url')
                 || '/functions/v1/ttai-new-codes-sync',
          headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'apikey', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'tier2_anon_key'),
            'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'tier2_anon_key'),
            'x-sync-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'tier2_sync_secret')
          ),
          body := '{"action":"sync"}'::jsonb,
          timeout_milliseconds := 120000
        );
      $cmd$
    );
  ELSE
    RAISE NOTICE 'pg_cron no disponible: el job ttai_new_codes_sync no se programó';
  END IF;
END
$job$;
