-- BYP -> Field Motion onboarding bridge. This stores only the minimum identity
-- and invitation state; Field Motion remains responsible for account creation,
-- email verification and the required release/consent steps.
CREATE TABLE IF NOT EXISTS public.onboarding_fieldmotion (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id text NOT NULL UNIQUE,
  email text NOT NULL,
  nombre text NOT NULL,
  estado text NOT NULL DEFAULT 'pendiente',
  invite_url text,
  invitation_id text,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT onboarding_fieldmotion_estado_check
    CHECK (estado IN ('creando_invitacion','invitado','en_roster','fallido'))
);
CREATE UNIQUE INDEX IF NOT EXISTS onboarding_fieldmotion_email_unique
  ON public.onboarding_fieldmotion (lower(btrim(email)));
CREATE INDEX IF NOT EXISTS onboarding_fieldmotion_estado_idx
  ON public.onboarding_fieldmotion (estado, updated_at DESC);
ALTER TABLE public.onboarding_fieldmotion ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.onboarding_fieldmotion FROM anon, authenticated, PUBLIC;
GRANT SELECT, INSERT, UPDATE ON public.onboarding_fieldmotion TO service_role;
COMMENT ON TABLE public.onboarding_fieldmotion IS
  'Minimal BYP-to-Field Motion invite ledger. Public clients must use the Edge Functions; never expose invite links through direct table access.';

-- Do not expose personal data or invite URLs through PostgREST/RLS.
REVOKE ALL ON TABLE public.onboarding_fieldmotion FROM anon, authenticated;

-- Store only salted hashes of IP addresses for a modest public-endpoint throttle.
CREATE TABLE IF NOT EXISTS public.fieldmotion_onboarding_rate_limits (
  ip_hash text NOT NULL,
  window_started_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 1,
  PRIMARY KEY (ip_hash, window_started_at)
);
ALTER TABLE public.fieldmotion_onboarding_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.fieldmotion_onboarding_rate_limits FROM anon, authenticated, PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.fieldmotion_onboarding_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.fieldmotion_onboarding_rate_limit(p_ip_hash text, p_window_seconds integer DEFAULT 900, p_max_attempts integer DEFAULT 8)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_start timestamptz; v_count integer;
BEGIN
  IF p_ip_hash IS NULL OR length(p_ip_hash) < 32 OR p_window_seconds < 1 OR p_max_attempts < 1 THEN RETURN false; END IF;
  v_start := to_timestamp(floor(extract(epoch FROM now()) / p_window_seconds) * p_window_seconds);
  INSERT INTO public.fieldmotion_onboarding_rate_limits(ip_hash, window_started_at, attempts)
  VALUES (p_ip_hash, v_start, 1)
  ON CONFLICT (ip_hash, window_started_at) DO UPDATE
    SET attempts = public.fieldmotion_onboarding_rate_limits.attempts + 1
  RETURNING attempts INTO v_count;
  DELETE FROM public.fieldmotion_onboarding_rate_limits WHERE window_started_at < now() - interval '1 day';
  RETURN v_count <= p_max_attempts;
END; $$;
REVOKE ALL ON FUNCTION public.fieldmotion_onboarding_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fieldmotion_onboarding_rate_limit(text, integer, integer) TO service_role;
