-- ============================================================================
-- Migration: Columnas de detalle de la ficha de calidad (vista expandible)
--
-- La ficha de calidad del dashboard de EmpowerLink ("Para hablar hoy") tiene
-- una vista expandible que muestra, ademas del aviso del cliente:
--
--   · Cuenta actual: Activa / Inactiva
--   · N h subidas, N h aceptadas, N h pendientes, N h rechazadas
--   · N % rechazado, N rechazos en 14 dias
--   · ultima actividad: fecha
--   · Lo que pide el cliente: texto libre
--
-- El scraper actual solo guardaba el `html_crudo` completo; el panel
-- @aitrainer/empresas/ no lo leia. Esta migracion añade las columnas
-- parseadas para que el panel pueda mostrar los datos sin re-scraping.
--
-- Idempotente: ADD COLUMN IF NOT EXISTS.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) Columnas parseadas de la vista expandible
-- ----------------------------------------------------------------------------
ALTER TABLE public.empowerlink_calidad
  ADD COLUMN IF NOT EXISTS cuenta_activa                text,
  ADD COLUMN IF NOT EXISTS horas_subidas                 numeric,
  ADD COLUMN IF NOT EXISTS horas_aceptadas                numeric,
  ADD COLUMN IF NOT EXISTS horas_pendientes               numeric,
  ADD COLUMN IF NOT EXISTS horas_rechazadas               numeric,
  ADD COLUMN IF NOT EXISTS porcentaje_rechazado           numeric,
  ADD COLUMN IF NOT EXISTS rechazos_14dias                integer,
  ADD COLUMN IF NOT EXISTS ultima_actividad               date,
  ADD COLUMN IF NOT EXISTS lo_que_pide cliente            text,
  ADD COLUMN IF NOT EXISTS feedback_título                text,
  ADD COLUMN IF NOT EXISTS feedback_empresa               text;

COMMENT ON COLUMN public.empowerlink_calidad.cuenta_activa IS
  'Estado de la cuenta: Activa / Inactiva (vista expandible de la ficha).';
COMMENT ON COLUMN public.empowerlink_calidad.horas_subidas IS
  'Horas subidas (vista expandible).';
COMMENT ON COLUMN public.empowerlink_calidad.horas_aceptadas IS
  'Horas aceptadas (vista expandible).';
COMMENT ON COLUMN public.empowerlink_calidad.horas_pendientes IS
  'Horas pendientes de QC (vista expandible).';
COMMENT ON COLUMN public.empowerlink_calidad.horas_rechazadas IS
  'Horas rechazadas (vista expandible).';
COMMENT ON COLUMN public.empowerlink_calidad.porcentaje_rechazado IS
  'Porcentaje rechazado (vista expandible).';
COMMENT ON COLUMN public.empowerlink_calidad.rechazos_14dias IS
  'Numero de rechazos en ultimos 14 dias (vista expandible).';
COMMENT ON COLUMN public.empowerlink_calidad.ultima_actividad IS
  'Fecha de ultima actividad (vista expandible).';
COMMENT ON COLUMN public.empowerlink_calidad.lo_que_pideCliente IS
  'Texto de "Lo que pide el cliente" (vista expandible).';
COMMENT ON COLUMN public.empowerlink_calidad.feedback_título IS
  'Título del feedback (ej: "Cámara mal puesta").';
COMMENT ON COLUMN public.empowerlink_calidad.feedback_empresa IS
  'Nombre de la empresa a la que corresponde el feedback (del contexto).';

-- Indice para busquedas por empresa + no notificados
CREATE INDEX IF NOT EXISTS idx_empowerlink_calidad_feedback_empresa
  ON public.empowerlink_calidad (feedback_empresa, notificado);