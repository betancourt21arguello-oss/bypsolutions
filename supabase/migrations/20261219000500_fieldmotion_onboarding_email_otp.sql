-- One-time email proof before revealing Field Motion invite URLs or status.
CREATE TABLE IF NOT EXISTS public.fieldmotion_onboarding_email_codes (
  email text PRIMARY KEY,
  nombre text NOT NULL,
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  send_window_started_at timestamptz NOT NULL DEFAULT now(),
  send_attempts integer NOT NULL DEFAULT 1 CHECK (send_attempts >= 1),
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.fieldmotion_onboarding_email_codes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.fieldmotion_onboarding_email_codes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.fieldmotion_onboarding_email_codes TO service_role;

CREATE OR REPLACE FUNCTION public.fieldmotion_onboarding_issue_email_code(
  p_email text,
  p_nombre text,
  p_code_hash text
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_issued boolean := false;
BEGIN
  IF p_email IS NULL OR p_nombre IS NULL OR p_code_hash IS NULL
     OR length(p_code_hash) <> 64 THEN
    RAISE EXCEPTION 'Invalid verification challenge';
  END IF;
  DELETE FROM public.fieldmotion_onboarding_email_codes WHERE expires_at < now() - interval '1 day';
  INSERT INTO public.fieldmotion_onboarding_email_codes(email, nombre, code_hash, expires_at, attempts, send_window_started_at, send_attempts, consumed_at, created_at)
  VALUES (lower(btrim(p_email)), p_nombre, p_code_hash, now() + interval '10 minutes', 0, now(), 1, NULL, now())
  ON CONFLICT (email) DO UPDATE SET
    nombre = EXCLUDED.nombre,
    code_hash = EXCLUDED.code_hash,
    expires_at = EXCLUDED.expires_at,
    attempts = 0,
    send_window_started_at = CASE WHEN public.fieldmotion_onboarding_email_codes.send_window_started_at < now() - interval '15 minutes' THEN now() ELSE public.fieldmotion_onboarding_email_codes.send_window_started_at END,
    send_attempts = CASE WHEN public.fieldmotion_onboarding_email_codes.send_window_started_at < now() - interval '15 minutes' THEN 1 ELSE public.fieldmotion_onboarding_email_codes.send_attempts + 1 END,
    consumed_at = NULL,
    created_at = now()
  WHERE public.fieldmotion_onboarding_email_codes.send_window_started_at < now() - interval '15 minutes'
     OR public.fieldmotion_onboarding_email_codes.send_attempts < 5
  RETURNING true INTO v_issued;
  RETURN COALESCE(v_issued, false);
END;
$$;
REVOKE ALL ON FUNCTION public.fieldmotion_onboarding_issue_email_code(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fieldmotion_onboarding_issue_email_code(text, text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.fieldmotion_onboarding_consume_email_code(
  p_email text,
  p_nombre text,
  p_code_hash text
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_rows integer := 0;
BEGIN
  UPDATE public.fieldmotion_onboarding_email_codes
     SET consumed_at = now()
   WHERE email = lower(btrim(p_email))
     AND nombre = p_nombre
     AND code_hash = p_code_hash
     AND consumed_at IS NULL
     AND expires_at > now()
     AND attempts < 5;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows > 0 THEN RETURN true; END IF;

  UPDATE public.fieldmotion_onboarding_email_codes
     SET attempts = attempts + 1
   WHERE email = lower(btrim(p_email))
     AND consumed_at IS NULL
     AND expires_at > now()
     AND attempts < 5;
  RETURN false;
END;
$$;
REVOKE ALL ON FUNCTION public.fieldmotion_onboarding_consume_email_code(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fieldmotion_onboarding_consume_email_code(text, text, text) TO service_role;
