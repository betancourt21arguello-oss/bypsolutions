-- ============================================================================
-- Fix: "No se pudo aprobar el referido" en el portal del reclutador.
--
-- Causa raiz
-- ----------
-- `aprobar_referido` insertaba en public.recruits sin `phone_model`, pero esa
-- columna es NOT NULL y no tiene DEFAULT (ver 20240101000004 y el esquema
-- actual). Cualquier aprobacion fallaba con:
--     null value in column "phone_model" violates not-null constraint
-- y Postgres devolvia error al RPC, que el portal mostraba como "No se pudo
-- aprobar el referido".
--
-- El mismo INSERT tampoco cubria otros dos casos reales:
--   * `recruits_sinaprobar.full_name` puede ser NULL (create_recruit_initial
--     inserta NULL hasta que el candidato completa sus datos) y `recruits`
--     exige full_name NOT NULL.
--   * Si el candidato ya existia en `recruits` por cedula/whatsapp/email, el
--     INSERT podia chocar con la unicidad de id_number y perder el referido.
--
-- Que hace esta version
-- ---------------------
--   1. Rellena los NOT NULL con valores seguros ('unknown' / 'Sin nombre').
--   2. Resuelve el `recruiter_id` a partir del alias `reclutador`.
--   3. Si ya hay un recruit (mismo id, cedula, whatsapp o email) lo ACTUALIZA
--      con los datos del referido en vez de descartar la aprobacion.
--   4. Usa ON CONFLICT DO NOTHING para que una carrera con otra aprobacion no
--      rompa la transaccion.
--   5. Marca la fila de recruits_sinaprobar como 'approved'.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.aprobar_referido(p_id UUID)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_rec          public.recruits_sinaprobar%ROWTYPE;
  v_existing_id  uuid;
  v_recruiter_id uuid;
  v_id_number    text;
BEGIN
  SELECT *
    INTO v_rec
    FROM public.recruits_sinaprobar
   WHERE id = p_id
     AND status = 'pending'
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  -- Alias -> recruiters.id, para que el recluta aprobado quede en el equipo
  -- del reclutador que lo refirio.
  IF v_rec.reclutador IS NOT NULL THEN
    SELECT r.id
      INTO v_recruiter_id
      FROM public.recruiters r
     WHERE lower(r.alias) = lower(btrim(v_rec.reclutador))
     LIMIT 1;
  END IF;

  -- ON CONFLICT sin target: cubre el PK y cualquier otro UNIQUE presente en
  -- la base (por ejemplo recruits_id_number_unique).
  INSERT INTO public.recruits (
    id,
    full_name,
    phone_model,
    whatsapp,
    email,
    id_number,
    referred_by,
    refer_id,
    recruiter_id,
    empowerlink_registration_status,
    status,
    origen
  )
  VALUES (
    v_rec.id,
    COALESCE(NULLIF(btrim(v_rec.full_name), ''), 'Sin nombre'),
    'unknown',
    v_rec.whatsapp,
    v_rec.email,
    v_rec.id_number,
    v_rec.referred_by,
    v_rec.refer_id::text,
    v_recruiter_id,
    'not_requested',
    'new',
    'apply'
  )
  ON CONFLICT DO NOTHING;

  -- Si el INSERT se salto por conflicto, se busca la fila que ya existia para
  -- fusionarle los datos del referido. Se prefiere el id exacto del pendiente.
  SELECT r.id
    INTO v_existing_id
    FROM public.recruits r
   WHERE r.id = v_rec.id
      OR (v_rec.id_number IS NOT NULL AND r.id_number = v_rec.id_number)
      OR (v_rec.whatsapp IS NOT NULL AND r.whatsapp = v_rec.whatsapp)
      OR (v_rec.email IS NOT NULL AND lower(r.email) = lower(btrim(v_rec.email)))
   ORDER BY (r.id = v_rec.id) DESC
   LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    -- Solo se pisa la cedula si no pertenece ya a otra fila: asi un merge por
    -- email/whatsapp no choca con el UNIQUE de id_number.
    v_id_number := CASE
      WHEN v_rec.id_number IS NOT NULL
       AND NOT EXISTS (
         SELECT 1
           FROM public.recruits x
          WHERE x.id_number = v_rec.id_number
            AND x.id <> v_existing_id
       )
      THEN v_rec.id_number
      ELSE NULL
    END;

    UPDATE public.recruits
       SET full_name    = COALESCE(NULLIF(btrim(v_rec.full_name), ''), full_name),
           whatsapp     = COALESCE(v_rec.whatsapp, whatsapp),
           email        = COALESCE(v_rec.email, email),
           id_number    = COALESCE(v_id_number, id_number),
           referred_by  = COALESCE(v_rec.referred_by, referred_by),
           refer_id     = COALESCE(v_rec.refer_id::text, refer_id),
           recruiter_id = COALESCE(recruiter_id, v_recruiter_id)
     WHERE id = v_existing_id;
  END IF;

  UPDATE public.recruits_sinaprobar
     SET status = 'approved'
   WHERE id = p_id;

  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.aprobar_referido(uuid) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- Rechazar: devolver el resultado real (antes decia true aunque no existiera).
-- Se conserva el DELETE para que el pendiente desaparezca de la lista.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rechazar_referido(p_id UUID)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_deleted integer;
BEGIN
  DELETE FROM public.recruits_sinaprobar
   WHERE id = p_id
     AND status = 'pending';

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted > 0;
END;
$$;

GRANT EXECUTE ON FUNCTION public.rechazar_referido(uuid) TO anon, authenticated;
