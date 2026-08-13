-- Add admin role to recruiters table and replace RLS policies
-- Migration: 20240101000008_add_admin_role_to_recruiters.sql

ALTER TABLE recruiters ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'recruiter';
CREATE INDEX IF NOT EXISTS idx_recruiters_role ON recruiters(role);

-- recruiters RLS: admin sees/edits all, recruiter sees own profile
DROP POLICY IF EXISTS "recruiters_read_own" ON recruiters;
CREATE POLICY "recruiters_read_own_or_admin"
  ON recruiters FOR SELECT TO authenticated
  USING (id = auth.uid() OR role = 'admin');

DROP POLICY IF EXISTS "recruiters_write_own" ON recruiters;
CREATE POLICY "recruiters_write_admin"
  ON recruiters FOR ALL TO authenticated
  USING (id = auth.uid() OR role = 'admin')
  WITH CHECK (id = auth.uid() OR role = 'admin');

-- global_settings RLS: authenticated reads, admin writes
DROP POLICY IF EXISTS "authenticated_read_global_settings" ON global_settings;
CREATE POLICY "global_settings_read_authenticated"
  ON global_settings FOR SELECT TO authenticated USING (true);

CREATE POLICY "global_settings_write_admin"
  ON global_settings FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM recruiters WHERE id = auth.uid() AND role = 'admin'));

-- recruits RLS: admin sees all, recruiter sees own + pool
DROP POLICY IF EXISTS "recruits_read_own_or_pool" ON recruits;
CREATE POLICY "recruits_read_admin_or_own"
  ON recruits FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM recruiters WHERE id = auth.uid() AND role = 'admin')
    OR recruiter_id = auth.uid()
    OR recruiter_id IS NULL
  );

-- agents RLS: admin sees all, recruiter sees own
DROP POLICY IF EXISTS "agents_read_own" ON agents;
CREATE POLICY "agents_read_admin_or_own"
  ON agents FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM recruiters WHERE id = auth.uid() AND role = 'admin')
    OR recruiter_id = auth.uid()
  );

DROP POLICY IF EXISTS "agents_write_own" ON agents;
CREATE POLICY "agents_write_admin_or_own"
  ON agents FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM recruiters WHERE id = auth.uid() AND role = 'admin')
    OR recruiter_id = auth.uid()
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM recruiters WHERE id = auth.uid() AND role = 'admin')
    OR recruiter_id = auth.uid()
  );
