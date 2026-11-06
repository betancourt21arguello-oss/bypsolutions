-- ============================================================================
-- Referidos sin aprobar: sin duplicados y aprobacion en un solo clic.
--
-- Causa de los duplicados
-- -----------------------
-- `create_recruit_initial` insertaba una fila nueva en
-- `public.recruits_sinaprobar` cada vez que el candidato volvia a abrir el
-- formulario con su enlace de referido. Como el pendiente no vive en
-- `public.recruits`, los lookups del paso 0 (`get_recruit_by_cedula` /
-- `get_recruit_by_email`) no lo encontraban y el flujo lo trataba como nuevo:
-- cada intento generaba otro pendiente con otro UUID. Al completar los datos,
-- todos los intentos quedaban con el mismo nombre y telefono (ver captura de
-- "Referidos sin aprobar" con 5 filas iguales).
--
-- Que hace esta migracion
-- -----------------------
--   1. Limpia los duplicados que ya existen (misma cedula/correo/telefono).
--   2. Crea indices UNIQUE parciales para que no puedan volver a crearse.
--   3. `create_recruit_initial` reutiliza el pendiente existente (y tambien un
--      recluta ya existente) en vez de insertar otra fila.
--   4. `aprobar_referido` es idempotente y, al aprobar una fila, aprueba sus
--      duplicados pendientes: un clic resuelve el grupo completo.
--   5. `rechazar_referido` borra tambien los duplicados del mismo grupo.
--   6. `get_recruits_sinaprobar` devuelve `id_number` y deduplica por si acaso
--      quedara data vieja sin indexar.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) Limpieza de duplicados existentes
-- ----------------------------------------------------------------------------
-- Antes de borrar, se completa la cedula de los pendientes que no la tengan
-- usando otro pendiente del mismo correo. Asi el criterio de identidad fuerte
-- (cedula) aplica a todos.
UPDATE public.recruits_sinaprobar s
   SET id_number = x.id_number
  FROM (
    SELECT lower(btrim(email)) AS email,
           min(id_number)      AS id_number
      FROM public.recruits_sinaprobar
     WHERE status = 'pending'
       AND id_number IS NOT NULL
       AND email IS NOT NULL
       AND btrim(email) <> ''
     GROUP BY lower(btrim(email))
  ) x
 WHERE s.status = 'pending'
   AND (s.id_number IS NULL OR btrim(s.id_number) = '')
   AND s.email IS NOT NULL
   AND lower(btrim(s.email)) = x.email;

-- Se conserva la fila mas completa (nombre, whatsapp, correo) y, entre
-- empates, la mas reciente. La identidad se resuelve por cedula -> correo ->
-- whatsapp; si no hay ninguno de los tres, por id (no se fusiona a ciegas).
WITH pending_keyed AS (
  SELECT
    s.id,
    coalesce(
      'c:' || public._crm_cedula_digits(s.id_number),
      'e:' || nullif(lower(btrim(s.email)), ''),
      'w:' || nullif(regexp_replace(coalesce(s.whatsapp, ''), '[^0-9]', '', 'g'), ''),
      'i:' || s.id::text
    ) AS identidad,
    (s.full_name IS NOT NULL AND btrim(s.full_name) <> '') AS tiene_nombre,
    (s.whatsapp IS NOT NULL AND btrim(s.whatsapp) <> '')    AS tiene_whatsapp,
    (s.email IS NOT NULL AND btrim(s.email) <> '')          AS tiene_email,
    s.created_at
  FROM public.recruits_sinaprobar s
  WHERE s.status = 'pending'
),
ranked AS (
  SELECT
    id,
    row_number() OVER (
      PARTITION BY identidad
      ORDER BY (tiene_nombre::int + tiene_whatsapp::int + tiene_email::int) DESC,
               created_at DESC NULLS LAST,
               id
    ) AS rn
  FROM pending_keyed
)
DELETE FROM public.recruits_sinaprobar s
USING ranked r
WHERE s.id = r.id
  AND r.rn > 1;

-- Segundo pase por correo: cubre el caso de dos filas con cedulas escritas
-- distinto (o una sin cedula) pero el mismo correo. Sin esto, el indice UNIQUE
-- de correo fallaria al crearse.
WITH keyed AS (
  SELECT
    s.id,
    lower(btrim(s.email)) AS identidad,
    ((s.id_number IS NOT NULL AND btrim(s.id_number) <> '')::int
     + (s.full_name IS NOT NULL AND btrim(s.full_name) <> '')::int
     + (s.whatsapp IS NOT NULL AND btrim(s.whatsapp) <> '')::int) AS completitud,
    s.created_at
  FROM public.recruits_sinaprobar s
  WHERE s.status = 'pending'
    AND s.email IS NOT NULL
    AND btrim(s.email) <> ''
),
ranked AS (
  SELECT
    id,
    row_number() OVER (
      PARTITION BY identidad
      ORDER BY completitud DESC, created_at DESC NULLS LAST, id
    ) AS rn
  FROM keyed
)
DELETE FROM public.recruits_sinaprobar s
USING ranked r
WHERE s.id = r.id
  AND r.rn > 1;

-- ----------------------------------------------------------------------------
-- 2) Candados para que no vuelvan a nacer duplicados
-- ----------------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS uq_recruits_sinaprobar_pending_email
  ON public.recruits_sinaprobar (lower(btrim(email)))
  WHERE status = 'pending'
    AND email IS NOT NULL
    AND btrim(email) <> '';

CREATE UNIQUE INDEX IF NOT EXISTS uq_recruits_sinaprobar_pending_cedula
  ON public.recruits_sinaprobar (public._crm_cedula_digits(id_number))
  WHERE status = 'pending'
    AND public._crm_cedula_digits(id_number) IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 3) Listado: agrega id_number y deduplica como segunda linea de defensa
-- ----------------------------------------------------------------------------
-- Cambia el tipo de retorno (nueva columna), por eso hay que eliminar la
-- version anterior antes de crearla.
DROP FUNCTION IF EXISTS public.get_recruits_sinaprobar(text);

CREATE OR REPLACE FUNCTION public.get_recruits_sinaprobar(p_reclutador TEXT DEFAULT NULL)
RETURNS TABLE (
  id            UUID,
  full_name     TEXT,
  whatsapp      TEXT,
  email         TEXT,
  id_number     TEXT,
  referred_by   TEXT,
  reclutador    TEXT,
  created_at    TIMESTAMPTZ
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH pend AS (
    SELECT
      s.id,
      s.full_name,
      s.whatsapp,
      s.email,
      s.id_number,
      s.referred_by,
      s.reclutador,
      s.created_at,
      coalesce(
        'c:' || public._crm_cedula_digits(s.id_number),
        'e:' || nullif(lower(btrim(s.email)), ''),
        'w:' || nullif(regexp_replace(coalesce(s.whatsapp, ''), '[^0-9]', '', 'g'), ''),
        'i:' || s.id::text
      ) AS identidad
    FROM public.recruits_sinaprobar s
    WHERE s.status = 'pending'
      AND (p_reclutador IS NULL OR s.reclutador = p_reclutador)
  ),
  dedup AS (
    SELECT DISTINCT ON (p.identidad)
      p.id,
      p.full_name,
      p.whatsapp,
      p.email,
      p.id_number,
      p.referred_by,
      p.reclutador,
      p.created_at
    FROM pend p
    ORDER BY p.identidad,
             (p.full_name IS NOT NULL AND btrim(p.full_name) <> '') DESC,
             (p.whatsapp IS NOT NULL AND btrim(p.whatsapp) <> '') DESC,
             p.created_at DESC NULLS LAST
  )
  SELECT d.id, d.full_name, d.whatsapp, d.email, d.id_number, d.referred_by, d.reclutador, d.created_at
  FROM dedup d
  ORDER BY d.created_at DESC NULLS LAST;
$$;

GRANT EXECUTE ON FUNCTION public.get_recruits_sinaprobar(text) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4) Crear reclutado inicial: idempotente
-- ----------------------------------------------------------------------------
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
  v_id          uuid;
  v_referred_by text;
  v_cedula      text := public._crm_cedula_digits(p_id_number);
  v_email       text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_reclutador  text := nullif(btrim(coalesce(p_reclutador, '')), '');
BEGIN
  -- Serializa dos envios simultaneos de la misma persona: el segundo espera
  -- aqui y luego reutiliza la fila del primero.
  PERFORM pg_advisory_xact_lock(
    hashtextextended(coalesce(v_cedula, '') || '|' || coalesce(v_email, ''), 0)
  );

  IF p_referido IS NOT NULL THEN
    SELECT full_name
      INTO v_referred_by
      FROM public.recruits
     WHERE id = p_referido
     LIMIT 1;
  END IF;

  -- 1) Si la persona ya es recluta, no se crea nada: se devuelve su id para
  -- que el flujo continue sobre la fila existente.
  SELECT r.id
    INTO v_id
    FROM public.recruits r
   WHERE (v_cedula IS NOT NULL AND public._crm_cedula_digits(r.id_number) = v_cedula)
      OR (v_email IS NOT NULL AND lower(btrim(r.email)) = v_email)
   ORDER BY (v_cedula IS NOT NULL AND public._crm_cedula_digits(r.id_number) = v_cedula) DESC,
            (v_email IS NOT NULL AND lower(btrim(r.email)) = v_email) DESC,
            r.created_at DESC NULLS LAST
   LIMIT 1;

  IF v_id IS NOT NULL THEN
    -- La persona ya es recluta. Si quedo un pendiente viejo con sus datos, se
    -- cierra para que el supervisor no vea un "referido sin aprobar" duplicado.
    UPDATE public.recruits_sinaprobar s
       SET status = 'approved'
     WHERE s.status = 'pending'
       AND (
         (v_cedula IS NOT NULL AND public._crm_cedula_digits(s.id_number) = v_cedula)
         OR (v_email IS NOT NULL AND lower(btrim(s.email)) = v_email)
       );

    RETURN v_id;
  END IF;

  -- 2) Con referido: reutilizar el pendiente existente (misma cedula o correo)
  -- en lugar de acumular otro registro identico.
  IF p_referido IS NOT NULL THEN
    SELECT s.id
      INTO v_id
      FROM public.recruits_sinaprobar s
     WHERE s.status = 'pending'
       AND (
         (v_cedula IS NOT NULL AND public._crm_cedula_digits(s.id_number) = v_cedula)
         OR (v_email IS NOT NULL AND lower(btrim(s.email)) = v_email)
       )
     ORDER BY (v_cedula IS NOT NULL AND public._crm_cedula_digits(s.id_number) = v_cedula) DESC,
              s.created_at DESC NULLS LAST
     LIMIT 1;

    IF v_id IS NOT NULL THEN
      BEGIN
        UPDATE public.recruits_sinaprobar
           SET email       = CASE WHEN email IS NULL OR btrim(email) = '' THEN v_email ELSE email END,
               id_number   = CASE WHEN id_number IS NULL OR btrim(id_number) = '' THEN p_id_number ELSE id_number END,
               refer_id    = COALESCE(refer_id, p_referido),
               referred_by = COALESCE(referred_by, v_referred_by),
               reclutador  = COALESCE(nullif(btrim(reclutador), ''), v_reclutador)
         WHERE id = v_id;
      EXCEPTION WHEN unique_violation THEN
        -- El correo o la cedula ya pertenecen a otro pendiente: se conservan
        -- los datos actuales y solo se completa la referencia.
        UPDATE public.recruits_sinaprobar
           SET refer_id    = COALESCE(refer_id, p_referido),
               referred_by = COALESCE(referred_by, v_referred_by),
               reclutador  = COALESCE(nullif(btrim(reclutador), ''), v_reclutador)
         WHERE id = v_id;
      END;

      RETURN v_id;
    END IF;

    BEGIN
      INSERT INTO public.recruits_sinaprobar (
        id, full_name, whatsapp, email, id_number, refer_id, referred_by, reclutador, status
      )
      VALUES (
        gen_random_uuid(), NULL, NULL, p_email, p_id_number, p_referido,
        v_referred_by, COALESCE(v_reclutador, 'daniela'), 'pending'
      )
      RETURNING id INTO v_id;
    EXCEPTION WHEN unique_violation THEN
      -- Carrera con otra peticion: se queda con la fila que gano.
      SELECT s.id
        INTO v_id
        FROM public.recruits_sinaprobar s
       WHERE s.status = 'pending'
         AND (
           (v_cedula IS NOT NULL AND public._crm_cedula_digits(s.id_number) = v_cedula)
           OR (v_email IS NOT NULL AND lower(btrim(s.email)) = v_email)
         )
       ORDER BY s.created_at DESC NULLS LAST
       LIMIT 1;

      IF v_id IS NULL THEN
        RAISE;
      END IF;
    END;

    RETURN v_id;
  END IF;

  -- 3) Sin referido: comportamiento original, pero con los NOT NULL que exige
  -- `recruits` y reutilizando la fila si otra peticion se adelanto.
  BEGIN
    INSERT INTO public.recruits (
      id_number, email, recruiter_id, full_name, phone_model,
      empowerlink_registration_status, status, origen
    )
    VALUES (
      p_id_number, p_email, p_recruiter_id, 'Sin nombre', 'unknown',
      'not_requested', 'new', 'apply'
    )
    RETURNING id INTO v_id;
  EXCEPTION WHEN unique_violation THEN
    SELECT r.id
      INTO v_id
      FROM public.recruits r
     WHERE (v_cedula IS NOT NULL AND public._crm_cedula_digits(r.id_number) = v_cedula)
        OR (v_email IS NOT NULL AND lower(btrim(r.email)) = v_email)
     ORDER BY r.created_at DESC NULLS LAST
     LIMIT 1;

    IF v_id IS NULL THEN
      RAISE;
    END IF;
  END;

  RETURN v_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_recruit_initial(text, text, uuid, uuid, text) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 5) Guardar datos personales sin borrar la referencia
-- ----------------------------------------------------------------------------
-- La version 00069 pisaba `referred_by` y `refer_id` con NULL cuando el
-- llamador no los enviaba. El flujo del portal no los envia (los puso
-- `create_recruit_initial`), asi que el referido quedaba sin "Ref: ...".
-- COALESCE conserva el valor ya guardado.
CREATE OR REPLACE FUNCTION public.update_recruit_personal_data(
  p_id uuid,
  p_full_name text,
  p_birth_date date,
  p_adult_confirmed boolean,
  p_address text,
  p_estado text,
  p_municipio text,
  p_parroquia text,
  p_zoom_office text,
  p_environment_type text,
  p_business_name text DEFAULT NULL,
  p_whatsapp text DEFAULT NULL,
  p_referred_by text DEFAULT NULL,
  p_refer_id uuid DEFAULT NULL,
  p_device_brand text DEFAULT NULL,
  p_detected_device_model text DEFAULT NULL,
  p_device_platform text DEFAULT NULL,
  p_device_detection_source text DEFAULT NULL,
  p_device_verification text DEFAULT NULL,
  p_phone_model text DEFAULT NULL,
  p_ip_address text DEFAULT NULL,
  p_user_agent text DEFAULT NULL,
  p_empowerlink_consent_accepted boolean DEFAULT false,
  p_empowerlink_commitment_accepted boolean DEFAULT false,
  p_empowerlink_consent_version text DEFAULT 'cookies-v4-a1'
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM set_config('row_security', 'off', true);

  UPDATE public.recruits
  SET
    full_name = p_full_name,
    birth_date = p_birth_date,
    adult_confirmed = p_adult_confirmed,
    address = p_address,
    estado = p_estado,
    municipio = p_municipio,
    parroquia = p_parroquia,
    zoom_office = p_zoom_office,
    environment_type = p_environment_type,
    business_name = p_business_name,
    whatsapp = p_whatsapp,
    referred_by = COALESCE(p_referred_by, referred_by),
    refer_id = COALESCE(p_refer_id::text, refer_id),
    device_brand = p_device_brand,
    detected_device_model = p_detected_device_model,
    device_platform = p_device_platform,
    device_detection_source = p_device_detection_source,
    device_verification = p_device_verification,
    phone_model = COALESCE(NULLIF(btrim(p_phone_model), ''), phone_model),
    ip_address = p_ip_address,
    user_agent = p_user_agent,
    empowerlink_consent_accepted = p_empowerlink_consent_accepted,
    empowerlink_commitment_accepted = p_empowerlink_commitment_accepted,
    empowerlink_consent_version = p_empowerlink_consent_version,
    updated_at = now()
  WHERE id = p_id;

  IF NOT FOUND THEN
    UPDATE public.recruits_sinaprobar
    SET
      full_name = p_full_name,
      whatsapp = p_whatsapp,
      referred_by = COALESCE(p_referred_by, referred_by),
      refer_id = COALESCE(p_refer_id, refer_id)
    WHERE id = p_id AND status = 'pending';
  END IF;

  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_recruit_personal_data(uuid, text, date, boolean, text, text, text, text, text, text, text, text, text, uuid, text, text, text, text, text, text, text, text, boolean, boolean, text) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 6) Aprobar: idempotente y resuelve el grupo de duplicados de una vez
-- ----------------------------------------------------------------------------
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
  v_cedula       text;
  v_email        text;
  v_whatsapp     text;
BEGIN
  SELECT *
    INTO v_rec
    FROM public.recruits_sinaprobar
   WHERE id = p_id
   FOR UPDATE;

  IF NOT FOUND THEN
    -- Idempotente: un doble clic o una aprobacion concurrente no debe mostrar
    -- "No se pudo aprobar". Solo es error si el recluta tampoco existe.
    RETURN EXISTS (SELECT 1 FROM public.recruits WHERE id = p_id);
  END IF;

  IF v_rec.status = 'rejected' THEN
    RETURN false;
  END IF;

  IF v_rec.status = 'approved' THEN
    RETURN true;
  END IF;

  v_cedula   := public._crm_cedula_digits(v_rec.id_number);
  v_email    := nullif(lower(btrim(v_rec.email)), '');
  v_whatsapp := nullif(regexp_replace(coalesce(v_rec.whatsapp, ''), '[^0-9]', '', 'g'), '');

  -- Alias -> recruiters.id, para que el recluta aprobado quede en el equipo
  -- del reclutador que lo refirio.
  IF v_rec.reclutador IS NOT NULL THEN
    SELECT r.id
      INTO v_recruiter_id
      FROM public.recruiters r
     WHERE lower(r.alias) = lower(btrim(v_rec.reclutador))
     LIMIT 1;
  END IF;

  -- ON CONFLICT sin target: cubre el PK y cualquier UNIQUE de `recruits`.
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
      OR (v_cedula IS NOT NULL AND public._crm_cedula_digits(r.id_number) = v_cedula)
      OR (v_email IS NOT NULL AND lower(btrim(r.email)) = v_email)
      OR (v_whatsapp IS NOT NULL
          AND regexp_replace(coalesce(r.whatsapp, ''), '[^0-9]', '', 'g') = v_whatsapp)
   ORDER BY (r.id = v_rec.id) DESC,
            (v_cedula IS NOT NULL AND public._crm_cedula_digits(r.id_number) = v_cedula) DESC,
            r.created_at DESC NULLS LAST
   LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    -- Solo se pisa la cedula si no pertenece ya a otra fila: asi un merge por
    -- email/whatsapp no choca con el UNIQUE de id_number.
    v_id_number := CASE
      WHEN v_rec.id_number IS NOT NULL
       AND NOT EXISTS (
         SELECT 1
           FROM public.recruits x
          WHERE public._crm_cedula_digits(x.id_number) = v_cedula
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

  -- Un clic aprueba el grupo completo: la fila elegida y sus duplicados
  -- pendientes (misma cedula, correo o telefono).
  UPDATE public.recruits_sinaprobar s
     SET status = 'approved'
   WHERE s.status = 'pending'
     AND (
       s.id = p_id
       OR (v_cedula IS NOT NULL AND public._crm_cedula_digits(s.id_number) = v_cedula)
       OR (v_email IS NOT NULL AND lower(btrim(s.email)) = v_email)
       OR (v_whatsapp IS NOT NULL
           AND regexp_replace(coalesce(s.whatsapp, ''), '[^0-9]', '', 'g') = v_whatsapp)
     );

  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.aprobar_referido(uuid) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 7) Rechazar: borra la fila y sus duplicados pendientes del mismo grupo
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rechazar_referido(p_id UUID)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_rec      public.recruits_sinaprobar%ROWTYPE;
  v_cedula   text;
  v_email    text;
  v_whatsapp text;
  v_deleted  integer;
BEGIN
  SELECT *
    INTO v_rec
    FROM public.recruits_sinaprobar
   WHERE id = p_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  v_cedula   := public._crm_cedula_digits(v_rec.id_number);
  v_email    := nullif(lower(btrim(v_rec.email)), '');
  v_whatsapp := nullif(regexp_replace(coalesce(v_rec.whatsapp, ''), '[^0-9]', '', 'g'), '');

  DELETE FROM public.recruits_sinaprobar s
   WHERE s.status = 'pending'
     AND (
       s.id = p_id
       OR (v_cedula IS NOT NULL AND public._crm_cedula_digits(s.id_number) = v_cedula)
       OR (v_email IS NOT NULL AND lower(btrim(s.email)) = v_email)
       OR (v_whatsapp IS NOT NULL
           AND regexp_replace(coalesce(s.whatsapp, ''), '[^0-9]', '', 'g') = v_whatsapp)
     );

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted > 0;
END;
$$;

GRANT EXECUTE ON FUNCTION public.rechazar_referido(uuid) TO anon, authenticated;
