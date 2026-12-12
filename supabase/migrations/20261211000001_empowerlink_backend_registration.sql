-- ============================================================================
-- Migration: registro de EmpowerLink 100% en backend + correcciones de seguridad
-- ----------------------------------------------------------------------------
-- Contexto
--   La cuenta de EmpowerLink se creaba en el navegador del candidato dentro de
--   un iframe del portal (puente postMessage). A partir de este cambio el
--   frontend llama a la Edge Function `empowerlink-register`, que:
--     1. valida la postulacion (existe y aun no tiene cuenta creada),
--     2. llama POST /auth/v1/signUp al proyecto Supabase de EmpowerLink,
--     3. guarda la contrasena CIFRADA (AES-256-GCM) en public.recruit_credentials,
--     4. marca empowerlink_account_created_at (en recruits o recruits_sinaprobar).
--
-- Contenido:
--   1. Tabla public.recruit_credentials (solo service_role).
--   2. B1: borra la politica rota recruits_update_empowerlink_tracking_anon.
--   3. S1: revoca SELECT/UPDATE/etc. de anon sobre recruits y recruits_sinaprobar.
--   4. B3/S2: get_recruit_by_cedula con columnas limitadas y ambas tablas.
--   5. check_email_cedula_binding: busca en ambas tablas.
--   6. mark_empowerlink_account_created: funciona sobre ambas tablas.
-- ============================================================================

-- 1. Credenciales de EmpowerLink, cifradas, fuera del alcance de anon. -------
CREATE TABLE IF NOT EXISTS public.recruit_credentials (
  recruit_id             uuid PRIMARY KEY,
  credentials_ciphertext text NOT NULL,
  credentials_iv         text NOT NULL,
  org_code               text,
  created_at             timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.recruit_credentials ENABLE ROW LEVEL SECURITY;
-- Sin politicas: nadie (ni anon ni authenticated) puede leer ni escribir.
-- Solo el service role (la Edge Function) accede; service_role salta RLS.
REVOKE ALL ON public.recruit_credentials FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.recruit_credentials TO service_role;

COMMENT ON TABLE public.recruit_credentials IS
  'Contrasenas de EmpowerLink cifradas con AES-256-GCM (clave CREDENTIALS_ENC_KEY en la Edge Function). Solo service_role. Nunca exponer al frontend.';

-- 2. B1: la politica rota (WITH CHECK referenciaba OLD, que no existe alli). --
DROP POLICY IF EXISTS "recruits_update_empowerlink_tracking_anon" ON public.recruits;

-- 3. S1: anon ya no lee ni reescribe recruits directamente. -------------------
REVOKE SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.recruits FROM anon;
REVOKE SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.recruits_sinaprobar FROM anon;

-- 4. B3/S2: get_recruit_by_cedula con columnas limitadas, ambas tablas. ------
DROP FUNCTION IF EXISTS public.get_recruit_by_cedula(text);

CREATE FUNCTION public.get_recruit_by_cedula(p_id_number text)
RETURNS TABLE (
  id uuid,
  id_number text,
  full_name text,
  email text,
  whatsapp text,
  birth_date date,
  address text,
  estado text,
  municipio text,
  parroquia text,
  zoom_office text,
  environment_type text,
  business_name text,
  referred_by text,
  refer_id text,
  recruiter_id uuid,
  device_brand text,
  detected_device_model text,
  device_platform text,
  device_detection_source text,
  device_verification text,
  phone_model text,
  ip_address text,
  user_agent text,
  empowerlink_consent_accepted boolean,
  empowerlink_commitment_accepted boolean,
  empowerlink_consent_version text,
  empowerlink_registration_status text,
  empowerlink_account_created_at timestamptz,
  empowerlink_email_sent_at timestamptz,
  empowerlink_registration_started_at timestamptz,
  empowerlink_registration_attempts integer,
  empowerlink_registration_error text,
  empowerlink_registration_org text,
  created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH candidatos AS (
    SELECT
      r.id, r.id_number, r.full_name, r.email, r.whatsapp, r.birth_date,
      r.address, r.estado, r.municipio, r.parroquia, r.zoom_office,
      r.environment_type, r.business_name, r.referred_by, r.refer_id::text AS refer_id,
      r.recruiter_id,
      r.device_brand, r.detected_device_model, r.device_platform,
      r.device_detection_source, r.device_verification, r.phone_model,
      r.ip_address, r.user_agent,
      r.empowerlink_consent_accepted, r.empowerlink_commitment_accepted,
      r.empowerlink_consent_version, r.empowerlink_registration_status,
      r.empowerlink_account_created_at, r.empowerlink_email_sent_at,
      r.empowerlink_registration_started_at, r.empowerlink_registration_attempts,
      r.empowerlink_registration_error, r.empowerlink_registration_org,
      r.created_at
    FROM public.recruits r
    WHERE public._crm_cedula_digits(r.id_number) = public._crm_cedula_digits(p_id_number)
    UNION ALL
    SELECT
      s.id, s.id_number, s.full_name, s.email, s.whatsapp, s.birth_date,
      s.address, s.estado, s.municipio, s.parroquia, s.zoom_office,
      s.environment_type, s.business_name, s.referred_by, s.refer_id::text AS refer_id,
      NULL::uuid AS recruiter_id,
      s.device_brand, s.detected_device_model, s.device_platform,
      s.device_detection_source, s.device_verification, s.phone_model,
      s.ip_address, s.user_agent,
      s.empowerlink_consent_accepted, s.empowerlink_commitment_accepted,
      s.empowerlink_consent_version, s.empowerlink_registration_status,
      s.empowerlink_account_created_at, s.empowerlink_email_sent_at,
      s.empowerlink_registration_started_at, s.empowerlink_registration_attempts,
      s.empowerlink_registration_error, s.empowerlink_registration_org,
      s.created_at
    FROM public.recruits_sinaprobar s
    WHERE public._crm_cedula_digits(s.id_number) = public._crm_cedula_digits(p_id_number)
  )
  SELECT *
  FROM candidatos
  ORDER BY
    (empowerlink_account_created_at IS NOT NULL) DESC,
    (address IS NOT NULL AND btrim(address) <> '') DESC,
    (municipio IS NOT NULL AND btrim(municipio) <> '') DESC,
    created_at DESC NULLS LAST
  LIMIT 1;
$$;

COMMENT ON FUNCTION public.get_recruit_by_cedula(text) IS
  'Busca un postulante por cedula (solo digitos) en recruits y recruits_sinaprobar. Devuelve solo las columnas que el formulario necesita (sin minute_* ni columnas fuera del flujo de apply).';

GRANT EXECUTE ON FUNCTION public.get_recruit_by_cedula(text) TO anon, authenticated;

-- 5. check_email_cedula_binding: igual que 00062, buscando en ambas tablas. ----
DROP FUNCTION IF EXISTS public.check_email_cedula_binding(text, text);

CREATE FUNCTION public.check_email_cedula_binding(
  p_email text,
  p_cedula_digits text
)
RETURNS TABLE (
  email_taken boolean,
  cedula_matches boolean,
  stored_id_number text,
  recruit_id uuid,
  full_name text,
  recruit_email text,
  whatsapp text,
  birth_date date,
  address text,
  estado text,
  municipio text,
  parroquia text,
  zoom_office text,
  business_name text,
  referred_by text,
  refer_id text,
  recruiter_id uuid,
  empowerlink_registration_status text,
  empowerlink_registration_started_at timestamptz,
  empowerlink_registration_attempts integer,
  empowerlink_registration_error text,
  empowerlink_registration_org text,
  empowerlink_account_created_at timestamptz,
  empowerlink_email_sent_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH binding AS (
    SELECT
      r.id, r.id_number, r.full_name, r.email, r.whatsapp, r.birth_date,
      r.address, r.estado, r.municipio, r.parroquia, r.zoom_office,
      r.business_name, r.referred_by, r.refer_id::text AS refer_id, r.recruiter_id,
      r.empowerlink_registration_status, r.empowerlink_registration_started_at,
      r.empowerlink_registration_attempts, r.empowerlink_registration_error,
      r.empowerlink_registration_org, r.empowerlink_account_created_at,
      r.empowerlink_email_sent_at, r.created_at,
      public._crm_cedula_digits(r.id_number) = public._crm_cedula_digits(p_cedula_digits) AS matches
    FROM public.recruits r
    WHERE lower(btrim(coalesce(r.email, ''))) = lower(btrim(coalesce(p_email, '')))
      AND btrim(coalesce(r.email, '')) <> ''
    UNION ALL
    SELECT
      s.id, s.id_number, s.full_name, s.email, s.whatsapp, s.birth_date,
      s.address, s.estado, s.municipio, s.parroquia, s.zoom_office,
      s.business_name, s.referred_by, s.refer_id::text AS refer_id,
      NULL::uuid AS recruiter_id,
      s.empowerlink_registration_status, s.empowerlink_registration_started_at,
      s.empowerlink_registration_attempts, s.empowerlink_registration_error,
      s.empowerlink_registration_org, s.empowerlink_account_created_at,
      s.empowerlink_email_sent_at, s.created_at,
      public._crm_cedula_digits(s.id_number) = public._crm_cedula_digits(p_cedula_digits) AS matches
    FROM public.recruits_sinaprobar s
    WHERE lower(btrim(coalesce(s.email, ''))) = lower(btrim(coalesce(p_email, '')))
      AND btrim(coalesce(s.email, '')) <> ''
  ),
  best AS (
    SELECT *
    FROM binding
    ORDER BY (empowerlink_account_created_at IS NOT NULL) DESC, created_at DESC NULLS LAST
    LIMIT 1
  )
  SELECT
    EXISTS (SELECT 1 FROM binding)                    AS email_taken,
    coalesce((SELECT matches FROM best), false)       AS cedula_matches,
    (SELECT id_number FROM best)                      AS stored_id_number,
    -- La fila completa (PII) solo se revela cuando la cedula coincide.
    CASE WHEN (SELECT matches FROM best) THEN (SELECT id FROM best) END                  AS recruit_id,
    CASE WHEN (SELECT matches FROM best) THEN (SELECT full_name FROM best) END           AS full_name,
    CASE WHEN (SELECT matches FROM best) THEN (SELECT email FROM best) END               AS recruit_email,
    CASE WHEN (SELECT matches FROM best) THEN (SELECT whatsapp FROM best) END            AS whatsapp,
    CASE WHEN (SELECT matches FROM best) THEN (SELECT birth_date FROM best) END          AS birth_date,
    CASE WHEN (SELECT matches FROM best) THEN (SELECT address FROM best) END             AS address,
    CASE WHEN (SELECT matches FROM best) THEN (SELECT estado FROM best) END              AS estado,
    CASE WHEN (SELECT matches FROM best) THEN (SELECT municipio FROM best) END           AS municipio,
    CASE WHEN (SELECT matches FROM best) THEN (SELECT parroquia FROM best) END           AS parroquia,
    CASE WHEN (SELECT matches FROM best) THEN (SELECT zoom_office FROM best) END         AS zoom_office,
    CASE WHEN (SELECT matches FROM best) THEN (SELECT business_name FROM best) END       AS business_name,
    CASE WHEN (SELECT matches FROM best) THEN (SELECT referred_by FROM best) END         AS referred_by,
    CASE WHEN (SELECT matches FROM best) THEN (SELECT refer_id FROM best) END            AS refer_id,
    CASE WHEN (SELECT matches FROM best) THEN (SELECT recruiter_id FROM best) END        AS recruiter_id,
    CASE WHEN (SELECT matches FROM best) THEN (SELECT empowerlink_registration_status FROM best) END        AS empowerlink_registration_status,
    CASE WHEN (SELECT matches FROM best) THEN (SELECT empowerlink_registration_started_at FROM best) END    AS empowerlink_registration_started_at,
    CASE WHEN (SELECT matches FROM best) THEN (SELECT empowerlink_registration_attempts FROM best) END      AS empowerlink_registration_attempts,
    CASE WHEN (SELECT matches FROM best) THEN (SELECT empowerlink_registration_error FROM best) END         AS empowerlink_registration_error,
    CASE WHEN (SELECT matches FROM best) THEN (SELECT empowerlink_registration_org FROM best) END           AS empowerlink_registration_org,
    -- empowerlink_account_created_at se devuelve siempre: solo dice si hay cuenta,
    -- no revela datos personales.
    (SELECT empowerlink_account_created_at FROM best)    AS empowerlink_account_created_at,
    CASE WHEN (SELECT matches FROM best) THEN (SELECT empowerlink_email_sent_at FROM best) END              AS empowerlink_email_sent_at;
$$;

GRANT EXECUTE ON FUNCTION public.check_email_cedula_binding(text, text) TO anon, authenticated;

-- 6. mark_empowerlink_account_created: ambas tablas. --------------------------
CREATE OR REPLACE FUNCTION public.mark_empowerlink_account_created(
  p_id uuid,
  p_email_sent boolean DEFAULT false
)
RETURNS TABLE (account_created_at timestamptz, email_sent_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_status text;
  v_created_at timestamptz;
  v_table text;
BEGIN
  PERFORM set_config('row_security', 'off', true);

  SELECT r.empowerlink_registration_status, r.empowerlink_account_created_at
    INTO v_status, v_created_at
    FROM public.recruits r
   WHERE r.id = p_id;
  IF FOUND THEN
    v_table := 'recruits';
  ELSE
    SELECT s.empowerlink_registration_status, s.empowerlink_account_created_at
      INTO v_status, v_created_at
      FROM public.recruits_sinaprobar s
     WHERE s.id = p_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'No existe la solicitud indicada.';
    END IF;
    v_table := 'recruits_sinaprobar';
  END IF;

  -- Reintento idempotente.
  IF v_created_at IS NOT NULL THEN
    RETURN QUERY
      SELECT c.created_at, c.email_sent_at
        FROM (
          SELECT r2.empowerlink_account_created_at AS created_at, r2.empowerlink_email_sent_at AS email_sent_at
            FROM public.recruits r2 WHERE r2.id = p_id
          UNION ALL
          SELECT s2.empowerlink_account_created_at, s2.empowerlink_email_sent_at
            FROM public.recruits_sinaprobar s2 WHERE s2.id = p_id
        ) c;
    RETURN;
  END IF;

  IF v_status IS DISTINCT FROM 'awaiting_user_form' AND v_status IS DISTINCT FROM 'processing' THEN
    RAISE EXCEPTION 'La solicitud no esta esperando el registro del usuario (estado actual: %).', v_status;
  END IF;

  IF v_table = 'recruits' THEN
    UPDATE public.recruits
       SET empowerlink_account_created_at  = now(),
           empowerlink_email_sent_at       = CASE WHEN p_email_sent THEN now() ELSE NULL END,
           empowerlink_registration_status = 'created',
           empowerlink_registration_error  = NULL
     WHERE id = p_id;
    RETURN QUERY
      SELECT r3.empowerlink_account_created_at, r3.empowerlink_email_sent_at
        FROM public.recruits r3 WHERE r3.id = p_id;
  ELSE
    UPDATE public.recruits_sinaprobar
       SET empowerlink_account_created_at  = now(),
           empowerlink_email_sent_at       = CASE WHEN p_email_sent THEN now() ELSE NULL END,
           empowerlink_registration_status = 'created',
           empowerlink_registration_error  = NULL
     WHERE id = p_id;
    RETURN QUERY
      SELECT s3.empowerlink_account_created_at, s3.empowerlink_email_sent_at
        FROM public.recruits_sinaprobar s3 WHERE s3.id = p_id;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.mark_empowerlink_account_created(uuid, boolean) TO anon, authenticated;