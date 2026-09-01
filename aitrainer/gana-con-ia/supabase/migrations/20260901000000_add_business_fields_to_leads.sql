-- ============================================================================
-- Migración: Formulario completo de postulación
-- Descripción: Crea la tabla leads con todos los campos necesarios para el
--              formulario completo de postulación del programa "Gana con IA".
-- Tabla: leads
-- Fecha: 2026-09-01
-- ============================================================================

-- 1. Crear la tabla leads si no existe
CREATE TABLE IF NOT EXISTS leads (
  id                       SERIAL PRIMARY KEY,
  owner_name               TEXT NOT NULL,
  email                    TEXT NOT NULL,
  business_name            TEXT NOT NULL,
  rif                      TEXT NOT NULL,
  address                  TEXT NOT NULL,
  motivation               TEXT NOT NULL,
  situation                TEXT NOT NULL,
  sector                   TEXT NOT NULL,
  activities               TEXT[] NOT NULL,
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
  answers                  JSONB NOT NULL,
  created_at               TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
  updated_at               TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
);

-- 2. Si la tabla ya existe, añadir las columnas nuevas
ALTER TABLE leads
  ADD COLUMN IF NOT EXISTS business_name        TEXT,
  ADD COLUMN IF NOT EXISTS rif                  TEXT,
  ADD COLUMN IF NOT EXISTS address              TEXT,
  ADD COLUMN IF NOT EXISTS motivation           TEXT,
  ADD COLUMN IF NOT EXISTS call_day             TEXT,
  ADD COLUMN IF NOT EXISTS call_window          TEXT,
  ADD COLUMN IF NOT EXISTS phone                TEXT,
  ADD COLUMN IF NOT EXISTS answers              JSONB,
  ADD COLUMN IF NOT EXISTS updated_at           TIMESTAMP WITH TIME ZONE;

-- 3. Hacer que los nuevos campos obligatorios no acepten NULL (si la tabla está vacía)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM leads) THEN
    ALTER TABLE leads ALTER COLUMN business_name SET NOT NULL;
    ALTER TABLE leads ALTER COLUMN rif SET NOT NULL;
    ALTER TABLE leads ALTER COLUMN address SET NOT NULL;
    ALTER TABLE leads ALTER COLUMN motivation SET NOT NULL;
  END IF;
END $$;

-- 4. Establecer un valor por defecto para updated_at
ALTER TABLE leads
  ALTER COLUMN updated_at SET DEFAULT NOW();

-- 5. Añadir índices para búsquedas rápidas
CREATE INDEX IF NOT EXISTS idx_leads_rif ON leads(rif);
CREATE INDEX IF NOT EXISTS idx_leads_email ON leads(email);
CREATE INDEX IF NOT EXISTS idx_leads_business_name ON leads(business_name);
CREATE INDEX IF NOT EXISTS idx_leads_created_at ON leads(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_qualified ON leads(qualified);

-- 6. Trigger para actualizar updated_at automáticamente
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_leads_updated_at ON leads;

CREATE TRIGGER update_leads_updated_at
  BEFORE UPDATE ON leads
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- 7. Comentarios en las columnas para documentación
COMMENT ON COLUMN leads.owner_name              IS 'Nombre completo del propietario del negocio. Ej: Juan Carlos Pérez';
COMMENT ON COLUMN leads.email                   IS 'Correo electrónico de contacto';
COMMENT ON COLUMN leads.business_name           IS 'Nombre comercial del negocio. Ej: Panadería El Sol';
COMMENT ON COLUMN leads.rif                     IS 'RIF comercial del negocio. Ej: J-12345678-9';
COMMENT ON COLUMN leads.address                 IS 'Dirección física del negocio. Ej: Av. Principal, Edif. Comercial, Local 3, Caracas';
COMMENT ON COLUMN leads.motivation              IS 'Motivación del propietario para postular con nosotros';
COMMENT ON COLUMN leads.situation               IS 'Situación actual de la operación: idle, saturated, unsure';
COMMENT ON COLUMN leads.sector                  IS 'ID del sector al que pertenece el negocio';
COMMENT ON COLUMN leads.activities              IS 'Array de IDs de actividades compatibles';
COMMENT ON COLUMN leads.worker_count            IS 'Número de trabajadores que realizan las tareas';
COMMENT ON COLUMN leads.hours_per_worker        IS 'Horas mensuales por trabajador';
COMMENT ON COLUMN leads.estimated_hours         IS 'Total de horas mensuales estimadas';
COMMENT ON COLUMN leads.estimated_revenue       IS 'Estimación de ingresos mensuales en USD';
COMMENT ON COLUMN leads.has_volume              IS 'Indica si cumple con el volumen mínimo de horas';
COMMENT ON COLUMN leads.guarantees_voluntary    IS 'Compromiso de participación voluntaria';
COMMENT ON COLUMN leads.guarantees_authenticity IS 'Garantía de autenticidad y privacidad';
COMMENT ON COLUMN leads.fit_score               IS 'Puntaje de compatibilidad (0-100)';
COMMENT ON COLUMN leads.qualified               IS 'Indica si la empresa calificó';
COMMENT ON COLUMN leads.status                  IS 'Estado del lead: qualified, waitlist, rejected';
COMMENT ON COLUMN leads.fail_reason             IS 'Razón de no calificación';
COMMENT ON COLUMN leads.call_day                IS 'Día preferido para la llamada de integración';
COMMENT ON COLUMN leads.call_window             IS 'Horario preferido para la llamada de integración';
COMMENT ON COLUMN leads.phone                   IS 'Número de WhatsApp (opcional)';
COMMENT ON COLUMN leads.answers                 IS 'Respuestas completas del formulario en formato JSON';
COMMENT ON COLUMN leads.created_at              IS 'Fecha de creación del registro';
COMMENT ON COLUMN leads.updated_at              IS 'Fecha de última actualización del registro';

-- ============================================================================
-- Vista opcional: Resumen de leads calificados
-- ============================================================================
CREATE OR REPLACE VIEW v_qualified_leads AS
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
FROM leads
WHERE qualified = TRUE
ORDER BY fit_score DESC, created_at DESC;

COMMENT ON VIEW v_qualified_leads IS 'Vista de leads calificados ordenada por puntaje de compatibilidad';

-- ============================================================================
-- Vista opcional: Todos los leads con información básica
-- ============================================================================
CREATE OR REPLACE VIEW v_all_leads AS
SELECT
  id,
  owner_name,
  business_name,
  rif,
  email,
  phone,
  sector,
  qualified,
  status,
  fit_score,
  created_at
FROM leads
ORDER BY created_at DESC;

COMMENT ON VIEW v_all_leads IS 'Vista de todos los leads ordenada por fecha de creación';

-- ============================================================================
-- Fin de la migración
-- ============================================================================
