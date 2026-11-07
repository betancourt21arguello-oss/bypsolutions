-- ============================================================================
-- AITrainer Apply: linkear el perfil del candidato con el reclutador que lo
-- refirió (proviene del parámetro ?reclutador= de la URL del formulario).
-- Idempotente: se puede ejecutar varias veces sin error.
-- ============================================================================

-- 1. Agregar recruiter_id a profiles (FK al reclutador que lo trajo)
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS recruiter_id UUID REFERENCES recruiters(id) ON DELETE SET NULL;

-- 2. Índice para consultas por reclutador
CREATE INDEX IF NOT EXISTS idx_profiles_recruiter_id ON profiles(recruiter_id);

-- 3. Comentario de columna para documentación
COMMENT ON COLUMN profiles.recruiter_id IS
  'Reclutador que refirió al candidato (desde ?reclutador= en el formulario apply).';
