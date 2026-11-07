-- ============================================================================
-- 20261105000002_comisiones_supervisor.sql
-- Comisiones estimadas para "Mi equipo" del portal del supervisor.
--
-- PROBLEMA ANTERIOR (get_horas_mes):
--   1. Residencial usaba MAX(equipo_snapshot.horas_aprobadas) por agente en el
--      mes: el snapshot es el acumulado del mes, monótono, y el MAX devolvía el
--      valor del último día del mes, que es el acumulado total. Correcto en
--      teoría, PERO el reset de mes no siempre ocurre el día 1, y cuando el
--      equipo_snapshot no se resetea, el acumulado sigue creciendo mes a mes.
--      Resultado: horas infladas (Richard: 94.5h snapshot vs 8.4h producción).
--   2. Comercial venía de podio_comercios, correcto pero solo para el supervisor
--      actual y sin Tier 2.
--   3. No incluía Tier 2 en absoluto.
--
-- SOLUCIÓN:
--   Tier 1: daily_podio.horas_aprobadas_dia (producción real diaria, no
--     acumulados). Clasificación por linea_de_agente(), tarifas de tarifa_linea.
--   Tier 2: equipo_tier2_daily.approved_hours del mes. Sin clasificación de
--     línea propia: se trata como residencial a $0.30/h para el supervisor.
--     Los agentes se vinculan al supervisor vía equipo_tier2.recruiter_id.
--
-- DEVUELVE una fila por línea ('residencial', 'comercial') con las horas de
-- Tier 1, Tier 2, el total, y el pago (horas × usd_por_hora).
-- ============================================================================

DROP FUNCTION IF EXISTS public.get_comisiones_supervisor(text, integer, integer);

CREATE FUNCTION public.get_comisiones_supervisor(
  p_supervisor_id text,
  p_anio          integer,
  p_mes           integer
)
RETURNS TABLE (
  linea         text,
  horas_tier1   numeric,
  horas_tier2   numeric,
  horas_total   numeric,
  usd_por_hora  numeric,
  pago          numeric
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH m AS (
    SELECT make_date(p_anio, p_mes, 1) AS ini,
           (make_date(p_anio, p_mes, 1) + interval '1 month')::date AS fin
  ),
  -- Tier 1: producción diaria de EmpowerLink para agentes del supervisor
  tier1_horas AS (
    SELECT public.linea_de_agente(d.nombre) AS linea,
           round(sum(coalesce(d.horas_aprobadas_dia, 0))::numeric, 2) AS horas
      FROM public.daily_podio d
      CROSS JOIN m
      JOIN public.equipo_empowerlink e
        ON public._byp_norm(e.nombre) = public._byp_norm(d.nombre)
       AND e.suppervisot_id::text = p_supervisor_id
       AND coalesce(e.origen, 'equipo') <> 'apply'
     WHERE d.fecha >= m.ini
       AND d.fecha <  m.fin
     GROUP BY public.linea_de_agente(d.nombre)
  ),
  -- Tier 2: horas aprobadas diarias de Train Them AI para agentes del supervisor
  tier2_horas AS (
    SELECT 'residencial'::text AS linea,
           round(sum(coalesce(d.approved_hours, 0))::numeric, 2) AS horas
      FROM public.equipo_tier2_daily d
      CROSS JOIN m
      JOIN public.equipo_tier2 t
        ON t.email = d.email
       AND t.recruiter_id::text = p_supervisor_id
       AND t.status = 'complete'
       AND t.aprobacion_status = 'aprobado'
     WHERE d.fecha >= m.ini
       AND d.fecha <  m.fin
  ),
  -- Unir ambas fuentes por línea
  unidas AS (
    SELECT tl.linea,
           coalesce(t1.horas, 0) AS horas_tier1,
           coalesce(t2.horas, 0) AS horas_tier2,
           tl.usd_por_hora
      FROM public.tarifa_linea tl
      LEFT JOIN tier1_horas t1 ON t1.linea = tl.linea
      LEFT JOIN tier2_horas t2 ON t2.linea = tl.linea
  )
  SELECT u.linea,
         u.horas_tier1,
         u.horas_tier2,
         u.horas_tier1 + u.horas_tier2 AS horas_total,
         u.usd_por_hora,
         round((u.horas_tier1 + u.horas_tier2) * u.usd_por_hora, 2) AS pago
    FROM unidas u
   WHERE u.horas_tier1 > 0 OR u.horas_tier2 > 0
   ORDER BY u.linea;
$$;

GRANT EXECUTE ON FUNCTION public.get_comisiones_supervisor(text, integer, integer) TO anon, authenticated;

COMMENT ON FUNCTION public.get_comisiones_supervisor(text, integer, integer) IS
  'Comisiones estimadas del supervisor en un mes: Tier 1 (daily_podio producción) + Tier 2 (equipo_tier2_daily approved). Clasificación por linea_de_agente(), tarifas de tarifa_linea. Sustituye a get_horas_mes para el panel de comisiones.';
