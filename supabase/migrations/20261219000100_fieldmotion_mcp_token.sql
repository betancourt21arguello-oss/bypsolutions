-- Persists the Field Motion MCP refresh token in Supabase Vault so token
-- rotations survive across Edge Function invocations.
CREATE OR REPLACE FUNCTION public.fieldmotion_mcp_get_secret()
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'fieldmotion_mcp_refresh_token';
$$;

CREATE OR REPLACE FUNCTION public.fieldmotion_mcp_set_secret(p_secret text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE vault.secrets
     SET secret = p_secret, updated_at = now()
   WHERE name = 'fieldmotion_mcp_refresh_token';
  IF NOT FOUND THEN
    INSERT INTO vault.secrets (name, secret) VALUES ('fieldmotion_mcp_refresh_token', p_secret);
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.fieldmotion_mcp_get_secret() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fieldmotion_mcp_get_secret() TO service_role;
REVOKE ALL ON FUNCTION public.fieldmotion_mcp_set_secret(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fieldmotion_mcp_set_secret(text) TO service_role;