-- ============================================================================
-- Fix: aprobar_referido fallaba por NOT NULL constraint en
-- empowerlink_registration_attempts
-- ----------------------------------------------------------------------------
-- La columna recruits.empowerlink_registration_attempts es NOT NULL DEFAULT 0,
-- pero al mover la fila de recruits_sinaprobar a recruits se pasaba NULL
-- (porque la columna en sinaprobar acababa de agregarse y estaba vacía).
-- Se agrega COALESCE(v_rec.empowerlink_registration_attempts, 0).
-- ============================================================================

CREATE OR REPLACE FUNCTION public.aprobar_referido(p_id UUID)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_rec          public.recruits_sinaprobar%ROWTYPE;
  v_existing_id  uuid;
  v_recruiter_id uuid;
  v_id_number    text;
BEGIN
  SELECT *
    INTO v_rec
    FROM public.recruits_sinaprobar
   WHERE id = p_id
     AND status = 'pending'
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF v_rec.reclutador IS NOT NULL THEN
    SELECT r.id
      INTO v_recruiter_id
      FROM public.recruiters r
     WHERE lower(r.alias) = lower(btrim(v_rec.reclutador))
     LIMIT 1;
  END IF;

  INSERT INTO public.recruits (
    id,
    full_name,
    phone_model,
    score_test,
    notes,
    whatsapp,
    email,
    id_number,
    referred_by,
    refer_id,
    recruiter_id,
    empowerlink_registration_status,
    status,
    origen,
    address,
    estado,
    municipio,
    parroquia,
    zoom_office,
    environment_type,
    business_name,
    device_photo_url,
    signature_url,
    ip_address,
    user_agent,
    rejection_reason,
    exif_verified,
    hardware_status,
    detected_model,
    id_photo_url,
    birth_date,
    adult_confirmed,
    empowerlink_consent_at,
    empowerlink_consent_version,
    empowerlink_commitment_accepted,
    device_brand,
    detected_device_model,
    device_platform,
    device_detection_source,
    device_verification,
    empowerlink_registration_org,
    empowerlink_registration_error,
    empowerlink_registration_attempts,
    empowerlink_registration_started_at,
    empowerlink_email_sent_at,
    empowerlink_account_created_at,
    daily_checkin_accepted,
    daily_checkin_accepted_at,
    step8_like_rating,
    step8_info_viewed,
    empowerlink_consent_accepted,
    minute_status,
    minute_email,
    minute_password,
    minute_created_at,
    minute_error,
    minute_token
  )
  VALUES (
    v_rec.id,
    COALESCE(NULLIF(btrim(v_rec.full_name), ''), 'Sin nombre'),
    COALESCE(v_rec.phone_model, 'unknown'),
    v_rec.score_test,
    v_rec.notes,
    v_rec.whatsapp,
    v_rec.email,
    v_rec.id_number,
    v_rec.referred_by,
    v_rec.refer_id::text,
    v_recruiter_id,
    COALESCE(v_rec.empowerlink_registration_status, 'not_requested'),
    'new',
    'apply',
    v_rec.address,
    v_rec.estado,
    v_rec.municipio,
    v_rec.parroquia,
    v_rec.zoom_office,
    v_rec.environment_type,
    v_rec.business_name,
    v_rec.device_photo_url,
    v_rec.signature_url,
    v_rec.ip_address,
    v_rec.user_agent,
    v_rec.rejection_reason,
    v_rec.exif_verified,
    v_rec.hardware_status,
    v_rec.detected_model,
    v_rec.id_photo_url,
    v_rec.birth_date,
    v_rec.adult_confirmed,
    v_rec.empowerlink_consent_at,
    v_rec.empowerlink_consent_version,
    v_rec.empowerlink_commitment_accepted,
    v_rec.device_brand,
    v_rec.detected_device_model,
    v_rec.device_platform,
    v_rec.device_detection_source,
    v_rec.device_verification,
    v_rec.empowerlink_registration_org,
    v_rec.empowerlink_registration_error,
    COALESCE(v_rec.empowerlink_registration_attempts, 0),
    v_rec.empowerlink_registration_started_at,
    v_rec.empowerlink_email_sent_at,
    v_rec.empowerlink_account_created_at,
    v_rec.daily_checkin_accepted,
    v_rec.daily_checkin_accepted_at,
    v_rec.step8_like_rating,
    v_rec.step8_info_viewed,
    v_rec.empowerlink_consent_accepted,
    'pending',
    v_rec.email,
    NULL,
    NULL,
    NULL,
    NULL
  )
  ON CONFLICT DO NOTHING;

  SELECT r.id
    INTO v_existing_id
    FROM public.recruits r
   WHERE r.id = v_rec.id
      OR (v_rec.id_number IS NOT NULL AND r.id_number = v_rec.id_number)
      OR (v_rec.whatsapp IS NOT NULL AND r.whatsapp = v_rec.whatsapp)
      OR (v_rec.email IS NOT NULL AND lower(r.email) = lower(btrim(v_rec.email)))
   ORDER BY (r.id = v_rec.id) DESC
   LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    v_id_number := CASE
      WHEN v_rec.id_number IS NOT NULL
       AND NOT EXISTS (
         SELECT 1
           FROM public.recruits x
          WHERE x.id_number = v_rec.id_number
            AND x.id <> v_existing_id
       )
      THEN v_rec.id_number
      ELSE NULL
    END;

    UPDATE public.recruits
       SET full_name    = COALESCE(NULLIF(btrim(v_rec.full_name), ''), full_name),
           phone_model  = COALESCE(v_rec.phone_model, phone_model),
           whatsapp     = COALESCE(v_rec.whatsapp, whatsapp),
           email        = COALESCE(v_rec.email, email),
           id_number    = COALESCE(v_id_number, id_number),
           referred_by  = COALESCE(v_rec.referred_by, referred_by),
           refer_id     = COALESCE(v_rec.refer_id::text, refer_id),
           recruiter_id = COALESCE(recruiter_id, v_recruiter_id),
           address        = COALESCE(v_rec.address, address),
           estado         = COALESCE(v_rec.estado, estado),
           municipio      = COALESCE(v_rec.municipio, municipio),
           parroquia      = COALESCE(v_rec.parroquia, parroquia),
           zoom_office    = COALESCE(v_rec.zoom_office, zoom_office),
           environment_type = COALESCE(v_rec.environment_type, environment_type),
           business_name    = COALESCE(v_rec.business_name, business_name),
           device_brand     = COALESCE(v_rec.device_brand, device_brand),
           detected_device_model = COALESCE(v_rec.detected_device_model, detected_device_model),
           device_platform  = COALESCE(v_rec.device_platform, device_platform),
           device_detection_source = COALESCE(v_rec.device_detection_source, device_detection_source),
           device_verification = COALESCE(v_rec.device_verification, device_verification),
           birth_date       = COALESCE(v_rec.birth_date, birth_date),
           adult_confirmed  = COALESCE(v_rec.adult_confirmed, adult_confirmed),
           empowerlink_consent_at   = COALESCE(v_rec.empowerlink_consent_at, empowerlink_consent_at),
           empowerlink_consent_version = COALESCE(v_rec.empowerlink_consent_version, empowerlink_consent_version),
           empowerlink_commitment_accepted = COALESCE(v_rec.empowerlink_commitment_accepted, empowerlink_commitment_accepted),
           empowerlink_registration_status = COALESCE(v_rec.empowerlink_registration_status, empowerlink_registration_status),
           empowerlink_account_created_at  = COALESCE(v_rec.empowerlink_account_created_at, empowerlink_account_created_at),
           minute_status = 'pending',
           minute_email  = COALESCE(v_rec.email, minute_email)
     WHERE id = v_existing_id;
  END IF;

  UPDATE public.recruits_sinaprobar
     SET status = 'approved'
   WHERE id = p_id;

  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.aprobar_referido(uuid) TO anon, authenticated;
