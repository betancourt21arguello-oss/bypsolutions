-- ============================================================================
-- Migration: snapshots diarios Tier 2 (Train Them AI)
--
-- POR QUE
--   El sync de tier2-partner solo guardaba UN total mensual por persona
--   (equipo_tier2.horas_aprobadas). Eso deja dos huecos:
--     1. Podio no puede mostrar las horas de cada dia (la racha y la rejilla
--        diaria siguen leyendo daily_podio, que es de EmpowerLink/Tier 1).
--     2. El total sumaba `approved_hours` y descartaba el primer dia rastreado,
--        donde la API devuelve null porque no hay estado previo. Ese dia se
--        perdia en silencio (Florimelda: 0.23h del 2026-11-04 no aparecian).
--
--   GET /api/v1/partner/contributors/daily devuelve snapshots POR PERSONA y
--   POR DIA, dispersos: solo hay fila cuando los contadores se movieron. Los
--   deltas del primer dia (`history_since`) son null; ahi se usa el acumulado
--   de ese dia como horas del dia (el cliente lo resuelve).
--
--   El endpoint /contributors devuelve un `daily[]` agregado de TODO el
--   roster, no por persona, asi que no sirve para el podio individual. La
--   fuente correcta es /contributors/daily.
--
--   La tarifa NO se guarda ni se lee de la API: Podio sigue usando las
--   constantes Tier 2 de src/utils/tarifas.ts.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.equipo_tier2_daily (
  id                            bigserial PRIMARY KEY,
  email                         text NOT NULL,
  nombre                        text,
  fecha                         date NOT NULL,
  submitted_hours               numeric(8,2),
  approved_hours                numeric(8,2),
  residential_approved_hours    numeric(8,2),
  commercial_approved_hours     numeric(8,2),
  cumulative_uploaded_hours     numeric(8,2),
  cumulative_accepted_hours     numeric(8,2),
  residential_accepted_hours    numeric(8,2),
  commercial_accepted_hours     numeric(8,2),
  pending_hours                 numeric(8,2),
  rejected_hours                numeric(8,2),
  uploads                       integer,
  history_since                 date,
  synced_at                     timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.equipo_tier2_daily IS
  'Snapshots diarios por contribuyente Tier 2 (Train Them AI /contributors/daily). Los deltas del primer dia pueden ser null: usar cumulative_* como horas de ese dia.';
COMMENT ON COLUMN public.equipo_tier2_daily.approved_hours IS
  'Delta de horas aceptadas ese dia. Puede ser negativo si QC revirtio horas antes aceptadas.';
COMMENT ON COLUMN public.equipo_tier2_daily.history_since IS
  'Primer dia rastreado por TTAI. En esa fecha los deltas son null (previous state unknown).';

CREATE UNIQUE INDEX IF NOT EXISTS equipo_tier2_daily_email_fecha_key
  ON public.equipo_tier2_daily (email, fecha);
CREATE INDEX IF NOT EXISTS equipo_tier2_daily_email_idx
  ON public.equipo_tier2_daily (email);
CREATE INDEX IF NOT EXISTS equipo_tier2_daily_fecha_idx
  ON public.equipo_tier2_daily (fecha DESC);

ALTER TABLE public.equipo_tier2_daily ENABLE ROW LEVEL SECURITY;
-- Sin policies para anon: se lee solo por RPC SECURITY DEFINER.

CREATE OR REPLACE FUNCTION public.get_podio_tier2_daily(p_dias integer DEFAULT 90)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'nombre', nombre,
        'email', email,
        'fecha', fecha,
        'submitted_hours', submitted_hours,
        'approved_hours', approved_hours,
        'residential_approved_hours', residential_approved_hours,
        'commercial_approved_hours', commercial_approved_hours,
        'cumulative_uploaded_hours', cumulative_uploaded_hours,
        'cumulative_accepted_hours', cumulative_accepted_hours,
        'residential_accepted_hours', residential_accepted_hours,
        'commercial_accepted_hours', commercial_accepted_hours,
        'pending_hours', pending_hours,
        'rejected_hours', rejected_hours,
        'uploads', uploads,
        'history_since', history_since
      )
      ORDER BY email, fecha
    ),
    '[]'::jsonb
  )
  FROM public.equipo_tier2_daily
  WHERE fecha >= (now() AT TIME ZONE 'America/Caracas')::date
                - GREATEST(COALESCE(p_dias, 90), 1);
$$;

GRANT EXECUTE ON FUNCTION public.get_podio_tier2_daily(integer) TO anon, authenticated;
