-- ============================================================================
-- Migration: cleanup_completed_referrals RPC
--
-- Root cause:
--   portal-app calls supabase.rpc('cleanup_completed_referrals') on every
--   referral dashboard load (App.tsx:2274), but the function did not exist
--   in any migration. It silently failed inside a try/catch.
--
-- Behavior:
--   For each recruit with a non-null refer_id, check if there is a matching
--   row in equipo_empowerlink (by lowercased, trimmed full_name) whose
--   horas_aprobadas parses to >= 100. If so, mark the recruit as completed.
--
-- Returns:
--   Number of rows updated.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.cleanup_completed_referrals()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  UPDATE recruits r
  SET status = 'completed'
  WHERE r.refer_id IS NOT NULL
    AND r.status != 'completed'
    AND EXISTS (
      SELECT 1
      FROM public.equipo_empowerlink e
      WHERE trim(lower(e.nombre)) = trim(lower(r.full_name))
        AND e.horas_aprobadas ~ '^[0-9]+(\.[0-9]+)?$'
        AND e.horas_aprobadas::numeric >= 100
        AND COALESCE(e.origen, 'equipo') <> 'apply'
    );

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.cleanup_completed_referrals() TO anon, authenticated;
