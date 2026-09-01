-- ============================================================================
-- Migración: Formulario completo de postulación
-- Descripción: Añade los campos requeridos para el formulario de postulación
--              completo del programa "Gana con IA".
-- Tabla: leads
-- Fecha: 2026-09-01
-- ============================================================================

-- 1. Renombrar la tabla para mayor claridad (opcional, comentado por seguridad)
-- ALTER TABLE IF EXISTS leads RENAME TO gana_con_ia_leads;

-- 2. Añadir nuevas columnas a la tabla leads
ALTER TABLE leads
  ADD COLUMN IF NOT EXISTS business_name        TEXT,
  ADD COLUMN IF NOT EXISTS rif                  TEXT,
  ADD COLUMN IF NOT EXISTS business_address     TEXT,
  ADD COLUMN IF NOT EXISTS motivation           TEXT,
  ADD COLUMN IF NOT EXISTS updated_at           TIMESTAMP WITH TIME ZONE;

-- 3. Hacer que los nuevos campos obligatorios no acepten NULL
--    (solo si la tabla ya tiene datos, se debe manejar la migración con valores por defecto primero)
-- ALTER TABLE leads ALTER COLUMN business_name SET NOT NULL;
-- ALTER TABLE leads ALTER COLUMN rif SET NOT NULL;
-- ALTER TABLE leads ALTER COLUMN business_address SET NOT NULL;
-- ALTER TABLE leads ALTER COLUMN motivation SET NOT NULL;

-- 4. Establecer un valor por defecto para updated_at
ALTER TABLE leads
  ALTER COLUMN updated_at SET DEFAULT NOW();

-- 5. Añadir índice en RIF para búsquedas rápidas
CREATE INDEX IF NOT EXISTS idx_leads_rif ON leads(rif);

-- 6. Añadir índice en email (si no existe)
CREATE INDEX IF NOT EXISTS idx_leads_email ON leads(email);

-- 7. Añadir índice en business_name para búsquedas por nombre comercial
CREATE INDEX IF NOT EXISTS idx_leads_business_name ON leads(business_name);

-- 8. Añadir índice en created_at para ordenamiento
CREATE INDEX IF NOT EXISTS idx_leads_created_at ON leads(created_at DESC);

-- 9. Trigger para actualizar updated_at automáticamente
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

-- 10. Comentarios en las columnas para documentación
COMMENT ON COLUMN leads.business_name        IS 'Nombre comercial del negocio. Ej: Panadería El Sol';
COMMENT ON COLUMN leads.rif                  IS 'RIF comercial del negocio. Ej: J-12345678-9';
COMMENT ON COLUMN leads.business_address     IS 'Dirección física del negocio. Ej: Av. Principal, Edif. Comercial, Local 3, Caracas';
COMMENT ON COLUMN leads.motivation           IS 'Motivación del propietario para postular con nosotros';
COMMENT ON COLUMN leads.owner_name           IS 'Nombre completo del propietario del negocio. Ej: Juan Carlos Pérez';
COMMENT ON COLUMN leads.email                IS 'Correo electrónico de contacto';
COMMENT ON COLUMN leads.situation            IS 'Situación actual de la operación: idle, saturated, unsure';
COMMENT ON COLUMN leads.sector               IS 'ID del sector al que pertenece el negocio';
COMMENT ON COLUMN leads.activities           IS 'Array de IDs de actividades compatibles';
COMMENT ON COLUMN leads.workers              IS 'Número de trabajadores que realizan las tareas';
COMMENT ON COLUMN leads.hours_per_worker      IS 'Horas mensuales por trabajador';
COMMENT ON COLUMN leads.total_hours          IS 'Total de horas mensuales (workers × hours_per_worker)';
COMMENT ON COLUMN leads.estimated_monthly_usd IS 'Estimación de ingresos mensuales en USD';
COMMENT ON COLUMN leads.has_volume           IS 'Indica si cumple con el volumen mínimo de horas';
COMMENT ON COLUMN leads.voluntary_commitment  IS 'Compromiso de participación voluntaria';
COMMENT ON COLUMN leads.guarantees_authenticity IS 'Garantía de autenticidad y privacidad';
COMMENT ON COLUMN leads.fit_score            IS 'Puntaje de compatibilidad (0-100)';
COMMENT ON COLUMN leads.qualified            IS 'Indica si la empresa calificó';
COMMENT ON COLUMN leads.status               IS 'Estado del lead: qualified, waitlist, rejected';
COMMENT ON COLUMN leads.fail_reason          IS 'Razón de no calificación';
COMMENT ON COLUMN leads.call_day             IS 'Día preferido para la llamada de integración';
COMMENT ON COLUMN leads.call_window          IS 'Horario preferido para la llamada de integración';
COMMENT ON COLUMN leads.phone                IS 'Número de WhatsApp (opcional)';
COMMENT ON COLUMN leads.created_at           IS 'Fecha de creación del registro';
COMMENT ON COLUMN leads.updated_at           IS 'Fecha de última actualización del registro';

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
  total_hours,
  estimated_monthly_usd,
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
-- Fin de la migración
-- ============================================================================
