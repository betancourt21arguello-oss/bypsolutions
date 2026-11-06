-- ============================================================================
-- AITrainer Apply Form: profiles, recruits extensions, storage buckets RLS
-- Creates columns/tables only if missing. Safe to re-run.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. profiles (extends Supabase auth.users with onboarding data)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS profiles (
  id              UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email           TEXT NOT NULL,
  full_name       TEXT NOT NULL,
  device_type     TEXT,
  phone_model     TEXT,
  onboarding_step INT NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_profiles_email ON profiles(email);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "profiles_read_own"
  ON profiles FOR SELECT TO authenticated
  USING (id = auth.uid());

CREATE POLICY "profiles_insert_own"
  ON profiles FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid());

CREATE POLICY "profiles_update_own"
  ON profiles FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- ----------------------------------------------------------------------------
-- 2. recruits: add missing columns for the new 5-step application flow
-- ----------------------------------------------------------------------------
ALTER TABLE recruits ADD COLUMN IF NOT EXISTS id_number TEXT;
ALTER TABLE recruits ADD COLUMN IF NOT EXISTS whatsapp TEXT;
ALTER TABLE recruits ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE recruits ADD COLUMN IF NOT EXISTS address TEXT;
ALTER TABLE recruits ADD COLUMN IF NOT EXISTS address_components JSONB;
ALTER TABLE recruits ADD COLUMN IF NOT EXISTS lat NUMERIC(9,6);
ALTER TABLE recruits ADD COLUMN IF NOT EXISTS lng NUMERIC(9,6);
ALTER TABLE recruits ADD COLUMN IF NOT EXISTS environment_type TEXT DEFAULT 'domestic';
ALTER TABLE recruits ADD COLUMN IF NOT EXISTS business_name TEXT;
ALTER TABLE recruits ADD COLUMN IF NOT EXISTS referred_by TEXT;
ALTER TABLE recruits ADD COLUMN IF NOT EXISTS device_photo_url TEXT;
ALTER TABLE recruits ADD COLUMN IF NOT EXISTS signature_url TEXT;
ALTER TABLE recruits ADD COLUMN IF NOT EXISTS ip_address TEXT;
ALTER TABLE recruits ADD COLUMN IF NOT EXISTS user_agent TEXT;
ALTER TABLE recruits ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
ALTER TABLE recruits ADD COLUMN IF NOT EXISTS exif_verified BOOLEAN DEFAULT false;

-- ----------------------------------------------------------------------------
-- 3. Storage buckets RLS
-- Buckets themselves must be created in the Supabase Dashboard or via the
-- Management API. This migration only adds the SQL-level RLS policies.
-- ----------------------------------------------------------------------------

-- applications bucket (device photos)
CREATE POLICY "Allow authenticated uploads to applications bucket"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'applications');

CREATE POLICY "Allow public read from applications bucket"
  ON storage.objects FOR SELECT TO anon
  USING (bucket_id = 'applications');

-- signatures bucket (digital signatures)
CREATE POLICY "Allow authenticated uploads to signatures bucket"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'signatures');

CREATE POLICY "Allow public read from signatures bucket"
  ON storage.objects FOR SELECT TO anon
  USING (bucket_id = 'signatures');

-- ----------------------------------------------------------------------------
-- 4. Recruits RLS: allow anonymous candidates to submit applications
-- ----------------------------------------------------------------------------
CREATE POLICY "recruits_insert_anon"
  ON recruits FOR INSERT TO anon
  WITH CHECK (true);

-- ----------------------------------------------------------------------------
-- 5. Updated-at trigger for profiles (idempotent)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION update_profiles_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS profiles_updated_at ON profiles;
CREATE TRIGGER profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW
  EXECUTE FUNCTION update_profiles_updated_at();
