-- ============================================================================
-- Migration: agregar 'activo' como valor válido de estado en equipo_empowerlink
--
-- Contexto:
--   El dashboard Global diferencia dos estados "buenos":
--     * NULL (sin estado asignado)        → 'Aceptado' (el agente figura en
--                                              el equipo pero todavía no fue
--                                              activado formalmente)
--     * 'activo' (valor explícito)        → 'Activo'   (el agente ya está
--                                              activo formalmente)
--
--   Antes, NULL se mostraba como 'Activo', lo cual ocultaba que el miembro
--   aún no había sido formalmente activado. Esta migración agrega 'activo'
--   como valor válido de la columna `estado` (sin tocar las filas existentes
--   con NULL) y actualiza la RPC rpc_set_agente_estado para que acepte el
--   nuevo valor.
-- ============================================================================

-- 1) Permitir 'activo' en el CHECK constraint.
ALTER TABLE public.equipo_empowerlink
  DROP CONSTRAINT IF EXISTS equipo_empowerlink_estado_check;
ALTER TABLE public.equipo_empowerlink
  ADD CONSTRAINT equipo_empowerlink_estado_check
  CHECK (estado IS NULL OR estado IN ('inactivo', 'debe entregar headmount', 'en proceso', 'activo'));

-- 2) Recrear la RPC rpc_set_agente_estado con la lista actualizada de
--    estados válidos. DROP + CREATE porque la firma cambia.
DROP FUNCTION IF EXISTS public.rpc_set_agente_estado(text, text);
CREATE FUNCTION public.rpc_set_agente_estado(
  p_nombre text,
  p_estado text
)
RETURNS TABLE (
  out_nombre text,
  out_estado text
)
LANGUAGE plpgsql
SECURITY DEFINER
VOLATILE
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_is_supervisor boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'No autenticado';
  END IF;

  -- null (Aceptado), activo, en proceso, debe entregar headmount, inactivo
  IF p_estado IS NOT NULL AND p_estado NOT IN ('inactivo', 'debe entregar headmount', 'en proceso', 'activo') THEN
    RAISE EXCEPTION 'Estado inválido: %', p_estado;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.recruiters
    WHERE id::text = v_uid::text AND role = 'supervisor'
  ) INTO v_is_supervisor;

  IF NOT v_is_supervisor THEN
    RAISE EXCEPTION 'Solo supervisores pueden modificar el tracker global';
  END IF;

  UPDATE public.equipo_empowerlink AS e
    SET estado = p_estado
    WHERE e.nombre = p_nombre
      AND COALESCE(e.origen, 'equipo') <> 'apply';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No se encontró el miembro "%"', p_nombre;
  END IF;

  RETURN QUERY
    SELECT e.nombre, e.estado
    FROM public.equipo_empowerlink AS e
    WHERE e.nombre = p_nombre
    LIMIT 1;
END;
$$;

GRANT EXECUTE ON FUNCTION public.rpc_set_agente_estado(text, text) TO authenticated;
