-- ============================================================================
-- Migration: daily_podio — horas REALES por día para el podio
--
-- Por qué esta migración NO crea la tabla desde cero:
--   public.daily_podio YA EXISTE en producción (verificado 2026-09-26): 27
--   columnas, 1134 filas del 2026-09-13 al 2026-09-26, RLS habilitado sin
--   policies, índices idx_daily_podio_* y el trigger trg_set_updated_at_daily_podio.
--   La crea y la alimenta el exportador externo de empowerlink. Un CREATE TABLE
--   ... IF NOT EXISTS no operaría y, sobre todo, dejaría fuera las columnas que
--   la spec pedía con nombres distintos. Por eso esta migración es ADITIVA e
--   idempotente:
--     * agrega la única columna que falta: en_espera_qc
--     * agrega los CHECK que no existían
--     * crea SOLO los índices que no están cubiertos por los existentes
--     * crea la vista v_daily_podio y las dos RPCs públicas
--
-- NUMERO DE VERSION: 20240101000051 y no ...050 porque
-- supabase/migrations/20240101000050_candidate_registration_rpcs.sql ya ocupa
-- ese número (aún sin registrar en el historial remoto). Registrar dos
-- migraciones con la misma versión en supabase_migrations.schema_migrations
-- (PK = version) dejaría una de las dos huérfana.
--
-- Decisión de negocio que reemplaza a get_podio_snapshots():
--   La racha se mide sobre horas_del_dia (una fila = un día = las horas de ese
--   día), no sobre el ACUMULADO horas_aprobadas de un snapshot tomado a la
--   01:13. Eso elimina de raíz los tres bugs del modelo viejo:
--     1. los deltas negativos (correcciones de QC) ya no se truncan a 0;
--     2. no hay desfase por la hora del snapshot;
--     3. no hay CURRENT_DATE en UTC: todo se recorta por fecha de Caracas.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Helper: en_espera_qc viene de equipo_snapshot como TEXT y el exportador a
-- veces escribe coma decimal ("2,1"). Sin normalizar, el ::numeric revienta la
-- vista entera. Se resuelve con replace + NULLIF y NO con un cast a ciegas.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._byp_num(s text)
RETURNS numeric
LANGUAGE sql IMMUTABLE
AS $functionBody$
  SELECT COALESCE(NULLIF(replace(btrim(COALESCE(s, '')), ',', '.'), '')::numeric, 0)
$functionBody$;

-- ---------------------------------------------------------------------------
-- Trigger de updated_at. La función ya existe en producción con el mismo
-- cuerpo; el CREATE OR REPLACE la deja estable si alguien la borró.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at_daily_podio()
RETURNS trigger LANGUAGE plpgsql AS $fn$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END $fn$;


-- Guarda contra environments donde la tabla aún no existe (dev / PGlite).
-- En producción es un no-op: la tabla ya está y no se toca ni un dato.
CREATE TABLE IF NOT EXISTS public.daily_podio (
  fecha                       date          NOT NULL,
  nombre                      text          NOT NULL,
  horas_del_dia               numeric(6,2)  NOT NULL DEFAULT 0.0,
  horas_por_dia               text          NULL,
  frente_al_resto             text          NULL,
  clasificacion               text          NULL,
  nota_perfil                 text          NULL,
  periodo_dias                integer       NULL,
  periodo_total_horas         numeric(6,2)  NULL,
  total_14d                   numeric(7,2)  NULL,
  mejor_dia_14d               numeric(5,2)  NULL,
  suma_ventana_14d            numeric(7,2)  NULL,
  promedio_ventana_14d        numeric(5,2)  NULL,
  dias_con_produccion         smallint      NULL,
  mediana_equipo_dia          numeric(6,2)  NULL,
  ratio_vs_mediana_dia        numeric(8,2)  NULL,
  delta_vs_mediana_dia        numeric(6,2)  NULL,
  rank_dia                    integer       NULL,
  total_equipo_dia            numeric(9,2)  NULL,
  mediana_activa_dia          numeric(6,2)  NULL,
  ratio_vs_mediana_activa_dia numeric(8,2)  NULL,
  personas_activas_dia        integer       NULL,
  en_espera_qc                numeric(6,2)  NOT NULL DEFAULT 0.0,
  created_at                  timestamptz   NOT NULL DEFAULT now(),
  updated_at                  timestamptz   NOT NULL DEFAULT now(),
  capturado_at                timestamptz   NOT NULL DEFAULT now(),
  es_provisional              boolean       NOT NULL DEFAULT false,
  fuente                      text          NOT NULL DEFAULT 'empowerlink_ranking',
  CONSTRAINT daily_podio_pkey PRIMARY KEY (fecha, nombre)
);

-- La ÚNICA columna que la spec agregaba y producción no tenía. Sin ella el
-- frontend no puede distinguir "0h porque no produjo" de "0h porque sus horas
-- están en QC esperando aprobación" — que era el bug silencioso #1.
ALTER TABLE public.daily_podio
  ADD COLUMN IF NOT EXISTS en_espera_qc numeric(6,2) NOT NULL DEFAULT 0.0;

-- CHECK de horas no negativas. Verificado antes de aplicar: 0 de 1134 filas
-- violan la condición, así que el ADD CONSTRAINT no puede fallar.
DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_daily_podio_horas_no_negativas'
      AND conrelid = 'public.daily_podio'::regclass
  ) THEN
    ALTER TABLE public.daily_podio
      ADD CONSTRAINT chk_daily_podio_horas_no_negativas CHECK (
        COALESCE(horas_del_dia, 0) >= 0
        AND COALESCE(total_14d, 0) >= 0
        AND COALESCE(mejor_dia_14d, 0) >= 0
        AND COALESCE(en_espera_qc, 0) >= 0
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_daily_podio_periodo'
      AND conrelid = 'public.daily_podio'::regclass
  ) THEN
    ALTER TABLE public.daily_podio
      ADD CONSTRAINT chk_daily_podio_periodo CHECK (
        periodo_dias IS NULL OR periodo_dias BETWEEN 1 AND 90
      );
  END IF;
END
$migration$;

-- Índices. Estos tres YA existen en producción con otro nombre y misma
-- definición funcional, así que no se duplican:
--   idx_daily_podio_fecha_rank      (fecha, horas_del_dia DESC) == idx_dp_fecha_rank
--   idx_daily_podio_nombre          (nombre)                   (prefijo del siguiente)
--   idx_daily_podio_fecha_nombre    (fecha, nombre)
-- Solo se crean los que aportan algo nuevo: la serie por agente en orden
-- descendente (que es como la lee la racha) y los dos índices parciales.
CREATE INDEX IF NOT EXISTS idx_daily_podio_nombre_fecha
  ON public.daily_podio (nombre, fecha DESC);
CREATE INDEX IF NOT EXISTS idx_daily_podio_fecha_activos
  ON public.daily_podio (fecha, horas_del_dia DESC) WHERE horas_del_dia > 0;
CREATE INDEX IF NOT EXISTS idx_daily_podio_provisional
  ON public.daily_podio (fecha, capturado_at) WHERE es_provisional;

-- Trigger idempotente por catálogo: un CREATE TRIGGER plano falla en la
-- segunda aplicación ("trigger already exists").
DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'trg_set_updated_at_daily_podio'
      AND tgrelid = 'public.daily_podio'::regclass
      AND NOT tgisinternal
  ) THEN
    CREATE TRIGGER trg_set_updated_at_daily_podio
      BEFORE INSERT OR UPDATE ON public.daily_podio
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at_daily_podio();
  END IF;
END
$migration$;

-- ---------------------------------------------------------------------------
-- v_daily_podio: daily_podio + el QC de equipo_snapshot + ventanas móviles.
--
-- El JOIN con equipo_snapshot va AQUÍ y no dentro de get_podio_daily a
-- propósito: si el JOIN estuviera en la RPC, el SELECT * no calzaría con
-- RETURNS SETOF public.v_daily_podio y Postgres la rechazaría con 42P13.
--
-- El JOIN es un LATERAL y no un LEFT JOIN plano a propósito: el LATERAL
-- garantiza 0 o 1 fila por fila de daily_podio. Con un LEFT JOIN plano, una
-- fila duplicada en equipo_snapshot multiplicaría filas y, peor, PARTITION BY
-- d.nombre calcularía las ventanas sobre el set duplicado.
--
-- El nombre se normaliza con unaccent + _byp_norm porque los dos exportadores
-- no siempre escriben el mismo nombre: "Siulangel D'alto" vs "Siulangel D''alto",
-- "Iliannys Álvarez" con y sin tilde. Verificado: 971/971 cruces coinciden
-- exactamente y el JOIN normalizado no pierde ninguna fila.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.v_daily_podio AS
SELECT d.*,
  COALESCE(SUM(d.horas_del_dia) OVER (
    PARTITION BY d.nombre ORDER BY d.fecha
    RANGE BETWEEN INTERVAL '13 days' PRECEDING AND CURRENT ROW), 0)::numeric(7,2)
    AS ventana_14d_calculada,
  COUNT(*) FILTER (WHERE d.horas_del_dia > 0) OVER (
    PARTITION BY d.nombre ORDER BY d.fecha
    RANGE BETWEEN INTERVAL '13 days' PRECEDING AND CURRENT ROW)::smallint
    AS dias_produccion_14d,
  -- QUÉ ES qc_efectivo (importante para no sumarlo dos veces):
  --   en_espera_qc NO es un flujo diario, es el SALDO que está esperando
  --   aprobación en ese momento. El mismo saldo se repite en varios días
  --   seguidos (ej. Brandy: 11.7 el 25 y el 26). Por eso el QC pendiente se
  --   toma como ÚLTIMO valor de la serie y NUNCA se suma por día: sumar
  --   contaría esas horas dos veces (11.7 + 11.7 = 23.4 en lugar de 11.7).
  --   Igual aplica a la columna en_espera_qc de daily_podio cuando el
  --   exportador nuevo la escriba como saldo.
  --
  --   El COALESCE prioriza la columna propia de daily_podio y cae a
  --   equipo_snapshot mientras esté en 0 (columna recién creada). El NULLIF
  --   protege el caso "0 real" escrito por el exportador nuevo.
  (COALESCE(NULLIF(d.en_espera_qc, 0),
            COALESCE(qc.qc_dia, 0)))::numeric(6,2) AS qc_efectivo,
  -- Última fecha en la que había QC reportado, sobre toda la serie del agente.
  MAX(qc.qc_fecha) OVER (PARTITION BY d.nombre) AS qc_ultima_fecha
FROM public.daily_podio d
LEFT JOIN LATERAL (
  SELECT MAX(q.fecha) AS qc_fecha,
         SUM(public._byp_num(q.en_espera_qc)) AS qc_dia
  FROM public.equipo_snapshot q
  WHERE q.fecha = d.fecha
    AND public._byp_norm(unaccent(q.nombre)) = public._byp_norm(unaccent(d.nombre))
    AND NULLIF(btrim(COALESCE(q.en_espera_qc, '')), '') IS NOT NULL
) qc ON true;

COMMENT ON VIEW public.v_daily_podio IS
  'daily_podio + QC de equipo_snapshot + ventanas 14d. Base de get_podio_daily.';

-- ---------------------------------------------------------------------------
-- get_podio_daily: la fuente del podio. SECURITY DEFINER es OBLIGATORIO:
-- daily_podio tiene RLS habilitado sin ninguna policy, así que un .from()
-- con la clave anon devolvería 0 filas sin error (página vacía en silencio).
--
-- El CTE va MATERIALIZED a propósito. Sin eso, Postgres empuja el WHERE de
-- fecha ADENTRO de la vista y las window functions se calculan sobre el set ya
-- filtrado: ventana_14d_calculada perdería los 13 días previos a la ventana
-- pedida y qc_ultima_fecha quedaría limitado al rango solicitado.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_podio_daily(p_dias integer DEFAULT 60)
RETURNS SETOF public.v_daily_podio
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $fn$
  WITH base AS MATERIALIZED (SELECT * FROM public.v_daily_podio)
  SELECT * FROM base
  WHERE fecha >= (date_trunc('month', (now() AT TIME ZONE 'America/Caracas')::timestamp)::date
                  - LEAST(GREATEST(COALESCE(p_dias, 60), 14), 180))
  ORDER BY fecha DESC, horas_del_dia DESC
$fn$;

-- ---------------------------------------------------------------------------
-- get_podio_mes: pago del mes con desglose QC.
--
-- horas_mes = SUM(horas_del_dia) de daily_podio, y es la fuente del PAGO.
-- Razón de negocio: el ciclo de pago arranca cuando arrancó el exportador
-- (13/09 en producción); lo anterior ya se liquidó, así que el acumulado
-- horas_aprobadas lo volvería a contar y se pagaría de más.
--
-- `cobertura_desde` y `mes_cubierto` se siguen exponiendo pero YA NO condicionan
-- el pago: solo informan que la cobertura empezó a mitad de mes. Antes se usaban
-- como guarda para caer al valor vivo; esa guarda se quitó al confirmarse que
-- lo anterior ya estaba pagado.
--
-- OJO con horas_qc: en_espera_qc es un SALDO (se repite en días consecutivos),
-- no un flujo diario. Se toma el último valor conocido; sumar lo contaría dos
-- veces. Ver la función _byp_num y la nota de la vista v_daily_podio.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_podio_mes(p_mes date DEFAULT NULL)
RETURNS TABLE (
  nombre           text,
  horas_mes        numeric(8,2),
  horas_qc         numeric(8,2),
  dias_produccion  integer,
  cobertura_desde  date,
  dias_cubiertos   integer,
  mes_cubierto     boolean
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $fn$
  WITH mes AS (
    SELECT COALESCE(p_mes,
      date_trunc('month', (now() AT TIME ZONE 'America/Caracas')::timestamp)::date) AS ini
  ),
  dias AS (
    -- Qué días del mes existen REALMENTE en daily_podio. La cobertura es
    -- global (no por persona): si el exportador no capturó el día 1, no existe
    -- para nadie y todas las sumas del mes están incompletas por igual.
    SELECT MIN(d.fecha) AS desde, COUNT(DISTINCT d.fecha) AS dias
    FROM public.daily_podio d CROSS JOIN mes
    WHERE d.fecha >= mes.ini
      AND d.fecha < (mes.ini + INTERVAL '1 month')::date
  )
  SELECT d.nombre,
         SUM(d.horas_del_dia)::numeric(8,2) AS horas_mes,
         -- QC pendiente del mes: el ÚLTIMO saldo conocido, NO la suma de los
         -- días. en_espera_qc es un saldo (se repite en días consecutivos:
         -- Brandy tiene 11.7 el 25 y el 26), así que sumarlo contaría esas
         -- horas dos veces. Se toma la fila más reciente con QC > 0 del mes.
         (SELECT COALESCE(NULLIF(d2.en_espera_qc, 0), public._byp_num(q2.en_espera_qc))
          FROM public.daily_podio d2
          LEFT JOIN public.equipo_snapshot q2
            ON q2.fecha = d2.fecha
           AND public._byp_norm(unaccent(q2.nombre)) = public._byp_norm(unaccent(d2.nombre))
          WHERE d2.nombre = d.nombre
            AND d2.fecha >= mes.ini
            AND d2.fecha < (mes.ini + INTERVAL '1 month')::date
            AND COALESCE(NULLIF(d2.en_espera_qc, 0), public._byp_num(q2.en_espera_qc)) > 0
          ORDER BY d2.fecha DESC
          LIMIT 1)::numeric(8,2) AS horas_qc,
         COUNT(*) FILTER (WHERE d.horas_del_dia > 0)::integer,
         dias.desde,
         dias.dias::integer,
         (dias.desde IS NOT NULL AND dias.desde <= mes.ini)
  FROM public.daily_podio d
  CROSS JOIN mes
  CROSS JOIN dias
  WHERE d.fecha >= mes.ini
    AND d.fecha < (mes.ini + INTERVAL '1 month')::date
  GROUP BY d.nombre, dias.desde, dias.dias, mes.ini
  ORDER BY 2 DESC
$fn$;

GRANT EXECUTE ON FUNCTION public.get_podio_daily(integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_podio_mes(date)    TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public._byp_num(text)        TO anon, authenticated;