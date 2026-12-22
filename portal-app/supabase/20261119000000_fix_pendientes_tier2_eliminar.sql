-- OBSOLETO, no ejecutar: crea una segunda version (text) que rompe la RPC con
-- PGRST203. Ver supabase/migrations/*_fix_pendientes_tier2_eliminar.sql.
-- Corrige pendientes_tier2_eliminar: nunca falla por falta de un agente activo.
-- Antes: lanzaba EXCEPTION "No se encontr� un miembro activo del equipo para actualizar"
--        cuando el agente vinculado no exist�a o no estaba en estado 'activo'.
-- Ahora: desvincula al agente si existe (sin exigir estado activo), borra el pendiente
--        y siempre devuelve { ok: true } salvo error real de base de datos.
CREATE OR REPLACE FUNCTION pendientes_tier2_eliminar(p_id text)
RETURNS jsonb AS $$
DECLARE
  v_nombre text;
BEGIN
  -- Leer nombre del pendiente antes de borrar (para intentar limpiar agente relacionado)
  SELECT nombre INTO v_nombre
  FROM pendientes_tier2
  WHERE id = p_id;

  -- Si hay un agente vinculado, desvincularlo sin exigir que est� activo.
  -- NOT FOUND se ignora intencionalmente: no hay agente o ya no est� activo.
  IF v_nombre IS NOT NULL THEN
    UPDATE agentes
    SET supervisor = NULL,
        estado = 'Sin supervisor'
    WHERE nombre = v_nombre;
  END IF;

  -- Eliminar el registro pendiente (DELETE sobre id inexistente es inofensivo)
  DELETE FROM pendientes_tier2
  WHERE id = p_id;

  RETURN jsonb_build_object('ok', true);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object('ok', false, 'error', SQLERRM);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
