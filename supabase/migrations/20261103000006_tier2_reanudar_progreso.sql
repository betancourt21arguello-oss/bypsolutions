-- ============================================================================
-- Migration: reanudacion del registro Tier 2 y progreso por paso
--
-- Objetivo:
--   * Guardar en supabase el ultimo paso alcanzado (`progress_step`) para que
--     una solicitud `incomplete` continue exactamente donde la dejo el
--     candidato cuando vuelve a ingresar su cedula.
--   * Devolver por RPC todos los datos ya guardados para rellenar el formulario
--     sin pedirlos de nuevo.
--
-- Seguridad: `tier2_status` sigue exigiendo `id + form_token`, igual que el
-- resto de escrituras. La cedula sola nunca devuelve el token ni PII.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Columna de progreso
-- ---------------------------------------------------------------------------
ALTER TABLE public.equipo_tier2
  ADD COLUMN IF NOT EXISTS progress_step smallint;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'equipo_tier2_progress_step_check'
  ) THEN
    ALTER TABLE public.equipo_tier2
      ADD CONSTRAINT equipo_tier2_progress_step_check
      CHECK (progress_step IS NULL OR progress_step BETWEEN 0 AND 9);
  END IF;
END
$$;

COMMENT ON COLUMN public.equipo_tier2.progress_step IS
  'Ultimo paso alcanzado en el formulario Tier 2 (0,2,3,4,5,6,7,8,9). Se usa para reanudar una solicitud incomplete.';

-- Relleno para las filas que ya existian antes de esta migracion.
UPDATE public.equipo_tier2
   SET progress_step = CASE
     WHEN device_brand IS NULL THEN 3
     WHEN full_name IS NULL OR whatsapp IS NULL OR birth_date IS NULL OR address IS NULL THEN 4
     WHEN estado IS NULL OR municipio IS NULL OR parroquia IS NULL THEN 5
     WHEN NOT headmount_propio AND zoom_office IS NULL THEN 6
     WHEN NOT headmount_propio AND NOT headmount_contract_signed THEN 7
     WHEN NOT agreement_signed THEN 8
     ELSE 9
   END
 WHERE status = 'incomplete'
   AND progress_step IS NULL;

-- ---------------------------------------------------------------------------
-- 2. tier2_start: devuelve tambien el progreso para reanudar
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.tier2_start(
  p_id_number text,
  p_email text,
  p_recruiter_id uuid DEFAULT NULL,
  p_reclutador_alias text DEFAULT NULL,
  p_supervisor text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_digits text := public._crm_cedula_digits(p_id_number);
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_row public.equipo_tier2%ROWTYPE;
BEGIN
  IF v_digits IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_cedula');
  END IF;
  IF v_email = '' OR position('@' in v_email) = 0 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_email');
  END IF;

  -- Misma cedula
  SELECT * INTO v_row
  FROM public.equipo_tier2 e
  WHERE public._crm_cedula_digits(e.id_number) = v_digits
  LIMIT 1;

  IF FOUND THEN
    IF lower(v_row.email) <> v_email THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'cedula_taken');
    END IF;
    IF v_row.status <> 'incomplete' THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'already_complete');
    END IF;

    -- Reanudar: completar los datos de reclutador si faltaban.
    UPDATE public.equipo_tier2
       SET recruiter_id = coalesce(recruiter_id, p_recruiter_id),
           reclutador_alias = coalesce(reclutador_alias, nullif(btrim(p_reclutador_alias), '')),
           supervisor = coalesce(supervisor, nullif(btrim(p_supervisor), ''))
     WHERE id = v_row.id;

    RETURN jsonb_build_object(
      'ok', true,
      'resume', true,
      'status', 'incomplete',
      'id', v_row.id,
      'token', v_row.form_token,
      'progress_step', v_row.progress_step
    );
  END IF;

  -- Email ocupado por otra cedula
  IF EXISTS (SELECT 1 FROM public.equipo_tier2 e WHERE lower(e.email) = v_email) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'email_taken');
  END IF;

  INSERT INTO public.equipo_tier2 (
    id_number, email, recruiter_id, reclutador_alias, supervisor,
    status, ttai_roster_status, progress_step
  ) VALUES (
    btrim(p_id_number), v_email, p_recruiter_id,
    nullif(btrim(p_reclutador_alias), ''), nullif(btrim(p_supervisor), ''),
    'incomplete', 'pending', 3
  )
  RETURNING * INTO v_row;

  RETURN jsonb_build_object(
    'ok', true,
    'resume', false,
    'status', 'incomplete',
    'id', v_row.id,
    'token', v_row.form_token,
    'progress_step', v_row.progress_step
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. tier2_update: permite guardar progress_step de forma segura
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.tier2_update(
  p_id uuid,
  p_token uuid,
  p_data jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  IF p_data IS NULL OR jsonb_typeof(p_data) <> 'object' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_data');
  END IF;

  UPDATE public.equipo_tier2 SET
    full_name = CASE WHEN p_data ? 'full_name' THEN nullif(btrim(p_data->>'full_name'), '') ELSE full_name END,
    whatsapp = CASE WHEN p_data ? 'whatsapp' THEN nullif(btrim(p_data->>'whatsapp'), '') ELSE whatsapp END,
    birth_date = CASE WHEN p_data ? 'birth_date' THEN nullif(p_data->>'birth_date', '')::date ELSE birth_date END,
    adult_confirmed = CASE WHEN p_data ? 'adult_confirmed' THEN coalesce((p_data->>'adult_confirmed')::boolean, false) ELSE adult_confirmed END,
    address = CASE WHEN p_data ? 'address' THEN nullif(btrim(p_data->>'address'), '') ELSE address END,
    estado = CASE WHEN p_data ? 'estado' THEN nullif(btrim(p_data->>'estado'), '') ELSE estado END,
    municipio = CASE WHEN p_data ? 'municipio' THEN nullif(btrim(p_data->>'municipio'), '') ELSE municipio END,
    parroquia = CASE WHEN p_data ? 'parroquia' THEN nullif(btrim(p_data->>'parroquia'), '') ELSE parroquia END,
    environment_type = CASE
      WHEN p_data ? 'environment_type' AND p_data->>'environment_type' IN ('domestic','commercial')
        THEN p_data->>'environment_type'
      ELSE environment_type
    END,
    business_name = CASE WHEN p_data ? 'business_name' THEN nullif(btrim(p_data->>'business_name'), '') ELSE business_name END,
    zoom_office = CASE WHEN p_data ? 'zoom_office' THEN nullif(btrim(p_data->>'zoom_office'), '') ELSE zoom_office END,
    headmount_propio = CASE WHEN p_data ? 'headmount_propio' THEN coalesce((p_data->>'headmount_propio')::boolean, false) ELSE headmount_propio END,
    binance_id = CASE WHEN p_data ? 'binance_id' THEN nullif(btrim(p_data->>'binance_id'), '') ELSE binance_id END,
    binance_confirmed = CASE WHEN p_data ? 'binance_confirmed' THEN coalesce((p_data->>'binance_confirmed')::boolean, false) ELSE binance_confirmed END,
    usdt_wallet = CASE WHEN p_data ? 'usdt_wallet' THEN nullif(btrim(p_data->>'usdt_wallet'), '') ELSE usdt_wallet END,
    payment_skipped = CASE WHEN p_data ? 'payment_skipped' THEN coalesce((p_data->>'payment_skipped')::boolean, false) ELSE payment_skipped END,
    payment_submitted_at = CASE WHEN p_data ? 'payment_submitted_at' THEN nullif(p_data->>'payment_submitted_at', '')::timestamptz ELSE payment_submitted_at END,
    device_brand = CASE WHEN p_data ? 'device_brand' THEN nullif(p_data->>'device_brand', '') ELSE device_brand END,
    detected_device_model = CASE WHEN p_data ? 'detected_device_model' THEN nullif(p_data->>'detected_device_model', '') ELSE detected_device_model END,
    device_platform = CASE WHEN p_data ? 'device_platform' THEN nullif(p_data->>'device_platform', '') ELSE device_platform END,
    device_detection_source = CASE WHEN p_data ? 'device_detection_source' THEN nullif(p_data->>'device_detection_source', '') ELSE device_detection_source END,
    device_verification = CASE WHEN p_data ? 'device_verification' THEN nullif(p_data->>'device_verification', '') ELSE device_verification END,
    phone_model = CASE WHEN p_data ? 'phone_model' THEN nullif(p_data->>'phone_model', '') ELSE phone_model END,
    ip_address = CASE WHEN p_data ? 'ip_address' THEN nullif(p_data->>'ip_address', '') ELSE ip_address END,
    user_agent = CASE WHEN p_data ? 'user_agent' THEN nullif(p_data->>'user_agent', '') ELSE user_agent END,
    progress_step = CASE
      WHEN p_data ? 'progress_step' AND (p_data->>'progress_step') ~ '^[0-9]{1,2}$'
        THEN least(9, (p_data->>'progress_step')::int)
      ELSE progress_step
    END
  WHERE id = p_id AND form_token = p_token AND status = 'incomplete';

  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count = 0 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_or_locked');
  END IF;
  RETURN jsonb_build_object('ok', true);
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Firma de documentos: avanza el progreso automaticamente
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.tier2_sign_document(
  p_id uuid,
  p_token uuid,
  p_document text,
  p_pdf_path text,
  p_signature_path text,
  p_version text,
  p_sha256 text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  IF p_document NOT IN ('comodato','acuerdo') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_document');
  END IF;
  IF nullif(btrim(p_signature_path), '') IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'missing_signature');
  END IF;

  IF p_document = 'comodato' THEN
    UPDATE public.equipo_tier2 SET
      headmount_contract_signed = true,
      headmount_contract_signed_at = coalesce(headmount_contract_signed_at, now()),
      headmount_contract_pdf_path = nullif(btrim(p_pdf_path), ''),
      headmount_contract_signature_path = btrim(p_signature_path),
      headmount_contract_version = nullif(btrim(p_version), ''),
      headmount_contract_sha256 = nullif(btrim(p_sha256), ''),
      progress_step = greatest(coalesce(progress_step, 0), 8)
    WHERE id = p_id AND form_token = p_token AND status = 'incomplete';
  ELSE
    UPDATE public.equipo_tier2 SET
      agreement_signed = true,
      agreement_signed_at = coalesce(agreement_signed_at, now()),
      agreement_pdf_path = nullif(btrim(p_pdf_path), ''),
      agreement_signature_path = btrim(p_signature_path),
      agreement_version = nullif(btrim(p_version), ''),
      agreement_sha256 = nullif(btrim(p_sha256), ''),
      progress_step = greatest(coalesce(progress_step, 0), 9)
    WHERE id = p_id AND form_token = p_token AND status = 'incomplete';
  END IF;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count = 0 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_or_locked');
  END IF;
  RETURN jsonb_build_object('ok', true);
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. tier2_finalize: cierra y deja el progreso al final
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.tier2_finalize(p_id uuid, p_token uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.equipo_tier2%ROWTYPE;
BEGIN
  SELECT * INTO v_row
  FROM public.equipo_tier2
  WHERE id = p_id AND form_token = p_token
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_or_locked');
  END IF;
  IF v_row.status <> 'incomplete' THEN
    RETURN jsonb_build_object('ok', true, 'already', true);
  END IF;

  IF NOT (v_row.headmount_propio OR v_row.headmount_contract_signed) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'missing_headmount');
  END IF;
  IF NOT v_row.agreement_signed THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'missing_agreement');
  END IF;
  IF NOT coalesce(v_row.payment_skipped, false)
     AND (
       nullif(btrim(coalesce(v_row.binance_id, '')), '') IS NULL
       OR coalesce(v_row.usdt_wallet, '') !~ '^0x[a-fA-F0-9]{40}$'
     ) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'missing_payment');
  END IF;
  IF nullif(btrim(coalesce(v_row.full_name, '')), '') IS NULL
     OR nullif(btrim(coalesce(v_row.whatsapp, '')), '') IS NULL
     OR nullif(btrim(coalesce(v_row.address, '')), '') IS NULL
     OR nullif(btrim(coalesce(v_row.estado, '')), '') IS NULL
     OR nullif(btrim(coalesce(v_row.municipio, '')), '') IS NULL
     OR nullif(btrim(coalesce(v_row.parroquia, '')), '') IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'missing_personal_data');
  END IF;
  IF coalesce(v_row.environment_type, '') = 'commercial'
     AND nullif(btrim(coalesce(v_row.business_name, '')), '') IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'missing_business_name');
  END IF;
  IF NOT v_row.headmount_propio
     AND nullif(btrim(coalesce(v_row.zoom_office, '')), '') IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'missing_zoom_office');
  END IF;

  UPDATE public.equipo_tier2
     SET status = 'complete',
         submitted_at = now(),
         progress_step = 9
   WHERE id = v_row.id;

  RETURN jsonb_build_object('ok', true);
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. tier2_status: devuelve todo lo necesario para reanudar
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.tier2_status(p_id uuid, p_token uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.equipo_tier2%ROWTYPE;
BEGIN
  SELECT * INTO v_row
  FROM public.equipo_tier2
  WHERE id = p_id AND form_token = p_token;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_link');
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'status', v_row.status,
    'id_number', v_row.id_number,
    'email', v_row.email,
    'full_name', v_row.full_name,
    'whatsapp', v_row.whatsapp,
    'birth_date', v_row.birth_date,
    'adult_confirmed', v_row.adult_confirmed,
    'address', v_row.address,
    'estado', v_row.estado,
    'municipio', v_row.municipio,
    'parroquia', v_row.parroquia,
    'environment_type', v_row.environment_type,
    'business_name', v_row.business_name,
    'zoom_office', v_row.zoom_office,
    'headmount_propio', v_row.headmount_propio,
    'device_brand', v_row.device_brand,
    'detected_device_model', v_row.detected_device_model,
    'device_platform', v_row.device_platform,
    'device_detection_source', v_row.device_detection_source,
    'device_verification', v_row.device_verification,
    'phone_model', v_row.phone_model,
    'binance_id', v_row.binance_id,
    'binance_confirmed', v_row.binance_confirmed,
    'usdt_wallet', v_row.usdt_wallet,
    'payment_skipped', v_row.payment_skipped,
    'headmount_contract_signed', v_row.headmount_contract_signed,
    'agreement_signed', v_row.agreement_signed,
    'agreement_pdf_path', v_row.agreement_pdf_path,
    'headmount_contract_pdf_path', v_row.headmount_contract_pdf_path,
    'progress_step', v_row.progress_step,
    'ttai_roster_status', v_row.ttai_roster_status,
    'ttai_roster_error', v_row.ttai_roster_error
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 7. Permisos (CREATE OR REPLACE los conserva, se reafirman por claridad)
-- ---------------------------------------------------------------------------
GRANT EXECUTE ON FUNCTION public.tier2_start(text, text, uuid, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tier2_update(uuid, uuid, jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tier2_sign_document(uuid, uuid, text, text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tier2_finalize(uuid, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tier2_status(uuid, uuid) TO anon, authenticated;
