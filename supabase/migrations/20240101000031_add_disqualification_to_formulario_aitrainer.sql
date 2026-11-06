-- ============================================================================
-- Add disqualification columns + RLS to "formulario-aitrainer"
-- Lets recruiters disqualify leads from the Portal Pool.
-- Idempotent: safe to run repeatedly.
-- ============================================================================

-- 1. Add disqualification columns (no-op if they already exist).
ALTER TABLE public."formulario-aitrainer"
  ADD COLUMN IF NOT EXISTS disqualified        boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS disqualified_at     timestamptz,
  ADD COLUMN IF NOT EXISTS disqualified_by     uuid,
  ADD COLUMN IF NOT EXISTS disqualified_by_email text,
  ADD COLUMN IF NOT EXISTS disqualification_reason text;

-- 2. Index for the "disqualified" filter used by the Pool.
CREATE INDEX IF NOT EXISTS idx_formulario_aitrainer_disqualified
  ON public."formulario-aitrainer" (disqualified);

-- 3. Grant update on the new columns to authenticated users.
GRANT UPDATE (disqualified, disqualified_at, disqualified_by, disqualified_by_email, disqualification_reason)
  ON public."formulario-aitrainer"
  TO authenticated;

-- 4. Update RLS so authenticated recruiters can also view disqualified rows
--    (needed for the "Descalificados" section).
DROP POLICY IF EXISTS "formulario_aitrainer_select_auth" ON public."formulario-aitrainer";
CREATE POLICY "formulario_aitrainer_select_auth"
  ON public."formulario-aitrainer"
  FOR SELECT TO authenticated
  USING (claimed_by IS NULL OR claimed_by = auth.uid() OR disqualified = true);

-- 5. Keep the claim policy restricted to unclaimed rows only.
DROP POLICY IF EXISTS "formulario_aitrainer_claim_auth" ON public."formulario-aitrainer";
CREATE POLICY "formulario_aitrainer_claim_auth"
  ON public."formulario-aitrainer"
  FOR UPDATE TO authenticated
  USING (claimed_by IS NULL)
  WITH CHECK (claimed_by = auth.uid());

-- 6. Allow authenticated users to set disqualification fields on rows they can see.
DROP POLICY IF EXISTS "formulario_aitrainer_disqualify_auth" ON public."formulario-aitrainer";
CREATE POLICY "formulario_aitrainer_disqualify_auth"
  ON public."formulario-aitrainer"
  FOR UPDATE TO authenticated
  USING (claimed_by IS NULL OR claimed_by = auth.uid())
  WITH CHECK (claimed_by IS NULL OR claimed_by = auth.uid());
