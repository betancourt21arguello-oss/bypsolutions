-- ============================================================================
-- AITrainer CRM: ampliar la tabla recruiters para el formulario de registro
-- público (/?register=open). El formulario inserta las columnas phone,
-- id_number, address, payment_info, agreement_accepted, signature_url y
-- agreement_text_version que no existían en el esquema original.
--
-- Idempotente: se puede ejecutar varias veces sin error.
-- ============================================================================

-- 1. Nuevas columnas requeridas por el formulario de registro
ALTER TABLE recruiters
  ADD COLUMN IF NOT EXISTS phone                 TEXT,
  ADD COLUMN IF NOT EXISTS id_number             TEXT,
  ADD COLUMN IF NOT EXISTS address               TEXT,
  ADD COLUMN IF NOT EXISTS payment_info         JSONB,
  ADD COLUMN IF NOT EXISTS agreement_accepted    BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS signature_url         TEXT,
  ADD COLUMN IF NOT EXISTS agreement_text_version TEXT DEFAULT '2026-08';

-- 2. Índices útiles para búsquedas del admin
CREATE INDEX IF NOT EXISTS idx_recruiters_email       ON recruiters(email);
CREATE INDEX IF NOT EXISTS idx_recruiters_id_number   ON recruiters(id_number);

-- 3. Comentarios de documentación
COMMENT ON COLUMN recruiters.phone                  IS 'Teléfono / WhatsApp del reclutador.';
COMMENT ON COLUMN recruiters.id_number              IS 'Cédula / documento de identidad.';
COMMENT ON COLUMN recruiters.address                IS 'Dirección exacta validada en el mapa.';
COMMENT ON COLUMN recruiters.payment_info           IS 'Método de pago (BinancePay / Transferencia BS) y datos asociados en JSONB.';
COMMENT ON COLUMN recruiters.agreement_accepted     IS 'Indica si aceptó el acuerdo / contrato.';
COMMENT ON COLUMN recruiters.signature_url          IS 'URL de la firma digital (imagen).';
COMMENT ON COLUMN recruiters.agreement_text_version IS 'Versión del texto del acuerdo aceptado (p. ej. 2026-08).';

-- 4. RLS: permitir el registro público (anon/authenticated) del formulario.
--    El formulario genera su propio id (no está vinculado a auth.users), por
--    lo que la política anterior (id = auth.uid()) bloqueaba el INSERT.
--    Las lecturas/escrituras siguen restringidas a admin u owner vía las
--    políticas existentes (recruiters_read_own_or_admin / recruiters_write_admin).
DROP POLICY IF EXISTS "recruiters_public_insert" ON recruiters;
CREATE POLICY "recruiters_public_insert"
  ON recruiters FOR INSERT TO anon, authenticated
  WITH CHECK (true);
