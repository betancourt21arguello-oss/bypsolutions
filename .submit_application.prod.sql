CREATE OR REPLACE FUNCTION public.submit_application(p_data jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$
