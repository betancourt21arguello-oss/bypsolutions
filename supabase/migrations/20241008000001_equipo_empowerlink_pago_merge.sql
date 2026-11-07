-- ============================================================================
-- Migration: Merge recruit_payment_methods into equipo_empowerlink
-- Goal: Make equipo_empowerlink the single source of truth for payment data
-- ============================================================================
SET search_path = '';

SET client_encoding = 'UTF8';

-- gen_payment_token function (used as default for payment_token column)
CREATE OR REPLACE FUNCTION public.gen_payment_token()
RETURNS text
LANGUAGE sql
VOLATILE
AS $fn$
  SELECT md5(random()::text || clock_timestamp()::text || gen_random_uuid()::text)
      || md5(gen_random_uuid()::text || clock_timestamp()::text)
$fn$;

-- set_payment_methods_locked function (used by payment_methods_locked trigger)
CREATE OR REPLACE FUNCTION public.set_payment_methods_locked()
RETURNS trigger
LANGUAGE plpgsql
AS $fn$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.locked := (NEW.binance_id IS NOT NULL);
    IF NEW.locked THEN
      NEW.locked_at := COALESCE(NEW.locked_at, now());
    END IF;
    RETURN NEW;
  END IF;

  NEW.locked := (NEW.binance_id IS NOT NULL);
  IF NEW.locked THEN
    NEW.locked_at := now();
  ELSE
    NEW.locked_at := NULL;
  END IF;
  NEW.locked_by := NULL;

  RETURN NEW;
END;
$fn$;

-- 1. Add origen column (discriminator for applicant rows)
ALTER TABLE public.equipo_empowerlink
  ADD COLUMN IF NOT EXISTS origen text NOT NULL DEFAULT 'equipo';

UPDATE public.equipo_empowerlink SET origen = 'equipo' WHERE origen IS NULL;

-- Optional CHECK constraint mirroring recruits.origen
DO $mig$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'equipo_empowerlink_origen_check'
       AND conrelid = 'public.equipo_empowerlink'::regclass
  ) THEN
    ALTER TABLE public.equipo_empowerlink
      ADD CONSTRAINT equipo_empowerlink_origen_check
      CHECK (origen IN ('equipo','apply','migracion'));
  END IF;
END
$mig$;

-- 2. Add payment columns
ALTER TABLE public.equipo_empowerlink
  ADD COLUMN IF NOT EXISTS binance_id text,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pending' 
    CHECK (status IN ('pending','submitted','skipped')),
  ADD COLUMN IF NOT EXISTS skipped boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS locked boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS locked_at timestamptz,
  ADD COLUMN IF NOT EXISTS locked_by uuid,
  ADD COLUMN IF NOT EXISTS payment_token text NOT NULL DEFAULT public.gen_payment_token(),
  ADD COLUMN IF NOT EXISTS payment_token_used_at timestamptz,
  ADD COLUMN IF NOT EXISTS payment_token_rotated_at timestamptz;

-- 3. Unique index on id (required for ON CONFLICT and RPC lookups)
DO $$
DECLARE dup_count int;
BEGIN
  SELECT count(*) INTO dup_count
  FROM (
    SELECT id FROM public.equipo_empowerlink WHERE id IS NOT NULL
    GROUP BY id HAVING count(*) > 1
  ) d;
  IF dup_count > 0 THEN
    RAISE EXCEPTION 'Duplicate id values in equipo_empowerlink — cannot create unique index. Resolve first.';
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_equipo_empowerlink_id_unique
  ON public.equipo_empowerlink (id) WHERE id IS NOT NULL;

-- 4. Add payment_methods_locked trigger (reusing existing function)
DROP TRIGGER IF EXISTS payment_methods_locked ON public.equipo_empowerlink;
CREATE TRIGGER payment_methods_locked
  BEFORE INSERT OR UPDATE OF binance_id ON public.equipo_empowerlink
  FOR EACH ROW EXECUTE FUNCTION public.set_payment_methods_locked();

-- 5. Data Migration
-- 1. Direct match: payment rows whose recruit_id = equipo.id
UPDATE public.equipo_empowerlink e
SET binance_id = pm.binance_id, status = pm.status, skipped = pm.skipped,
    locked = pm.locked, locked_at = pm.locked_at, locked_by = pm.locked_by,
    payment_token = pm.payment_token, payment_token_used_at = pm.payment_token_used_at,
    payment_token_rotated_at = pm.payment_token_rotated_at,
    origen = CASE WHEN e.origen = 'equipo' THEN 'equipo' ELSE 'apply' END
FROM public.recruit_payment_methods pm
WHERE pm.recruit_id = e.id;

-- 2. Orphans: payment rows whose recruit has NO equipo row with that id
--    Try to match by normalized nombre where equipo.id IS NULL
WITH orphan AS (
  SELECT pm.*, r.full_name AS r_full_name
  FROM public.recruit_payment_methods pm
  JOIN public.recruits r ON r.id = pm.recruit_id
  WHERE NOT EXISTS (SELECT 1 FROM public.equipo_empowerlink e WHERE e.id = pm.recruit_id)
),
matched AS (
  SELECT o.*, e.nombre AS e_nombre, e.id AS e_id
  FROM orphan o
  JOIN public.equipo_empowerlink e
    ON public._byp_pago_norm(e.nombre) = public._byp_pago_norm(COALESCE(o.full_name, o.r_full_name))
   AND e.id IS NULL
  WHERE e.nombre IS NOT NULL
)
UPDATE public.equipo_empowerlink e
SET id = m.recruit_id,
    binance_id = m.binance_id, status = m.status, skipped = m.skipped,
    locked = m.locked, locked_at = m.locked_at, locked_by = m.locked_by,
    payment_token = m.payment_token, payment_token_used_at = m.payment_token_used_at,
    payment_token_rotated_at = m.payment_token_rotated_at,
    origen = 'apply'
FROM matched m
WHERE e.nombre = m.e_nombre;

-- 3. Remaining orphans: INSERT new equipo rows
INSERT INTO public.equipo_empowerlink (nombre, id, suppervisot_id, fuente, origen,
    binance_id, status, skipped, locked, locked_at, locked_by,
    payment_token, payment_token_used_at, payment_token_rotated_at)
SELECT 
  COALESCE(pm.full_name, r.full_name) AS nombre,
  pm.recruit_id,
  pm.recruiter_id AS suppervisot_id,
  pm.source AS fuente,
  'apply' AS origen,
  pm.binance_id, pm.status, pm.skipped, pm.locked, pm.locked_at, pm.locked_by,
  pm.payment_token, pm.payment_token_used_at, pm.payment_token_rotated_at
FROM public.recruit_payment_methods pm
JOIN public.recruits r ON r.id = pm.recruit_id
WHERE NOT EXISTS (SELECT 1 FROM public.equipo_empowerlink e WHERE e.id = pm.recruit_id)
  AND NOT EXISTS (
    SELECT 1 FROM public.equipo_empowerlink e 
    WHERE public._byp_pago_norm(e.nombre) = public._byp_pago_norm(COALESCE(pm.full_name, r.full_name))
      AND e.id IS NULL
  )
ON CONFLICT (nombre) DO NOTHING;

-- 6. Rewrite trg_zz_equipo_pago_ensure
CREATE OR REPLACE FUNCTION public.trg_zz_equipo_pago_ensure()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_recruit_id uuid;
BEGIN
  -- Placeholders of planta: no son personas, no se les crea nada.
  IF public._byp_es_placeholder(NEW.nombre) THEN
    RETURN NEW;
  END IF;

  IF NEW.nombre IS NULL OR btrim(NEW.nombre) = '' THEN
    RETURN NEW;
  END IF;

  -- If NEW.id is NOT NULL (quiz/apply flow), validate recruit exists and skip name matching
  IF NEW.id IS NOT NULL THEN
    -- Check if recruit exists
    PERFORM 1 FROM public.recruits WHERE id = NEW.id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'El id seleccionado no existe en public.recruits';
    END IF;
    -- Skip name matching to avoid creating phantom recruits
    RETURN NEW;
  END IF;

  v_recruit_id := public._byp_match_nombre(NEW.nombre, NEW.suppervisot_id);

  -- No hay recruit con ese nombre: se crea uno de tipo 'equipo'
  IF v_recruit_id IS NULL THEN
    INSERT INTO public.recruits (full_name, phone_model, recruiter_id, origen)
    VALUES (btrim(NEW.nombre), 'n/a', NEW.suppervisot_id, 'equipo')
    RETURNING id INTO v_recruit_id;
  END IF;

  NEW.id := v_recruit_id;
  RETURN NEW;
END;
$fn$;

-- 7. Rewrite RPCs

-- get_payment_method
CREATE OR REPLACE FUNCTION public.get_payment_method(
  p_recruit_id uuid,
  p_token     text
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_recruit_id uuid;
  v_full_name  text;
  v_status     text;
  v_skipped    boolean;
  v_locked     boolean;
  v_binance    text;
  v_method     text;
  v_updated_at timestamptz;
BEGIN
  SELECT
    e.id,
    COALESCE(e.nombre, r.full_name),
    e.status,
    e.skipped,
    e.locked,
    e.binance_id,
    'binance',
    e.updated_at
  INTO
    v_recruit_id, v_full_name, v_status, v_skipped,
    v_locked, v_binance, v_method, v_updated_at
  FROM public.equipo_empowerlink e
  LEFT JOIN public.recruits r ON r.id = e.id
  WHERE e.id = p_recruit_id AND e.payment_token = p_token;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_link');
  END IF;

  RETURN jsonb_build_object(
    'ok',              true,
    'recruit_id',      v_recruit_id,
    'full_name',       v_full_name,
    'status',          v_status,
    'skipped',         v_skipped,
    'locked',          v_locked,
    'method',          v_method,
    'binance_masked',  CASE
                          WHEN v_binance IS NULL THEN NULL
                          ELSE '******* ' || right(regexp_replace(v_binance, '\s+', '', 'g'), 4)
                        END,
    'has_value',       (v_binance IS NOT NULL),
    'updated_at',      v_updated_at
  );
END;
$fn$;

REVOKE ALL ON FUNCTION public.get_payment_method(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_payment_method(uuid, text) TO anon, authenticated;

-- submit_payment_method
CREATE OR REPLACE FUNCTION public.submit_payment_method(
  p_recruit_id uuid,
  p_token      text,
  p_binance_id text    DEFAULT NULL,
  p_skipped    boolean DEFAULT false,
  p_source     text    DEFAULT 'standalone',
  p_full_name  text    DEFAULT NULL,
  p_id_number  text    DEFAULT NULL,
  p_email      text    DEFAULT NULL,
  p_ip         text    DEFAULT NULL,
  p_agent      text    DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_row     public.equipo_empowerlink%ROWTYPE;
  v_binance text;
  v_status  text;
  v_locked  boolean;
BEGIN
  PERFORM set_config('row_security', 'off', true);

  p_token := NULLIF(btrim(COALESCE(p_token, '')), '');
  IF p_recruit_id IS NULL OR p_token IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_link');
  END IF;

  v_binance := NULLIF(btrim(COALESCE(p_binance_id, '')), '');
  IF v_binance IS NOT NULL THEN
    v_binance := regexp_replace(v_binance, '[\s\-]+', '', 'g');
  END IF;

  SELECT * INTO v_row
  FROM public.equipo_empowerlink e
  WHERE e.id = p_recruit_id
    AND e.payment_token = p_token;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_link');
  END IF;

  IF v_row.locked THEN
    RETURN jsonb_build_object(
      'ok',        false,
      'reason',    'locked',
      'full_name', COALESCE(v_row.nombre, NULL)
    );
  END IF;

  IF COALESCE(p_skipped, false) THEN
    v_binance := NULL;
  END IF;

  v_status := CASE
    WHEN v_binance IS NOT NULL      THEN 'submitted'
    WHEN COALESCE(p_skipped, false) THEN 'skipped'
    ELSE v_row.status
  END;

  UPDATE public.equipo_empowerlink e
     SET binance_id  = v_binance,
         status      = v_status,
         skipped     = COALESCE(p_skipped, false),
         fuente      = COALESCE(NULLIF(p_source, ''), e.fuente),
         nombre      = COALESCE(NULLIF(p_full_name, ''), e.nombre),
         updated_at  = now(),
         payment_token_used_at = COALESCE(e.payment_token_used_at, now())
   WHERE e.id = p_recruit_id
     AND e.payment_token = p_token
  RETURNING e.locked INTO v_locked;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_link');
  END IF;

  RETURN jsonb_build_object(
    'ok',        true,
    'created',   false,
    'locked',    COALESCE(v_locked, v_binance IS NOT NULL),
    'status',    v_status,
    'skipped',   COALESCE(p_skipped, false),
    'full_name', COALESCE(v_row.nombre, NULL)
  );
END;
$fn$;

REVOKE ALL ON FUNCTION public.submit_payment_method(uuid, text, text, boolean, text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_payment_method(uuid, text, text, boolean, text, text, text, text, text, text) TO anon, authenticated;

-- upsert_payment_method_on_apply
CREATE OR REPLACE FUNCTION public.upsert_payment_method_on_apply(
  p_recruit_id uuid,
  p_binance_id text    DEFAULT NULL,
  p_skipped    boolean DEFAULT false,
  p_source     text    DEFAULT 'apply',
  p_full_name  text    DEFAULT NULL,
  p_id_number  text    DEFAULT NULL,
  p_email      text    DEFAULT NULL,
  p_recruiter  uuid    DEFAULT NULL,
  p_ip         text    DEFAULT NULL,
  p_agent      text    DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_binance text;
  v_status  text;
  v_row     public.equipo_empowerlink%ROWTYPE;
  v_nombre  text;
  v_supervisor text;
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

  v_nombre := NULLIF(btrim(COALESCE(p_full_name, (SELECT r.full_name FROM public.recruits r WHERE r.id = p_recruit_id), '')), '');
  v_supervisor := COALESCE(p_recruiter, (SELECT r.recruiter_id FROM public.recruits r WHERE r.id = p_recruit_id))::text;

  INSERT INTO public.equipo_empowerlink AS e (
    id, nombre, suppervisot_id, supervisor, fuente, origen,
    binance_id, status, skipped
  )
  VALUES (
    p_recruit_id,
    v_nombre,
    COALESCE(p_recruiter, (SELECT r.recruiter_id FROM public.recruits r WHERE r.id = p_recruit_id)),
    v_supervisor,
    COALESCE(NULLIF(p_source, ''), 'apply'),
    'apply',
    v_binance,
    v_status,
    COALESCE(p_skipped, false)
  )
  ON CONFLICT (id) DO UPDATE
    SET binance_id = EXCLUDED.binance_id,
        status     = EXCLUDED.status,
        skipped    = EXCLUDED.skipped,
        nombre     = COALESCE(e.nombre, EXCLUDED.nombre)
  WHERE e.binance_id IS NULL
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    SELECT * INTO v_row
    FROM public.equipo_empowerlink
    WHERE id = p_recruit_id;
  END IF;

  RETURN jsonb_build_object(
    'ok',     true,
    'locked', COALESCE(v_row.locked, false),
    'status', v_row.status
  );
END;
$fn$;

REVOKE ALL ON FUNCTION public.upsert_payment_method_on_apply(uuid, text, boolean, text, text, text, text, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.upsert_payment_method_on_apply(uuid, text, boolean, text, text, text, text, uuid, text, text) TO anon, authenticated;

-- set_payment_method_lock
CREATE OR REPLACE FUNCTION public.set_payment_method_lock(
  p_recruit_id uuid,
  p_locked     boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_locked boolean;
BEGIN
  UPDATE public.equipo_empowerlink e
     SET locked    = COALESCE(p_locked, false),
         locked_at = CASE WHEN COALESCE(p_locked, false) THEN now() ELSE NULL END,
         locked_by = CASE WHEN COALESCE(p_locked, false) THEN auth.uid() ELSE NULL END
   WHERE e.id = p_recruit_id
  RETURNING e.locked INTO v_locked;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
  END IF;

  RETURN jsonb_build_object('ok', true, 'locked', COALESCE(v_locked, false));
END;
$fn$;

REVOKE ALL ON FUNCTION public.set_payment_method_lock(uuid, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_payment_method_lock(uuid, boolean) FROM anon;
GRANT EXECUTE ON FUNCTION public.set_payment_method_lock(uuid, boolean) TO authenticated;

-- rotate_payment_token
CREATE OR REPLACE FUNCTION public.rotate_payment_token(p_recruit_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_token text;
BEGIN
  UPDATE public.equipo_empowerlink e
     SET payment_token           = public.gen_payment_token(),
         payment_token_used_at   = NULL,
         payment_token_rotated_at = now()
   WHERE e.id = p_recruit_id
  RETURNING e.payment_token INTO v_token;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
  END IF;

  RETURN jsonb_build_object('ok', true, 'payment_token', v_token);
END;
$fn$;

REVOKE ALL ON FUNCTION public.rotate_payment_token(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rotate_payment_token(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.rotate_payment_token(uuid) TO authenticated;

-- list_payment_methods
CREATE OR REPLACE FUNCTION public.list_payment_methods(p_only_pending boolean DEFAULT false)
RETURNS TABLE (
  recruit_id             uuid,
  full_name              text,
  id_number              text,
  email                  text,
  method                 text,
  binance_id             text,
  status                 text,
  skipped                boolean,
  locked                 boolean,
  locked_at              timestamptz,
  payment_token          text,
  payment_token_used_at  timestamptz,
  source                 text,
  created_at             timestamptz,
  updated_at             timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $fn$
BEGIN
  RETURN QUERY
  SELECT
    e.id AS recruit_id, COALESCE(e.nombre, r.full_name) AS full_name,
    r.id_number, r.email, 'binance' AS method,
    e.binance_id, e.status, e.skipped, e.locked, e.locked_at,
    e.payment_token, e.payment_token_used_at,
    e.fuente AS source, e.created_at, e.updated_at
  FROM public.equipo_empowerlink e
  LEFT JOIN public.recruits r ON r.id = e.id
  WHERE e.id IS NOT NULL
    AND (NOT COALESCE(p_only_pending, false) OR e.status <> 'submitted')
    AND COALESCE(e.origen, 'equipo') <> 'apply'
  ORDER BY e.updated_at DESC;
END;
$fn$;

REVOKE ALL ON FUNCTION public.list_payment_methods(boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.list_payment_methods(boolean) FROM anon;
GRANT EXECUTE ON FUNCTION public.list_payment_methods(boolean) TO authenticated;

-- 8. Safety Archive + Drop
CREATE TABLE IF NOT EXISTS public._recruit_payment_methods_archive_20261008 AS
SELECT * FROM public.recruit_payment_methods;

DROP TABLE IF EXISTS public.recruit_payment_methods;

DROP FUNCTION IF EXISTS public.set_payment_methods_updated_at();

RESET client_encoding;
RESET search_path;
