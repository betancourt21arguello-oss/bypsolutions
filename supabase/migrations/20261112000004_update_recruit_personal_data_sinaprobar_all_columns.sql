-- ============================================================================
-- Migration: update_recruit_personal_data actualiza todas las columnas en
-- recruits_sinaprobar
-- ----------------------------------------------------------------------------
-- Actualmente el segundo UPDATE (cuando el id no existe en recruits) solo
-- toca 4 columnas en recruits_sinaprobar (full_name, whatsapp, referred_by,
-- refer_id). Se agregan todas las columnas para que los datos personales,
-- dispositivo, consentimientos y tracking de EmpowerLink/Minute se guarden
-- antes de la aprobacion.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.update_recruit_personal_data(
  p_id uuid,
  p_full_name text,
  p_birth_date date,
  p_adult_confirmed boolean,
  p_address text,
  p_estado text,
  p_municipio text,
  p_parroquia text,
  p_zoom_office text,
  p_environment_type text,
  p_business_name text DEFAULT NULL,
  p_whatsapp text DEFAULT NULL,
  p_referred_by text DEFAULT NULL,
  p_refer_id uuid DEFAULT NULL,
  p_device_brand text DEFAULT NULL,
  p_detected_device_model text DEFAULT NULL,
  p_device_platform text DEFAULT NULL,
  p_device_detection_source text DEFAULT NULL,
  p_device_verification text DEFAULT NULL,
  p_phone_model text DEFAULT NULL,
  p_ip_address text DEFAULT NULL,
  p_user_agent text DEFAULT NULL,
  p_empowerlink_consent_accepted boolean DEFAULT false,
  p_empowerlink_commitment_accepted boolean DEFAULT false,
  p_empowerlink_consent_version text DEFAULT 'cookies-v4-a1'
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM set_config('row_security', 'off', true);

  -- Intento 1: tabla principal recruits
  UPDATE public.recruits
  SET
    full_name = p_full_name,
    birth_date = p_birth_date,
    adult_confirmed = p_adult_confirmed,
    address = p_address,
    estado = p_estado,
    municipio = p_municipio,
    parroquia = p_parroquia,
    zoom_office = p_zoom_office,
    environment_type = p_environment_type,
    business_name = p_business_name,
    whatsapp = p_whatsapp,
    referred_by = p_referred_by,
    refer_id = p_refer_id,
    device_brand = p_device_brand,
    detected_device_model = p_detected_device_model,
    device_platform = p_device_platform,
    device_detection_source = p_device_detection_source,
    device_verification = p_device_verification,
    phone_model = p_phone_model,
    ip_address = p_ip_address,
    user_agent = p_user_agent,
    empowerlink_consent_accepted = p_empowerlink_consent_accepted,
    empowerlink_commitment_accepted = p_empowerlink_commitment_accepted,
    empowerlink_consent_version = p_empowerlink_consent_version,
    updated_at = now()
  WHERE id = p_id;

  IF NOT FOUND THEN
    -- Intento 2: tabla de pendientes recruits_sinaprobar (actualiza todas las
    -- columnas disponibles para no perder datos antes de la aprobacion).
    UPDATE public.recruits_sinaprobar
    SET
      full_name = p_full_name,
      birth_date = p_birth_date,
      adult_confirmed = p_adult_confirmed,
      address = p_address,
      estado = p_estado,
      municipio = p_municipio,
      parroquia = p_parroquia,
      zoom_office = p_zoom_office,
      environment_type = p_environment_type,
      business_name = p_business_name,
      whatsapp = p_whatsapp,
      referred_by = p_referred_by,
      refer_id = p_refer_id,
      device_brand = p_device_brand,
      detected_device_model = p_detected_device_model,
      device_platform = p_device_platform,
      device_detection_source = p_device_detection_source,
      device_verification = p_device_verification,
      phone_model = p_phone_model,
      ip_address = p_ip_address,
      user_agent = p_user_agent,
      empowerlink_consent_accepted = p_empowerlink_consent_accepted,
      empowerlink_commitment_accepted = p_empowerlink_commitment_accepted,
      empowerlink_consent_version = p_empowerlink_consent_version
    WHERE id = p_id AND status = 'pending';
  END IF;

  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_recruit_personal_data(uuid, text, date, boolean, text, text, text, text, text, text, text, text, text, uuid, text, text, text, text, text, text, text, boolean, boolean, text) TO anon, authenticated;
