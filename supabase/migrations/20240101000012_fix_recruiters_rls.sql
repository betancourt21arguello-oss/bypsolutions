-- Fix RLS policies for recruiters table
-- Drop existing/conflicting policies and create explicit ones for each operation

DROP POLICY IF EXISTS "recruiter_own_profile" ON recruiters;
DROP POLICY IF EXISTS "recruiters_public_insert" ON recruiters;
DROP POLICY IF EXISTS "recruiters_read_own_or_admin" ON recruiters;
DROP POLICY IF EXISTS "recruiters_write_admin" ON recruiters;
DROP POLICY IF EXISTS "recruiters_select_own" ON recruiters;
DROP POLICY IF EXISTS "recruiters_insert_own" ON recruiters;
DROP POLICY IF EXISTS "recruiters_update_own" ON recruiters;
DROP POLICY IF EXISTS "recruiters_delete_own" ON recruiters;

-- SELECT: users can read their own profile
CREATE POLICY "recruiters_select_own"
  ON recruiters FOR SELECT TO authenticated
  USING (id = auth.uid());

-- INSERT: users can create their own profile (id must match auth.uid())
CREATE POLICY "recruiters_insert_own"
  ON recruiters FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid());

-- UPDATE: users can update their own profile
CREATE POLICY "recruiters_update_own"
  ON recruiters FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- DELETE: users can delete their own profile
CREATE POLICY "recruiters_delete_own"
  ON recruiters FOR DELETE TO authenticated
  USING (id = auth.uid());