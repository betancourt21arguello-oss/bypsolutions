-- ============================================================================
-- Migration: add alias and Sup_URL to recruiters
--
-- Root cause:
--   These columns are used by get_recruiter_by_alias() and list_recruiters()
--   (migration 00013) and by portal-app runtime, but they were never added
--   via a versioned migration. They existed only because they were created
--   manually in the Supabase Dashboard.
-- ============================================================================

ALTER TABLE recruiters
  ADD COLUMN IF NOT EXISTS alias text UNIQUE;

ALTER TABLE recruiters
  ADD COLUMN IF NOT EXISTS "Sup_URL" text;
