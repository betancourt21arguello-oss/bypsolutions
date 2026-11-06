-- ============================================================================
-- Allow anonymous candidates to resolve a recruiter by alias (URL ?reclutador=)
-- WITHOUT exposing sensitive recruiter columns (payment_info, signature_url,
-- id_number, address, phone) to the public.
--
-- The apply form resolves the recruiter BEFORE the candidate logs in (anon),
-- but the recruiters table RLS only allowed authenticated users to read their
-- own row. This made the alias lookup silently return no rows.
--
-- We expose only the safe lookup fields via SECURITY DEFINER functions.
-- ============================================================================

-- 1. Resolve a single recruiter by alias / full_name / email
CREATE OR REPLACE FUNCTION public.get_recruiter_by_alias(p_alias text)
RETURNS TABLE (
  id        uuid,
  full_name text,
  email     text,
  alias     text,
  "Sup_URL" text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT r.id, r.full_name, r.email, r.alias, r."Sup_URL"
  FROM recruiters r
  WHERE r.alias = p_alias
     OR r.full_name = p_alias
     OR r.email = p_alias
  LIMIT 1;
END;
$$;

-- 2. List all recruiters (safe fields only) for the dropdown fallback
CREATE OR REPLACE FUNCTION public.list_recruiters()
RETURNS TABLE (
  id        uuid,
  full_name text,
  email     text,
  alias     text,
  "Sup_URL" text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT r.id, r.full_name, r.email, r.alias, r."Sup_URL"
  FROM recruiters r
  ORDER BY r.full_name;
END;
$$;

-- 3. Grant execution to anonymous and authenticated roles
GRANT EXECUTE ON FUNCTION public.get_recruiter_by_alias(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_recruiters() TO anon, authenticated;