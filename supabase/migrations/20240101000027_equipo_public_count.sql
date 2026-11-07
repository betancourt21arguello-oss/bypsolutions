-- ============================================================================
-- Public, RLS-safe count of unique team members in equipo_empowerlink.
--
-- Root cause of the entrena-la-ia-hoy counter showing 0:
--   equipo_empowerlink has RLS ENABLED and its only SELECT policy
--   (supervisor_read_own_team) is TO authenticated. The public site queries
--   with the ANON key, so RLS filters out every row -> count 0, even though
--   the dashboard (authenticated owner) sees all rows.
--
-- Fix: a SECURITY DEFINER function that returns ONLY the aggregate count and is
-- executable by anon. The anon role reads the number, never the underlying
-- rows (names, hours, supervisor, flags). nombre is the PK, so DISTINCT = the
-- count of unique records.
-- EXCLUYE filas origen='apply' (candidatos con datos de pago).
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_equipo_count()
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COUNT(DISTINCT nombre)::int
  FROM public.equipo_empowerlink
  WHERE COALESCE(origen, 'equipo') <> 'apply';
$$;

GRANT EXECUTE ON FUNCTION public.get_equipo_count() TO anon, authenticated;
