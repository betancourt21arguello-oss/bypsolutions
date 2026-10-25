-- ============================================================================
-- FIX 2026-10-25 (parte 2): create_recruit_initial sin referido explotaba.
--
-- El camino "sin referido" usaba:
--   INSERT ... ON CONFLICT (id_number) DO UPDATE SET email = EXCLUDED.email
-- pero en produccion NO existe un indice unico sobre recruits.id_number
-- (y no puede crearse: hay duplicados historicos, ej. '30595761' x3,
-- 'v-18629133' x2). Resultado en el apply con ?reclutador=...:
--
--   ERROR 42P10: there is no unique or exclusion constraint matching the
--   ON CONFLICT specification
--
-- Fix: upsert explicito (SELECT y luego UPDATE/INSERT) usando la misma
-- normalizacion de cedula que usa sign_headmount_contract
-- (public._crm_cedula_digits), que absorbe 'V-12345678' vs 'v12345678'.
-- El comportamiento esperado (reusar la fila si la cedula ya existe y
-- actualizar su email) queda identico, sin depender de un indice unico.
-- Idempotente.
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
  v_digits text;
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
    -- Sin referido: alta normal en recruits (comportamiento original),
    -- pero SIN ON CONFLICT: se reusa la fila si la cedula ya existe.
    v_digits := public._crm_cedula_digits(p_id_number);

    IF v_digits IS NOT NULL THEN
      SELECT r.id
        INTO v_id
        FROM public.recruits r
       WHERE public._crm_cedula_digits(r.id_number) = v_digits
         AND r.id_number IS NOT NULL
         AND btrim(r.id_number) <> ''
       ORDER BY r.created_at ASC
       LIMIT 1;
    END IF;

    IF v_id IS NULL THEN
      -- Nota: full_name y phone_model son NOT NULL en produccion (sin
      -- default) y el nombre/telefono puede no conocerse todavia. Placeholders
      -- ('Pendiente' / 'unknown', el mismo default que usa submit_application);
      -- update_recruit_personal_data los sobrescribe en el paso 6 del
      -- formulario con los datos reales.
      INSERT INTO public.recruits (full_name, phone_model, id_number, email, recruiter_id, empowerlink_registration_status)
      VALUES ('Pendiente', 'unknown', p_id_number, p_email, p_recruiter_id, 'not_requested')
      RETURNING id INTO v_id;
    ELSE
      -- Igual que el DO UPDATE original: el email nuevo gana si trae algo.
      UPDATE public.recruits
         SET email = COALESCE(NULLIF(btrim(p_email), ''), email),
             recruiter_id = COALESCE(recruiter_id, p_recruiter_id)
       WHERE id = v_id;
    END IF;
  END IF;

  RETURN v_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_recruit_initial(text, text, uuid, uuid, text) TO anon, authenticated;
