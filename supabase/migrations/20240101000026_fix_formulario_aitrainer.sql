-- ============================================================================
-- Fix formulario-aitrainer: ensure table exists remotely + anon INSERT policy
--
-- Root cause of the 404:
--   The original migration (20240101000025) was never applied to the remote
--   Supabase project, so the table "formulario-aitrainer" does not exist
--   remotely → PostgREST returns 404 on POST /rest/v1/formulario-aitrainer.
--   (equipo_empowerlink was likewise created manually in the dashboard,
--    confirming migrations aren't reliably pushed to this project.)
--
-- Root cause of the insert lock:
--   20240101000025 enabled RLS but created NO INSERT policy, so even if the
--   table existed, anonymous inserts would be denied. We add the same
--   anon-insert pattern used by the working "recruits_insert_anon" policy.
--
-- This migration is idempotent and safe to run repeatedly.
-- ============================================================================

-- 1. Ensure the table exists (works whether or not 0025 was applied).
CREATE TABLE IF NOT EXISTS public."formulario-aitrainer" (
  nombre               text,
  whatsapp             text,
  dispositivo          text,
  disponibilidad_100h  text,
  confirmo_venezuela   boolean,
  confirmo_fibra       boolean,
  confirmo_calidad     boolean,
  confirmo_sin_caras   boolean,
  confirmo_headmount   boolean,
  fit_score            integer,
  created_at           timestamptz default now()
);

-- 2. Ensure RLS is enabled.
ALTER TABLE IF EXISTS public."formulario-aitrainer" ENABLE ROW LEVEL SECURITY;

-- 3. Allow anonymous public submissions (same pattern as recruits_insert_anon).
DROP POLICY IF EXISTS "formulario_aitrainer_insert_anon"
  ON public."formulario-aitrainer";
CREATE POLICY "formulario_aitrainer_insert_anon"
  ON public."formulario-aitrainer"
  FOR INSERT TO anon, authenticated
  WITH CHECK (true);

-- 4. Re-assert the SQL-level privileges.
GRANT INSERT ON public."formulario-aitrainer" TO anon, authenticated;