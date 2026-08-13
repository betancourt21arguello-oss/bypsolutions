-- Tabla de contratos/alianzas comerciales de reclutadores
CREATE TABLE IF NOT EXISTS contracts (
  id            UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  recruiter_id  UUID NOT NULL REFERENCES recruiters(id) ON DELETE CASCADE,
  signature_url TEXT NOT NULL,
  signed_at     TIMESTAMPTZ DEFAULT now() NOT NULL,
  ip_address    TEXT
);

CREATE INDEX IF NOT EXISTS idx_contracts_recruiter_id ON contracts(recruiter_id);

ALTER TABLE contracts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "contracts_read_own"
  ON contracts FOR SELECT TO authenticated
  USING (recruiter_id = auth.uid());

CREATE POLICY "contracts_insert_own"
  ON contracts FOR INSERT TO authenticated
  WITH CHECK (recruiter_id = auth.uid());
