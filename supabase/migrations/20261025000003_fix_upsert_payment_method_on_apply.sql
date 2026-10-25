-- ============================================================================
-- FIX 2026-10-25 (parte 3): upsert_payment_method_on_apply explotaba siempre.
--
-- Hacia:
--   INSERT ... ON CONFLICT (id) DO UPDATE ...
-- pero la PK de equipo_empowerlink es (nombre), NO id: 42P10 en cada llamada.
-- Con eso el paso 7 (Binance ID) fallaba para todos los candidatos desde el
-- alta (la UI lo degradaba con "No pudimos guardar tu Binance ID...").
--
-- este reemplazo hace el upsert explicito sin depender de un indice en `id`
-- y conserva el candado del original (no se pisa un Binance ya guardado):
--   1. Si ya hay fila del recruit: se actualiza solo si binance_id es NULL
--      y no esta locked.
--   2. Si no hay fila, se reclama la fila del scraper pendiente con el mismo
--      nombre (id NULL y binance NULL) — el match equipaza scraper y alta.
--   3. Si no, se inserta fila nueva; si el nombre colisiona con la PK
--      (homónimos), se usa el uuid del recruit como nombre para no chocar.
-- Idempotente.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.upsert_payment_method_on_apply(
  p_recruit_id uuid,
  p_binance_id text DEFAULT NULL,
  p_skipped boolean DEFAULT false,
  p_source text DEFAULT 'apply',
  p_full_name text DEFAULT NULL,
  p_id_number text DEFAULT NULL,
  p_email text DEFAULT NULL,
  p_recruiter uuid DEFAULT NULL,
  p_ip text DEFAULT NULL,
  p_agent text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_binance   text;
  v_status    text;
  v_row       public.equipo_empowerlink%ROWTYPE;
  v_nombre    text;
  v_superv_id uuid;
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
             supervisor     = COALESCE(supervisor, v_superv_id::text),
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
             suppervisot_id = COALESCE(suppervisot_id, v_superv_id),
             supervisor     = COALESCE(supervisor, v_superv_id::text),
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
    p_recruit_id, v_nombre, v_superv_id, v_superv_id::text,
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
$$;

GRANT EXECUTE ON FUNCTION public.upsert_payment_method_on_apply(uuid, text, boolean, text, text, text, text, uuid, text, text) TO anon, authenticated;
