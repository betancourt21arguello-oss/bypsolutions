-- ============================================================================
-- Migration: cuenta de Minute para Tier 1 (apply)
--
-- Al verificar el correo en el paso 1 del formulario /aitrainer/apply se
-- crea la cuenta de Minute en segundo plano (Edge Function tier1-minute).
-- El candidato sigue llenando el formulario sin bloquearse; si Minute falla
-- se anota el error y el reclutador puede reintentar desde el portal.
--
-- Las credenciales (correo + clave generada) se guardan en la fila de
-- recruits y solo el reclutador/supervisor puede leerlas mediante el RPC
-- tier1_minute_credentials (igual que tier2_minute_credentials para Tier 2).
--
-- Idempotente: se puede aplicar varias veces.
-- ============================================================================

-- 1) Columnas de seguimiento de Minute en recruits
ALTER TABLE public.recruits
  ADD COLUMN IF NOT EXISTS minute_status text NOT NULL DEFAULT 'pending'
    CHECK (minute_status IN ('pending','created','error')),
  ADD COLUMN IF NOT EXISTS minute_email text,
  ADD COLUMN IF NOT EXISTS minute_password text,
  ADD COLUMN IF NOT EXISTS minute_created_at timestamptz,
  ADD COLUMN IF NOT EXISTS minute_error text;

COMMENT ON COLUMN public.recruits.minute_status IS
  'Estado de la cuenta de Minute: pending, created o error.';
COMMENT ON COLUMN public.recruits.minute_email IS
  'Correo usado para crear la cuenta de Minute.';
COMMENT ON COLUMN public.recruits.minute_password IS
  'Clave generada para la cuenta de Minute (solo lectura de reclutador).';
COMMENT ON COLUMN public.recruits.minute_created_at IS
  'Momento en que se creo la cuenta de Minute.';
COMMENT ON COLUMN public.recruits.minute_error IS
  'Error si la creacion de Minute fallo.';

-- 2) Indice para consultas rapidas de pendientes
CREATE INDEX IF NOT EXISTS idx_recruits_minute_pending
  ON public.recruits (minute_status, created_at)
  WHERE minute_status = 'pending';

CREATE INDEX IF NOT EXISTS idx_recruits_minute_created
  ON public.recruits (minute_created_at)
  WHERE minute_created_at IS NOT NULL;

-- 3) RPC para que el reclutador/supervisor lea las credenciales de Minute
--    de un recluta Tier 1 (analogo a tier2_minute_credentials para equipo_tier2)
CREATE OR REPLACE FUNCTION public.tier1_minute_credentials(p_recruit_id uuid)
RETURNS TABLE (
  ok boolean,
  email text,
  password text,
  reason text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
  v_password text;
  v_created_at timestamptz;
  v_is_supervisor boolean;
BEGIN
  -- Solo supervisores y admins pueden leer las credenciales
  SELECT EXISTS (
    SELECT 1 FROM public.recruiters r
    WHERE r.id = auth.uid() AND r.role IN ('supervisor','admin')
  ) INTO v_is_supervisor;

  IF NOT v_is_supervisor THEN
    RETURN QUERY SELECT false, NULL, NULL, 'no_autorizado';
    RETURN;
  END IF;

  SELECT minute_email, minute_password, minute_created_at
    INTO v_email, v_password, v_created_at
    FROM public.recruits
   WHERE id = p_recruit_id;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, NULL, NULL, 'no_encontrado';
    RETURN;
  END IF;

  IF v_created_at IS NULL OR v_email IS NULL OR v_password IS NULL THEN
    RETURN QUERY SELECT false, NULL, NULL, 'sin_credenciales';
    RETURN;
  END IF;

  RETURN QUERY SELECT true, v_email, v_password, NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.tier1_minute_credentials(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tier1_minute_credentials(uuid) TO authenticated;

-- 4) RPC para marcar la cuenta de Minute como creada (llamada desde el edge function)
--    Es idempotente: se puede llamar varias veces sin duplicar.
CREATE OR REPLACE FUNCTION public.tier1_mark_minute_created(
  p_recruit_id uuid,
  p_email text,
  p_password text,
  p_error text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.recruits
     SET minute_email   = lower(btrim(coalesce(p_email, ''))),
         minute_password = p_password,
         minute_created_at = CASE WHEN p_error IS NULL THEN now() ELSE minute_created_at END,
         minute_error    = p_error,
         minute_status   = CASE
           WHEN p_error IS NOT NULL THEN 'error'
           WHEN p_email IS NOT NULL AND p_password IS NOT NULL THEN 'created'
           ELSE minute_status
         END
   WHERE id = p_recruit_id;

  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION public.tier1_mark_minute_created(uuid, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tier1_mark_minute_created(uuid, text, text, text) TO anon, authenticated;
