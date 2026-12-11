-- ============================================================================
-- 20261211000000_podio_tier_mes.sql
-- TIER EFECTIVO DEL MES — cálculo automático e infalible en la BD.
--
-- Espejo SQL del motor del frontend (aitrainer/podio/src/utils/tierEstado.ts +
-- utils/tarifas.ts). Si cambian las reglas ALLÁ, hay que cambiarlas ACÁ:
-- las funciones llevan comentario SYNC.
--
-- REGLAS (idénticas a proximoEstado() en utils/tierEstado.ts; umbrales
-- inclusivos; horas = cierre del mes anterior):
--   · Tier 0              → sin transiciones (se conserva).
--   · Sin datos del mes   → se conserva el estado (nunca se degrada a ciegas).
--   · Tier 1              → ≥101h cierra como Tier 2 base; si no, sigue Tier 1.
--                           (Con >115h también: de T1 se sube primero a T2.)
--   · Tier 2 base         → <101h cierra como Tier 1; ≥115h asciende a Pro;
--                           101–114.99h se mantiene.
--   · Tier 2 Pro          → <101h cierra como Tier 1; ≥115h asciende a Elite;
--                           101–114.99h se mantiene Pro.
--   · Tier 2 Elite        → <101h cierra como Tier 1; ≥101h se mantiene Elite.
--   · Pro/Elite NO cambian la tarifa: siguen en el tramo 101+ ($3.50/h).
--
-- SEMÁNTICA DE LA FILA: podio_tier_mes(mes = X) guarda el estado que ENTRA al
-- mes X, es decir la transición aplicada con el cierre del mes X-1. El cron
-- corre el día 1 de cada mes y calcula la fila del mes que empieza.
--
-- CIERRE (idéntico a cierreMes() del frontend):
--   horas = aprobadas Tier 1 del mes (get_podio_mes.horas_aprobadas_mes)
--         + aprobadas Tier 2 del mes (deltas diarios equipo_tier2_daily,
--           atribuidos por email del roster — igual que emailToName en App.tsx)
--         + ajuste manual del mes en horas (los ajustes en dólares no suman
--           horas; se pagan tal cual).
--   con_datos = existe fila en get_podio_mes O filas TTAI del mes O ajuste.
--
-- PERSONAS: las fichas de get_podio_equipo() (que ya fusiona los vínculos de
-- podio_roster_links). El pareo t2→t1 adicional espejo a mergeTierMembers
-- (email exacto, nombre normalizado igual, parTier2) y las semillas de
-- esTier2Forzado / getEmailsAdicionales (utils/tiers.ts) están replicadas en
-- _podio_es_tier2_forzado / _podio_emails_alias — SYNC si cambian allá.
--
-- Divergencias conocidas y a propósito (el frontend tiene fallback local con
-- resolverEstadoMes, así que una fila ausente o imperfecta nunca rompe nada):
--   · deduplicateMembers/nombreVisible (alias de nombre) no se replica: si el
--     nombre visible canónico difiere del nombre del roster, el lookup no
--     encuentra fila y el frontend camina la ventana local (mismo resultado
--     práctico en la mayoría de los casos).
--   · Sin fila previa (mes anterior) la semilla es el tier del roster SIN
--     aplicar el cierre: igual que el frontend, que siembra con el roster
--     antes de la ventana.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 0) Tabla
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.podio_tier_mes (
  mes           text        NOT NULL, -- 'YYYY-MM' del mes al que ENTRA el estado
  nombre        text        NOT NULL, -- nombre de la ficha (tal cual get_podio_equipo)
  nombre_norm   text        NOT NULL, -- _byp_norm(unaccent(nombre)): clave de lookup
  tier_base     smallint    NOT NULL, -- tier del roster (post-fusión): fuente de horas/contactos
  tier          smallint    NOT NULL, -- tier efectivo que entra al mes (0/1/2)
  rango         text        NOT NULL DEFAULT 'base', -- 'base' | 'pro' | 'elite'
  horas_cierre  numeric(8,2),         -- horas del mes ANTERIOR (insumo; NULL si sin datos)
  con_datos     boolean     NOT NULL DEFAULT false, -- hubo registro en el mes anterior
  calculado_en  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT podio_tier_mes_pkey PRIMARY KEY (mes, nombre_norm),
  CONSTRAINT podio_tier_mes_rango_chk CHECK (rango IN ('base', 'pro', 'elite')),
  CONSTRAINT podio_tier_mes_tier_chk  CHECK (tier IN (0, 1, 2)),
  CONSTRAINT podio_tier_mes_base_chk  CHECK (tier_base IN (1, 2))
);

COMMENT ON TABLE public.podio_tier_mes IS
  'Tier EFECTIVO por mes y persona, calculado por podio_calcular_tier_mes (cron día 1). Fila (mes=X) = estado que entra al mes X (transición con el cierre de X-1). Espejo de aitrainer/podio/src/utils/tierEstado.ts — SYNC.';
COMMENT ON COLUMN public.podio_tier_mes.tier_base IS
  'Tier del roster post-fusión (mergeTierMembers): decide la FUENTE de horas y los contactos, nunca la tarifa.';
COMMENT ON COLUMN public.podio_tier_mes.horas_cierre IS
  'Horas del cierre del mes anterior con las que se decidió esta fila (NULL si con_datos = false).';

CREATE INDEX IF NOT EXISTS podio_tier_mes_mes_idx ON public.podio_tier_mes (mes);

-- RLS sin policies: se lee exclusivamente vía las RPC SECURITY DEFINER de abajo.
ALTER TABLE public.podio_tier_mes ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 1) Semillas espejo de utils/tiers.ts (SYNC si cambian allá)
-- ----------------------------------------------------------------------------

-- Espejo de esTier2Forzado() (utils/tiers.ts). Entrada: nombre ya normalizado.
CREATE OR REPLACE FUNCTION public._podio_es_tier2_forzado(p_norm text)
RETURNS boolean
LANGUAGE sql IMMUTABLE
AS $fn$
  SELECT COALESCE(position('florimelda' IN p_norm) > 0, false)
      OR (position('luis' IN p_norm) > 0 AND position('diaz' IN p_norm) > 0)
      OR position('fihama' IN p_norm) > 0
      OR (position('maria' IN p_norm) > 0 AND position('villegas' IN p_norm) > 0)
      OR (position('dennych' IN p_norm) > 0 AND position('pino' IN p_norm) > 0)
      OR (position('liliana' IN p_norm) > 0 AND position('castro' IN p_norm) > 0)
      OR (position('oscar' IN p_norm) > 0 AND position('flores' IN p_norm) > 0
          AND position('henriquez' IN p_norm) > 0)
      OR (position('yoscary' IN p_norm) > 0 AND position('mata' IN p_norm) > 0)
      OR (position('tayron' IN p_norm) > 0 AND position('alvarez' IN p_norm) > 0
          AND position('mata' IN p_norm) > 0)
      OR (position('maite' IN p_norm) > 0 AND position('chacon' IN p_norm) > 0
          AND (position('lorena' IN p_norm) > 0 OR position('macias' IN p_norm) > 0))
      OR (position('wendy' IN p_norm) > 0 AND position('lovera' IN p_norm) > 0
          AND position('hernandez' IN p_norm) > 0)
      OR (position('miranda' IN p_norm) > 0 AND position('camacho' IN p_norm) > 0
          AND position('ochoa' IN p_norm) > 0)
      OR (position('yannelys' IN p_norm) > 0 AND position('yamali' IN p_norm) > 0
          AND position('montilla' IN p_norm) > 0)
      OR (position('francis' IN p_norm) > 0 AND position('leo' IN p_norm) > 0
          AND position('rodriguez' IN p_norm) > 0);
$fn$;

-- Espejo de parTier2() (utils/tiers.ts): pareja de tokens que identifica a la
-- misma persona entre el nombre de EmpowerLink y el nombre corto del roster T2.
CREATE OR REPLACE FUNCTION public._podio_par_tier2(p_norm text)
RETURNS text
LANGUAGE sql IMMUTABLE
AS $fn$
  SELECT CASE
    WHEN position('dennych' IN p_norm) > 0 AND position('pino' IN p_norm) > 0 THEN 'dennych:pino'
    WHEN position('liliana' IN p_norm) > 0 AND position('castro' IN p_norm) > 0 THEN 'liliana:castro'
    WHEN position('fihama' IN p_norm) > 0 AND position('villarroel' IN p_norm) > 0 THEN 'fihama:villarroel'
    WHEN position('luis' IN p_norm) > 0 AND position('diaz' IN p_norm) > 0 THEN 'luis:diaz'
    WHEN position('maria' IN p_norm) > 0 AND position('villegas' IN p_norm) > 0 THEN 'maria:villegas'
    ELSE NULL
  END;
$fn$;

-- Espejo de getEmailsAdicionales() (utils/tiers.ts): emails adicionales de
-- TTAI que aportan horas a esta ficha. SYNC si cambian allá.
CREATE OR REPLACE FUNCTION public._podio_emails_alias(p_norm text)
RETURNS text[]
LANGUAGE sql IMMUTABLE
AS $fn$
  SELECT CASE
    WHEN position('tayron' IN p_norm) > 0 AND position('alvarez' IN p_norm) > 0
         AND position('mata' IN p_norm) > 0 THEN ARRAY[
      'alvareztayron99@gmail.com', 'yoscarymata09@gmail.com', 'yroscamata9@gmail.com',
      'yroalayos42@gmail.com', 'matamata1313y@gmail.com', 'matayoscary9@gmail.com',
      'alanysalvarez2106@gmail.com', 'bmata0642@gmail.com', 'tayrongaboalvarez@gmail.com']
    WHEN position('florimelda' IN p_norm) > 0 THEN ARRAY[
      'florisanchz+sanchez@gmail.com', 'florisanchz@gmail.com']
    WHEN position('oliver' IN p_norm) > 0 AND position('rojas' IN p_norm) > 0
         AND position('perez' IN p_norm) > 0 THEN ARRAY[
      'oliverrojas1395+javier@gmail.com', 'tamboressoncaribedecagua@gmail.com',
      'oliverrojas1395@gmail.com']
    WHEN position('oscar' IN p_norm) > 0 AND position('flores' IN p_norm) > 0
         AND position('henriquez' IN p_norm) > 0 THEN ARRAY[
      'oscarconfut@hotmail.com', 'oscarfloreshenriquez9@gmail.com',
      'oscardavidhenriquez@gmail.com']
    WHEN position('nicole' IN p_norm) > 0 AND position('rodriguez' IN p_norm) > 0 THEN ARRAY[
      'nicole.aroba.2008@gmail.com', 'nicole.elisa2125@gmail.com']
    WHEN position('yannelys' IN p_norm) > 0 AND position('yamali' IN p_norm) > 0
         AND position('montilla' IN p_norm) > 0 THEN ARRAY[
      'montillayannelys57+yamali@gmail.com', 'montillayannelys57@gmail.com']
    WHEN position('francis' IN p_norm) > 0 AND position('leo' IN p_norm) > 0
         AND position('rodriguez' IN p_norm) > 0 THEN ARRAY[
      'stefanycontrerasal@gmail.com', 'francisleor@gmail.com']
    ELSE ARRAY[]::text[]
  END;
$fn$;

-- ¿Todos los tokens de p_corto (≥2) aparecen como palabra en p_largo? Se usa
-- solo para emparejar las filas forzadas a Tier 2 (p. ej. "Maite chacon" ⊆
-- "Maite Lorena Chacon Macias"), donde el nombre corto difiere del completo.
CREATE OR REPLACE FUNCTION public._podio_tokens_subset(p_corto text, p_largo text)
RETURNS boolean
LANGUAGE sql IMMUTABLE
AS $fn$
  SELECT COALESCE(array_length(tok, 1), 0) >= 2
     AND NOT EXISTS (
       SELECT 1
       FROM unnest(string_to_array(COALESCE(p_corto, ''), ' ')) AS c(t)
       WHERE btrim(c.t) <> ''
         AND btrim(c.t) <> ALL (string_to_array(COALESCE(p_largo, ''), ' '))
     )
  FROM (SELECT string_to_array(COALESCE(p_corto, ''), ' ') AS tok) s;
$fn$;

-- ----------------------------------------------------------------------------
-- 2) Transición de estado (SYNC con proximoEstado() en utils/tierEstado.ts)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.podio_transicion_tier(
  p_tier_prev  smallint,
  p_rango_prev text,
  p_con_datos  boolean,
  p_horas      numeric
)
RETURNS TABLE (tier smallint, rango text)
LANGUAGE sql IMMUTABLE
AS $fn$
  SELECT
    (CASE
      WHEN COALESCE(p_tier_prev, 0) = 0 THEN 0
      WHEN NOT COALESCE(p_con_datos, false) THEN p_tier_prev
      WHEN p_tier_prev = 1 THEN CASE WHEN COALESCE(p_horas, 0) >= 101 THEN 2 ELSE 1 END
      WHEN COALESCE(p_horas, 0) < 101 THEN 1
      ELSE 2
    END)::smallint AS tier,
    (CASE
      WHEN COALESCE(p_tier_prev, 0) = 0 THEN 'base'
      WHEN NOT COALESCE(p_con_datos, false) THEN COALESCE(p_rango_prev, 'base')
      WHEN p_tier_prev = 1 THEN 'base'
      WHEN COALESCE(p_horas, 0) < 101 THEN 'base'
      WHEN COALESCE(p_rango_prev, 'base') = 'base' AND p_horas >= 115 THEN 'pro'
      WHEN COALESCE(p_rango_prev, 'base') = 'pro'   AND p_horas >= 115 THEN 'elite'
      ELSE COALESCE(p_rango_prev, 'base')
    END)::text AS rango;
$fn$;

COMMENT ON FUNCTION public.podio_transicion_tier(smallint, text, boolean, numeric) IS
  'ESPEJO de proximoEstado() en aitrainer/podio/src/utils/tierEstado.ts. SYNC si cambian las reglas allá.';

-- ----------------------------------------------------------------------------
-- 3) Cierre de un mes para una persona (SYNC con cierreMes() en tierEstado.ts)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.podio_cierre_mes(
  p_nombre_norm text,
  p_emails      text[],
  p_mes         text
)
RETURNS TABLE (con_datos boolean, horas numeric)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_ini date;
  v_fin date;
  v_hay_fila boolean;
  v_t1 numeric := 0;
  v_ttai_filas bigint := 0;
  v_ttai_horas numeric := 0;
  v_hay_ajuste boolean := false;
  v_aj_monto numeric := 0;
  v_aj_dolares numeric := 0;
BEGIN
  IF p_mes IS NULL OR p_mes !~ '^\d{4}-\d{2}$' THEN
    RAISE EXCEPTION 'podio_cierre_mes: p_mes inválido (%)', p_mes;
  END IF;
  v_ini := to_date(p_mes || '-01', 'YYYY-MM-DD');
  v_fin := (v_ini + interval '1 month')::date;

  -- (a) Aprobadas Tier 1: mismo criterio que get_podio_mes(p_mes).
  SELECT EXISTS (
    SELECT 1 FROM public.daily_podio d
    WHERE d.fecha >= v_ini AND d.fecha < v_fin
      AND public._byp_norm(unaccent(d.nombre)) = p_nombre_norm
  ),
  CASE WHEN COUNT(*) FILTER (WHERE d.horas_aprobadas_dia IS NOT NULL) > 0
       THEN COALESCE(SUM(d.horas_aprobadas_dia), 0)
       ELSE 0 END
  INTO v_hay_fila, v_t1
  FROM public.daily_podio d
  WHERE d.fecha >= v_ini AND d.fecha < v_fin
    AND public._byp_norm(unaccent(d.nombre)) = p_nombre_norm;

  -- (b) Aprobadas Tier 2 (TTAI): deltas diarios atribuidos POR EMAIL del
  --     roster, igual que emailToName/tier2DailyMapped en App.tsx. No hay
  --     fallback por nombre: un correo huérfano no se atribuye a nadie.
  SELECT COUNT(*), COALESCE(SUM(t.approved_hours), 0)
  INTO v_ttai_filas, v_ttai_horas
  FROM public.equipo_tier2_daily t
  WHERE t.fecha >= v_ini AND t.fecha < v_fin
    AND p_emails IS NOT NULL
    AND lower(btrim(t.email)) = ANY (p_emails);

  -- (c) Ajuste manual del mes (más reciente por fecha, como idxAjustesPorNombre
  --     del frontend): los ajustes en dólares no suman horas.
  SELECT a.ajuste_manual_monto, COALESCE(a.ajuste_manual_dolares, 0)
  INTO v_aj_monto, v_aj_dolares
  FROM public.ajustes_manuales a
  WHERE a.ajuste_manual_fecha >= v_ini
    AND a.ajuste_manual_fecha < v_fin
    AND public._byp_norm(unaccent(a.nombre)) = p_nombre_norm
  ORDER BY a.ajuste_manual_fecha DESC, a.created_at DESC
  LIMIT 1;
  v_hay_ajuste := FOUND;

  con_datos := v_hay_fila OR v_ttai_filas > 0 OR v_hay_ajuste;
  horas := GREATEST(0,
      (CASE WHEN v_hay_fila THEN GREATEST(0, COALESCE(v_t1, 0)) ELSE 0 END)
    + (CASE WHEN v_ttai_filas > 0 THEN GREATEST(0, COALESCE(v_ttai_horas, 0)) ELSE 0 END)
    + (CASE WHEN v_hay_ajuste AND COALESCE(v_aj_dolares, 0) <= 0
            THEN COALESCE(v_aj_monto, 0) ELSE 0 END)
  );
  RETURN NEXT;
END;
$fn$;

COMMENT ON FUNCTION public.podio_cierre_mes(text, text[], text) IS
  'ESPEJO de cierreMes() en aitrainer/podio/src/utils/tierEstado.ts (aprobadas T1 + TTAI por email + ajuste en horas). SYNC si cambian las fuentes allá.';

-- ----------------------------------------------------------------------------
-- 4) Cálculo de la fila de un mes: podio_calcular_tier_mes('YYYY-MM')
--    Escribe podio_tier_mes(mes) = estado que entra a ese mes.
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
               WHEN eq.tier_rpc = 2 THEN 2
               WHEN EXISTS (SELECT 1 FROM pareos p WHERE p.t1_norm = eq.nombre_norm) THEN 2
               WHEN public._podio_es_tier2_forzado(eq.nombre_norm) THEN 2
               ELSE 1
             END)::smallint AS tier_base,
             eq.tier_rpc
      FROM equipo eq
    ),
    -- Set de emails TTAI de la ficha. Incondicionales: el principal y los
    -- correos de las filas t2 fusionadas (en el frontend el merge pone
    -- t2.email como principal de la ficha única). Con anti-reclamo: los
    -- emails[] del roster y las semillas de getEmailsAdicionales, que el
    -- frontend descarta si el correo ya es el PRINCIPAL de otra ficha
    -- distinta (correoPrincipalDe en App.tsx); la fila t2 fusionada en esta
    -- ficha no cuenta como "otra".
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
                          WHEN public._podio_es_tier2_forzado(p.nombre_norm) THEN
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
    -- Emails en minúsculas/trim ya normalizados arriba; garantizar no-nulos.
    v_emails := COALESCE(v_reg.emails, ARRAY[]::text[]);

    -- Cierre del mes ANTERIOR (insumo de la transición).
    SELECT * INTO v_cierre
    FROM public.podio_cierre_mes(v_reg.nombre_norm, v_emails, v_mes_prev);

    -- Estado previo: fila del mes anterior; sin fila → semilla = roster
    -- (sin aplicar cierre, igual que el fallback del frontend).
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
          calculado_en = now();

    v_n := v_n + 1;
  END LOOP;

  RETURN v_n;
END;
$fn$;

COMMENT ON FUNCTION public.podio_calcular_tier_mes(text) IS
  'Calcula podio_tier_mes(p_mes) para todas las fichas de get_podio_equipo. Espejo del fallback de resolverEstadoMes() en el frontend (SYNC). Llamado por pg_cron el día 1 y por el backfill de esta migración.';

-- ----------------------------------------------------------------------------
-- 5) RPC de lectura para el frontend (App.tsx fetchPodioTierMes)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_podio_tier_mes(
  p_desde text DEFAULT NULL,
  p_hasta text DEFAULT NULL
)
RETURNS TABLE (
  mes           text,
  nombre        text,
  nombre_norm   text,
  tier_base     smallint,
  tier          smallint,
  rango         text,
  horas_cierre  numeric,
  con_datos     boolean,
  calculado_en  timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  SELECT t.mes, t.nombre, t.nombre_norm, t.tier_base, t.tier, t.rango,
         t.horas_cierre, t.con_datos, t.calculado_en
  FROM public.podio_tier_mes t
  WHERE (p_desde IS NULL OR t.mes >= p_desde)
    AND (p_hasta IS NULL OR t.mes <= p_hasta)
  ORDER BY t.mes, t.nombre;
$fn$;

GRANT EXECUTE ON FUNCTION public.get_podio_tier_mes(text, text) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 6) get_podio_ajustes_manuales: acepta p_mes ('YYYY-MM') además de p_nombre.
--    Sin p_mes conserva el filtro del mes corriente (compatibilidad con
--    code.gs y con fetchAjustesManualesFromSupabase).
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_podio_ajustes_manuales(text);
DROP FUNCTION IF EXISTS public.get_podio_ajustes_manuales(text, text);

CREATE FUNCTION public.get_podio_ajustes_manuales(
  p_nombre text DEFAULT NULL,
  p_mes    text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  nombre text,
  ajuste_manual_monto numeric,
  ajuste_manual_dolares numeric,
  ajuste_manual_concepto text,
  ajuste_manual_fecha date,
  created_at timestamptz,
  updated_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT a.id, a.nombre, a.ajuste_manual_monto, a.ajuste_manual_dolares,
         a.ajuste_manual_concepto, a.ajuste_manual_fecha, a.created_at, a.updated_at
  FROM public.ajustes_manuales a
  WHERE (p_nombre IS NULL OR a.nombre = p_nombre)
    AND (
      CASE
        WHEN p_mes IS NOT NULL THEN
          a.ajuste_manual_fecha >= to_date(p_mes || '-01', 'YYYY-MM-DD')
          AND a.ajuste_manual_fecha <  (to_date(p_mes || '-01', 'YYYY-MM-DD') + interval '1 month')::date
        ELSE
          a.ajuste_manual_fecha >= date_trunc('month', (now() AT TIME ZONE 'America/Caracas')::timestamp)::date
          AND a.ajuste_manual_fecha <  (date_trunc('month', (now() AT TIME ZONE 'America/Caracas')::timestamp) + interval '1 month')::date
      END
    )
  ORDER BY a.ajuste_manual_fecha DESC, a.created_at DESC;
$$;

GRANT EXECUTE ON FUNCTION public.get_podio_ajustes_manuales(text, text) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 7) pg_cron: el día 1 de cada mes, a las 06:15 UTC (02:15 Caracas), calcula
--    la fila del mes que empieza con el cierre del mes que cerró.
--    Guardado con IF: en Supabase pg_cron existe; en el harness de pruebas
--    (PGlite) no, y la migración debe poder aplicarse igual.
-- ----------------------------------------------------------------------------
DO $job$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'podio_tier_mes') THEN
      PERFORM cron.unschedule('podio_tier_mes');
    END IF;
    PERFORM cron.schedule(
      'podio_tier_mes',
      '15 6 1 * *',
      $cmd$SELECT public.podio_calcular_tier_mes(to_char(date_trunc('month', now() AT TIME ZONE 'America/Caracas')::date, 'YYYY-MM'))$cmd$
    );
  ELSE
    RAISE NOTICE 'pg_cron no disponible: el job podio_tier_mes no se programó';
  END IF;
END
$job$;

-- ----------------------------------------------------------------------------
-- 8) Backfill: ventana [M-3, M-2, M-1] + mes corriente (Caracas), en orden.
--    M-3 no tiene fila previa → semilla = roster (idéntico al fallback del
--    frontend); de M-2 en adelante cada fila se encadena con su previa.
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_cur date;
  v_m text;
  v_i int;
BEGIN
  v_cur := date_trunc('month', (now() AT TIME ZONE 'America/Caracas')::timestamp)::date;
  FOR v_i IN 0..3 LOOP
    v_m := to_char((v_cur - (3 - v_i) * interval '1 month')::date, 'YYYY-MM');
    PERFORM public.podio_calcular_tier_mes(v_m);
    RAISE NOTICE 'podio_tier_mes backfill %: % filas', v_m,
      (SELECT count(*) FROM public.podio_tier_mes WHERE mes = v_m);
  END LOOP;
END
$$;
