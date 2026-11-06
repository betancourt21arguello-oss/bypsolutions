-- ============================================================================
-- minute_account_found: detección pasiva de correos con actividad en Minute
--
-- El quiz y el apply necesitan saber si el correo del candidato ya grabó en
-- Minute. No hay admin de Minute y no se usa emulador: se consulta lo que ya
-- tenemos en Supabase (`minute_scrapper`, `minute_qa_sessions`,
-- `minute_qa_videos`, `minute_qa_accounts`).
--
-- El RPC es SECURITY DEFINER porque esas tablas tienen RLS solo para
-- service_role. Devuelve únicamente un booleano + fuente, nunca credenciales ni
-- métricas personales.
-- ============================================================================

-- 1) Columnas en el lead y en el recluta ------------------------------------
ALTER TABLE public."formulario-aitrainer"
  ADD COLUMN IF NOT EXISTS minute_account_found boolean,
  ADD COLUMN IF NOT EXISTS minute_account_source text,
  ADD COLUMN IF NOT EXISTS minute_checked_at timestamptz;

ALTER TABLE public.recruits
  ADD COLUMN IF NOT EXISTS minute_account_found boolean,
  ADD COLUMN IF NOT EXISTS minute_account_source text,
  ADD COLUMN IF NOT EXISTS minute_checked_at timestamptz;

ALTER TABLE public.recruits_sinaprobar
  ADD COLUMN IF NOT EXISTS minute_account_found boolean,
  ADD COLUMN IF NOT EXISTS minute_account_source text,
  ADD COLUMN IF NOT EXISTS minute_checked_at timestamptz;

COMMENT ON COLUMN public."formulario-aitrainer".minute_account_found IS
  'true si el correo ya tiene cuenta o grabaciones en Minute (detección pasiva).';
COMMENT ON COLUMN public.recruits.minute_account_found IS
  'true si el correo ya tiene cuenta o grabaciones en Minute (detección pasiva).';

-- 2) Caché / auditoría de consultas -----------------------------------------
CREATE TABLE IF NOT EXISTS public.minute_email_checks (
  email      text PRIMARY KEY,
  found      boolean NOT NULL DEFAULT false,
  source     text NOT NULL DEFAULT 'none',
  details    jsonb,
  checked_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.minute_email_checks ENABLE ROW LEVEL SECURITY;
-- Sin policies: solo el RPC SECURITY DEFINER y service_role.

-- 3) RPC de detección --------------------------------------------------------
CREATE OR REPLACE FUNCTION public.check_minute_email(
  p_email      text,
  p_recruit_id uuid DEFAULT NULL
)
RETURNS TABLE (
  found      boolean,
  source     text,
  checked_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_email   text := lower(btrim(coalesce(p_email, '')));
  v_found   boolean := false;
  v_sources text[] := ARRAY[]::text[];
  v_details jsonb := '{}'::jsonb;
  v_now     timestamptz := now();
  v_count   integer;
BEGIN
  -- Las tablas minute_* no tienen policies para anon/authenticated. El owner
  -- de la función las lee sin RLS; este set_config es el mismo patrón que usa
  -- submit_application para no depender del rol del caller.
  PERFORM set_config('row_security', 'off', true);

  IF v_email = '' THEN
    RETURN QUERY SELECT false, 'unknown'::text, v_now;
    RETURN;
  END IF;

  IF to_regclass('public.minute_scrapper') IS NOT NULL THEN
    SELECT count(*) INTO v_count
      FROM public.minute_scrapper
     WHERE lower(btrim(user_email)) = v_email;
    IF v_count > 0 THEN
      v_found := true;
      v_sources := array_append(v_sources, 'scrapper');
      v_details := v_details || jsonb_build_object('scrapper', v_count);
    END IF;
  END IF;

  IF to_regclass('public.minute_qa_sessions') IS NOT NULL THEN
    SELECT count(*) INTO v_count
      FROM public.minute_qa_sessions
     WHERE lower(btrim(user_email)) = v_email;
    IF v_count > 0 THEN
      v_found := true;
      v_sources := array_append(v_sources, 'sessions');
      v_details := v_details || jsonb_build_object('sessions', v_count);
    END IF;
  END IF;

  IF to_regclass('public.minute_qa_videos') IS NOT NULL THEN
    SELECT count(*) INTO v_count
      FROM public.minute_qa_videos
     WHERE lower(btrim(user_email)) = v_email;
    IF v_count > 0 THEN
      v_found := true;
      v_sources := array_append(v_sources, 'videos');
      v_details := v_details || jsonb_build_object('videos', v_count);
    END IF;
  END IF;

  IF to_regclass('public.minute_qa_accounts') IS NOT NULL THEN
    SELECT count(*) INTO v_count
      FROM public.minute_qa_accounts
     WHERE lower(btrim(email)) = v_email;
    IF v_count > 0 THEN
      v_found := true;
      v_sources := array_append(v_sources, 'accounts');
      v_details := v_details || jsonb_build_object('accounts', v_count);
    END IF;
  END IF;

  -- Persistir el resultado en las filas que ya existan con ese correo.
  UPDATE public."formulario-aitrainer"
     SET minute_account_found  = v_found,
         minute_account_source = coalesce(nullif(array_to_string(v_sources, ','), ''), 'none'),
         minute_checked_at     = v_now
   WHERE lower(btrim(email)) = v_email;

  UPDATE public.recruits
     SET minute_account_found  = v_found,
         minute_account_source = coalesce(nullif(array_to_string(v_sources, ','), ''), 'none'),
         minute_checked_at     = v_now
   WHERE lower(btrim(email)) = v_email;

  UPDATE public.recruits_sinaprobar
     SET minute_account_found  = v_found,
         minute_account_source = coalesce(nullif(array_to_string(v_sources, ','), ''), 'none'),
         minute_checked_at     = v_now
   WHERE lower(btrim(email)) = v_email;

  -- El apply llama con el id recién creado para no depender del correo.
  IF p_recruit_id IS NOT NULL THEN
    UPDATE public.recruits
       SET minute_account_found  = v_found,
           minute_account_source = coalesce(nullif(array_to_string(v_sources, ','), ''), 'none'),
           minute_checked_at     = v_now
     WHERE id = p_recruit_id;

    UPDATE public.recruits_sinaprobar
       SET minute_account_found  = v_found,
           minute_account_source = coalesce(nullif(array_to_string(v_sources, ','), ''), 'none'),
           minute_checked_at     = v_now
     WHERE id = p_recruit_id;
  END IF;

  INSERT INTO public.minute_email_checks (email, found, source, details, checked_at)
  VALUES (
    v_email,
    v_found,
    coalesce(nullif(array_to_string(v_sources, ','), ''), 'none'),
    v_details,
    v_now
  )
  ON CONFLICT (email) DO UPDATE
    SET found      = EXCLUDED.found,
        source     = EXCLUDED.source,
        details    = EXCLUDED.details,
        checked_at = EXCLUDED.checked_at;

  RETURN QUERY
    SELECT v_found,
           coalesce(nullif(array_to_string(v_sources, ','), ''), 'none')::text,
           v_now;
END;
$fn$;

REVOKE ALL ON FUNCTION public.check_minute_email(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_minute_email(text, uuid) TO anon, authenticated;

-- 4) Índices de apoyo --------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_formulario_aitrainer_email_lower
  ON public."formulario-aitrainer" (lower(email));

CREATE INDEX IF NOT EXISTS idx_recruits_email_lower
  ON public.recruits (lower(email));

CREATE INDEX IF NOT EXISTS idx_recruits_sinaprobar_email_lower
  ON public.recruits_sinaprobar (lower(email));
