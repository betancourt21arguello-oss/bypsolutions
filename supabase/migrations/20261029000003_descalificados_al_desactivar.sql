CREATE OR REPLACE FUNCTION public.rpc_actualizar_inactivacion_equipo(
  p_nombre text,
  p_participante_id text,
  p_accion text,
  p_comentario text DEFAULT NULL,
  p_numero_guia text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
VOLATILE
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_participante_id text := NULLIF(BTRIM(p_participante_id), '');
  v_is_supervisor boolean;
  v_filas_actualizadas integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'No autenticado';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.recruiters
    WHERE id = v_uid
      AND role = 'supervisor'
  ) INTO v_is_supervisor;

  IF NOT v_is_supervisor THEN
    RAISE EXCEPTION 'Solo supervisores pueden desactivar miembros de su equipo';
  END IF;

  IF p_accion IS NULL OR p_accion NOT IN (
    'debe_devolver',
    'no_reingresar',
    'reingreso_recomendado',
    'devuelto',
    'inhabilitar',
    'agregar_guia'
  ) THEN
    RAISE EXCEPTION 'Acción de desactivación inválida';
  END IF;

  IF p_accion = 'reingreso_recomendado'
     AND NULLIF(BTRIM(p_comentario), '') IS NULL THEN
    RAISE EXCEPTION 'El comentario de reingreso es obligatorio';
  END IF;

  IF p_accion = 'agregar_guia'
     AND NULLIF(BTRIM(p_numero_guia), '') IS NULL THEN
    RAISE EXCEPTION 'El número de guía es obligatorio';
  END IF;

  WITH actualizados AS (
    UPDATE public.equipo_empowerlink AS e
    SET inactivados = CASE
          WHEN p_accion = 'debe_devolver' THEN false
          WHEN p_accion IN ('no_reingresar', 'reingreso_recomendado', 'devuelto', 'inhabilitar') THEN true
          ELSE COALESCE(e.inactivados, false)
        END,
        estado_devolucion_headmount = CASE
          WHEN p_accion = 'debe_devolver' THEN 'debe devolver headmount'
          WHEN p_accion = 'no_reingresar' THEN 'no devuelve'
          WHEN p_accion = 'reingreso_recomendado' THEN 'exento'
          WHEN p_accion = 'devuelto' THEN 'devuelto'
          WHEN p_accion = 'inhabilitar' THEN 'debe headmount'
          ELSE e.estado_devolucion_headmount
        END,
        guia_devolucion_headmount = CASE
          WHEN p_accion = 'agregar_guia' THEN BTRIM(p_numero_guia)
          ELSE e.guia_devolucion_headmount
        END,
        reingreso_recomendado = CASE
          WHEN p_accion = 'debe_devolver' THEN NULL
          WHEN p_accion IN ('no_reingresar', 'inhabilitar') THEN false
          WHEN p_accion IN ('reingreso_recomendado', 'devuelto') THEN true
          ELSE e.reingreso_recomendado
        END,
        comentario_reingreso = CASE
          WHEN p_accion IN ('debe_devolver', 'no_reingresar', 'inhabilitar') THEN NULL
          WHEN p_accion = 'reingreso_recomendado' THEN BTRIM(p_comentario)
          WHEN p_accion = 'devuelto' THEN 'Headmount devuelto; recomendado para reingreso.'
          ELSE e.comentario_reingreso
        END,
        motivo_inactivacion = CASE
          WHEN p_accion = 'debe_devolver' THEN NULL
          WHEN p_accion = 'no_reingresar' THEN 'no_puede_reingresar'
          WHEN p_accion = 'reingreso_recomendado' THEN 'reingreso_recomendado'
          WHEN p_accion = 'devuelto' THEN 'headmount_devuelto'
          WHEN p_accion = 'inhabilitar' THEN 'debe_headmount'
          ELSE e.motivo_inactivacion
        END
    WHERE e.suppervisot_id = v_uid
      AND COALESCE(e.origen, 'equipo') <> 'apply'
      AND COALESCE(e.inactivados, false) = false
      AND (
        (v_participante_id IS NOT NULL AND e.participante_id::text = v_participante_id)
        OR (v_participante_id IS NULL AND e.nombre = p_nombre)
      )
      AND (
        p_accion NOT IN ('agregar_guia', 'devuelto', 'inhabilitar')
        OR e.estado_devolucion_headmount = 'debe devolver headmount'
      )
    RETURNING e.nombre, e.whatsapp
  ),
  descalificados_insertados AS (
    INSERT INTO public.descalificados (name, whatsapp)
    SELECT a.nombre,
           NULLIF(regexp_replace(COALESCE(a.whatsapp::text, ''), '[^0-9]', '', 'g'), '')::numeric
    FROM actualizados a
    WHERE p_accion IN ('no_reingresar', 'reingreso_recomendado', 'devuelto', 'inhabilitar')
    RETURNING id
  )
  SELECT COUNT(*) INTO v_filas_actualizadas FROM actualizados;

  IF v_filas_actualizadas = 0 THEN
    RAISE EXCEPTION 'No se encontró un miembro activo del equipo para actualizar';
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'inactivados', p_accion IN ('no_reingresar', 'reingreso_recomendado', 'devuelto', 'inhabilitar'),
    'descalificados_registrados', CASE
      WHEN p_accion IN ('no_reingresar', 'reingreso_recomendado', 'devuelto', 'inhabilitar') THEN v_filas_actualizadas
      ELSE 0
    END
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.rpc_actualizar_inactivacion_equipo(text, text, text, text, text) TO authenticated;
