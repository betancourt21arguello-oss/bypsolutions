-- ============================================================================
-- FIX: "new row violates row-level security policy for table recruits" (42501)
-- ----------------------------------------------------------------------------
-- El formulario de apply ya NO crea cuentas de usuario (se eliminó el login),
-- por lo que el candidato navega como rol "anon". La política de INSERT anónimo
-- debe existir en la tabla recruits y el rol anon debe tener privilegios de
-- tabla. Esta migración garantiza TODO de forma idempotente:
--   1. Política recruits_insert_anon (INSERT a anon con WITH CHECK true).
--   2. Privilegios de tabla para anon y authenticated (GRANT).
--   3. Las columnas nuevas del bridge page (estado/municipio/parroquia/
--      zoom_office) por si la migración 00019 no se llegó a ejecutar.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Política de INSERT anónimo en recruits
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "recruits_insert_anon" ON recruits;
CREATE POLICY "recruits_insert_anon"
  ON recruits FOR INSERT TO anon
  WITH CHECK (true);

-- Reaseguramos también la política para authenticated (no daña si ya existe
-- porque DROP POLICY IF EXISTS la elimina primero).
DROP POLICY IF EXISTS "recruits_insert_authenticated" ON recruits;
CREATE POLICY "recruits_insert_authenticated"
  ON recruits FOR INSERT TO authenticated
  WITH CHECK (true);

-- ----------------------------------------------------------------------------
-- 2. Privilegios de tabla (las tablas creadas por raw SQL no reciben GRANT
--    automático en Supabase; sin esto PostgREST devuelve 403 aunque las
--    políticas existan).
-- ----------------------------------------------------------------------------
GRANT usage ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE recruits TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3. Columnas del bridge page (idempotente, cubre la migración 00019)
-- ----------------------------------------------------------------------------
ALTER TABLE recruits
  ADD COLUMN IF NOT EXISTS estado      TEXT,
  ADD COLUMN IF NOT EXISTS municipio   TEXT,
  ADD COLUMN IF NOT EXISTS parroquia   TEXT,
  ADD COLUMN IF NOT EXISTS zoom_office TEXT;

CREATE INDEX IF NOT EXISTS idx_recruits_estado ON recruits(estado);