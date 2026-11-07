-- ============================================================================
-- Add bridge-page fields to the recruits table for the new 5-step flow:
--   estado, municipio, parroquia, zoom_office
-- Idempotent: safe to re-run.
-- ============================================================================

ALTER TABLE recruits
  ADD COLUMN IF NOT EXISTS estado      TEXT,
  ADD COLUMN IF NOT EXISTS municipio   TEXT,
  ADD COLUMN IF NOT EXISTS parroquia   TEXT,
  ADD COLUMN IF NOT EXISTS zoom_office TEXT;

-- Optional: index for filtering recruits by state
CREATE INDEX IF NOT EXISTS idx_recruits_estado ON recruits(estado);