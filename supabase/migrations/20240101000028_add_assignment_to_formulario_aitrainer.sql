-- ============================================================================
-- Add assignment columns + RLS to "formulario-aitrainer"
-- Lets recruiters claim submissions from the Portal Pool (mirrors the aileads
-- flow). Idempotent: safe to run repeatedly.
-- ============================================================================

-- 1. Add a stable PK + assignment columns (no-op if they already exist).
ALTER TABLE public."formulario-aitrainer"
  ADD COLUMN IF NOT EXISTS id          UUID,
  ADD COLUMN IF NOT EXISTS claimed_by  UUID,
  ADD COLUMN IF NOT EXISTS claimed_at  TIMESTAMPTZ;

-- 2. Backfill existing rows + lock the column down as NOT NULL with a default.
UPDATE public."formulario-aitrainer" SET id = gen_random_uuid() WHERE id IS NULL;
ALTER TABLE public."formulario-aitrainer" ALTER COLUMN id SET NOT NULL;
ALTER TABLE public."formulario-aitrainer" ALTER COLUMN id SET DEFAULT gen_random_uuid();

-- 3. Primary key (guarded so re-runs are safe).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'formulario_aitrainer_pkey'
      AND conrelid = 'public."formulario-aitrainer"'::regclass
  ) THEN
    ALTER TABLE public."formulario-aitrainer" ADD PRIMARY KEY (id);
  END IF;
END $$;

-- 4. Index for the "unclaimed" filter used by the Pool.
CREATE INDEX IF NOT EXISTS idx_formulario_aitrainer_claimed_by
  ON public."formulario-aitrainer" (claimed_by);

-- 5. RLS (already enabled by :25/:26, re-asserted here for safety).
ALTER TABLE public."formulario-aitrainer" ENABLE ROW LEVEL SECURITY;

-- 6. Policies for authenticated recruiters.
DROP POLICY IF EXISTS "formulario_aitrainer_select_auth" ON public."formulario-aitrainer";
CREATE POLICY "formulario_aitrainer_select_auth"
  ON public."formulario-aitrainer"
  FOR SELECT TO authenticated
  USING (claimed_by IS NULL OR claimed_by = auth.uid());

DROP POLICY IF EXISTS "formulario_aitrainer_claim_auth" ON public."formulario-aitrainer";
CREATE POLICY "formulario_aitrainer_claim_auth"
  ON public."formulario-aitrainer"
  FOR UPDATE TO authenticated
  USING (claimed_by IS NULL)
  WITH CHECK (claimed_by = auth.uid());

-- 7. Privileges.
GRANT SELECT, INSERT, UPDATE ON public."formulario-aitrainer" TO authenticated;
GRANT SELECT, INSERT ON public."formulario-aitrainer" TO anon;
