-- ============================================================================
-- 20240101000052_daily_podio_rpc_veridad.sql
-- La RPC de EmpowerLink pasa a ser la VERDAD de las horas diarias.
--
-- CONTEXTO (investigado 2026-09-26 en el JS de app.empowerlinkbpo.com):
--   La fuente real es la RPC partner_ranking_de_mi_gente(p_desde, p_hasta), que
--   por persona devuelve:
--     horas, horas_aprobadas, serie_horas[14], serie_aprobadas[14]
--   La serie son SIEMPRE los 14 días que terminan en p_hasta, así que para
--   cubrir un mes completo se piden 3 tranches (p_hasta = 14, 27, 30) y se cosen
--   por fecha. `horas` sí es el total de todo p_desde..p_hasta.
--
--   El scraper legacy (daily_podio.js) raspaba el tooltip del sparkline del DOM,
--   que la app dibuja con 14 días fijos. Por eso daily_podio arrancaba el 13/09
--   (cuando se puso el scraper) y nunca iba a más de 14 días.
--
--QUÉ CAMBIA:
--   1) Se agregan horas_aprobadas_dia y fuente_verif. Con la producción y la
--      aprobada separadas, el QC pendiente se DERIVA (producción - aprobada) y
--      ya no hay que sumarlo desde equipo_snapshot. Antes esa suma estaba mal:
--      en_espera_qc es un SALDO que se repite en días consecutivos, así que
--      sumarlo contaba esas horas dos veces (Brandy: 11.7 el 25 y el 26 daba
--      23.4 en vez de 11.7).
--   2) get_podio_daily pasa a devolver jsonb (una sola fila) porque PostgREST
--      corta las respuestas en 1000 filas: con 140 personas x 30 días el
--      endpoint devolvía 1000 de 4200 y el podio perdía los días más viejos
--      EN SILENCIO. Devolviendo un único jsonb con el array adentro no hay corte.
--   3) podium_recalcular completa la mediana activa, que era la referencia
--      realmente útil (mediana_equipo_dia siempre daba 0 porque la mayoría del
--      equipo no produce).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Columnas de la verdad verificada
-- ---------------------------------------------------------------------------
ALTER TABLE public.daily_podio
  ADD COLUMN IF NOT EXISTS horas_aprobadas_dia numeric(6,2) NULL,
  ADD COLUMN IF NOT EXISTS fuente_verif timestamptz NULL;

COMMENT ON COLUMN public.daily_podio.horas_aprobadas_dia IS
  'Horas APROBADAS del día, según partner_ranking_de_mi_gente. NULL en las filas '
  'anteriores a esta migración: ahí el QC sigue viniendo de equipo_snapshot.';
COMMENT ON COLUMN public.daily_podio.fuente_verif IS
  'Cuándo se escribió la fila desde la RPC de EmpowerLink (NULL = solo scraper legacy).';

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_daily_podio_aprobadas'
      AND conrelid = 'public.daily_podio'::regclass
  ) THEN
    ALTER TABLE public.daily_podio
      ADD CONSTRAINT chk_daily_podio_aprobadas CHECK (
        horas_aprobadas_dia IS NULL OR horas_aprobadas_dia >= 0
      );
  END IF;
END
$migration$;

CREATE INDEX IF NOT EXISTS idx_daily_podio_verif
  ON public.daily_podio (fecha) WHERE fuente_verif IS NOT NULL;

-- ---------------------------------------------------------------------------
-- ---------------------------------------------------------------------------

-- 2) Orden de(drop): primero las funciones, después la vista

--

-- Postgres no permite renombrar columnas en CREATE OR REPLACE VIEW (42P11: la

-- vista cambió el orden de sus columnas al aparecer horas_aprobadas_dia dentro de

-- `d.*`), así que hay que recrearla con DROP + CREATE. Y el DROP falla si alguna

-- función depende de ella. Además get_podio_mes cambia su lista de columnas (6→9)

-- y get_podio_daily cambia de SETOF a jsonb: los dos son cambios de tipo de

-- retorno, que CREATE OR REPLACE rechaza (42P13). Por eso el orden es:

--   1) DROP de las dos funciones

--   2) DROP + CREATE de la vista

--   3) CREATE de las dos funciones

-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS public.get_podio_mes(date);

DROP FUNCTION IF EXISTS public.get_podio_daily(integer);



DROP VIEW IF EXISTS public.v_daily_podio;
CREATE VIEW public.v_daily_podio AS
SELECT d.*,
  COALESCE(SUM(d.horas_del_dia) OVER (
    PARTITION BY d.nombre ORDER BY d.fecha
    RANGE BETWEEN INTERVAL '13 days' PRECEDING AND CURRENT ROW), 0)::numeric(7,2)
    AS ventana_14d_calculada,
  COUNT(*) FILTER (WHERE d.horas_del_dia > 0) OVER (
    PARTITION BY d.nombre ORDER BY d.fecha
    RANGE BETWEEN INTERVAL '13 days' PRECEDING AND CURRENT ROW)::smallint
    AS dias_produccion_14d,
  -- Última fecha en la que había QC reportado, sobre toda la serie del agente.
  MAX(qc.qc_fecha) OVER (PARTITION BY d.nombre) AS qc_ultima_fecha,
  -- QC pendiente del día. Con dato verificado se deriva (producción - aprobada);
  -- sin él se cae a la columna propia o al snapshot de respaldo.
  (CASE WHEN d.horas_aprobadas_dia IS NOT NULL
         THEN GREATEST(0, d.horas_del_dia - d.horas_aprobadas_dia)
         ELSE COALESCE(NULLIF(d.en_espera_qc, 0), COALESCE(qc.qc_dia, 0), 0)
   END)::numeric(6,2) AS qc_efectivo,
  -- true cuando la fila viene de la RPC (no del scraper legacy del DOM).
  (d.fuente_verif IS NOT NULL) AS verificado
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
  'daily_podio + QC + ventanas 14d. qc_efectivo se deriva de la RPC cuando la fila está verificada.';

-- ---------------------------------------------------------------------------
-- 3) get_podio_daily recreada como jsonb
--
-- Va DESPUÉS del DROP de la vista porque ahora depende de la nueva. Además
-- cambia el tipo de retorno (SETOF v_daily_podio → jsonb) y Postgres no
-- permite eso con CREATE OR REPLACE (error 42P13): hay que DROP + CREATE.
--
-- POR QUÉ jsonb: PostgREST corta las respuestas en 1000 filas. Con 140 personas
-- x 30 días son ~4200, así que el endpoint devolvía 1000 y el podio perdía los
-- días más viejos SIN NINGÚN ERROR VISIBLE (se vio en el diagnóstico: la
-- comparación del 13/09 en adelante daba 0). Un único jsonb con el array
-- adentro es una fila, así que no hay corte.
-- ---------------------------------------------------------------------------


DROP FUNCTION IF EXISTS public.get_podio_mes(date);
CREATE FUNCTION public.get_podio_mes(p_mes date DEFAULT NULL)
RETURNS TABLE (
  nombre                text,
  horas_mes             numeric(8,2),
  horas_qc              numeric(8,2),
  horas_aprobadas_mes   numeric(8,2),
  dias_produccion       integer,
  cobertura_desde       date,
  dias_cubiertos        integer,
  mes_cubierto          boolean,
  verificado            boolean
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $fn$
  WITH mes AS (
    SELECT COALESCE(p_mes,
      date_trunc('month', (now() AT TIME ZONE 'America/Caracas')::timestamp)::date) AS ini
  ),
  dias AS (
    SELECT MIN(d.fecha) AS desde, COUNT(DISTINCT d.fecha) AS dias
    FROM public.daily_podio d CROSS JOIN mes
    WHERE d.fecha >= mes.ini AND d.fecha < (mes.ini + INTERVAL '1 month')::date
  )
  SELECT d.nombre,
         SUM(d.horas_del_dia)::numeric(8,2) AS horas_mes,
         (CASE WHEN COUNT(*) FILTER (WHERE d.horas_aprobadas_dia IS NOT NULL) > 0
               THEN SUM(GREATEST(0, d.horas_del_dia - COALESCE(d.horas_aprobadas_dia, d.horas_del_dia)))::numeric(8,2)
               ELSE (SELECT COALESCE(NULLIF(d2.en_espera_qc, 0), public._byp_num(q2.en_espera_qc), 0)
                     FROM public.daily_podio d2
                     LEFT JOIN public.equipo_snapshot q2
                       ON q2.fecha = d2.fecha
                      AND public._byp_norm(unaccent(q2.nombre)) = public._byp_norm(unaccent(d2.nombre))
                     WHERE d2.nombre = d.nombre
                       AND d2.fecha >= mes.ini AND d2.fecha < (mes.ini + INTERVAL '1 month')::date
                       AND COALESCE(NULLIF(d2.en_espera_qc, 0), public._byp_num(q2.en_espera_qc)) > 0
                     ORDER BY d2.fecha DESC LIMIT 1)
         END) AS horas_qc,
         (CASE WHEN COUNT(*) FILTER (WHERE d.horas_aprobadas_dia IS NOT NULL) > 0
               THEN SUM(COALESCE(d.horas_aprobadas_dia, 0))::numeric(8,2)
               ELSE NULL
         END) AS horas_aprobadas_mes,
         COUNT(*) FILTER (WHERE d.horas_del_dia > 0)::integer,
         dias.desde, dias.dias::integer,
         (dias.desde IS NOT NULL AND dias.desde <= mes.ini),
         (COUNT(*) FILTER (WHERE d.fuente_verif IS NOT NULL) > 0)
  FROM public.daily_podio d
  CROSS JOIN mes
  CROSS JOIN dias
  WHERE d.fecha >= mes.ini AND d.fecha < (mes.ini + INTERVAL '1 month')::date
  GROUP BY d.nombre, dias.desde, dias.dias, mes.ini
  ORDER BY 2 DESC
$fn$;

GRANT EXECUTE ON FUNCTION public.get_podio_mes(date) TO anon, authenticated;

-- Ahora sí se puede recrear la vista.


DROP FUNCTION IF EXISTS public.get_podio_daily(integer);
CREATE FUNCTION public.get_podio_daily(p_dias integer DEFAULT 60)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $fn$
  WITH base AS MATERIALIZED (
    SELECT * FROM public.v_daily_podio
    WHERE fecha >= (date_trunc('month', (now() AT TIME ZONE 'America/Caracas')::timestamp)::date
                    - LEAST(GREATEST(COALESCE(p_dias, 60), 14), 180))
  )
  SELECT COALESCE(jsonb_agg(to_jsonb(base) ORDER BY base.fecha DESC, base.horas_del_dia DESC), '[]'::jsonb)
  FROM base
$fn$;

COMMENT ON FUNCTION public.get_podio_daily(integer) IS
  'Filas de v_daily_podio como un único jsonb (evita el corte de 1000 filas de PostgREST).';
GRANT EXECUTE ON FUNCTION public.get_podio_daily(integer) TO anon, authenticated;


-- 5) podio_recalcular: completa la mediana activa
--
-- Por qué: mediana_equipo_dia da 0 todos los días porque la mayoría del
-- equipo no produce ese día (de 81 personas, más de 60 con cero). El número
-- que sirve de referencia es la mediana ENTRE quienes produjeron, que va de
-- 1.2h a 2.05h según el día. Las columnas mediana_activa_dia,
-- ratio_vs_mediana_activa_dia y personas_activas_dia ya existían en la tabla
-- pero la función nunca las calculaba.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.podio_recalcular(p_fechas date[] DEFAULT NULL)
RETURNS TABLE(fecha_procesada date, filas_procesadas integer)
LANGUAGE plpgsql
SET search_path TO 'public'
AS $fn$
DECLARE
  v_objetivo DATE;
  v_fechas  DATE[];
  v_filas   INTEGER;
BEGIN
  v_fechas := COALESCE(p_fechas, ARRAY(SELECT DISTINCT d.fecha FROM public.daily_podio d));

  FOREACH v_objetivo IN ARRAY v_fechas LOOP
    WITH stats AS (
      SELECT
        percentile_cont(0.5) WITHIN GROUP (ORDER BY d.horas_del_dia) AS mediana,
        -- Mediana entre quienes produjeron: percentil 0.5 del subconjunto con
        -- horas > 0. Es la referencia alcanzable.
        percentile_cont(0.5) WITHIN GROUP (ORDER BY d.horas_del_dia)
          FILTER (WHERE d.horas_del_dia > 0) AS mediana_activa,
        SUM(d.horas_del_dia) AS total,
        COUNT(*) FILTER (WHERE d.horas_del_dia > 0) AS activos
      FROM public.daily_podio d
      WHERE d.fecha = v_objetivo
    )
    UPDATE public.daily_podio d
    SET mediana_equipo_dia   = ROUND(s.mediana::NUMERIC, 2),
        total_equipo_dia     = s.total,
        ratio_vs_mediana_dia = CASE
                                WHEN s.mediana > 0
                                  THEN ROUND((d.horas_del_dia / s.mediana)::NUMERIC, 2)
                                ELSE NULL
                              END,
        delta_vs_mediana_dia = d.horas_del_dia - ROUND(s.mediana::NUMERIC, 2),
        -- percentile_cont devuelve double precision: el cast a NUMERIC es
        -- obligatorio (round(double, int) no existe en Postgres).
        mediana_activa_dia = CASE
                               WHEN s.mediana_activa IS NOT NULL
                                 THEN ROUND(s.mediana_activa::NUMERIC, 2)
                               ELSE NULL
                             END,
        ratio_vs_mediana_activa_dia = CASE
                               WHEN s.mediana_activa > 0
                                 THEN ROUND((d.horas_del_dia / s.mediana_activa)::NUMERIC, 2)
                               ELSE NULL
                             END,
        personas_activas_dia = s.activos
    FROM stats s
    WHERE d.fecha = v_objetivo;

    WITH r AS (
      SELECT d.nombre,
             RANK() OVER (ORDER BY d.horas_del_dia DESC) AS posicion
      FROM public.daily_podio d
      WHERE d.fecha = v_objetivo
    )
    UPDATE public.daily_podio d
    SET rank_dia = r.posicion
    FROM r
    WHERE d.fecha = v_objetivo
      AND d.nombre = r.nombre;

    SELECT COUNT(*) INTO v_filas FROM public.daily_podio d WHERE d.fecha = v_objetivo;

    fecha_procesada := v_objetivo;
    filas_procesadas := v_filas;
    RETURN NEXT;
  END LOOP;
END;
$fn$;

GRANT EXECUTE ON FUNCTION public.podio_recalcular(date[]) TO anon, authenticated;