-- ============================================================================
-- RPCs de lookup para "Referido Por": exposición mínima al rol anon
-- ----------------------------------------------------------------------------
--   * get_recruit_by_id(p_id uuid)  -> resuelve un recruit por su id (param ?referido=).
--   * search_recruits(p_query text) -> autocomplete por full_name (ILIKE, LIMIT 10).
-- Ambas son SECURITY DEFINER y solo devuelven (id, full_name) para no filtrar
-- datos sensibles del recruit al candidato anónimo.
--
-- Idempotente: CREATE OR REPLACE + GRANT.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_recruit_by_id(p_id uuid)
RETURNS TABLE (id uuid, full_name text)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT r.id, r.full_name
  FROM public.recruits r
  WHERE r.id = p_id
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_recruit_by_id(uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.search_recruits(p_query text)
RETURNS TABLE (id uuid, full_name text)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT r.id, r.full_name
  FROM public.recruits r
  WHERE r.full_name ILIKE '%' || COALESCE(p_query, '') || '%'
  LIMIT 10;
$$;

GRANT EXECUTE ON FUNCTION public.search_recruits(text) TO anon, authenticated;
