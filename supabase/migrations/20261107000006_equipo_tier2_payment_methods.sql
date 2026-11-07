-- ============================================================================
-- Migration: Add payment method support to equipo_tier2
--
-- equipo_tier2 already has binance_id, payment_skipped, payment_submitted_at
-- from the registration form (tier2_update). This migration adds the remaining
-- payment columns (locked, payment_token, etc.) and the lock trigger, then
-- updates every payment RPC to handle Tier 2 members alongside Tier 1.
--
-- The portal-app recruiter panel calls list_payment_methods, get_payment_method,
-- submit_payment_method, set_payment_method_lock, and rotate_payment_token.
-- All five now query both tables.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Add payment columns to equipo_tier2 (mirroring equipo_empowerlink)
-- ---------------------------------------------------------------------------
ALTER TABLE public.equipo_tier2
  ADD COLUMN IF NOT EXISTS pago_status text NOT NULL DEFAULT 'pending'
    CHECK (pago_status IN ('pending','submitted','skipped')),
  ADD COLUMN IF NOT EXISTS locked boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS locked_at timestamptz,
  ADD COLUMN IF NOT EXISTS locked_by uuid,
  ADD COLUMN IF NOT EXISTS payment_token text NOT NULL DEFAULT public.gen_payment_token(),
  ADD COLUMN IF NOT EXISTS payment_token_used_at timestamptz,
  ADD COLUMN IF NOT EXISTS payment_token_rotated_at timestamptz;

COMMENT ON COLUMN public.equipo_tier2.pago_status IS
  'Estado del pago del candidato (pending/submitted/skipped). Distinto del status general de la solicitud.';

-- ---------------------------------------------------------------------------
-- 2. Lock trigger for equipo_tier2
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_payment_methods_locked_tier2()
RETURNS trigger
LANGUAGE plpgsql
AS $fn$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.locked := (NEW.binance_id IS NOT NULL);
    IF NEW.locked THEN
      NEW.locked_at := COALESCE(NEW.locked_at, now());
    END IF;
    NEW.pago_status := CASE
      WHEN NEW.binance_id IS NOT NULL THEN 'submitted'
      WHEN NEW.payment_skipped THEN 'skipped'
      ELSE COALESCE(NEW.pago_status, 'pending')
    END;
    RETURN NEW;
  END IF;

  NEW.locked := (NEW.binance_id IS NOT NULL);
  IF NEW.locked THEN
    NEW.locked_at := now();
  ELSE
    NEW.locked_at := NULL;
  END IF;
  NEW.locked_by := NULL;

  NEW.pago_status := CASE
    WHEN NEW.binance_id IS NOT NULL THEN 'submitted'
    WHEN NEW.payment_skipped THEN 'skipped'
    ELSE COALESCE(NEW.pago_status, 'pending')
  END;

  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS payment_methods_locked_tier2 ON public.equipo_tier2;
CREATE TRIGGER payment_methods_locked_tier2
  BEFORE INSERT OR UPDATE OF binance_id ON public.equipo_tier2
  FOR EACH ROW EXECUTE FUNCTION public.set_payment_methods_locked_tier2();

-- ---------------------------------------------------------------------------
-- 3. Backfill existing rows
-- ---------------------------------------------------------------------------
UPDATE public.equipo_tier2
   SET pago_status = CASE
         WHEN binance_id IS NOT NULL THEN 'submitted'
         WHEN payment_skipped THEN 'skipped'
         ELSE 'pending'
       END,
       locked = (binance_id IS NOT NULL),
       locked_at = CASE WHEN binance_id IS NOT NULL THEN COALESCE(payment_submitted_at, now()) END
 WHERE (binance_id IS NOT NULL OR payment_skipped)
   AND pago_status = 'pending';

-- ---------------------------------------------------------------------------
-- 4. Update list_payment_methods: UNION ALL Tier 1 + Tier 2
-- ---------------------------------------------------------------------------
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
  -- Tier 1 (equipo_empowerlink)
  SELECT
    e.id AS recruit_id, COALESCE(e.nombre, r.full_name) AS full_name,
    r.id_number, r.email, 'binance' AS method,
    e.binance_id, e.status, e.skipped, e.locked, e.locked_at,
    e.payment_token, e.payment_token_used_at,
    COALESCE(e.fuente, 'equipo') AS source, e.created_at, e.updated_at
  FROM public.equipo_empowerlink e
  LEFT JOIN public.recruits r ON r.id = e.id
  WHERE e.id IS NOT NULL
    AND (NOT COALESCE(p_only_pending, false) OR e.status <> 'submitted')
    AND COALESCE(e.origen, 'equipo') <> 'apply'

  UNION ALL

  -- Tier 2 (equipo_tier2)
  SELECT
    t.id AS recruit_id, COALESCE(t.full_name, t.email) AS full_name,
    t.id_number, t.email, 'binance' AS method,
    t.binance_id, t.pago_status AS status, COALESCE(t.payment_skipped, false) AS skipped,
    t.locked, t.locked_at,
    t.payment_token, t.payment_token_used_at,
    'tier2' AS source, t.created_at, t.updated_at
  FROM public.equipo_tier2 t
  WHERE t.status = 'complete'
    AND (NOT COALESCE(p_only_pending, false) OR t.pago_status <> 'submitted')

  ORDER BY updated_at DESC;
END;
$fn$;

REVOKE ALL ON FUNCTION public.list_payment_methods(boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.list_payment_methods(boolean) FROM anon;
GRANT EXECUTE ON FUNCTION public.list_payment_methods(boolean) TO authenticated;

-- ---------------------------------------------------------------------------
-- 5. Update get_payment_method: check both tables
-- ---------------------------------------------------------------------------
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
  -- Try Tier 1 (equipo_empowerlink)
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
    -- Try Tier 2 (equipo_tier2)
    SELECT
      t.id,
      COALESCE(t.full_name, t.email),
      t.pago_status,
      COALESCE(t.payment_skipped, false),
      t.locked,
      t.binance_id,
      'binance',
      t.updated_at
    INTO
      v_recruit_id, v_full_name, v_status, v_skipped,
      v_locked, v_binance, v_method, v_updated_at
    FROM public.equipo_tier2 t
    WHERE t.id = p_recruit_id AND t.payment_token = p_token;
  END IF;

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

-- ---------------------------------------------------------------------------
-- 6. Update submit_payment_method: handle both tables
-- ---------------------------------------------------------------------------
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
  v_binance text;
  v_status  text;
  v_locked  boolean;
  v_nombre  text;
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

  -- ---- Try Tier 1 ----
  IF EXISTS (SELECT 1 FROM public.equipo_empowerlink e WHERE e.id = p_recruit_id AND e.payment_token = p_token) THEN
    IF EXISTS (SELECT 1 FROM public.equipo_empowerlink e WHERE e.id = p_recruit_id AND e.payment_token = p_token AND e.locked) THEN
      SELECT e.nombre INTO v_nombre FROM public.equipo_empowerlink e WHERE e.id = p_recruit_id;
      RETURN jsonb_build_object('ok', false, 'reason', 'locked', 'full_name', v_nombre);
    END IF;

    IF COALESCE(p_skipped, false) THEN v_binance := NULL; END IF;

    v_status := CASE
      WHEN v_binance IS NOT NULL      THEN 'submitted'
      WHEN COALESCE(p_skipped, false) THEN 'skipped'
      ELSE (SELECT e.status FROM public.equipo_empowerlink e WHERE e.id = p_recruit_id)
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

  -- ---- Try Tier 2 ----
  ELSIF EXISTS (SELECT 1 FROM public.equipo_tier2 t WHERE t.id = p_recruit_id AND t.payment_token = p_token) THEN
    IF EXISTS (SELECT 1 FROM public.equipo_tier2 t WHERE t.id = p_recruit_id AND t.payment_token = p_token AND t.locked) THEN
      SELECT COALESCE(t.full_name, t.email) INTO v_nombre FROM public.equipo_tier2 t WHERE t.id = p_recruit_id;
      RETURN jsonb_build_object('ok', false, 'reason', 'locked', 'full_name', v_nombre);
    END IF;

    IF COALESCE(p_skipped, false) THEN v_binance := NULL; END IF;

    v_status := CASE
      WHEN v_binance IS NOT NULL      THEN 'submitted'
      WHEN COALESCE(p_skipped, false) THEN 'skipped'
      ELSE (SELECT t.pago_status FROM public.equipo_tier2 t WHERE t.id = p_recruit_id)
    END;

    UPDATE public.equipo_tier2 t
       SET binance_id  = v_binance,
           pago_status = v_status,
           payment_skipped = COALESCE(p_skipped, false),
           updated_at  = now(),
           payment_token_used_at = COALESCE(t.payment_token_used_at, now())
     WHERE t.id = p_recruit_id
       AND t.payment_token = p_token
    RETURNING t.locked INTO v_locked;

  ELSE
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_link');
  END IF;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_link');
  END IF;

  RETURN jsonb_build_object(
    'ok',        true,
    'created',   false,
    'locked',    COALESCE(v_locked, v_binance IS NOT NULL),
    'status',    v_status,
    'skipped',   COALESCE(p_skipped, false),
    'full_name', v_nombre
  );
END;
$fn$;

REVOKE ALL ON FUNCTION public.submit_payment_method(uuid, text, text, boolean, text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_payment_method(uuid, text, text, boolean, text, text, text, text, text, text) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 7. Update set_payment_method_lock: try Tier 1, then Tier 2
-- ---------------------------------------------------------------------------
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
  -- Try Tier 1
  UPDATE public.equipo_empowerlink e
     SET locked    = COALESCE(p_locked, false),
         locked_at = CASE WHEN COALESCE(p_locked, false) THEN now() ELSE NULL END,
         locked_by = CASE WHEN COALESCE(p_locked, false) THEN auth.uid() ELSE NULL END
   WHERE e.id = p_recruit_id
  RETURNING e.locked INTO v_locked;

  IF NOT FOUND THEN
    -- Try Tier 2
    UPDATE public.equipo_tier2 t
       SET locked    = COALESCE(p_locked, false),
           locked_at = CASE WHEN COALESCE(p_locked, false) THEN now() ELSE NULL END,
           locked_by = CASE WHEN COALESCE(p_locked, false) THEN auth.uid() ELSE NULL END
     WHERE t.id = p_recruit_id
    RETURNING t.locked INTO v_locked;
  END IF;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
  END IF;

  RETURN jsonb_build_object('ok', true, 'locked', COALESCE(v_locked, false));
END;
$fn$;

REVOKE ALL ON FUNCTION public.set_payment_method_lock(uuid, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_payment_method_lock(uuid, boolean) FROM anon;
GRANT EXECUTE ON FUNCTION public.set_payment_method_lock(uuid, boolean) TO authenticated;

-- ---------------------------------------------------------------------------
-- 8. Update rotate_payment_token: try Tier 1, then Tier 2
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rotate_payment_token(p_recruit_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_token text;
BEGIN
  -- Try Tier 1
  UPDATE public.equipo_empowerlink e
     SET payment_token           = public.gen_payment_token(),
         payment_token_used_at   = NULL,
         payment_token_rotated_at = now()
   WHERE e.id = p_recruit_id
  RETURNING e.payment_token INTO v_token;

  IF NOT FOUND THEN
    -- Try Tier 2
    UPDATE public.equipo_tier2 t
       SET payment_token           = public.gen_payment_token(),
           payment_token_used_at   = NULL,
           payment_token_rotated_at = now()
     WHERE t.id = p_recruit_id
    RETURNING t.payment_token INTO v_token;
  END IF;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
  END IF;

  RETURN jsonb_build_object('ok', true, 'payment_token', v_token);
END;
$fn$;

REVOKE ALL ON FUNCTION public.rotate_payment_token(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rotate_payment_token(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.rotate_payment_token(uuid) TO authenticated;
