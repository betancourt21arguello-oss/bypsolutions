-- Ensure an admin recruiter profile exists so the Recruitment Admin app
-- can resolve role = 'admin' via RLS.
-- Fixes 406 Not Acceptable on GET /rest/v1/recruiters?select=role...
-- Root cause: recruiters.id has FK -> auth.users.id, so a recruiters row
-- can only exist once a matching auth user exists.
-- This migration promotes an existing auth user (by email) to admin,
-- then upserts the recruiters profile row. Idempotent / safe to re-run.
--
-- Set ADMIN_EMAIL to the email of the account you sign in with as admin.
DO $$
DECLARE
  v_admin_email text := 'admin@test.com';
  v_admin_id uuid;
BEGIN
  SELECT id INTO v_admin_id FROM auth.users WHERE email = v_admin_email LIMIT 1;

  IF v_admin_id IS NULL THEN
    RAISE NOTICE 'No auth user with email % exists yet. Create the account first (sign up / invite), then re-run this migration.', v_admin_email;
    RETURN;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM recruiters WHERE id = v_admin_id) THEN
    INSERT INTO recruiters (id, full_name, email, team_capacity, role)
    VALUES (v_admin_id, 'Admin', v_admin_email, 0, 'admin');
  ELSE
    UPDATE recruiters SET role = 'admin' WHERE id = v_admin_id;
  END IF;
END $$;
