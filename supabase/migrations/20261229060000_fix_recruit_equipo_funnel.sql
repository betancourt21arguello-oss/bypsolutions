-- ============================================================================
-- Funnel pool/referidos -> recruits -> onboarding
-- ----------------------------------------------------------------------------
-- 1) Repara los 3 casos reportados (Taynes Pino, Lourdes Damarys Mejias
--    Romero, Carlos Eduardo Gonzalez Linares): enlaza la fila de
--    equipo_empowerlink al recruit real (origen='apply'), elimina el recruit
--    fantasma creado por el trigger de equipo y quita la fila duplicada de
--    Lourdes.
--
-- 2) Evita que vuelva a pasar:
--    - Al aprobar un referido / crear un recruit origen='apply', se enlaza
--      automáticamente su fila de equipo_empowerlink (creándola o
--      reutilizando la fila cuyo nombre coincide y que apuntaba a un
--      recruit fantasma), y se elimina el fantasma.
--    - El trigger de equipo marca origen='apply' cuando el recruit
--      vinculado ya aplicó.
--    - El sync de supervisor acepta también el uuid en el texto supervisor
--      (el RPC de pago lo escribía así y dejaba suppervisot_id en NULL, lo
--      que ocultaba a la persona del onboarding).
--    - upsert_payment_method_on_apply guarda el sup_name del supervisor.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Reparación de datos de los 3 casos reportados
-- ---------------------------------------------------------------------------

-- Taynes Pino: el equipo apuntaba al recruit fantasma e1ca...; el real es
-- 14c7....
UPDATE public.equipo_empowerlink
   SET id = '14c7b795-372a-4b85-a724-cfbca9889eb2'::uuid,
       origen = 'apply'
 WHERE id = 'e1ca030f-1698-470c-8d83-ba1584599f88'::uuid
   AND nombre = 'Taynes Pino';

-- Lourdes: había dos filas de equipo apuntando al mismo fantasma 33b7...
-- Una es una variante duplicada del nombre; se elimina solo si no tiene pago.
DELETE FROM public.equipo_empowerlink
 WHERE nombre = 'Lourdes Mejías Lourdes'
   AND id = '33b7d88e-fa29-439d-a447-9073d627cdfe'::uuid
   AND binance_id IS NULL
   AND NOT COALESCE(locked, false);

UPDATE public.equipo_empowerlink
   SET id = '0431aa2e-49ea-4923-b33e-55fdc1ab1f88'::uuid,
       origen = 'apply'
 WHERE id = '33b7d88e-fa29-439d-a447-9073d627cdfe'::uuid;

-- Eliminar los recruits fantasma de Taynes y Lourdes si ya nada los referencia.
DELETE FROM public.recruits r
 WHERE r.id IN (
         'e1ca030f-1698-470c-8d83-ba1584599f88'::uuid,
         '33b7d88e-fa29-439d-a447-9073d627cdfe'::uuid
       )
   AND r.origen = 'equipo'
   AND NOT EXISTS (
         SELECT 1 FROM public.equipo_empowerlink e
          WHERE e.id = r.id OR e.recruit_id = r.id
       )
   AND NOT EXISTS (SELECT 1 FROM public.agents a WHERE a.recruit_id = r.id)
   AND NOT EXISTS (SELECT 1 FROM public.headmount_envios h WHERE h.recruit_id = r.id)
   AND NOT EXISTS (SELECT 1 FROM public.recruit_headmount_contracts c WHERE c.recruit_id = r.id)
   AND NOT EXISTS (SELECT 1 FROM public.recruit_headmount_decision d WHERE d.recruit_id = r.id)
   AND NOT EXISTS (SELECT 1 FROM public."formulario-aitrainer" f WHERE f.recruit_id = r.id);

-- Carlos Eduardo Gonzalez Linares: no tenía fila de equipo; se crea vinculada
-- a su recruit real para que entre al pipeline de onboarding.
INSERT INTO public.equipo_empowerlink (
  id, nombre, suppervisot_id, supervisor, fuente, origen, status, skipped
)
SELECT r.id, btrim(r.full_name), r.recruiter_id, rec.sup_name,
       'apply', 'apply', 'pending', false
  FROM public.recruits r
  JOIN public.recruiters rec ON rec.id = r.recruiter_id
 WHERE r.id = '9a31d900-dbec-439d-8ac0-9d5a650b7b7a'::uuid
   AND r.origen = 'apply'
   AND NOT EXISTS (
         SELECT 1 FROM public.equipo_empowerlink e
          WHERE e.id = r.id OR e.recruit_id = r.id
       )
   AND NOT EXISTS (
         SELECT 1 FROM public.equipo_empowerlink e
          WHERE e.nombre = btrim(r.full_name)
       );

-- ---------------------------------------------------------------------------
-- 2) Funciones / triggers para que el funnel no se vuelva a romper
-- ---------------------------------------------------------------------------

-- 2.1 Sync supervisor: aceptar nombre (sup_name), uuid o preservar el id si
--     el texto no coincide. Antes borraba suppervisot_id cuando supervisor
--     era el uuid que escribía upsert_payment_method_on_apply.
CREATE OR REPLACE FUNCTION public.sync_equipo_empowerlink_suppervisot_id()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $fn$
DECLARE
  v_id   uuid;
  v_name text;
BEGIN
  IF NEW.supervisor IS NOT NULL AND btrim(NEW.supervisor) <> '' THEN
    SELECT r.id, r.sup_name
      INTO v_id, v_name
      FROM public.recruiters r
     WHERE lower(btrim(COALESCE(r.sup_name, ''))) = lower(btrim(NEW.supervisor))
     LIMIT 1;

    IF v_id IS NULL
       AND NEW.supervisor ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      SELECT r.id, r.sup_name
        INTO v_id, v_name
        FROM public.recruiters r
       WHERE r.id = NEW.supervisor::uuid
       LIMIT 1;
    END IF;

    IF v_id IS NOT NULL THEN
      NEW.suppervisot_id := v_id;
      NEW.supervisor := v_name;
    END IF;
  END IF;

  IF NEW.suppervisot_id IS NOT NULL
     AND (NEW.supervisor IS NULL OR btrim(NEW.supervisor) = '') THEN
    SELECT r.sup_name
      INTO NEW.supervisor
      FROM public.recruiters r
     WHERE r.id = NEW.suppervisot_id;
  END IF;

  RETURN NEW;
END;
$fn$;

-- 2.2 Trigger de equipo: si el recruit vinculado es de apply, la fila de
--     equipo también queda origen='apply' (necesario para el onboarding).
CREATE OR REPLACE FUNCTION public.trg_zz_equipo_pago_ensure()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_recruit_id     uuid;
  v_recruit_origen text;
BEGIN
  IF public._byp_es_placeholder(NEW.nombre) THEN
    RETURN NEW;
  END IF;

  IF NEW.nombre IS NULL OR btrim(NEW.nombre) = '' THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS NOT NULL THEN
    SELECT r.origen
      INTO v_recruit_origen
      FROM public.recruits r
     WHERE r.id = NEW.id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'El id seleccionado no existe en public.recruits';
    END IF;

    IF v_recruit_origen = 'apply' THEN
      NEW.origen := 'apply';
    END IF;
    RETURN NEW;
  END IF;

  v_recruit_id := public._byp_match_nombre(NEW.nombre, NEW.suppervisot_id);

  IF v_recruit_id IS NULL THEN
    INSERT INTO public.recruits (full_name, phone_model, recruiter_id, origen)
    VALUES (btrim(NEW.nombre), 'n/a', NEW.suppervisot_id, 'equipo')
    RETURNING id INTO v_recruit_id;
  ELSE
    SELECT r.origen
      INTO v_recruit_origen
      FROM public.recruits r
     WHERE r.id = v_recruit_id;

    IF v_recruit_origen = 'apply' THEN
      NEW.origen := 'apply';
    END IF;
  END IF;

  NEW.id := v_recruit_id;
  RETURN NEW;
END;
$fn$;

-- 2.3 Al crear/actualizar un recruit origen='apply' con reclutador, enlazarlo
--     a equipo_empowerlink (crear fila o reutilizar la fila que apuntaba a un
--     recruit fantasma por match de nombre) y borrar el fantasma.
CREATE OR REPLACE FUNCTION public.ensure_equipo_on_apply_recruit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_nombre        text := NULLIF(btrim(COALESCE(NEW.full_name, '')), '');
  v_sup_name      text;
  v_equipo_nombre text;
  v_phantom       uuid;
BEGIN
  IF NEW.origen IS DISTINCT FROM 'apply' THEN
    RETURN NEW;
  END IF;

  IF NEW.recruiter_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF v_nombre IS NULL
     OR public._byp_pago_norm(v_nombre) IN ('', 'sin nombre', 'n a') THEN
    RETURN NEW;
  END IF;

  SELECT r.sup_name
    INTO v_sup_name
    FROM public.recruiters r
   WHERE r.id = NEW.recruiter_id;

  -- Ya tiene fila de equipo vinculada por id.
  IF EXISTS (SELECT 1 FROM public.equipo_empowerlink e WHERE e.id = NEW.id) THEN
    UPDATE public.equipo_empowerlink e
       SET origen = 'apply',
           suppervisot_id = COALESCE(e.suppervisot_id, NEW.recruiter_id),
           supervisor = COALESCE(NULLIF(btrim(e.supervisor), ''), v_sup_name),
           updated_at = now()
     WHERE e.id = NEW.id
       AND (
         e.origen IS DISTINCT FROM 'apply'
         OR e.suppervisot_id IS NULL
         OR e.supervisor IS NULL
         OR btrim(e.supervisor) = ''
       );
    RETURN NEW;
  END IF;

  -- Buscar fila de equipo del mismo supervisor: sin id o apuntando a un
  -- recruit fantasma (origen='equipo', sin datos de contacto).
  SELECT e.nombre, e.id
    INTO v_equipo_nombre, v_phantom
    FROM public.equipo_empowerlink e
    LEFT JOIN public.recruits pr ON pr.id = e.id
   WHERE e.id IS DISTINCT FROM NEW.id
     AND (e.suppervisot_id IS NULL OR e.suppervisot_id = NEW.recruiter_id)
     AND public._byp_pago_norm(e.nombre) = public._byp_pago_norm(v_nombre)
     AND (
       e.id IS NULL
       OR (
         pr.id IS NOT NULL
         AND pr.origen = 'equipo'
         AND COALESCE(pr.phone_model, '') = 'n/a'
         AND COALESCE(pr.email, '') = ''
         AND COALESCE(pr.whatsapp, '') = ''
         AND COALESCE(pr.id_number, '') = ''
       )
     )
   ORDER BY (e.suppervisot_id = NEW.recruiter_id) DESC NULLS LAST,
            (e.id IS NULL) ASC,
            e.created_at DESC NULLS LAST
   LIMIT 1;

  IF FOUND THEN
    UPDATE public.equipo_empowerlink e
       SET id = NEW.id,
           origen = 'apply',
           suppervisot_id = COALESCE(e.suppervisot_id, NEW.recruiter_id),
           supervisor = COALESCE(NULLIF(btrim(e.supervisor), ''), v_sup_name),
           updated_at = now()
     WHERE e.nombre = v_equipo_nombre;

    IF v_phantom IS NOT NULL AND v_phantom <> NEW.id THEN
      DELETE FROM public.recruits r
       WHERE r.id = v_phantom
         AND r.origen = 'equipo'
         AND NOT EXISTS (
               SELECT 1 FROM public.equipo_empowerlink e
                WHERE e.id = v_phantom OR e.recruit_id = v_phantom
             )
         AND NOT EXISTS (SELECT 1 FROM public.agents a WHERE a.recruit_id = v_phantom)
         AND NOT EXISTS (SELECT 1 FROM public.headmount_envios h WHERE h.recruit_id = v_phantom)
         AND NOT EXISTS (SELECT 1 FROM public.recruit_headmount_contracts c WHERE c.recruit_id = v_phantom)
         AND NOT EXISTS (SELECT 1 FROM public.recruit_headmount_decision d WHERE d.recruit_id = v_phantom)
         AND NOT EXISTS (SELECT 1 FROM public."formulario-aitrainer" f WHERE f.recruit_id = v_phantom);
    END IF;

    RETURN NEW;
  END IF;

  -- No había fila de equipo para esta persona: crearla.
  v_equipo_nombre := v_nombre;
  IF EXISTS (SELECT 1 FROM public.equipo_empowerlink e WHERE e.nombre = v_equipo_nombre) THEN
    v_equipo_nombre := NEW.id::text;
  END IF;

  BEGIN
    INSERT INTO public.equipo_empowerlink (
      id, nombre, suppervisot_id, supervisor, fuente, origen, status, skipped
    )
    VALUES (
      NEW.id, v_equipo_nombre, NEW.recruiter_id, v_sup_name,
      'apply', 'apply', 'pending', false
    );
  EXCEPTION WHEN unique_violation THEN
    INSERT INTO public.equipo_empowerlink (
      id, nombre, suppervisot_id, supervisor, fuente, origen, status, skipped
    )
    VALUES (
      NEW.id, NEW.id::text, NEW.recruiter_id, v_sup_name,
      'apply', 'apply', 'pending', false
    )
    ON CONFLICT (nombre) DO NOTHING;
  END;

  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS trg_recruits_ensure_equipo_apply ON public.recruits;
CREATE TRIGGER trg_recruits_ensure_equipo_apply
  AFTER INSERT OR UPDATE OF full_name, recruiter_id, origen
  ON public.recruits
  FOR EACH ROW EXECUTE FUNCTION public.ensure_equipo_on_apply_recruit();

-- 2.4 upsert_payment_method_on_apply: guardar el sup_name real del supervisor
--     en la columna supervisor (el trigger de sync espera el nombre; antes se
--     escribía el uuid y suppervisot_id terminaba en NULL).
CREATE OR REPLACE FUNCTION public.upsert_payment_method_on_apply(
  p_recruit_id uuid,
  p_binance_id text DEFAULT NULL::text,
  p_skipped boolean DEFAULT false,
  p_source text DEFAULT 'apply'::text,
  p_full_name text DEFAULT NULL::text,
  p_id_number text DEFAULT NULL::text,
  p_email text DEFAULT NULL::text,
  p_recruiter uuid DEFAULT NULL::uuid,
  p_ip text DEFAULT NULL::text,
  p_agent text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_binance  text;
  v_status   text;
  v_row      public.equipo_empowerlink%ROWTYPE;
  v_nombre   text;
  v_superv_id uuid;
  v_sup_name text;
BEGIN
  PERFORM set_config('row_security', 'off', true);

  IF p_recruit_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'missing_recruit_id');
  END IF;

  v_binance := NULLIF(btrim(COALESCE(p_binance_id, '')), '');
  IF v_binance IS NOT NULL THEN
    v_binance := regexp_replace(v_binance, '[\s\-]+', '', 'g');
  END IF;

  v_status := CASE
    WHEN v_binance IS NOT NULL      THEN 'submitted'
    WHEN COALESCE(p_skipped, false) THEN 'skipped'
    ELSE 'pending'
  END;

  SELECT r.recruiter_id INTO v_superv_id
    FROM public.recruits r
   WHERE r.id = p_recruit_id;
  v_superv_id := COALESCE(p_recruiter, v_superv_id);

  IF v_superv_id IS NOT NULL THEN
    SELECT r.sup_name
      INTO v_sup_name
      FROM public.recruiters r
     WHERE r.id = v_superv_id;
  END IF;

  v_nombre := NULLIF(btrim(COALESCE(
    p_full_name,
    (SELECT r.full_name FROM public.recruits r WHERE r.id = p_recruit_id),
    ''
  )), '');

  ------------------------------------------------------------------
  -- 1) Fila ya vinculada a este recruit: solo se toca si su Binance
  --    esta vacio y no esta locked.
  ------------------------------------------------------------------
  SELECT e.* INTO v_row
    FROM public.equipo_empowerlink e
   WHERE e.id = p_recruit_id;

  IF FOUND THEN
    IF NOT COALESCE(v_row.locked, false) AND v_row.binance_id IS NULL THEN
      UPDATE public.equipo_empowerlink
         SET binance_id     = v_binance,
             status         = v_status,
             skipped        = COALESCE(p_skipped, false),
             nombre         = COALESCE(NULLIF(nombre, ''), v_nombre, id::text),
             suppervisot_id = COALESCE(suppervisot_id, v_superv_id),
             supervisor     = COALESCE(
                                NULLIF(btrim(supervisor), ''),
                                v_sup_name,
                                v_superv_id::text
                              ),
             updated_at     = now()
       WHERE id = p_recruit_id;

      SELECT e.* INTO v_row
        FROM public.equipo_empowerlink e
       WHERE e.id = p_recruit_id;
    END IF;

    RETURN jsonb_build_object(
      'ok',     true,
      'locked', COALESCE(v_row.locked, false),
      'status', v_row.status
    );
  END IF;

  ------------------------------------------------------------------
  -- 2) Sin fila propia: reclamar la fila del scraper pendiente con el
  --    mismo nombre (sin id, sin binance, sin lock). Es el mismo registro
  --    de la persona; le anclamos la fila del recruit y el pago.
  ------------------------------------------------------------------
  IF v_nombre IS NOT NULL THEN
    SELECT e.* INTO v_row
      FROM public.equipo_empowerlink e
     WHERE e.nombre = v_nombre
       AND e.id IS NULL
       AND e.binance_id IS NULL
       AND NOT COALESCE(e.locked, false)
     ORDER BY e.created_at DESC NULLS LAST
     LIMIT 1;

    IF FOUND THEN
      UPDATE public.equipo_empowerlink
         SET id             = p_recruit_id,
             binance_id     = v_binance,
             status         = v_status,
             skipped        = COALESCE(p_skipped, false),
             origen         = 'apply',
             suppervisot_id = COALESCE(suppervisot_id, v_superv_id),
             supervisor     = COALESCE(
                                NULLIF(btrim(supervisor), ''),
                                v_sup_name,
                                v_superv_id::text
                              ),
             updated_at     = now()
       WHERE nombre = v_row.nombre AND id IS NULL;

      SELECT e.* INTO v_row
        FROM public.equipo_empowerlink e
       WHERE e.id = p_recruit_id;

      RETURN jsonb_build_object(
        'ok',     true,
        'locked', COALESCE(v_row.locked, false),
        'status', v_row.status
      );
    END IF;
  END IF;

  ------------------------------------------------------------------
  -- 3) Fila nueva. La PK es (nombre): si v_nombre ya esta tomado
  --    (homónimos), usamos el uuid del recruit para no chocar.
  ------------------------------------------------------------------
  IF COALESCE(NULLIF(btrim(COALESCE(v_nombre, '')), ''), '') = '' THEN
    v_nombre := p_recruit_id::text;
  END IF;

  IF EXISTS (SELECT 1 FROM public.equipo_empowerlink x WHERE x.nombre = v_nombre) THEN
    v_nombre := p_recruit_id::text;
  END IF;

  INSERT INTO public.equipo_empowerlink (
    id, nombre, suppervisot_id, supervisor, fuente, origen,
    binance_id, status, skipped
  )
  VALUES (
    p_recruit_id, v_nombre, v_superv_id,
    COALESCE(v_sup_name, v_superv_id::text),
    COALESCE(NULLIF(p_source, ''), 'apply'), 'apply',
    v_binance, v_status, COALESCE(p_skipped, false)
  );

  SELECT e.* INTO v_row
    FROM public.equipo_empowerlink e
   WHERE e.id = p_recruit_id;

  RETURN jsonb_build_object(
    'ok',     true,
    'locked', COALESCE(v_row.locked, false),
    'status', v_row.status
  );
END;
$fn$;
