-- ============================================================================
-- Definitive fix: 403 Forbidden on INSERT into "recruits"
-- ----------------------------------------------------------------------------
-- Root cause
--   The apply form POSTs to /rest/v1/recruits and to /rest/v1/profiles.
--   Those tables were created via raw SQL migrations, which in Supabase do
--   NOT automatically grant table-level privileges to the "anon" and
--   "authenticated" roles (only tables created via the Dashboard get the
--   automatic GRANTs). PostgREST connects using the JWT role ("anon" or
--   "authenticated"); if that role has no INSERT/UPDATE privilege on the
--   table it returns HTTP 403, and the RLS policies are never evaluated.
--
--   The RLS policies already allow the inserts:
--     * recruits_insert_authenticated  (INSERT to authenticated, WITH CHECK true)
--     * recruits_insert_anon          (INSERT to anon, WITH CHECK true)
--     * profiles_insert_own           (INSERT to authenticated, id = auth.uid())
--   So the missing piece is purely the table-level GRANT.
-- ============================================================================

-- grants for the public schema role
GRANT usage ON SCHEMA public TO anon, authenticated;

-- recruits: candidates must be able to insert their application
GRANT SELECT, INSERT, UPDATE ON TABLE recruits TO anon, authenticated;

-- profiles: the form upserts the applicant profile during onboarding
GRANT SELECT, INSERT, UPDATE ON TABLE profiles TO anon, authenticated;

-- recruiters & agents & global_settings: keep accessible for reads the app relies on
GRANT SELECT ON TABLE recruiters TO anon, authenticated;
GRANT SELECT ON TABLE agents TO anon, authenticated;
GRANT SELECT ON TABLE global_settings TO anon, authenticated;