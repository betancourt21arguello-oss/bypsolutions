-- ============================================================================
-- Registro reanudable: cada paso del formulario se guarda en onboarding_leads
-- y la persona puede volver, identificarse con cedula + correo y continuar
-- desde el paso donde lo dejo.
-- ----------------------------------------------------------------------------
-- Las RPC solo las ejecuta service_role (la Edge Function onboarding-progreso
-- valida la entrada). El token sigue siendo la sesion del navegador.
-- Idempotente.
-- ============================================================================

ALTER TABLE public.onboarding_leads
  ALTER COLUMN telefono DROP NOT NULL,
  ALTER COLUMN fecha_nacimiento DROP NOT NULL,
  ALTER COLUMN equipo DROP NOT NULL,
  ALTER COLUMN entorno DROP NOT NULL;

ALTER TABLE public.onboarding_leads
  ADD COLUMN IF NOT EXISTS paso text NOT NULL DEFAULT 'device';

-- Registros anteriores: el paso se deduce de lo que ya tienen.
UPDATE public.onboarding_leads
   SET paso = CASE
     WHEN estado IN ('revision', 'aprobado', 'rechazado', 'eliminado') THEN 'revision'
     WHEN activado_at IS NOT NULL THEN 'revision'
     WHEN minute_created_at IS NOT NULL THEN 'headmount'
     ELSE 'popup'
   END
 WHERE paso = 'device';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'onboarding_leads_paso_check') THEN
    ALTER TABLE public.onboarding_leads
      ADD CONSTRAINT onboarding_leads_paso_check
      CHECK (paso IN ('email', 'device', 'details', 'entorno', 'popup', 'creando',
                      'headmount', 'comprar', 'comodato', 'revision'));
  END IF;
END $$;

-- Estados en curso: el registro todavia se puede reanudar.
-- Estados finales: ya se envio o se cerro; no se modifica.

-- ----------------------------------------------------------------------------
-- Crear el registro al terminar el paso de correo, o reanudarlo.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.onboarding_iniciar(
  p_nombre text,
  p_email text,
  p_cedula text,
  p_nacionalidad text,
  p_paso text
)
RETURNS TABLE (id uuid, token text, paso text, estado text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_row public.onboarding_leads%ROWTYPE;
BEGIN
  IF p_paso NOT IN ('device', 'details', 'entorno', 'popup', 'creando', 'headmount', 'comprar', 'comodato', 'revision') THEN
    RAISE EXCEPTION 'paso_invalido';
  END IF;

  SELECT * INTO v_row FROM public.onboarding_leads l WHERE l.email = v_email;

  IF FOUND THEN
    IF v_row.cedula <> btrim(p_cedula) THEN
      RAISE EXCEPTION 'correo_otra_cedula';
    END IF;
    IF v_row.estado IN ('revision', 'aprobado', 'rechazado', 'eliminado') THEN
      RAISE EXCEPTION 'solicitud_final';
    END IF;
    RETURN QUERY SELECT v_row.id, v_row.token, v_row.paso, v_row.estado;
    RETURN;
  END IF;

  SELECT * INTO v_row FROM public.onboarding_leads l WHERE l.cedula = btrim(p_cedula) AND l.nacionalidad = p_nacionalidad
   ORDER BY l.creado_at DESC LIMIT 1;
  IF FOUND THEN
    IF v_row.estado IN ('revision', 'aprobado', 'rechazado', 'eliminado') THEN
      RAISE EXCEPTION 'solicitud_final';
    END IF;
    RAISE EXCEPTION 'cedula_con_otro_correo';
  END IF;

  INSERT INTO public.onboarding_leads (nombre, email, cedula, nacionalidad, estado, paso)
  VALUES (btrim(p_nombre), v_email, btrim(p_cedula), p_nacionalidad, 'en_popup', p_paso)
  RETURNING * INTO v_row;

  RETURN QUERY SELECT v_row.id, v_row.token, v_row.paso, v_row.estado;
END;
$$;

-- ----------------------------------------------------------------------------
-- Guardar el avance de un paso (datos del formulario que ya se confirmaron).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.onboarding_guardar_paso(
  p_token text,
  p_paso text,
  p_datos jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.onboarding_leads%ROWTYPE;
BEGIN
  IF p_paso NOT IN ('email', 'device', 'details', 'entorno', 'popup', 'creando', 'headmount', 'comprar', 'comodato', 'revision') THEN
    RAISE EXCEPTION 'paso_invalido';
  END IF;

  SELECT * INTO v_row FROM public.onboarding_leads l WHERE l.token = p_token FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'token_invalido';
  END IF;
  IF v_row.estado IN ('revision', 'aprobado', 'rechazado', 'eliminado') THEN
    RETURN jsonb_build_object('ok', true, 'paso', v_row.paso, 'estado', v_row.estado);
  END IF;

  UPDATE public.onboarding_leads l
     SET nombre = COALESCE(NULLIF(btrim(p_datos->>'nombre'), ''), l.nombre),
         telefono = COALESCE(NULLIF(btrim(p_datos->>'telefono'), ''), l.telefono),
         fecha_nacimiento = COALESCE(NULLIF(p_datos->>'fechaNacimiento', '')::date, l.fecha_nacimiento),
         referido_por = COALESCE(NULLIF(btrim(p_datos->>'referidoPor'), ''), l.referido_por),
         equipo = COALESCE(NULLIF(p_datos->>'equipo', ''), l.equipo),
         equipo_verificacion = COALESCE(NULLIF(p_datos->>'equipoVerificacion', ''), l.equipo_verificacion),
         entorno = COALESCE(NULLIF(p_datos->>'entorno', ''), l.entorno),
         paso = p_paso,
         actualizado_at = now()
   WHERE l.id = v_row.id
   RETURNING * INTO v_row;

  RETURN jsonb_build_object('ok', true, 'paso', v_row.paso, 'estado', v_row.estado);
END;
$$;

-- ----------------------------------------------------------------------------
-- Buscar un registro en curso por cedula + correo (ambos deben coincidir).
-- ----------------------------------------------------------------------------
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
   LIMIT 1;
$$;

-- ----------------------------------------------------------------------------
-- Estado de una cedula sin revelar datos: 'en_progreso', 'finalizado' o null.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.onboarding_estado_cedula(p_cedula text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
           WHEN l.estado IN ('revision', 'aprobado', 'rechazado', 'eliminado') THEN 'finalizado'
           ELSE 'en_progreso'
         END
    FROM public.onboarding_leads l
   WHERE l.cedula = btrim(p_cedula)
   ORDER BY l.creado_at DESC
   LIMIT 1;
$$;

-- ----------------------------------------------------------------------------
-- onboarding_get devuelve tambien el paso actual para reanudar.
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.onboarding_get(text);

CREATE OR REPLACE FUNCTION public.onboarding_get(p_token text)
RETURNS TABLE (
  id uuid,
  nombre text,
  email text,
  cedula text,
  nacionalidad text,
  telefono text,
  fecha_nacimiento date,
  referido_por text,
  equipo text,
  equipo_verificacion text,
  entorno text,
  minute_email text,
  minute_password text,
  minute_created_at timestamptz,
  headmount_choice text,
  headmount_order text,
  headmount_paid boolean,
  oficina jsonb,
  estado text,
  paso text,
  creado_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT l.id, l.nombre, l.email, l.cedula, l.nacionalidad, l.telefono,
         l.fecha_nacimiento, l.referido_por, l.equipo, l.equipo_verificacion,
         l.entorno, l.minute_email, l.minute_password, l.minute_created_at,
         l.headmount_choice, l.headmount_order, l.headmount_paid, l.oficina,
         l.estado, l.paso, l.creado_at
  FROM public.onboarding_leads l
  WHERE l.token = p_token;
END;
$$;

REVOKE ALL ON FUNCTION public.onboarding_get(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.onboarding_get(text) TO anon, authenticated;

-- Solo la Edge Function (service_role) llama a estas RPC.
REVOKE ALL ON FUNCTION public.onboarding_iniciar(text, text, text, text, text) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.onboarding_guardar_paso(text, text, jsonb) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.onboarding_buscar_progreso(text, text) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.onboarding_estado_cedula(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.onboarding_iniciar(text, text, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.onboarding_guardar_paso(text, text, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.onboarding_buscar_progreso(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.onboarding_estado_cedula(text) TO service_role;
