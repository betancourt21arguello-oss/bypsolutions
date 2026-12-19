-- Include the candidate's general address in the supervisor onboarding RPC so the
-- shipment workflow can prefill and verify all recipient details.
DROP FUNCTION IF EXISTS public.get_onboarding_equipo(text);

CREATE FUNCTION public.get_onboarding_equipo(p_supervisor_id text)
RETURNS TABLE (
  nombre            text,
  flag              text,
  participante_id   text,
  recruit_id        uuid,
  email             text,
  id_number         text,
  whatsapp          text,
  address           text,
  estado            text,
  municipio         text,
  parroquia         text,
  zoom_office       text,
  origen            text,
  inactivados       boolean,
  contrato_firmado_at timestamptz,
  decision          text,
  shipping_mode     text,
  decided_at        timestamptz,
  minute_status     text,
  minute_email      text,
  minute_created_at timestamptz,
  minute_error      text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid  uuid := auth.uid();
  v_is_admin boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'No autenticado';
  END IF;

  IF NOT public._onboarding_es_supervisor_o_admin() THEN
    RAISE EXCEPTION 'Solo supervisores y admins pueden ver el onboarding';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.recruiters r WHERE r.id = v_uid AND r.role = 'admin'
  ) INTO v_is_admin;

  IF NOT v_is_admin AND v_uid::text <> btrim(coalesce(p_supervisor_id, '')) THEN
    RAISE EXCEPTION 'Solo puedes ver tu propio equipo';
  END IF;

  RETURN QUERY
  SELECT
    e.nombre,
    e.flag,
    e.participante_id::text,
    r.id,
    r.email,
    r.id_number,
    r.whatsapp,
    r.address,
    r.estado,
    r.municipio,
    r.parroquia,
    r.zoom_office,
    COALESCE(e.origen, 'equipo')::text,
    COALESCE(e.inactivados, false),
    c.signed_at,
    d.decision,
    d.shipping_mode,
    d.decided_at,
    r.minute_status,
    r.minute_email,
    r.minute_created_at,
    r.minute_error
  FROM public.equipo_empowerlink e
  LEFT JOIN public.recruits r
    ON r.id::text = COALESCE(NULLIF(e.id::text, ''), e.participante_id::text)
  LEFT JOIN public.recruit_headmount_contracts c
    ON c.recruit_id = r.id
  LEFT JOIN public.recruit_headmount_decision d
    ON d.recruit_id = r.id
  WHERE e.suppervisot_id::text = btrim(coalesce(p_supervisor_id, ''))
    -- Eliminados: no salen en el portal.
    AND COALESCE(e.inactivados, false) = false
  ORDER BY e.nombre;
END;
$$;

COMMENT ON FUNCTION public.get_onboarding_equipo(text) IS
  'Filas del equipo del supervisor para la seccion Onboarding del portal: flag (firma/capacitacion), contrato firmado, decision de headmount y estado de Minute.';

REVOKE ALL ON FUNCTION public.get_onboarding_equipo(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_onboarding_equipo(text) TO authenticated;

