-- ============================================================================
-- Migración: Crear tabla leads-empresas-ia
-- Descripción: Crea una tabla independiente para el quiz "Gana con IA".
--              NO modifica la tabla leads existente.
-- Tabla: leads-empresas-ia
-- Fecha: 2026-09-01
-- ============================================================================

-- 1. Crear la tabla leads-empresas-ia si no existe
CREATE TABLE IF NOT EXISTS public.leads_empresas_ia (
  id                       BIGSERIAL PRIMARY KEY,
  owner_name               TEXT NOT NULL,
  email                    TEXT NOT NULL,
  business_name            TEXT NOT NULL,
  rif                      TEXT NOT NULL,
  address                  TEXT NOT NULL,
  motivation               TEXT NOT NULL,
  situation                TEXT NOT NULL,
  sector                   TEXT NOT NULL,
  activities               TEXT[] NOT NULL DEFAULT '{}',
  worker_count             INTEGER NOT NULL,
  hours_per_worker         INTEGER NOT NULL,
  estimated_hours          INTEGER NOT NULL,
  estimated_revenue        INTEGER NOT NULL,
  has_volume               BOOLEAN NOT NULL,
  guarantees_voluntary     BOOLEAN NOT NULL,
  guarantees_authenticity  BOOLEAN NOT NULL,
  fit_score                INTEGER NOT NULL,
  qualified                BOOLEAN NOT NULL,
  status                   TEXT NOT NULL,
  fail_reason              TEXT,
  call_day                 TEXT,
  call_window              TEXT,
  phone                    TEXT,
  answers                  JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Comentarios de documentación
COMMENT ON TABLE public.leads_empresas_ia IS 'Respuestas completas del quiz "Gana con IA" de ByP Solutions. Tabla independiente de leads.';
COMMENT ON COLUMN public.leads_empresas_ia.owner_name IS 'Nombre completo del propietario del negocio. Ej: Juan Carlos Pérez';
COMMENT ON COLUMN public.leads_empresas_ia.email IS 'Correo electrónico de contacto';
COMMENT ON COLUMN public.leads_empresas_ia.business_name IS 'Nombre comercial del negocio. Ej: Panadería El Sol';
COMMENT ON COLUMN public.leads_empresas_ia.rif IS 'RIF comercial del negocio. Ej: J-12345678-9';
COMMENT ON COLUMN public.leads_empresas_ia.address IS 'Dirección física del negocio. Ej: Av. Principal, Edif. Comercial, Local 3, Caracas';
COMMENT ON COLUMN public.leads_empresas_ia.motivation IS 'Motivación del propietario para postular con nosotros';
COMMENT ON COLUMN public.leads_empresas_ia.situation IS 'Situación actual: idle, saturated, unsure';
COMMENT ON COLUMN public.leads_empresas_ia.sector IS 'ID del sector al que pertenece el negocio';
COMMENT ON COLUMN public.leads_empresas_ia.activities IS 'Array de IDs de actividades compatibles';
COMMENT ON COLUMN public.leads_empresas_ia.worker_count IS 'Número de trabajadores que realizan las tareas';
COMMENT ON COLUMN public.leads_empresas_ia.hours_per_worker IS 'Horas mensuales por trabajador';
COMMENT ON COLUMN public.leads_empresas_ia.estimated_hours IS 'Total de horas mensuales estimadas';
COMMENT ON COLUMN public.leads_empresas_ia.estimated_revenue IS 'Estimación de ingresos mensuales en USD';
COMMENT ON COLUMN public.leads_empresas_ia.has_volume IS 'Indica si cumple con el volumen mínimo de horas';
COMMENT ON COLUMN public.leads_empresas_ia.guarantees_voluntary IS 'Compromiso de participación voluntaria';
COMMENT ON COLUMN public.leads_empresas_ia.guarantees_authenticity IS 'Garantía de autenticidad y privacidad';
COMMENT ON COLUMN public.leads_empresas_ia.fit_score IS 'Puntaje de compatibilidad (0-100)';
COMMENT ON COLUMN public.leads_empresas_ia.qualified IS 'Indica si la empresa calificó';
COMMENT ON COLUMN public.leads_empresas_ia.status IS 'Estado del lead: qualified, waitlist, rejected';
COMMENT ON COLUMN public.leads_empresas_ia.fail_reason IS 'Razón de no calificación';
COMMENT ON COLUMN public.leads_empresas_ia.call_day IS 'Día preferido para la llamada de integración';
COMMENT ON COLUMN public.leads_empresas_ia.call_window IS 'Horario preferido para la llamada de integración';
COMMENT ON COLUMN public.leads_empresas_ia.phone IS 'Número de WhatsApp (opcional)';
COMMENT ON COLUMN public.leads_empresas_ia.answers IS 'Snapshot JSON de todas las respuestas del quiz para auditoría';
COMMENT ON COLUMN public.leads_empresas_ia.created_at IS 'Fecha de creación del registro';
COMMENT ON COLUMN public.leads_empresas_ia.updated_at IS 'Fecha de última actualización del registro';

-- 3. Índices
CREATE INDEX IF NOT EXISTS idx_leads_empresas_ia_created_at ON public.leads_empresas_ia (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_empresas_ia_email ON public.leads_empresas_ia (email);
CREATE INDEX IF NOT EXISTS idx_leads_empresas_ia_qualified ON public.leads_empresas_ia (qualified);
CREATE INDEX IF NOT EXISTS idx_leads_empresas_ia_sector ON public.leads_empresas_ia (sector);
CREATE INDEX IF NOT EXISTS idx_leads_empresas_ia_status ON public.leads_empresas_ia (status);
CREATE INDEX IF NOT EXISTS idx_leads_empresas_ia_rif ON public.leads_empresas_ia (rif);

-- 4. Trigger para actualizar updated_at automáticamente
CREATE OR REPLACE FUNCTION update_leads_empresas_ia_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_leads_empresas_ia_updated_at ON public.leads_empresas_ia;

CREATE TRIGGER update_leads_empresas_ia_updated_at
  BEFORE UPDATE ON public.leads_empresas_ia
  FOR EACH ROW
  EXECUTE FUNCTION update_leads_empresas_ia_updated_at();

-- 5. Row Level Security
ALTER TABLE public.leads_empresas_ia ENABLE ROW LEVEL SECURITY;

-- Solo lectura autenticada si se conecta un dashboard futuro.
CREATE POLICY "Authenticated read leads_empresas_ia"
  ON public.leads_empresas_ia
  FOR SELECT
  TO authenticated
  USING (true);

-- ============================================================================
-- Vista opcional: leads calificados
-- ============================================================================
CREATE OR REPLACE VIEW v_leads_empresas_ia_qualified AS
SELECT
  id,
  owner_name,
  business_name,
  rif,
  email,
  phone,
  sector,
  estimated_hours,
  estimated_revenue,
  fit_score,
  status,
  call_day,
  call_window,
  created_at
FROM public.leads_empresas_ia
WHERE qualified = TRUE
ORDER BY fit_score DESC, created_at DESC;

COMMENT ON VIEW v_leads_empresas_ia_qualified IS 'Vista de leads calificados del programa Gana con IA, ordenada por puntaje de compatibilidad';

-- ============================================================================
-- Fin de la migración
-- ============================================================================
