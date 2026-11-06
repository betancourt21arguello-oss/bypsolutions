-- ============================================================================
-- AI Leads table + cid bridge for recruit portal
-- ============================================================================

-- 1. Create aileads table
CREATE TABLE IF NOT EXISTS public.aileads (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  phone_number TEXT NOT NULL,
  email TEXT NOT NULL,
  device TEXT NOT NULL,
  cid TEXT UNIQUE,
  claimed_by UUID,
  claimed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- 2. Ensure recruits has a cid column for matching
ALTER TABLE public.recruits
  ADD COLUMN IF NOT EXISTS cid TEXT;

-- 3. Indexes
CREATE INDEX IF NOT EXISTS idx_aileads_cid ON public.aileads(cid);
CREATE INDEX IF NOT EXISTS idx_aileads_claimed_by ON public.aileads(claimed_by);
CREATE INDEX IF NOT EXISTS idx_recruits_cid ON public.recruits(cid);

-- 4. RLS
ALTER TABLE public.aileads ENABLE ROW LEVEL SECURITY;

-- Anon can read unclaimed leads
CREATE POLICY "anon_read_unclaimed_aileads"
  ON public.aileads FOR SELECT TO anon
  USING (claimed_by IS NULL AND cid IS NULL OR cid NOT IN (SELECT cid FROM public.recruits WHERE cid IS NOT NULL));

-- Authenticated recruiters can read all unclaimed + their own claimed
CREATE POLICY "auth_read_aileads"
  ON public.aileads FOR SELECT TO authenticated
  USING (claimed_by IS NULL OR claimed_by = auth.uid());

-- Authenticated can claim
CREATE POLICY "auth_claim_aileads"
  ON public.aileads FOR UPDATE TO authenticated
  USING (claimed_by IS NULL AND cid IS NULL OR cid NOT IN (SELECT cid FROM public.recruits WHERE cid IS NOT NULL))
  WITH CHECK (claimed_by = auth.uid());

-- Anon can insert (for public registration forms that create aileads)
CREATE POLICY "anon_insert_aileads"
  ON public.aileads FOR INSERT TO anon
  WITH CHECK (true);

-- 5. Helper function to get active lead count for a recruiter
CREATE OR REPLACE FUNCTION public.get_active_lead_count(p_recruiter_id UUID)
RETURNS INTEGER
LANGUAGE sql
STABLE
AS $$
  SELECT COUNT(*)
  FROM public.aileads
  WHERE claimed_by = p_recruiter_id
    AND (cid IS NULL OR cid NOT IN (SELECT cid FROM public.recruits WHERE cid IS NOT NULL));
$$;

GRANT EXECUTE ON FUNCTION public.get_active_lead_count(UUID) TO anon, authenticated;
