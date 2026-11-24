-- ============================================================================
-- Migration: override de pago mensual por persona (caso Richard, nov 2026)
--
-- POR QUE
--   El pago Tier 2 normal aplica UNA tarifa unica sobre todas las horas del mes
--   (1-50 $2.50, 51-80 $3.00, 81+ $3.50). Richard necesita un pago MIXTO solo
--   para el mes en curso: 21.6 h a $2.50 y el resto a $3.50.
--
--   Esta tabla es independiente de `ajustes_manuales` (que suma HORAS) y del
--   sync de TTAI/EmpowerLink, asi que la excepcion persiste aunque los datos se
--   actualicen cada hora. La RPC solo devuelve filas del mes calendario actual
--   (America/Caracas), por lo que el override deja de aplicar solo el mes que
--   viene.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.pagos_override_mensuales (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre          text NOT NULL,
  mes             text NOT NULL, -- 'YYYY-MM' en America/Caracas
  tramo1_horas    numeric(8,2) NOT NULL,
  tramo1_tarifa   numeric(8,4) NOT NULL,
  tramo2_tarifa   numeric(8,4) NOT NULL,
  concepto        text NOT NULL DEFAULT 'Pago especial del mes',
  activo          boolean NOT NULL DEFAULT true,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (nombre, mes)
);

COMMENT ON TABLE public.pagos_override_mensuales IS
  'Excepcion de pago por persona y mes: las primeras tramo1_horas se pagan a tramo1_tarifa y el resto a tramo2_tarifa. Independiente de ajustes_manuales y del sync horario.';

ALTER TABLE public.pagos_override_mensuales ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.get_podio_pago_overrides()
RETURNS TABLE (
  id uuid,
  nombre text,
  mes text,
  tramo1_horas numeric,
  tramo1_tarifa numeric,
  tramo2_tarifa numeric,
  concepto text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id, nombre, mes, tramo1_horas, tramo1_tarifa, tramo2_tarifa, concepto
  FROM public.pagos_override_mensuales
  WHERE activo
    AND mes = to_char((now() AT TIME ZONE 'America/Caracas'), 'YYYY-MM');
$$;

GRANT EXECUTE ON FUNCTION public.get_podio_pago_overrides() TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- Override de Richard SOLO para noviembre 2026.
-- 21.6 h a $2.50 y el resto del mes a $3.50.
-- ---------------------------------------------------------------------------
INSERT INTO public.pagos_override_mensuales (
  nombre, mes, tramo1_horas, tramo1_tarifa, tramo2_tarifa, concepto, activo
) VALUES (
  'Richard Rafael Andrade Pinto',
  '2026-11',
  21.6,
  2.50,
  3.50,
  'Pago especial noviembre 2026: 21.6h a $2.50 y resto a $3.50',
  true
)
ON CONFLICT (nombre, mes) DO UPDATE SET
  tramo1_horas = EXCLUDED.tramo1_horas,
  tramo1_tarifa = EXCLUDED.tramo1_tarifa,
  tramo2_tarifa = EXCLUDED.tramo2_tarifa,
  concepto = EXCLUDED.concepto,
  activo = EXCLUDED.activo,
  updated_at = now();
