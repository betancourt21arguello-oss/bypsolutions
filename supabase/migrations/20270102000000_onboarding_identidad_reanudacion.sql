-- ============================================================================
-- Reanudación fluida del registro (Inicia): identificación por cédula,
-- correo guardado y cambio de correo.
-- ----------------------------------------------------------------------------
-- Las RPC solo las ejecuta service_role: la Edge Function onboarding-progreso
-- valida la entrada. Idempotente.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Datos mínimos de la cédula para decidir el camino de identidad:
--   finalizado | en_progreso | null, junto con el correo y nombre guardados.
-- Toma el registro más reciente (puede haber más de uno con la misma cédula).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.onboarding_datos_cedula(p_cedula text)
RETURNS TABLE (estado text, email text, nombre text, paso text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
           WHEN l.estado IN ('revision', 'aprobado', 'rechazado', 'eliminado') THEN 'finalizado'
           ELSE 'en_progreso'
         END,
         l.email,
         l.nombre,
         l.paso
    FROM public.onboarding_leads l
   WHERE l.cedula = btrim(p_cedula)
   ORDER BY l.creado_at DESC
   LIMIT 1;
$$;

-- ----------------------------------------------------------------------------
-- Cambiar el correo de un registro en curso, manteniendo su historial.
-- El token se obtiene tras confirmar el correo guardado (onboarding_buscar_progreso).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.onboarding_cambiar_email(
  p_token text,
  p_email text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_row public.onboarding_leads%ROWTYPE;
BEGIN
  IF v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$' THEN
    RAISE EXCEPTION 'email_invalido';
  END IF;

  SELECT * INTO v_row FROM public.onboarding_leads l WHERE l.token = p_token FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'token_invalido';
  END IF;
  IF v_row.estado IN ('revision', 'aprobado', 'rechazado', 'eliminado') THEN
    RAISE EXCEPTION 'solicitud_final';
  END IF;
  IF v_row.email = v_email THEN
    RETURN jsonb_build_object('ok', true, 'email', v_email, 'token', v_row.token);
  END IF;

  IF EXISTS (SELECT 1 FROM public.onboarding_leads l WHERE l.email = v_email AND l.token <> p_token) THEN
    RAISE EXCEPTION 'correo_en_uso';
  END IF;

  UPDATE public.onboarding_leads l
     SET email = v_email,
         actualizado_at = now()
   WHERE l.id = v_row.id;

  RETURN jsonb_build_object('ok', true, 'email', v_email, 'token', v_row.token);
END;
$$;

-- Si una cédula tiene más de un registro, reanudar siempre el más reciente.
CREATE OR REPLACE FUNCTION public.onboarding_buscar_progreso(
  p_cedula text,
  p_email text
)
RETURNS TABLE (token text, paso text, estado text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT l.token, l.paso, l.estado
    FROM public.onboarding_leads l
   WHERE l.cedula = btrim(p_cedula)
     AND l.email = lower(btrim(p_email))
   ORDER BY l.creado_at DESC
   LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.onboarding_datos_cedula(text) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.onboarding_cambiar_email(text, text) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.onboarding_buscar_progreso(text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.onboarding_datos_cedula(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.onboarding_cambiar_email(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.onboarding_buscar_progreso(text, text) TO service_role;
