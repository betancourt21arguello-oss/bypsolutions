-- ============================================================================
-- 20240101000056_podio_semanal_racha.sql
-- Expone public.podio_semanal al podio publico para calcular la RACHA con la
-- foto semanal oficial, y con la ventana de 8 dias correcta.
--
-- CONTEXTO (verificado 2026-09-28 contra produccion, proyecto
-- gqairkxdsezjodrlvsue):
--
--   1) LA TABLA YA EXISTE y es la fuente correcta para la racha. La escribe
--      podio_semanal.js (rollup diario y al cierre del domingo). Estructura:
--      semana (domingo de cierre, PK), fecha_inicio, fecha_fin, nombre (PK),
--      horas_producidas, horas_aprobadas, horas_en_espera_qc, dias_registrados,
--      dias_con_produccion, dias_con_aprobacion, mejor_dia, mejor_fecha,
--      calculado_at, nota_limites.
--
--   2) NO SE PODIA LEER. Con la clave anon un SELECT directo devuelve 0 filas
--      (RLS habilitado sin policies) y no existia ninguna RPC. Verificado:
--          GET  /rest/v1/podio_semanal?select=semana  ->  0 filas
--          POST /rest/v1/rpc/get_podio_semanal       ->  404
--      Es el mismo problema que daily_podio, resuelto en la 051/052 con
--      SECURITY DEFINER.
--
--   3) LA VENTANA SEMANAL ES DE 8 DIAS, no 7. Va del domingo de apertura
--      (20:01) al domingo de cierre (20:00), ambos incluidos. Un domingo es a
--      la vez cierre de una semana y apertura de la siguiente, asi que cuenta
--      en las dos y las ventanas consecutivas se solapan 1 dia de cada 8.
--      Comprobado contra el portal: ventana dom->dom (8d) 5 de 5 coinciden;
--      ventana lun->dom (7d) 1 de 5.
--
-- EL BUG QUE CORRIGE (medido, semana 2026-09-27):
--   El frontend derivaba la semana en el cliente como LUNES->DOMINGO (7 dias),
--   descartando el domingo de apertura. Como ese dia ya venia con horas
--   APROBADAS pero su PRODUCCION se perdia, la diferencia no se notaba en
--   `horas_aprobadas` y solo se acentuaba al cruzar el umbral de 25h:
--       Brandy Yuleixy Cudris Alvarez  7d=23.79h (rojo)  8d=25.64h (VERDE)
--       Diosmary L. Saraiva Torres     7d=12.49h (rojo)  8d=25.11h (VERDE)
--   Con la ventana de 7 dias la semana cerraba con 0 verdes de 106 personas;
--   con la de 8 dias cierra con 2. Las demas 147 no cambian.
--
-- POR QUE jsonb Y NO SETOF:
--   PostgREST corta las respuestas en 1000 filas. 149 personas x 8 semanas son
--   ~1200 filas, o sea que un SETOF perderia semanas en silencio (el mismo
--   fallo que corrigio la 052 en get_podio_daily). Un unico jsonb con el array
--   adentro es una fila, asi que no hay corte.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Indice de apoyo para leer las semanas recientes por orden de cierre
-- ---------------------------------------------------------------------------
-- La PK (semana, nombre) ya cubre el rango por `semana`; este indice sirve
-- para el agregado por semana que consume la vista podio_semanal_resumen.
CREATE INDEX IF NOT EXISTS idx_podio_semanal_semana
  ON public.podio_semanal (semana DESC);

-- ---------------------------------------------------------------------------
-- 2) get_podio_semanal: la foto semanal por persona
-- ---------------------------------------------------------------------------
-- SECURITY DEFINER: podio_semanal tiene RLS sin policies para anon, asi que
-- un .from() devolveria 0 filas sin error. Mismo patron que get_podio_daily.
--
-- p_semanas  cuantas semanas hacia atras devolver, incluyendo la en curso.
-- p_nombre   filtra a una persona. NULL = todos.
--
-- `horas_en_espera_qc` puede venir NULL y significa SIN DATO DE QC, no cero: el
-- frontend lo distingue para no afirmar que no hay nada pendiente cuando en
-- realidad no llego el dato.
--
-- El rango se ancla en MAX(semana) de la propia tabla, no en CURRENT_DATE: si
-- el rollup todavia no escribio la semana en curso se sigue devolviendo la
-- ultima que existe, en vez de una ventana vacia queeria "sin datos".
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_podio_semanal(integer, text);
CREATE FUNCTION public.get_podio_semanal(
  p_semanas integer DEFAULT 8,
  p_nombre  text    DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  WITH dias AS MATERIALIZED (
    SELECT DISTINCT s.semana
    FROM public.podio_semanal s
    WHERE s.semana <= COALESCE(
      (SELECT MAX(s2.semana) FROM public.podio_semanal s2),
      date_trunc('week', (now() AT TIME ZONE 'America/Caracas')::timestamp)::date
    )
    ORDER BY s.semana DESC
    LIMIT LEAST(GREATEST(COALESCE(p_semanas, 8), 1), 26)
  )
  SELECT COALESCE(
    jsonb_agg(
      to_jsonb(base)
      ORDER BY base.semana DESC, base.horas_producidas DESC NULLS LAST
    ),
    '[]'::jsonb
  )
  FROM (
    SELECT
      w.semana,
      w.nombre,
      w.fecha_inicio,
      w.fecha_fin,
      w.horas_producidas,
      w.horas_aprobadas,
      w.horas_en_espera_qc,
      w.dias_registrados,
      w.dias_con_produccion,
      w.dias_con_aprobacion,
      w.mejor_dia,
      w.mejor_fecha,
      w.calculado_at
    FROM public.podio_semanal w
    JOIN dias d ON d.semana = w.semana
    WHERE p_nombre IS NULL
       OR public._byp_norm(unaccent(w.nombre)) = public._byp_norm(unaccent(p_nombre))
  ) base;
$fn$;

COMMENT ON FUNCTION public.get_podio_semanal(integer, text) IS
  'podio_semanal como un unico jsonb (evita el corte de 1000 filas de PostgREST). '
  'Ventana semanal de 8 dias: domingo de apertura 20:01 -> domingo de cierre 20:00.';
GRANT EXECUTE ON FUNCTION public.get_podio_semanal(integer, text) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) get_podio_semanal_resumen: el agregado por semana para el panel
-- ---------------------------------------------------------------------------
-- Una fila por semana con el equipo agregado, para el encabezado de
-- RachaResumen. Se apoya en podio_semanal y agrega el desglose de QC, que la
-- vista podio_semanal_resumen no trae.
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_podio_semanal_resumen(integer);
CREATE FUNCTION public.get_podio_semanal_resumen(p_semanas integer DEFAULT 8)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  WITH dias AS MATERIALIZED (
    SELECT DISTINCT s.semana
    FROM public.podio_semanal s
    ORDER BY s.semana DESC
    LIMIT LEAST(GREATEST(COALESCE(p_semanas, 8), 1), 26)
  )
  SELECT COALESCE(
    jsonb_agg(to_jsonb(base) ORDER BY base.semana DESC),
    '[]'::jsonb
  )
  FROM (
    SELECT
      w.semana,
      w.fecha_inicio,
      w.fecha_fin,
      COUNT(*)::bigint        AS agentes,
      SUM(w.horas_producidas)  AS horas_producidas,
      SUM(w.horas_aprobadas)  AS horas_aprobadas,
      SUM(w.horas_en_espera_qc) AS horas_en_espera_qc,
      -- Agentes que superaron la meta de 25h PRODUCIDAS. Es el criterio de
      -- verde del podio, el mismo para semana cerrada y semana en curso.
      COUNT(*) FILTER (WHERE w.horas_producidas >= 25)::bigint AS agentes_verdes,
      COUNT(*) FILTER (WHERE w.horas_aprobadas  >= 25)::bigint AS agentes_verdes_aprobadas,
      COUNT(*) FILTER (WHERE w.horas_en_espera_qc > 0)::bigint  AS agentes_con_qc
    FROM public.podio_semanal w
    JOIN dias d ON d.semana = w.semana
    GROUP BY w.semana, w.fecha_inicio, w.fecha_fin
  ) base;
$fn$;

COMMENT ON FUNCTION public.get_podio_semanal_resumen(integer) IS
  'Agregado por semana del equipo desde podio_semanal, para el encabezado de RachaResumen.';
GRANT EXECUTE ON FUNCTION public.get_podio_semanal_resumen(integer) TO anon, authenticated;
