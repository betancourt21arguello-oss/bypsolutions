-- ============================================================================
-- Migration: create_recruit_initial soporta referido y reclutador
--
-- Cuando se pasa p_referido (UUID de un recruit existente en tabla recruits),
-- el nuevo recluta se inserta en recruits_sinaprobar (pendiente de aprobacion
-- del supervisor) en lugar de recruits directamente.
--
-- p_reclutador: alias del supervisor (ej. 'carian', 'doris', 'francisco')
-- p_referido:   UUID del miembro que hizo el referido (de la tabla recruits)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.create_recruit_initial(
  p_id_number text,
  p_email text,
  p_recruiter_id uuid DEFAULT NULL,
  p_referido uuid DEFAULT NULL,
  p_reclutador text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_id uuid;
  v_referred_by text;
BEGIN
  -- Resolver nombre de quien refiere (para mostrar "referido por" en el portal)
  IF p_referido IS NOT NULL THEN
    SELECT full_name INTO v_referred_by
    FROM public.recruits
    WHERE id = p_referido
    LIMIT 1;
  END IF;

  -- Si hay referido, el recluta queda pendiente en recruits_sinaprobar
  IF p_referido IS NOT NULL THEN
    INSERT INTO public.recruits_sinaprobar (
      id, full_name, whatsapp, email, id_number, refer_id, referred_by, reclutador, status
    )
    VALUES (
      gen_random_uuid(), NULL, NULL, p_email, p_id_number, p_referido,
      v_referred_by, COALESCE(p_reclutador, 'daniela'), 'pending'
    )
    RETURNING id INTO v_id;
  ELSE
    -- Sin referido: insercion normal en tabla recruits (comportamiento original)
    INSERT INTO public.recruits (id_number, email, recruiter_id, empowerlink_registration_status)
    VALUES (p_id_number, p_email, p_recruiter_id, 'not_requested')
    ON CONFLICT (id_number) DO UPDATE SET email = EXCLUDED.email
    RETURNING id INTO v_id;
  END IF;

  RETURN v_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_recruit_initial(text, text, uuid, uuid, text) TO anon, authenticated;