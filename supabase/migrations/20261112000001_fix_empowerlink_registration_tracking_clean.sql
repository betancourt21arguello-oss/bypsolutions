DROP POLICY IF EXISTS "recruits_update_empowerlink_tracking_anon" ON public.recruits;
CREATE POLICY "recruits_update_empowerlink_tracking_anon"
  ON public.recruits
  FOR UPDATE TO anon
  USING (true)
  WITH CHECK (
    NEW.full_name IS NOT DISTINCT FROM OLD.full_name
    AND NEW.phone_model IS NOT DISTINCT FROM OLD.phone_model
    AND NEW.id_number IS NOT DISTINCT FROM OLD.id_number
    AND NEW.whatsapp IS NOT DISTINCT FROM OLD.whatsapp
    AND NEW.email IS NOT DISTINCT FROM OLD.email
    AND NEW.birth_date IS NOT DISTINCT FROM OLD.birth_date
    AND NEW.address IS NOT DISTINCT FROM OLD.address
    AND NEW.estado IS NOT DISTINCT FROM OLD.estado
    AND NEW.municipio IS NOT DISTINCT FROM OLD.municipio
    AND NEW.parroquia IS NOT DISTINCT FROM OLD.parroquia
    AND NEW.zoom_office IS NOT DISTINCT FROM OLD.zoom_office
    AND NEW.environment_type IS NOT DISTINCT FROM OLD.environment_type
    AND NEW.business_name IS NOT DISTINCT FROM OLD.business_name
    AND NEW.referred_by IS NOT DISTINCT FROM OLD.referred_by
    AND NEW.recruiter_id IS NOT DISTINCT FROM OLD.recruiter_id
    AND NEW.ip_address IS NOT DISTINCT FROM OLD.ip_address
    AND NEW.user_agent IS NOT DISTINCT FROM OLD.user_agent
    AND NEW.device_photo_url IS NOT DISTINCT FROM OLD.device_photo_url
    AND NEW.signature_url IS NOT DISTINCT FROM OLD.signature_url
    AND NEW.device_brand IS NOT DISTINCT FROM OLD.device_brand
    AND NEW.detected_device_model IS NOT DISTINCT FROM OLD.detected_device_model
    AND NEW.device_platform IS NOT DISTINCT FROM OLD.device_platform
    AND NEW.device_detection_source IS NOT DISTINCT FROM OLD.device_detection_source
    AND NEW.device_verification IS NOT DISTINCT FROM OLD.device_verification
    AND NEW.empowerlink_consent_at IS NOT DISTINCT FROM OLD.empowerlink_consent_at
    AND NEW.empowerlink_consent_version IS NOT DISTINCT FROM OLD.empowerlink_consent_version
    AND NEW.empowerlink_commitment_accepted IS NOT DISTINCT FROM OLD.empowerlink_commitment_accepted
    AND NEW.minute_email IS NOT DISTINCT FROM OLD.minute_email
    AND NEW.minute_password IS NOT DISTINCT FROM OLD.minute_password
    AND NEW.minute_token IS NOT DISTINCT FROM OLD.minute_token
    AND NEW.minute_created_at IS NOT DISTINCT FROM OLD.minute_created_at
    AND NEW.minute_error IS NOT DISTINCT FROM OLD.minute_error
    AND NEW.minute_status IS NOT DISTINCT FROM OLD.minute_status
  );
