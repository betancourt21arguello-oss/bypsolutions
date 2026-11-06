-- ============================================================================
-- Migration: tabla recruits_sinaprobar para referidos pendientes de aprobacion
--
-- Cuando un usuario se registra con un link que contiene ?referido=<uuid>,
-- el recluta se guarda en recruits_sinaprobar (estado 'pending') y solo
-- pasa a la tabla recruits cuando el supervisor lo aprueba.
--
-- RPCs expuestas:
--   * get_recruits_sinaprobar(p_reclutador) -> lista pendientes por supervisor
--   * aprobar_referido(p_id)              -> mueve de sinaprobar a recruits
--   * rechazar_referido(p_id)             -> borra de sinaprobar
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.recruits_sinaprobar (
  id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  full_name       TEXT,
  whatsapp        TEXT,
  email           TEXT,
  id_number       TEXT,
  refer_id        UUID,
  referred_by     TEXT,
  reclutador      TEXT,
  created_at      TIMESTAMPTZ DEFAULT now(),
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected'))
);

CREATE INDEX IF NOT EXISTS idx_recruits_sinaprobar_status ON public.recruits_sinaprobar(status);
CREATE INDEX IF NOT EXISTS idx_recruits_sinaprobar_reclutador ON public.recruits_sinaprobar(reclutador);
CREATE INDEX IF NOT EXISTS idx_recruits_sinaprobar_refer_id ON public.recruits_sinaprobar(refer_id);

ALTER TABLE public.recruits_sinaprobar ENABLE ROW LEVEL SECURITY;

CREATE POLICY "recruits_sinaprobar_anon_insert"
  ON public.recruits_sinaprobar FOR INSERT TO anon
  WITH CHECK (true);

CREATE POLICY "recruits_sinaprobar_auth_select"
  ON public.recruits_sinaprobar FOR SELECT TO authenticated
  USING (true);

-- ----------------------------------------------------------------------------
-- RPC: listar referidos sin aprobar (filtrado opcional por reclutador)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_recruits_sinaprobar(p_reclutador TEXT DEFAULT NULL)
RETURNS TABLE (
  id            UUID,
  full_name     TEXT,
  whatsapp      TEXT,
  email         TEXT,
  referred_by   TEXT,
  reclutador    TEXT,
  created_at    TIMESTAMPTZ
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT id, full_name, whatsapp, email, referred_by, reclutador, created_at
  FROM public.recruits_sinaprobar
  WHERE status = 'pending'
    AND (p_reclutador IS NULL OR reclutador = p_reclutador)
  ORDER BY created_at DESC;
$$;

GRANT EXECUTE ON FUNCTION public.get_recruits_sinaprobar(text) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- RPC: aprobar un referido -> mueve de recruits_sinaprobar a recruits
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.aprobar_referido(p_id UUID)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_rec record;
BEGIN
  SELECT * INTO v_rec
  FROM public.recruits_sinaprobar
  WHERE id = p_id AND status = 'pending';

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  INSERT INTO public.recruits (
    id, full_name, whatsapp, email, id_number, referred_by, refer_id,
    recruiter_id, empowerlink_registration_status, status
  )
  VALUES (
    v_rec.id, v_rec.full_name, v_rec.whatsapp, v_rec.email, v_rec.id_number,
    v_rec.referred_by, v_rec.refer_id, NULL, 'not_requested', 'new'
  )
  ON CONFLICT (id) DO NOTHING;

  UPDATE public.recruits_sinaprobar
  SET status = 'approved'
  WHERE id = p_id;

  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.aprobar_referido(uuid) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- RPC: rechazar un referido -> borra de recruits_sinaprobar
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rechazar_referido(p_id UUID)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  DELETE FROM public.recruits_sinaprobar
  WHERE id = p_id AND status = 'pending';

  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.rechazar_referido(uuid) TO anon, authenticated;