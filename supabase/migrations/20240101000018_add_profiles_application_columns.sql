-- ============================================================================
-- AITrainer Apply: guardar TODOS los datos del formulario en profiles.
--
-- El upsert de profiles en submitForm() solo guardaba id, email, full_name,
-- device_type, phone_model, recruiter_id y onboarding_step. Los demás campos
-- del formulario (dirección completa, cédula, WhatsApp, entorno, negocio,
-- referido, coordenadas) no tenían columna en profiles y por tanto NO se
-- guardaban.
--
-- Esta migración agrega esas columnas. Idempotente: se puede re-ejecutar.
-- ============================================================================

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS id_number           TEXT,
  ADD COLUMN IF NOT EXISTS whatsapp            TEXT,
  ADD COLUMN IF NOT EXISTS address             TEXT,
  ADD COLUMN IF NOT EXISTS address_components  JSONB,
  ADD COLUMN IF NOT EXISTS lat                 NUMERIC(9,6),
  ADD COLUMN IF NOT EXISTS lng                 NUMERIC(9,6),
  ADD COLUMN IF NOT EXISTS environment_type    TEXT,
  ADD COLUMN IF NOT EXISTS business_name       TEXT,
  ADD COLUMN IF NOT EXISTS referred_by         TEXT;

-- Índice útil para búsquedas por cédula
CREATE INDEX IF NOT EXISTS idx_profiles_id_number ON profiles(id_number);

-- Comentarios de documentación
COMMENT ON COLUMN profiles.id_number          IS 'Cédula / documento de identidad del candidato.';
COMMENT ON COLUMN profiles.whatsapp           IS 'Número de WhatsApp (formato +58...).';
COMMENT ON COLUMN profiles.address            IS 'Dirección exacta validada en el mapa (formatted_address de Google).';
COMMENT ON COLUMN profiles.address_components IS 'Componentes de la dirección devueltos por Google Places (JSONB).';
COMMENT ON COLUMN profiles.lat                IS 'Latitud de la dirección seleccionada en el mapa.';
COMMENT ON COLUMN profiles.lng                IS 'Longitud de la dirección seleccionada en el mapa.';
COMMENT ON COLUMN profiles.environment_type   IS 'Tipo de entorno: domestic o commercial.';
COMMENT ON COLUMN profiles.business_name      IS 'Nombre y rubro del negocio (solo cuando environment_type = commercial).';
COMMENT ON COLUMN profiles.referred_by        IS 'Quién refirió al candidato (opcional).';