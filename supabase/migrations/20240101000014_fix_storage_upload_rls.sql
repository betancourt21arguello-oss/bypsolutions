-- ============================================================================
-- Fix storage upload RLS for the apply form.
--
-- The apply form uploads the candidate's ID photo to the "applications" bucket
-- and (optionally) a signature to the "signatures" bucket. The previous policy
-- only allowed `authenticated` INSERT, but the candidate may still be `anon`
-- at upload time (or the policy was never applied), causing:
--   "new row violates row-level security policy" (400).
--
-- This migration:
--   1. Ensures the buckets exist (public read).
--   2. Recreates INSERT policies for BOTH anon and authenticated.
-- ============================================================================

-- 1. Ensure buckets exist (idempotent)
INSERT INTO storage.buckets (id, name, public)
VALUES ('applications', 'applications', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('signatures', 'signatures', true)
ON CONFLICT (id) DO NOTHING;

-- 2. Drop any conflicting INSERT policies to avoid duplicates
DROP POLICY IF EXISTS "Allow authenticated uploads to applications bucket" ON storage.objects;
DROP POLICY IF EXISTS "Allow anonymous uploads to applications bucket" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated uploads to signatures bucket" ON storage.objects;
DROP POLICY IF EXISTS "Allow anonymous uploads to signatures bucket" ON storage.objects;

-- 3. Allow uploads from both anon and authenticated roles
CREATE POLICY "Allow uploads to applications bucket"
  ON storage.objects FOR INSERT TO anon, authenticated
  WITH CHECK (bucket_id = 'applications');

CREATE POLICY "Allow uploads to signatures bucket"
  ON storage.objects FOR INSERT TO anon, authenticated
  WITH CHECK (bucket_id = 'signatures');

-- 4. Ensure public read access remains (idempotent)
DROP POLICY IF EXISTS "Allow public read from applications bucket" ON storage.objects;
DROP POLICY IF EXISTS "Allow public read from signatures bucket" ON storage.objects;

CREATE POLICY "Allow public read from applications bucket"
  ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id = 'applications');

CREATE POLICY "Allow public read from signatures bucket"
  ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id = 'signatures');