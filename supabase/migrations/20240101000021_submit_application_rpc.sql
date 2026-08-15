-- ============================================================================
-- FIX DEFINITIVO: INSERT anónimo en recruits (error 42501 / RLS)
-- ----------------------------------------------------------------------------
-- La tabla recruits fue RECREADA con `create table`, lo que borró TODAS las
-- políticas RLS y grants que dependían de ella. El formulario de apply ya no
-- crea cuentas de usuario, así que el candidato navega como rol "anon" y su
-- INSERT choca contra RLS sin políticas.
--
-- Esta migración (100% idempotente) resuelve tres cosas:
--   1. RPC `submit_application` SECURITY DEFINER: inserta SIN pasar por RLS
--      (mismo patrón que get_recruiter_by_alias). Es la vía principal del form.
--   2. Restaura las políticas originales de la migración 00004 que se
--      perdieron al recrear la tabla (para que el CRM siga funcionando).
--   3. Política INSERT anónima + GRANTs de tabla (vía alternativa directa).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. RPC SECURITY DEFINER para guardar solicitudes desde el formulario público
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_application(p_data jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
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
    recruiter_id,
    ip_address,
    user_agent,
    device_photo_url,
    signature_url,
    created_at
  ) VALUES (
    p_data->>'full_name',
    COALESCE(NULLIF(p_data->>'phone_model', ''), ''),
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
    NULLIF(p_data->>'environment_type', ''),
    NULLIF(p_data->>'business_name', ''),
    NULLIF(p_data->>'referred_by', ''),
    NULLIF(p_data->>'recruiter_id', '')::uuid,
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
-- 2. Restaurar políticas RLS originales (perdidas al recrear la tabla)
-- ----------------------------------------------------------------------------
ALTER TABLE public.recruits ENABLE ROW LEVEL SECURITY;

-- SELECT: pool general (recruiter_id NULL) o leads propios del reclutador
DROP POLICY IF EXISTS "recruits_read_own_or_pool" ON public.recruits;
CREATE POLICY "recruits_read_own_or_pool"
  ON public.recruits FOR SELECT TO authenticated
  USING (recruiter_id IS NULL OR recruiter_id = auth.uid());

-- UPDATE: reclamar lead del pool (asignarse recruiter_id)
DROP POLICY IF EXISTS "recruits_claim_pool" ON public.recruits;
CREATE POLICY "recruits_claim_pool"
  ON public.recruits FOR UPDATE TO authenticated
  USING (recruiter_id IS NULL)
  WITH CHECK (recruiter_id = auth.uid());

-- INSERT: para usuarios autenticados (leads manuales del CRM)
DROP POLICY IF EXISTS "recruits_insert_authenticated" ON public.recruits;
CREATE POLICY "recruits_insert_authenticated"
  ON public.recruits FOR INSERT TO authenticated
  WITH CHECK (true);

-- UPDATE: mover leads propios entre columnas del embudo
DROP POLICY IF EXISTS "recruits_update_own" ON public.recruits;
CREATE POLICY "recruits_update_own"
  ON public.recruits FOR UPDATE TO authenticated
  USING (recruiter_id = auth.uid())
  WITH CHECK (recruiter_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 3. Vía alternativa: INSERT anónimo directo + grants de tabla
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "recruits_insert_anon" ON public.recruits;
CREATE POLICY "recruits_insert_anon"
  ON public.recruits FOR INSERT TO anon
  WITH CHECK (true);

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.recruits TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4. Columnas del bridge page (idempotente, por si la tabla no las tiene)
-- ----------------------------------------------------------------------------
ALTER TABLE public.recruits
  ADD COLUMN IF NOT EXISTS estado      TEXT,
  ADD COLUMN IF NOT EXISTS municipio   TEXT,
  ADD COLUMN IF NOT EXISTS parroquia   TEXT,
  ADD COLUMN IF NOT EXISTS zoom_office TEXT;

CREATE INDEX IF NOT EXISTS idx_recruits_estado ON public.recruits(estado);