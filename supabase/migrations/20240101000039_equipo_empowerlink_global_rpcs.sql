-- ============================================================================
-- Migration: RPCs SECURITY DEFINER para edición de equipo_empowerlink desde Global
--
-- Contexto:
--   El dashboard "Global" permite a cualquier supervisor marcar headmount,
--   estado (inactivo / debe entregar / en proceso) y justificación sobre
--   miembros de equipo_empowerlink. La política RLS UPDATE existente
--   ("supervisor_update_own_team") solo permite editar filas donde
--   suppervisot_id = auth.uid(), pero Global necesita editar miembros de
--   cualquier supervisor.
--
--   Para no relajar la política RLS (que protege al resto de la app), creamos
--   RPCs SECURITY DEFINER que validan que el llamador es un supervisor
--   autenticado y luego ejecutan el UPDATE sin pasar por RLS.
--
-- Cada RPC:
--   1. Verifica que auth.uid() está presente.
--   2. Verifica que el rol en recruiters es 'supervisor'.
--   3. Ejecuta el UPDATE sobre la fila indicada y devuelve el nombre.
-- ============================================================================

-- 1) Toggle de headmount. Si se activa (goingOn = true), también limpia
--    `estado` (porque ya no debe estar "debe entregar headmount" ni "en proceso").
CREATE OR REPLACE FUNCTION public.rpc_toggle_headmount(
  p_nombre text,
  p_tiene_headmount boolean
)
RETURNS TABLE (nombre text, tiene_headmount boolean, estado text)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_is_supervisor boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'No autenticado';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.recruiters
    WHERE id::text = v_uid::text AND role = 'supervisor'
  ) INTO v_is_supervisor;

  IF NOT v_is_supervisor THEN
    RAISE EXCEPTION 'Solo supervisores pueden modificar el tracker global';
  END IF;

  UPDATE public.equipo_empowerlink
    SET tiene_headmount = p_tiene_headmount,
        estado = CASE WHEN p_tiene_headmount THEN NULL ELSE estado END
    WHERE nombre = p_nombre;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No se encontró el miembro "%"', p_nombre;
  END IF;

  RETURN QUERY
    SELECT e.nombre, e.tiene_headmount, e.estado
    FROM public.equipo_empowerlink e
    WHERE e.nombre = p_nombre
    LIMIT 1;
END;
$$;

GRANT EXECUTE ON FUNCTION public.rpc_toggle_headmount(text, boolean) TO authenticated;

-- 2) Set estado (inactivo / debe entregar headmount / en proceso / null)
CREATE OR REPLACE FUNCTION public.rpc_set_agente_estado(
  p_nombre text,
  p_estado text
)
RETURNS TABLE (nombre text, estado text)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_is_supervisor boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'No autenticado';
  END IF;

  IF p_estado IS NOT NULL AND p_estado NOT IN ('inactivo', 'debe entregar headmount', 'en proceso') THEN
    RAISE EXCEPTION 'Estado inválido: %', p_estado;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.recruiters
    WHERE id::text = v_uid::text AND role = 'supervisor'
  ) INTO v_is_supervisor;

  IF NOT v_is_supervisor THEN
    RAISE EXCEPTION 'Solo supervisores pueden modificar el tracker global';
  END IF;

  UPDATE public.equipo_empowerlink
    SET estado = p_estado
    WHERE nombre = p_nombre;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No se encontró el miembro "%"', p_nombre;
  END IF;

  RETURN QUERY
    SELECT e.nombre, e.estado
    FROM public.equipo_empowerlink e
    WHERE e.nombre = p_nombre
    LIMIT 1;
END;
$$;

GRANT EXECUTE ON FUNCTION public.rpc_set_agente_estado(text, text) TO authenticated;

-- 3) Set justificación (cuando el agente tiene 0h y sin headmount)
CREATE OR REPLACE FUNCTION public.rpc_set_agente_justificacion(
  p_nombre text,
  p_justificacion text
)
RETURNS TABLE (
  nombre text,
  justificacion text,
  justificacion_at timestamptz,
  justificacion_by uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_is_supervisor boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'No autenticado';
  END IF;

  IF p_justificacion IS NULL OR length(trim(p_justificacion)) = 0 THEN
    RAISE EXCEPTION 'La justificación no puede estar vacía';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.recruiters
    WHERE id::text = v_uid::text AND role = 'supervisor'
  ) INTO v_is_supervisor;

  IF NOT v_is_supervisor THEN
    RAISE EXCEPTION 'Solo supervisores pueden modificar el tracker global';
  END IF;

  UPDATE public.equipo_empowerlink
    SET justificacion = p_justificacion,
        justificacion_at = now(),
        justificacion_by = v_uid
    WHERE nombre = p_nombre;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No se encontró el miembro "%"', p_nombre;
  END IF;

  RETURN QUERY
    SELECT e.nombre, e.justificacion, e.justificacion_at, e.justificacion_by
    FROM public.equipo_empowerlink e
    WHERE e.nombre = p_nombre
    LIMIT 1;
END;
$$;

GRANT EXECUTE ON FUNCTION public.rpc_set_agente_justificacion(text, text) TO authenticated;
