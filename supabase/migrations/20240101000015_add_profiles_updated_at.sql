-- ============================================================================
-- Fix "record new has no field updated_at" error on profiles.
--
-- The profiles table (created in migration 00006) has a BEFORE UPDATE trigger
-- "profiles_updated_at" that sets NEW.updated_at, but the table itself does not
-- have an updated_at column. When the apply form upserts a profile (INSERT ...
-- ON CONFLICT (id) DO UPDATE), the UPDATE path fires the trigger and Postgres
-- raises:  record "new" has no field "updated_at"
--
-- Fix: add the missing updated_at column (idempotent).
-- ============================================================================

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now() NOT NULL;