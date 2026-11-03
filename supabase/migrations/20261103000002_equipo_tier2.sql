-- ============================================================================
-- Migration: equipo_tier2 (formulario /aitrainer/registro) + get_podio_equipo
--
-- Crea la tabla independiente del equipo Tier 2 (Train Them AI), sus RPC
-- SECURITY DEFINER para que el candidato anonimo pueda registrar su solicitud
-- sin INSERT/UPDATE directo, el bucket privado de documentos y la union de
-- Tier 1 + Tier 2 en get_podio_equipo().
--
-- NOTAS DE DISENO
--   * No se reutiliza `recruits` ni `equipo_empowerlink`: Tier 2 no pasa por
--     EmpowerLink y su ciclo de vida es distinto (roster TTAI + horas de la
--     API). La unica union es de LECTURA en get_podio_equipo().
--   * `id_number` se guarda tal y como lo manda el cliente ("V-12345678"),
--     pero la unicidad real se hace sobre los DIGITOS con
--     `_crm_cedula_digits`, igual que el resto del proyecto, para que
--     "V-12345678", "12345678" y "V 12345678" no creen tres filas.
--   * Todas las escrituras del candidato exigen `id + form_token`; el token
--     es un uuid que solo devuelve `tier2_start()`.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Tabla
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.equipo_tier2 (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'incomplete'
    CHECK (status IN ('incomplete','complete','duplicate','email_on_another_org','error')),
  submitted_at timestamptz,
  form_token uuid NOT NULL DEFAULT gen_random_uuid(),

  -- identidad
  id_number text NOT NULL,
  email text NOT NULL,
  full_name text,
  whatsapp text,
  birth_date date,
  adult_confirmed boolean DEFAULT false,

  -- reclutador
  recruiter_id uuid,
  reclutador_alias text,
  supervisor text,

  -- dispositivo
  device_brand text,
  detected_device_model text,
  device_platform text,
  device_detection_source text,
  device_verification text,
  phone_model text,
  ip_address text,
  user_agent text,

  -- ubicacion
  address text,
  estado text,
  municipio text,
  parroquia text,
  environment_type text CHECK (environment_type IN ('domestic','commercial')),
  business_name text,
  zoom_office text,

  -- headmount
  headmount_propio boolean NOT NULL DEFAULT false,

  -- contrato de comodato
  headmount_contract_signed boolean NOT NULL DEFAULT false,
  headmount_contract_signed_at timestamptz,
  headmount_contract_pdf_path text,
  headmount_contract_signature_path text,
  headmount_contract_version text,
  headmount_contract_sha256 text,

  -- acuerdo de participacion
  agreement_signed boolean NOT NULL DEFAULT false,
  agreement_signed_at timestamptz,
  agreement_pdf_path text,
  agreement_signature_path text,
  agreement_version text,
  agreement_sha256 text,

  -- pago
  binance_id text,
  binance_confirmed boolean DEFAULT false,
  usdt_wallet text,
  payment_skipped boolean DEFAULT false,
  payment_submitted_at timestamptz,

  -- Train Them AI roster
  ttai_roster_status text
    CHECK (ttai_roster_status IN ('pending','added','duplicate','email_on_another_org','invalid','error')),
  ttai_roster_synced_at timestamptz,
  ttai_roster_error text,

  -- Train Them AI horas/estado
  ttai_status text,
  ttai_account_status text,
  ttai_quality numeric,
  ttai_uploaded_hours numeric,
  ttai_pending_hours numeric,
  ttai_rejected_hours numeric,
  ttai_last_sync_at timestamptz,

  -- compatibilidad Podio
  horas_aprobadas text NOT NULL DEFAULT '0',
  no_aprobadas text NOT NULL DEFAULT '0',
  flag text,
  prev_month text
);

COMMENT ON TABLE public.equipo_tier2 IS
  'Solicitudes del formulario Tier 2 (/aitrainer/registro). Se escribe solo por RPC.';
COMMENT ON COLUMN public.equipo_tier2.horas_aprobadas IS
  'Horas aprobadas del mes segun el ultimo sync de Train Them AI. Texto por compatibilidad con get_podio_equipo.';
COMMENT ON COLUMN public.equipo_tier2.form_token IS
  'Token de acceso del candidato. Solo lo devuelve tier2_start(); sin el no se puede escribir la fila.';

-- Indices y unicidad
CREATE UNIQUE INDEX IF NOT EXISTS equipo_tier2_form_token_key
  ON public.equipo_tier2 (form_token);
CREATE UNIQUE INDEX IF NOT EXISTS equipo_tier2_id_number_key
  ON public.equipo_tier2 (id_number);
CREATE UNIQUE INDEX IF NOT EXISTS equipo_tier2_email_lower_key
  ON public.equipo_tier2 (lower(email));
CREATE UNIQUE INDEX IF NOT EXISTS equipo_tier2_cedula_digits_key
  ON public.equipo_tier2 (public._crm_cedula_digits(id_number));

-- Trigger updated_at
CREATE OR REPLACE FUNCTION public.trg_equipo_tier2_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS equipo_tier2_updated_at ON public.equipo_tier2;
CREATE TRIGGER equipo_tier2_updated_at
  BEFORE UPDATE ON public.equipo_tier2
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_equipo_tier2_updated_at();

-- ---------------------------------------------------------------------------
-- 2. RLS
-- ---------------------------------------------------------------------------
ALTER TABLE public.equipo_tier2 ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS equipo_tier2_select_authenticated ON public.equipo_tier2;
CREATE POLICY equipo_tier2_select_authenticated
  ON public.equipo_tier2
  FOR SELECT TO authenticated
  USING (true);

-- anon no tiene politicas directas: todo pasa por los RPC SECURITY DEFINER.

-- ---------------------------------------------------------------------------
-- 3. RPCs
-- ---------------------------------------------------------------------------

-- 3.1 Lookup minimo por cedula (paso 0). No devuelve PII: solo si existe y
-- en que estado quedo, que es lo que la pantalla necesita para decidir si
-- reanudar, bloquear o seguir.
CREATE OR REPLACE FUNCTION public.tier2_lookup_by_cedula(p_id_number text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_digits text := public._crm_cedula_digits(p_id_number);
  v_row public.equipo_tier2%ROWTYPE;
BEGIN
  IF v_digits IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_cedula');
  END IF;

  SELECT * INTO v_row
  FROM public.equipo_tier2 e
  WHERE public._crm_cedula_digits(e.id_number) = v_digits
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', true, 'found', false);
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'found', true,
    'status', v_row.status,
    'headmount_propio', v_row.headmount_propio
  );
END;
$$;

-- 3.2 Alta / reanudacion. Crea la fila 'incomplete' o devuelve el token de la
-- fila incompleta existente. Nunca deja avanzar sobre una fila completa.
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
      'token', v_row.form_token
    );
  END IF;

  -- Email ocupado por otra cedula
  IF EXISTS (SELECT 1 FROM public.equipo_tier2 e WHERE lower(e.email) = v_email) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'email_taken');
  END IF;

  INSERT INTO public.equipo_tier2 (
    id_number, email, recruiter_id, reclutador_alias, supervisor,
    status, ttai_roster_status
  ) VALUES (
    btrim(p_id_number), v_email, p_recruiter_id,
    nullif(btrim(p_reclutador_alias), ''), nullif(btrim(p_supervisor), ''),
    'incomplete', 'pending'
  )
  RETURNING * INTO v_row;

  RETURN jsonb_build_object(
    'ok', true,
    'resume', false,
    'status', 'incomplete',
    'id', v_row.id,
    'token', v_row.form_token
  );
END;
$$;

-- 3.3 Actualizacion incremental. Solo escribe columnas de una lista blanca;
-- id_number, email, form_token, status y recruiter_id son inmutables desde el
-- cliente.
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
    user_agent = CASE WHEN p_data ? 'user_agent' THEN nullif(p_data->>'user_agent', '') ELSE user_agent END
  WHERE id = p_id AND form_token = p_token AND status = 'incomplete';

  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count = 0 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_or_locked');
  END IF;
  RETURN jsonb_build_object('ok', true);
END;
$$;

-- 3.4 Firma de documentos. p_document = 'comodato' | 'acuerdo'.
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
      headmount_contract_sha256 = nullif(btrim(p_sha256), '')
    WHERE id = p_id AND form_token = p_token AND status = 'incomplete';
  ELSE
    UPDATE public.equipo_tier2 SET
      agreement_signed = true,
      agreement_signed_at = coalesce(agreement_signed_at, now()),
      agreement_pdf_path = nullif(btrim(p_pdf_path), ''),
      agreement_signature_path = btrim(p_signature_path),
      agreement_version = nullif(btrim(p_version), ''),
      agreement_sha256 = nullif(btrim(p_sha256), '')
    WHERE id = p_id AND form_token = p_token AND status = 'incomplete';
  END IF;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count = 0 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_or_locked');
  END IF;
  RETURN jsonb_build_object('ok', true);
END;
$$;

-- 3.5 Cierre. Exige lo minimo para que la solicitud sea util.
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
         submitted_at = now()
   WHERE id = v_row.id;

  RETURN jsonb_build_object('ok', true);
END;
$$;

-- 3.6 Estado para la pantalla final y el reintento del roster.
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
    'headmount_propio', v_row.headmount_propio,
    'headmount_contract_signed', v_row.headmount_contract_signed,
    'agreement_signed', v_row.agreement_signed,
    'agreement_pdf_path', v_row.agreement_pdf_path,
    'headmount_contract_pdf_path', v_row.headmount_contract_pdf_path,
    'payment_skipped', v_row.payment_skipped,
    'ttai_roster_status', v_row.ttai_roster_status,
    'ttai_roster_error', v_row.ttai_roster_error
  );
END;
$$;

-- 3.7 Permisos
GRANT EXECUTE ON FUNCTION public.tier2_lookup_by_cedula(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tier2_start(text, text, uuid, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tier2_update(uuid, uuid, jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tier2_sign_document(uuid, uuid, text, text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tier2_finalize(uuid, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tier2_status(uuid, uuid) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Storage: bucket privado de documentos
-- ---------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('tier2_documents','tier2_documents', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS tier2_documents_insert ON storage.objects;
CREATE POLICY tier2_documents_insert
  ON storage.objects FOR INSERT TO anon, authenticated
  WITH CHECK (bucket_id = 'tier2_documents');

DROP POLICY IF EXISTS tier2_documents_read_authenticated ON storage.objects;
CREATE POLICY tier2_documents_read_authenticated
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'tier2_documents');

-- ---------------------------------------------------------------------------
-- 5. get_podio_equipo(): union Tier 1 + Tier 2
-- ---------------------------------------------------------------------------
-- Cambia el tipo de retorno (8 -> 12 columnas): CREATE OR REPLACE no puede
-- hacerlo, por eso DROP. El GRANT del final es obligatorio porque DROP
-- revoca privilegios.
--
-- `prev_month` en equipo_empowerlink puede existir como "PREV_MONTH" (creada
-- desde el Table Editor con comillas). Se replica la deteccion dinamica de la
-- migracion 20240101000041 para no leer una columna siempre NULL.
DROP FUNCTION IF EXISTS public.get_podio_equipo();

DO $migration$
DECLARE
  v_col text;
BEGIN
  SELECT c.column_name INTO v_col
  FROM information_schema.columns c
  WHERE c.table_schema = 'public'
    AND c.table_name   = 'equipo_empowerlink'
    AND lower(c.column_name) = 'prev_month'
  ORDER BY (c.column_name = 'prev_month') DESC
  LIMIT 1;

  IF v_col IS NULL THEN
    ALTER TABLE public.equipo_empowerlink ADD COLUMN prev_month text;
    v_col := 'prev_month';
  END IF;

  EXECUTE format($fmt$
    CREATE OR REPLACE FUNCTION public.get_podio_equipo()
    RETURNS TABLE (
      nombre          text,
      horas_aprobadas text,
      no_aprobadas    text,
      supervisor      text,
      flag            text,
      suppervisot_id  uuid,
      updated_at      timestamptz,
      prev_month      text,
      tier            int,
      email           text,
      miembro_key     text,
      headmount_propio boolean
    )
    LANGUAGE sql
    SECURITY DEFINER
    SET search_path = public
    AS $body$
      SELECT
        e.nombre,
        e.horas_aprobadas,
        e.no_aprobadas,
        e.supervisor,
        e.flag,
        e.suppervisot_id,
        e.updated_at,
        e.%I AS prev_month,
        1 AS tier,
        e.email,
        't1:' || coalesce(e.id::text, e.nombre) AS miembro_key,
        false AS headmount_propio
      FROM public.equipo_empowerlink e
      WHERE COALESCE(e.origen, 'equipo') <> 'apply'

      UNION ALL

      SELECT
        coalesce(t.full_name, t.email) AS nombre,
        t.horas_aprobadas,
        t.no_aprobadas,
        coalesce(t.supervisor, t.reclutador_alias) AS supervisor,
        t.flag,
        t.recruiter_id AS suppervisot_id,
        t.updated_at,
        t.prev_month,
        2 AS tier,
        t.email,
        't2:' || t.id::text AS miembro_key,
        t.headmount_propio
      FROM public.equipo_tier2 t
      WHERE t.status = 'complete';
    $body$;
  $fmt$, v_col);
END
$migration$;

GRANT EXECUTE ON FUNCTION public.get_podio_equipo() TO anon, authenticated;
