-- ============================================================================
-- Migration: add created_at to equipo_empowerlink + ranking_snapshots table
-- ============================================================================

-- 1. Add created_at to equipo_empowerlink (idempotent)
ALTER TABLE IF EXISTS public.equipo_empowerlink
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now();

-- Backfill existing NULLs: prefer updated_at, fallback to now()
UPDATE public.equipo_empowerlink
SET created_at = COALESCE(updated_at, now())
WHERE created_at IS NULL;

-- 2. Index on created_at for date-range filtering
CREATE INDEX IF NOT EXISTS idx_equipo_empowerlink_created_at
  ON public.equipo_empowerlink(created_at);

-- 3. ranking_snapshots table
CREATE TABLE IF NOT EXISTS public.ranking_snapshots (
  period        text      NOT NULL,
  recruiter_id  uuid      NOT NULL,
  position      integer   NOT NULL,
  score         bigint    NOT NULL,
  created_at    timestamptz DEFAULT now(),
  PRIMARY KEY (period, recruiter_id)
);

CREATE INDEX IF NOT EXISTS idx_ranking_snapshots_period
  ON public.ranking_snapshots(period);

-- 4. RLS + policies
ALTER TABLE IF EXISTS public.ranking_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_read_ranking_snapshots" ON public.ranking_snapshots;
CREATE POLICY "anon_read_ranking_snapshots"
  ON public.ranking_snapshots
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "service_insert_ranking_snapshots" ON public.ranking_snapshots;
CREATE POLICY "service_insert_ranking_snapshots"
  ON public.ranking_snapshots
  FOR INSERT TO service_role
  WITH CHECK (true);

DROP POLICY IF EXISTS "service_update_ranking_snapshots" ON public.ranking_snapshots;
CREATE POLICY "service_update_ranking_snapshots"
  ON public.ranking_snapshots
  FOR UPDATE TO service_role
  USING (true);
