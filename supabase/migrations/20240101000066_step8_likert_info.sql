-- ============================================================================
-- Migration: Likert 1-10 y link de informacion (paso 7 del apply)
-- ----------------------------------------------------------------------------
-- El paso 7 (pago) del formulario de postulacion muestra, ANTES de pedir el
-- metodo de pago:
--   1. Un Likert discreto 1-10 sobre el interes del candidato en capacitarse
--      para entrenar IA. Es opcional: sin respuesta queda NULL.
--   2. Un link a la pagina de entrenamiento (entrena-la-ia-hoy). Si el
--      candidato entra, se marca step8_info_viewed = true.
--
-- POR QUE ESTA MIGRACION EXISTE
-- --------------------------------------------------------------
-- El frontend ya manda las dos claves en el payload de `submit_application`,
-- pero el RPC nombra una por una las columnas que inserta: las claves nuevas
-- NO fallan, se ignoran en silencio (jsonb de mas nadie lo lee) y el panel
-- nunca veria la valoracion. Mismo razonamiento que la 00059.
--
-- POR QUE SIN CHECK ENTRE 1 Y 10
-- --------------------------------------------------------------
-- Un CHECK mal disparado aborta el INSERT completo: se caeria la postulacion
-- entera por un valor de rating. El frontend solo envia 1..10 o null; si en el
-- futuro llega un rango raro, se guarda y se revisa aparte. La 00059 tampoco
-- pone CHECKs en sus columnas por el mismo motivo.
--
-- COMO SE LEE EL RATING (jsonb ->> con JSON null)
-- --------------------------------------------------------------
-- `p_data->>'step8_like_rating'` devuelve SQL NULL tanto si la clave falta
-- como si el cliente mando JSON null (verificado en PGlite), asi que
-- `NULLIF(..., '')::smallint` deja NULL en ambos casos: nunca 0 y nunca un
-- error de casteo que rebotaria la postulacion.
--
-- Idempotente: se puede aplicar mas de una vez.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Columnas
-- ----------------------------------------------------------------------------
ALTER TABLE public.recruits
  ADD COLUMN IF NOT EXISTS step8_like_rating smallint,
  ADD COLUMN IF NOT EXISTS step8_info_viewed  boolean;

COMMENT ON COLUMN public.recruits.step8_like_rating IS
  'Valoracion Likert 1-10 del interes del candidato en capacitarse para entrenar IA (paso 7, antes de postular). NULL = no respondio.';
COMMENT ON COLUMN public.recruits.step8_info_viewed IS
  'El candidato hizo click en el link a la pagina de entrenamiento de IA (entrena-la-ia-hoy) antes de postular. false = no entro.';

-- ----------------------------------------------------------------------------
-- 2. El RPC de alta
-- ----------------------------------------------------------------------------
-- Copia del cuerpo actual a proposito (verificado identico al de produccion
-- con scripts/_probe_submit_application.mjs), mas las dos columnas nuevas
-- antes de created_at. Reordenar el INSERT dejaria columnas desalineadas con
-- sus VALUES, y eso no falla al aplicar: guarda el dato en la columna
-- equivocada. La prueba scripts/_test_migration_step8.mjs existe para cazar
-- exactamente eso.
CREATE OR REPLACE FUNCTION public.submit_application(p_data jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_id uuid;
  v_recruiter_id uuid;
  v_empower_url text;
  v_empower_org text;
BEGIN
  PERFORM set_config('row_security', 'off', true);

  v_recruiter_id := NULLIF(COALESCE(
    p_data->>'recruiter_id', p_data->>'recruiterId'
  ), '')::uuid;

  IF v_recruiter_id IS NOT NULL THEN
    SELECT r."Sup_URL"
      INTO v_empower_url
      FROM public.recruiters r
     WHERE r.id = v_recruiter_id
     LIMIT 1;
  ELSE
    SELECT r.id, r."Sup_URL"
      INTO v_recruiter_id, v_empower_url
      FROM public.recruiters r
     WHERE lower(r.alias) = lower(NULLIF(COALESCE(
       p_data->>'recruiter',
       p_data->>'recruiter_alias',
       p_data->>'recruiterAlias',
       p_data->>'reclutador'
     ), ''))
     LIMIT 1;
  END IF;

  v_empower_org := CASE
    WHEN v_empower_url ~ '[?&]org=[^&]+'
      THEN substring(v_empower_url from '[?&]org=([^&]+)')
    ELSE NULL
  END;
  v_empower_org := COALESCE(v_empower_org, 'EQUIPO-DANIELA');
  INSERT INTO public.recruits (
    full_name, phone_model, id_number, whatsapp, email, birth_date,
    adult_confirmed, address, address_components, lat, lng, estado,
    municipio, parroquia, zoom_office, environment_type, business_name,
    referred_by, refer_id, recruiter_id, ip_address, user_agent,
    device_photo_url, signature_url, device_brand, detected_device_model,
    device_platform, device_detection_source, device_verification,
    empowerlink_consent_at, empowerlink_consent_version,
    empowerlink_commitment_accepted, daily_checkin_accepted,
    daily_checkin_accepted_at, empowerlink_registration_status,
    empowerlink_registration_org, step8_like_rating, step8_info_viewed,
    created_at
  ) VALUES (
    NULLIF(COALESCE(p_data->>'full_name', p_data->>'fullName'), ''),
    COALESCE(NULLIF(COALESCE(p_data->>'phone_model', p_data->>'phoneModel'), ''), 'unknown'),
    NULLIF(p_data->>'id_number', ''),
    NULLIF(p_data->>'whatsapp', ''),
    NULLIF(p_data->>'email', ''),
    NULLIF(p_data->>'birth_date', '')::date,
    COALESCE((p_data->>'adult_confirmed')::boolean, false),
    NULLIF(p_data->>'address', ''),
    -- '->' (jsonb), NO '->>' (text). Ver la cabecera de la 00047.
    NULLIF(p_data->'address_components', 'null'::jsonb),
    NULLIF(p_data->>'lat', '')::numeric,
    NULLIF(p_data->>'lng', '')::numeric,
    NULLIF(p_data->>'estado', ''),
    NULLIF(p_data->>'municipio', ''),
    NULLIF(p_data->>'parroquia', ''),
    NULLIF(p_data->>'zoom_office', ''),
    'domestic',
    NULLIF(p_data->>'business_name', ''),
    NULLIF(p_data->>'referred_by', ''),
    NULLIF(p_data->>'refer_id', ''),
    v_recruiter_id,
    NULLIF(p_data->>'ip_address', ''),
    NULLIF(p_data->>'user_agent', ''),
    NULLIF(p_data->>'device_photo_url', ''),
    NULLIF(p_data->>'signature_url', ''),
    NULLIF(p_data->>'device_brand', ''),
    NULLIF(p_data->>'detected_device_model', ''),
    NULLIF(p_data->>'device_platform', ''),
    NULLIF(p_data->>'device_detection_source', ''),
    NULLIF(p_data->>'device_verification', ''),
    CASE
      WHEN COALESCE((p_data->>'empowerlink_consent_accepted')::boolean, false)
        THEN now()
      ELSE NULL
    END,
    COALESCE(NULLIF(p_data->>'empowerlink_consent_version', ''), 'cookies-v4-a1'),
    COALESCE((p_data->>'empowerlink_commitment_accepted')::boolean, false),
    -- El tercero de los tres consentimientos del paso 5.
    COALESCE((p_data->>'daily_checkin_accepted')::boolean, false),
    CASE
      WHEN COALESCE((p_data->>'daily_checkin_accepted')::boolean, false)
        THEN now()
      ELSE NULL
    END,
    CASE
      WHEN COALESCE((p_data->>'adult_confirmed')::boolean, false)
       AND COALESCE((p_data->>'empowerlink_consent_accepted')::boolean, false)
       AND COALESCE((p_data->>'empowerlink_commitment_accepted')::boolean, false)
       AND COALESCE((p_data->>'daily_checkin_accepted')::boolean, false)
        THEN 'awaiting_user_form'
      ELSE 'needs-review'
    END,
    v_empower_org,
    -- Likert: clave ausente o JSON null -> NULL (no respondio).
    NULLIF(p_data->>'step8_like_rating', '')::smallint,
    -- Link de informacion: cliente viejo sin la clave -> false.
    COALESCE((p_data->>'step8_info_viewed')::boolean, false),
    now()
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$fn$;

REVOKE ALL ON FUNCTION public.submit_application(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_application(jsonb) TO anon, authenticated;