-- ============================================================================
-- RPC `submit_application`: INSERT definitivo en recruits (formulario apply)
-- ----------------------------------------------------------------------------
-- Historia:
--   * La primera versión de este archivo insertaba en recruits, pero la
--     función desplegada en el remoto divergió a una variante que insertaba
--     en `applications` (tabla del formulario legacy). Eso:
--       1. Perdía campos del flujo nuevo (phone_model, estado, municipio,
--          parroquia, zoom_office, ip_address, user_agent).
--       2. Dejaba a los candidatos fuera del CRM, que lee `recruits`.
--       3. Chocaba con restricciones NOT NULL ajenas a este flujo
--          (email, payment_method de applications).
--   * Esta versión es la única fuente de verdad: inserta en public.recruits
--     con el payload exacto del formulario aitrainer/apply, resuelve el
--     alias de reclutador (?reclutador=daniela) si no viene recruiter_id, y
--     es SECURITY DEFINER para no depender de políticas RLS del rol anon.
--
-- Idempotente: ADD COLUMN IF NOT EXISTS + CREATE OR REPLACE + GRANT.
-- (Las políticas RLS y grants de tabla viven en 00004/00008/00020.)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Red de seguridad: columnas que usa el INSERT (por si este archivo se
--    aplica sobre una base sin las migraciones 00006/00019/00020).
-- ----------------------------------------------------------------------------
ALTER TABLE public.recruits
  ADD COLUMN IF NOT EXISTS id_number          TEXT,
  ADD COLUMN IF NOT EXISTS whatsapp           TEXT,
  ADD COLUMN IF NOT EXISTS email              TEXT,
  ADD COLUMN IF NOT EXISTS address            TEXT,
  ADD COLUMN IF NOT EXISTS address_components JSONB,
  ADD COLUMN IF NOT EXISTS lat                NUMERIC(9,6),
  ADD COLUMN IF NOT EXISTS lng                NUMERIC(9,6),
  ADD COLUMN IF NOT EXISTS environment_type   TEXT DEFAULT 'domestic',
  ADD COLUMN IF NOT EXISTS business_name      TEXT,
  ADD COLUMN IF NOT EXISTS referred_by        TEXT,
  ADD COLUMN IF NOT EXISTS refer_id           TEXT,
  ADD COLUMN IF NOT EXISTS device_photo_url   TEXT,
  ADD COLUMN IF NOT EXISTS signature_url      TEXT,
  ADD COLUMN IF NOT EXISTS ip_address         TEXT,
  ADD COLUMN IF NOT EXISTS user_agent         TEXT,
  ADD COLUMN IF NOT EXISTS estado             TEXT,
  ADD COLUMN IF NOT EXISTS municipio          TEXT,
  ADD COLUMN IF NOT EXISTS parroquia          TEXT,
  ADD COLUMN IF NOT EXISTS zoom_office        TEXT;

-- ----------------------------------------------------------------------------
-- 2. RPC SECURITY DEFINER para guardar solicitudes desde el formulario público
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_application(p_data jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
  v_recruiter_id uuid;
BEGIN
  -- El owner de la tabla no pasa por RLS; esto es solo cinturón de seguridad.
  PERFORM set_config('row_security', 'off', true);

  -- recruiter_id directo (uuid) o resuelto por alias (ej. reclutador=daniela).
  v_recruiter_id := NULLIF(COALESCE(
    p_data->>'recruiter_id',
    p_data->>'recruiterId'
  ), '')::uuid;

  IF v_recruiter_id IS NULL THEN
    SELECT r.id INTO v_recruiter_id
    FROM public.recruiters r
    WHERE lower(r.alias) = lower(NULLIF(COALESCE(
      p_data->>'recruiter',
      p_data->>'recruiter_alias',
      p_data->>'recruiterAlias',
      p_data->>'reclutador'
    ), ''))
    LIMIT 1;
  END IF;

  INSERT INTO public.recruits (
    full_name,
    phone_model,
    id_number,
    whatsapp,
    email,
    address,
    address_components,
    lat,
    lng,
    estado,
    municipio,
    parroquia,
    zoom_office,
    environment_type,
    business_name,
    referred_by,
    refer_id,
    recruiter_id,
    ip_address,
    user_agent,
    device_photo_url,
    signature_url,
    created_at
  ) VALUES (
    NULLIF(COALESCE(p_data->>'full_name', p_data->>'fullName'), ''),
    COALESCE(NULLIF(COALESCE(p_data->>'phone_model', p_data->>'phoneModel'), ''), 'unknown'),
    NULLIF(p_data->>'id_number', ''),
    NULLIF(p_data->>'whatsapp', ''),
    NULLIF(p_data->>'email', ''),
    NULLIF(p_data->>'address', ''),
    NULLIF(p_data->'address_components', 'null'::jsonb),
    NULLIF(p_data->>'lat', '')::numeric,
    NULLIF(p_data->>'lng', '')::numeric,
    NULLIF(p_data->>'estado', ''),
    NULLIF(p_data->>'municipio', ''),
    NULLIF(p_data->>'parroquia', ''),
    NULLIF(p_data->>'zoom_office', ''),
    COALESCE(NULLIF(p_data->>'environment_type', ''), 'domestic'),
    NULLIF(p_data->>'business_name', ''),
    NULLIF(p_data->>'referred_by', ''),
    NULLIF(p_data->>'refer_id', ''),
    v_recruiter_id,
    NULLIF(p_data->>'ip_address', ''),
    NULLIF(p_data->>'user_agent', ''),
    NULLIF(p_data->>'device_photo_url', ''),
    NULLIF(p_data->>'signature_url', ''),
    COALESCE(NULLIF(p_data->>'created_at', '')::timestamptz, now())
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_application(jsonb) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3. Grants de tabla (vía alternativa: INSERT directo del rol anon). El RPC
--    no los necesita, pero 00020 los establece y aquí los reafirmamos.
-- ----------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.recruits TO anon, authenticated;