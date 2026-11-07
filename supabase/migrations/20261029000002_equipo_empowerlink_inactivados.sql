ALTER TABLE public.equipo_empowerlink
  ADD COLUMN IF NOT EXISTS inactivados boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS estado_devolucion_headmount text,
  ADD COLUMN IF NOT EXISTS guia_devolucion_headmount text,
  ADD COLUMN IF NOT EXISTS reingreso_recomendado boolean,
  ADD COLUMN IF NOT EXISTS comentario_reingreso text,
  ADD COLUMN IF NOT EXISTS motivo_inactivacion text;

DROP FUNCTION IF EXISTS public.get_equipo(text);
CREATE FUNCTION public.get_equipo(p_supervisor_id text)
RETURNS TABLE (
  nombre text,
  horas_aprobadas text,
  no_aprobadas text,
  supervisor text,
  flag text,
  participante_id text,
  tiene_headmount boolean,
  estado text,
  inactivados boolean,
  estado_devolucion_headmount text,
  guia_devolucion_headmount text,
  reingreso_recomendado boolean,
  comentario_reingreso text,
  motivo_inactivacion text
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT e.nombre,
         e.horas_aprobadas,
         e.no_aprobadas,
         e.supervisor::text,
         e.flag,
         e.participante_id::text,
         COALESCE(e.tiene_headmount, false),
         e.estado,
         COALESCE(e.inactivados, false),
         e.estado_devolucion_headmount,
         e.guia_devolucion_headmount,
         e.reingreso_recomendado,
         e.comentario_reingreso,
         e.motivo_inactivacion
  FROM public.equipo_empowerlink e
  WHERE e.suppervisot_id::text = p_supervisor_id
    AND COALESCE(e.origen, 'equipo') <> 'apply';
$$;

GRANT EXECUTE ON FUNCTION public.get_equipo(text) TO anon, authenticated;

DROP FUNCTION IF EXISTS public.get_equipo_global();
CREATE FUNCTION public.get_equipo_global()
RETURNS TABLE (
  nombre text,
  horas_aprobadas text,
  no_aprobadas text,
  supervisor text,
  flag text,
  suppervisot_id uuid,
  fuente text,
  created_at timestamptz,
  updated_at timestamptz,
  tiene_headmount boolean,
  justificacion text,
  justificacion_at timestamptz,
  justificacion_by uuid,
  estado text,
  inactivados boolean,
  estado_devolucion_headmount text,
  guia_devolucion_headmount text,
  reingreso_recomendado boolean,
  comentario_reingreso text,
  motivo_inactivacion text
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT nombre,
         horas_aprobadas,
         no_aprobadas,
         supervisor,
         flag,
         suppervisot_id,
         fuente,
         created_at,
         updated_at,
         tiene_headmount,
         justificacion,
         justificacion_at,
         justificacion_by,
         estado,
         COALESCE(inactivados, false),
         estado_devolucion_headmount,
         guia_devolucion_headmount,
         reingreso_recomendado,
         comentario_reingreso,
         motivo_inactivacion
  FROM public.equipo_empowerlink
  WHERE COALESCE(origen, 'equipo') <> 'apply';
$$;

GRANT EXECUTE ON FUNCTION public.get_equipo_global() TO authenticated;

DROP FUNCTION IF EXISTS public.rpc_actualizar_inactivacion_equipo(text, text, text, text, text);
CREATE FUNCTION public.rpc_actualizar_inactivacion_equipo(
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
    );

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No se encontró un miembro activo del equipo para actualizar';
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'inactivados', p_accion IN ('no_reingresar', 'reingreso_recomendado', 'devuelto', 'inhabilitar')
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.rpc_actualizar_inactivacion_equipo(text, text, text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_informe_roster()
RETURNS TABLE (
  nombre               text,
  supervisor           text,
  suppervisot_id       uuid,
  estado               text,
  head_mount           text,
  elegible             boolean,
  motivo_exclusion     text,
  whatsapp             text,
  correo_institucional text,
  participante_id      text,
  buzon_creado         boolean,
  clave_lista          boolean,
  que_falta            text,
  horas_aprobadas      text,
  no_aprobadas         text,
  prev_month           text,
  updated_at           timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  WITH clasificado AS (
    SELECT e.*,
           lower(btrim(COALESCE(e.head_mount, ''))) AS hm,
           lower(btrim(COALESCE(e.estado, ''))) AS est
    FROM public.equipo_empowerlink e
    WHERE e.nombre IS NOT NULL
      AND btrim(e.nombre) <> ''
      AND COALESCE(e.origen, 'equipo') <> 'apply'
      AND COALESCE(e.inactivados, false) = false
  )
  SELECT c.nombre,
         c.supervisor,
         c.suppervisot_id,
         c.estado,
         c.head_mount,
         (c.est = 'activo') AS elegible,
         CASE
           WHEN c.est <> 'activo' THEN 'estado ' || COALESCE(NULLIF(c.est, ''), 'sin dato')
           ELSE NULL
         END AS motivo_exclusion,
         CASE WHEN c.est = 'activo' THEN c.whatsapp END,
         CASE WHEN c.est = 'activo' THEN c.correo_institucional END,
         CASE WHEN c.est = 'activo' THEN c.participante_id END,
         c.buzon_creado,
         c.clave_lista,
         c.que_falta,
         c.horas_aprobadas,
         c.no_aprobadas,
         c."PREV_MONTH",
         c.updated_at
  FROM clasificado c
  ORDER BY
    (c.est = 'activo') DESC,
    c.supervisor NULLS LAST,
    c.nombre;
$fn$;
