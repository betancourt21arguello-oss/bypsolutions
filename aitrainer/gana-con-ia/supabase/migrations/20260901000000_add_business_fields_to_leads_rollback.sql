-- ============================================================================
-- Rollback: Formulario completo de postulación
-- Descripción: Revierte los cambios de la migración 20260901000000
--              eliminando los nuevos campos del formulario.
-- Tabla: leads
-- ============================================================================

-- 1. Eliminar el trigger de updated_at
DROP TRIGGER IF EXISTS update_leads_updated_at ON leads;

-- 2. Eliminar la función del trigger
DROP FUNCTION IF EXISTS update_updated_at_column();

-- 3. Eliminar la vista
DROP VIEW IF EXISTS v_qualified_leads;

-- 4. Eliminar los índices creados
DROP INDEX IF EXISTS idx_leads_rif;
DROP INDEX IF EXISTS idx_leads_business_name;

-- 5. Eliminar las columnas añadidas
ALTER TABLE leads
  DROP COLUMN IF EXISTS business_name,
  DROP COLUMN IF EXISTS rif,
  DROP COLUMN IF EXISTS business_address,
  DROP COLUMN IF EXISTS motivation,
  DROP COLUMN IF EXISTS updated_at;

-- ============================================================================
-- Fin del rollback
-- ============================================================================
