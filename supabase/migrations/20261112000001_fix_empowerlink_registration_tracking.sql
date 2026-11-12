-- ============================================================================
-- Migration: permitir que el formulario publico (anon) marque el estado de
-- registro de EmpowerLink en `recruits`.
-- ----------------------------------------------------------------------------
-- El alta de EmpowerLink ahora es 100% del usuario (migracion 0046):
--
--   1. submit_application() crea la fila con empowerlink_registration_status
--      = 'awaiting_user_form' (cuando los tres consentimientos son true).
--   2. El navegador abre el portal en el iframe del proxy (/empowerlink/*).
--   3. El usuario termina el alta en registro.html y el bridge avisa via
--      postMessage.
--   4. mark_empowerlink_account_created() marca empowerlink_account_created_at
--      PERO SOLO si el estado es 'awaiting_user_form'.
--
-- PROBLEMA:
--   En el camino NO-referido (saveApplication -> submit_application) el estado
--   llega bien ('awaiting_user_form' si los consentimientos estan true), pero
--   updateEmpowerlinkRegistration() (que actualiza started_at, attempts, org,
--   etc.) hace un .from("recruits").update() como rol "anon", y no hay ninguna
--   politica de UPDATE para anon sobre recruits. RLS devuelve 403 y el
--   seguimiento se pierde (el marked queda en started, nunca en awaiting_user_form
--   si submit_application no lo puso, o simplemente no se actualizan los campos
--   de auditoria).
--
-- SOLUCION:
--   Anadir una politica de UPDATE para anon que SOLO permita modificar las
--   columnas de seguimiento de EmpowerLink (empowerlink_*). Todas las columnas
--   de negocio/PII deben quedar iguales (WITH CHECK), de modo que un anon no
--   pueda reescribir el nombre, email, cedula, telefono, etc. de un recruit
--   ajeno.
--
-- Idempotente: se puede aplicar varias veces.
-- ============================================================================

-- 1. Politica de UPDATE anon restringida a columnas de seguimiento de EmpowerLink.
DROP POLICY IF EXISTS "recruits_update_empowerlink_tracking_anon" ON public.recruits;
CREATE POLICY "recruits_update_empowerlink_tracking_anon"
  ON public.recruits
  FOR UPDATE TO anon
  USING (true)
  WITH CHECK (
    -- Las columnas de negocio y PII no pueden cambiar. Solo las de tracking
    -- de EmpowerLink pueden ser modificadas por el formulario publico.
    NEW.full_name                IS NOT DISTINCT FROM OLD.full_name
    AND NEW.phone_model          IS NOT DISTINCT FROM OLD.phone_model
    AND NEW.id_number            IS NOT DISTINCT FROM OLD.id_number
    AND NEW.whatsapp             IS NOT DISTINCT FROM OLD.whatsapp
    AND NEW.email                IS NOT DISTINCT FROM OLD.email
    AND NEW.birth_date           IS NOT DISTINCT FROM OLD.birth_date
    AND NEW.address              IS NOT DISTINCT FROM OLD.address
    AND NEW.estado               IS NOT DISTINCT FROM OLD.estado
    AND NEW.municipio            IS NOT DISTINCT FROM OLD.municipio
    AND NEW.parroquia            IS NOT DISTINCT FROM OLD.parroquia
    AND NEW.zoom_office          IS NOT DISTINCT FROM OLD.zoom_office
    AND NEW.environment_type     IS NOT DISTINCT FROM OLD.environment_type
    AND NEW.business_name        IS NOT DISTINCT FROM OLD.business_name
    AND NEW.referred_by          IS NOT DISTINCT FROM OLD.referred_by
    AND NEW.recruiter_id         IS NOT DISTINCT FROM OLD.recruiter_id
    AND NEW.ip_address           IS NOT DISTINCT FROM OLD.ip_address
    AND NEW.user_agent           IS NOT DISTINCT FROM OLD.user_agent
    AND NEW.device_photo_url     IS NOT DISTINCT FROM OLD.device_photo_url
    AND NEW.signature_url        IS NOT DISTINCT FROM OLD.signature_url
    AND NEW.device_brand         IS NOT DISTINCT FROM OLD.device_brand
    AND NEW.detected_device_model IS NOT DISTINCT FROM OLD.detected_device_model
    AND NEW.device_platform      IS NOT DISTINCT FROM OLD.device_platform
    AND NEW.device_detection_source IS NOT DISTINCT FROM OLD.device_detection_source
    AND NEW.device_verification  IS NOT DISTINCT FROM OLD.device_verification
    AND NEW.empowerlink_consent_at      IS NOT DISTINCT FROM OLD.empowerlink_consent_at
    AND NEW.empowerlink_consent_version IS NOT DISTINCT FROM OLD.empowerlink_consent_version
    AND NEW.empowerlink_commitment_accepted IS NOT DISTINCT FROM OLD.empowerlink_commitment_accepted
    -- Las columnas de credenciales de Minute las toca su propio RPC, no aqui.
    AND NEW.minute_email           IS NOT DISTINCT FROM OLD.minute_email
    AND NEW.minute_password        IS NOT DISTINCT FROM OLD.minute_password
    AND NEW.minute_token           IS NOT DISTINCT FROM OLD.minute_token
    AND NEW.minute_created_at      IS NOT DISTINCT FROM OLD.minute_created_at
    AND NEW.minute_error           IS NOT DISTINCT FROM OLD.minute_error
    AND NEW.minute_status          IS NOT DISTINCT FROM OLD.minute_status
  );

COMMENT ON POLICY "recruits_update_empowerlink_tracking_anon" ON public.recruits IS
  'Permite a anon actualizar solo las columnas de tracking de EmpowerLink (empowerlink_registration_*, empowerlink_email_sent_at, empowerlink_account_created_at). Todas las columnas de negocio/PII quedan inmutables.');
