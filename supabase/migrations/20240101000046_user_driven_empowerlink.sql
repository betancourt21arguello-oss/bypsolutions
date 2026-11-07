-- ============================================================================
-- Migration: el registro de la cuenta EmpowerLink pasa a ser 100% del usuario
-- ----------------------------------------------------------------------------
-- Hasta ahora la cuenta se creaba por script: un trigger AFTER INSERT pedia
-- la fila a GitHub Actions y un worker de Playwright automatizaba el portal
-- (validacion.html -> registro.html) con los datos que recogio el formulario de
-- ByP. Eso queda obsoleto: el portal ahora se abre embebido en el dominio de
-- ByP (proxy /empowerlink/*, ver functions/empowerlink), el propio usuario lo
-- llena y el navegador nos confirma el alta con un postMessage que termina
-- llamando a mark_empowerlink_account_created().
--
-- Esta migracion:
--   1. Desconecta y borra el flujo automatico (triggers, pg_cron, funciones).
--   2. Redirige las filas 'pending' a 'awaiting_user_form' para que nadie
--      quede varado con un estado que ya nadie va a procesar.
--   3. Cambia submit_application() para que nazca en 'awaiting_user_form'.
--   4. Anade el RPC con el que el navegador cierra el alta.
-- Idempotente: se puede aplicar mas de veces sin efectos secundarios.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Desconectar el flujo automatico.
-- ----------------------------------------------------------------------------

DROP TRIGGER IF EXISTS trg_dispatch_empowerlink_ins ON public.recruits;
DROP TRIGGER IF EXISTS trg_dispatch_empowerlink_upd ON public.recruits;

-- El respaldo de pg_cron. unschedule lanza si el job no existe (p.ej. en una
-- base donde nunca se aplico la 00045), asi que se absorbe el error.
DO $$
BEGIN
  PERFORM cron.unschedule('empowerlink-fallback-dispatch');
EXCEPTION
  WHEN OTHERS THEN NULL;
END;
$$;

DROP FUNCTION IF EXISTS public.dispatch_empowerlink_registration();
DROP FUNCTION IF EXISTS public.empowerlink_fallback_dispatch();

-- ----------------------------------------------------------------------------
-- 2. Nadie queda varado en un estado que ya nadie consume.
--    'pending' solo significaba "el worker de Playwright tiene trabajo aqui".
--    Las filas que esperaban ahi ahora esperan al usuario, igual que las nuevas.
-- ----------------------------------------------------------------------------
UPDATE public.recruits
   SET empowerlink_registration_status = 'awaiting_user_form'
 WHERE empowerlink_registration_status = 'pending';

-- ----------------------------------------------------------------------------
-- 3. submit_application(): el alta nace esperando al usuario, no al worker.
--    Todo lo demas (consentimientos, org derivado del Sup_URL del recruiter,
--    flags de dispositivo) se mantiene igual.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_application(p_data jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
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
    empowerlink_commitment_accepted, empowerlink_registration_status,
    empowerlink_registration_org, created_at
  ) VALUES (
    NULLIF(COALESCE(p_data->>'full_name', p_data->>'fullName'), ''),
    COALESCE(NULLIF(COALESCE(p_data->>'phone_model', p_data->>'phoneModel'), ''), 'unknown'),
    NULLIF(p_data->>'id_number', ''),
    NULLIF(p_data->>'whatsapp', ''),
    NULLIF(p_data->>'email', ''),
    NULLIF(p_data->>'birth_date', '')::date,
    COALESCE((p_data->>'adult_confirmed')::boolean, false),
    NULLIF(p_data->>'address', ''),
    -- OJO: con '->' (jsonb), no con '->>' (text). La columna es JSONB y
    -- compararla contra 'null'::jsonb con un text revienta el INSERT con
    -- "operator does not exist: text = jsonb".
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
    CASE
      WHEN COALESCE((p_data->>'adult_confirmed')::boolean, false)
       AND COALESCE((p_data->>'empowerlink_consent_accepted')::boolean, false)
       AND COALESCE((p_data->>'empowerlink_commitment_accepted')::boolean, false)
        THEN 'awaiting_user_form'
      ELSE 'needs-review'
    END,
    v_empower_org,
    now()
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_application(jsonb) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4. Cierre del alta desde el navegador.
-- ----------------------------------------------------------------------------
-- Lo llama el paso 5 del formulario (/aitrainer/apply/) cuando el bridge del
-- proxy /empowerlink/* confirma que #msg quedo en estado 'ok' dentro de
-- registro.html, es decir: la cuenta de Supabase Auth en EmpowerLink ya fue
-- creada. A partir de ahi el pipeline de ByP tiene su fuente de verdad.
--
-- Es SECURITY DEFINER y por eso NO se le concede UPDATE a anon sobre la
-- tabla: el unico camino para escribir esas columnas es este RPC, que ademas
-- solo toca una fila y solo si esta en el estado esperado.
--
-- Idempotente: si el alta ya estaba hecha, devuelve lo que hay sin reescribir.
-- Asi el usuario puede recargar la pagina y el bridge volver a disparar.
-- ----------------------------------------------------------------------------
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
BEGIN
  PERFORM set_config('row_security', 'off', true);

  SELECT r.empowerlink_registration_status, r.empowerlink_account_created_at
    INTO v_status, v_created_at
    FROM public.recruits r
   WHERE r.id = p_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No existe la solicitud indicada.';
  END IF;

  -- Reintento del mismo navegador: no es un error, devolvemos lo que hay.
  IF v_created_at IS NOT NULL THEN
    RETURN QUERY
      SELECT r.empowerlink_account_created_at, r.empowerlink_email_sent_at
        FROM public.recruits r WHERE r.id = p_id;
    RETURN;
  END IF;

  IF v_status <> 'awaiting_user_form' THEN
    RAISE EXCEPTION 'La solicitud no esta esperando el registro del usuario (estado actual: %).', v_status;
  END IF;

  UPDATE public.recruits r
     SET r.empowerlink_account_created_at  = now(),
         r.empowerlink_email_sent_at       = CASE WHEN p_email_sent THEN now() ELSE NULL END,
         r.empowerlink_registration_status = 'created',
         r.empowerlink_registration_error  = NULL
   WHERE r.id = p_id;

  RETURN QUERY
    SELECT r.empowerlink_account_created_at, r.empowerlink_email_sent_at
      FROM public.recruits r WHERE r.id = p_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.mark_empowerlink_account_created(uuid, boolean) TO anon, authenticated;
