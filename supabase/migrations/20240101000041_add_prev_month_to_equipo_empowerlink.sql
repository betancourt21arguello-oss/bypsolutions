-- ============================================================================
-- Migration: agregar prev_month a equipo_empowerlink
--
-- Contexto:
--   El cálculo de ingresos en el podio debe restar las horas del mes
--   anterior (prev_month) a las horas_aprobadas cuando prev_month NO es NULL,
--   para que el ingreso refleje solo las horas del mes corriente.
--
--   prev_month es texto (igual que horas_aprobadas) para mantener consistencia
--   con el formato existente. NULL significa "no hay mes anterior registrado".
-- ==========================================================================

ALTER TABLE public.equipo_empowerlink
  ADD COLUMN IF NOT EXISTS prev_month text;