-- ============================================================================
-- Migration: minuto pendiente para Tier 1 (apply)
--
-- Cuando el candidato verifica el correo (paso 1) se crea la cuenta de Minute
-- en segundo plano. Como la fila de recruits aun no existe, se guarda el
-- resultado pendiente en `minute_pending_tier1` keyado por correo y token.
-- Cuando se crea la recluta (submit_application), se asocian las credenciales
-- al recruit_id.
--
-- Idempotente: se puede aplicar varias veces.
-- ============================================================================

-- 1) Columna de token para validar la llamada del edge function
ALTER TABLE public.recruits
  ADD COLUMN IF NOT EXISTS minute_token text;

COMMENT ON COLUMN public.recruits.minute_token IS
  'Token que valida la creacion de Minute para este recluta Tier 1.';

-- 2) Tabla de credenciales de Minute pendientes (antes de que exista el recruit)
CREATE TABLE IF NOT EXISTS public.minute_pending_tier1 (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  token text NOT NULL UNIQUE,
  minute_email text,
  minute_password text,
  minute_status text NOT NULL DEFAULT 'pending'
    CHECK (minute_status IN ('pending','created','error')),
  minute_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  asociado_en timestamptz
);

ALTER TABLE public.minute_pending_tier1 ENABLE ROW LEVEL SECURITY;

-- Solo anon puede insertar (desde el formulario publico) y solo service_role
-- puede leer/actualizar (desde el edge function y el RPC de asociacion).
CREATE POLICY minute_pending_tier1_insert_anon
  ON public.minute_pending_tier1
  FOR INSERT TO anon
  WITH CHECK (true);

REVOKE ALL ON public.minute_pending_tier1 FROM anon, authenticated;
GRANT INSERT ON public.minute_pending_tier1 TO anon;
GRANT ALL ON public.minute_pending_tier1 TO service_role;

-- 3) RPC para asocia las credenciales pendientes a un recruit creado
--    Llama el formulario despues de submit_application, pasando el token.
CREATE OR REPLACE FUNCTION public.tier1_asociar_minute(
  p_token text,
  p_recruit_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
  v_password text;
  v_status text;
BEGIN
  SELECT email, minute_password, minute_status
    INTO v_email, v_password, v_status
    FROM public.minute_pending_tier1
   WHERE token = p_token;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'token_no_valido');
  END IF;

  -- Copiar credenciales al recruit
  UPDATE public.recruits
     SET minute_email   = v_email,
         minute_password = v_password,
         minute_created_at = CASE WHEN v_status = 'created' THEN now() ELSE NULL END,
         minute_error    = CASE WHEN v_status = 'error' THEN (SELECT minute_error FROM public.minute_pending_tier1 WHERE token = p_token) ELSE NULL END,
         minute_status   = v_status,
         minute_token    = p_token
   WHERE id = p_recruit_id;

  -- Marcar como asociado
  UPDATE public.minute_pending_tier1
     SET asociado_en = now()
   WHERE token = p_token;

  RETURN jsonb_build_object('ok', true, 'minute_status', v_status);
END;
$$;

REVOKE ALL ON FUNCTION public.tier1_asociar_minute(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tier1_asociar_minute(text, uuid) TO anon, authenticated;
