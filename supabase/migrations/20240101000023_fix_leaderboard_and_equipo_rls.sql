-- ============================================================================
-- Fix portal-app dashboard: leaderboard + equipo_empowerlink
--
-- Root cause:
--   - RLS on recruits/recruiters restricts reads to the authenticated user,
--     so useLeaderboard() was silently returning only the logged-in user.
--   - equipo_empowerlink was created manually in the Supabase dashboard and
--     either has no RLS policies or RLS is enabled with no policies.
--
-- Fix:
--   - SECURITY DEFINER get_leaderboard() bypasses RLS on recruits/recruiters.
--   - SECURITY DEFINER get_equipo(p_supervisor_id) bypasses RLS on
--     equipo_empowerlink.
--   - supervisor_read_own_team policy as a safety net on equipo_empowerlink.
-- ============================================================================

-- 1. Leaderboard RPC (returns all recruiters with their recruit counts)
CREATE OR REPLACE FUNCTION public.get_leaderboard()
RETURNS TABLE (
  recruiter_id   uuid,
  recruiter_name text,
  recruit_count  bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT
    r.id,
    r.full_name,
    COUNT(rec.id)::bigint
  FROM recruiters r
  LEFT JOIN recruits rec ON rec.recruiter_id = r.id
  GROUP BY r.id, r.full_name
  ORDER BY recruit_count DESC;
END;
$$;

-- 2. Equipo RPC (returns team rows for the given supervisor)
-- NOTE: parameter is TEXT because the client sends the auth user id as a string.
-- equipo_empowerlink has both "supervisor" (text) and "suppervisot_id" (uuid, kept
-- in sync from supervisor by trigger trg_sync_equipo_empowerlink_suppervisot_id).
-- We filter on "suppervisot_id" (the authoritative uuid column). Cast to text so
-- the comparison is type-safe regardless of column type.
-- Drop any prior version (e.g. with uuid param) so CREATE OR REPLACE can change the signature.
DROP FUNCTION IF EXISTS public.get_equipo(uuid);
CREATE OR REPLACE FUNCTION public.get_equipo(p_supervisor_id text)
RETURNS TABLE (
  nombre          text,
  horas_aprobadas text,
  no_aprobadas    text,
  supervisor      text,
  flag            text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT e.nombre, e.horas_aprobadas, e.no_aprobadas, e.supervisor::text, e.flag
  FROM equipo_empowerlink e
  WHERE e.suppervisot_id::text = p_supervisor_id
    AND COALESCE(e.origen, 'equipo') <> 'apply';
END;
$$;

-- 3. Safety-net RLS policy on equipo_empowerlink (in case RLS is enabled)
ALTER TABLE IF EXISTS public.equipo_empowerlink ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "supervisor_read_own_team" ON public.equipo_empowerlink;
CREATE POLICY "supervisor_read_own_team"
  ON public.equipo_empowerlink
  FOR SELECT TO authenticated
  USING (suppervisot_id::text = auth.uid()::text);

-- 4. Grant execution
GRANT EXECUTE ON FUNCTION public.get_leaderboard() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_equipo(text) TO anon, authenticated;
