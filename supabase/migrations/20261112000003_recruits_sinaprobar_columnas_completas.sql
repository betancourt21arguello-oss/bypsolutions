-- ============================================================================
-- Migration: agregar columnas faltantes a recruits_sinaprobar
-- ----------------------------------------------------------------------------
-- La tabla recruits_sinaprobar solo tiene: id, full_name, whatsapp, email,
-- id_number, refer_id, referred_by, reclutador, created_at, status y algunas
-- columnas de minute_*.
-- Falta la mayoría de columnas que tiene recruits (datos personales,
-- dispositivo, consentimientos, tracking de EmpowerLink y Minute).
-- Se agregan para que update_recruit_personal_data pueda guardarlas todas
-- antes de la aprobacion, y para que mark_empowerlink_account_created pueda
-- marcar la cuenta creada antes de pasar a recruits.
-- ============================================================================

ALTER TABLE public.recruits_sinaprobar
  ADD COLUMN IF NOT EXISTS phone_model text,
  ADD COLUMN IF NOT EXISTS score_test integer,
  ADD COLUMN IF NOT EXISTS notes text,
  ADD COLUMN IF NOT EXISTS address text,
  ADD COLUMN IF NOT EXISTS address_components jsonb,
  ADD COLUMN IF NOT EXISTS lat numeric,
  ADD COLUMN IF NOT EXISTS lng numeric,
  ADD COLUMN IF NOT EXISTS environment_type text,
  ADD COLUMN IF NOT EXISTS business_name text,
  ADD COLUMN IF NOT EXISTS device_photo_url text,
  ADD COLUMN IF NOT EXISTS signature_url text,
  ADD COLUMN IF NOT EXISTS ip_address text,
  ADD COLUMN IF NOT EXISTS user_agent text,
  ADD COLUMN IF NOT EXISTS rejection_reason text,
  ADD COLUMN IF NOT EXISTS exif_verified boolean,
  ADD COLUMN IF NOT EXISTS hardware_status text,
  ADD COLUMN IF NOT EXISTS detected_model text,
  ADD COLUMN IF NOT EXISTS id_photo_url text,
  ADD COLUMN IF NOT EXISTS estado text,
  ADD COLUMN IF NOT EXISTS municipio text,
  ADD COLUMN IF NOT EXISTS parroquia text,
  ADD COLUMN IF NOT EXISTS zoom_office text,
  ADD COLUMN IF NOT EXISTS cid text,
  ADD COLUMN IF NOT EXISTS birth_date date,
  ADD COLUMN IF NOT EXISTS adult_confirmed boolean,
  ADD COLUMN IF NOT EXISTS empowerlink_consent_at timestamptz,
  ADD COLUMN IF NOT EXISTS empowerlink_consent_version text,
  ADD COLUMN IF NOT EXISTS empowerlink_commitment_accepted boolean,
  ADD COLUMN IF NOT EXISTS device_brand text,
  ADD COLUMN IF NOT EXISTS detected_device_model text,
  ADD COLUMN IF NOT EXISTS device_platform text,
  ADD COLUMN IF NOT EXISTS device_detection_source text,
  ADD COLUMN IF NOT EXISTS device_verification text,
  ADD COLUMN IF NOT EXISTS empowerlink_registration_status text,
  ADD COLUMN IF NOT EXISTS empowerlink_registration_org text,
  ADD COLUMN IF NOT EXISTS empowerlink_registration_error text,
  ADD COLUMN IF NOT EXISTS empowerlink_registration_attempts integer,
  ADD COLUMN IF NOT EXISTS empowerlink_registration_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS empowerlink_email_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS empowerlink_account_created_at timestamptz,
  ADD COLUMN IF NOT EXISTS daily_checkin_accepted boolean,
  ADD COLUMN IF NOT EXISTS daily_checkin_accepted_at timestamptz,
  ADD COLUMN IF NOT EXISTS origen text,
  ADD COLUMN IF NOT EXISTS step8_like_rating smallint,
  ADD COLUMN IF NOT EXISTS step8_info_viewed boolean,
  ADD COLUMN IF NOT EXISTS empowerlink_consent_accepted boolean,
  ADD COLUMN IF NOT EXISTS minute_status text,
  ADD COLUMN IF NOT EXISTS minute_email text,
  ADD COLUMN IF NOT EXISTS minute_password text,
  ADD COLUMN IF NOT EXISTS minute_created_at timestamptz,
  ADD COLUMN IF NOT EXISTS minute_error text,
  ADD COLUMN IF NOT EXISTS minute_token text;

COMMENT ON COLUMN public.recruits_sinaprobar.empowerlink_account_created_at IS
  'Momento en que el candidato confirmo su cuenta de EmpowerLink (antes de ser aprobado).';
COMMENT ON COLUMN public.recruits_sinaprobar.empowerlink_registration_status IS
  'Estado del registro de EmpowerLink: not_requested, awaiting_user_form, created, needs-review, error.';
COMMENT ON COLUMN public.recruits_sinaprobar.minute_status IS
  'Estado de la cuenta de Minute: pending, created, error.';
