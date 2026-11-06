ALTER TABLE public.empowerlink_calidad
  ADD COLUMN IF NOT EXISTS empresa text,
  ADD COLUMN IF NOT EXISTS feedback_titulo text,
  ADD COLUMN IF NOT EXISTS lo_que_pide_cliente text,
  ADD COLUMN IF NOT EXISTS feedback_detalles jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE TABLE IF NOT EXISTS public.empowerlink_calidad_cuentas (
  data_id text NOT NULL REFERENCES public.empowerlink_calidad(data_id) ON DELETE CASCADE,
  cuenta_key text NOT NULL,
  empresa text,
  etiqueta text,
  es_actual boolean NOT NULL DEFAULT false,
  estado text,
  horas_subidas numeric,
  horas_aceptadas numeric,
  horas_pendientes numeric,
  horas_rechazadas numeric,
  porcentaje_rechazado text,
  rechazos_14d integer,
  ultima_actividad text,
  actualizado_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (data_id, cuenta_key)
);

CREATE INDEX IF NOT EXISTS idx_empowerlink_calidad_cuentas_empresa
  ON public.empowerlink_calidad_cuentas (empresa, data_id);

ALTER TABLE public.empowerlink_calidad_cuentas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.empowerlink_calidad_cuentas FROM anon, authenticated;
GRANT ALL ON TABLE public.empowerlink_calidad_cuentas TO service_role;

DROP FUNCTION IF EXISTS public.get_empresas_ranking_calidad();
CREATE FUNCTION public.get_empresas_ranking_calidad()
RETURNS TABLE (
  empresa_id text,
  empresa text,
  agentes integer,
  horas_producidas_14d numeric,
  horas_aprobadas_14d numeric,
  personas jsonb,
  feedback jsonb
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Se requiere iniciar sesión';
  END IF;

  SELECT lower(r.role)
    INTO v_role
    FROM public.recruiters r
   WHERE r.id = v_uid;

  IF v_role IS NULL OR v_role NOT IN ('admin', 'supervisor') THEN
    RAISE EXCEPTION 'Acceso denegado';
  END IF;

  RETURN QUERY
  WITH ultimas_fotos AS (
    SELECT DISTINCT ON (p.empresa_id, p.nombre, p.medida)
           p.empresa_id,
           p.empresa,
           p.nombre,
           p.medida,
           coalesce(p.total_horas, 0)::numeric AS total_horas
      FROM public.podio_comercios p
     WHERE p.vista = 'empresa'
       AND p.medida IN ('prod', 'apr')
       AND p.fecha >= (now() AT TIME ZONE 'America/Caracas')::date - 13
       AND p.fecha <= (now() AT TIME ZONE 'America/Caracas')::date
       AND (
         v_role = 'admin'
         OR EXISTS (
           SELECT 1
             FROM public.podio_comercios_asignado a
            WHERE a.nombre_comercio = p.nombre
              AND a.supervisor_id = v_uid
         )
       )
     ORDER BY p.empresa_id, p.nombre, p.medida, p.fecha DESC, p.created_at DESC
  ),
  personas_por_empresa AS (
    SELECT f.empresa_id,
           max(f.empresa) AS empresa,
           f.nombre AS nombre_scraper,
           coalesce(max(eq.nombre), f.nombre) AS nombre,
           round(coalesce(max(f.total_horas) FILTER (WHERE f.medida = 'prod'), 0), 2) AS horas_producidas_14d,
           round(coalesce(max(f.total_horas) FILTER (WHERE f.medida = 'apr'), 0), 2) AS horas_aprobadas_14d
      FROM ultimas_fotos f
      LEFT JOIN LATERAL (
        SELECT e.nombre
          FROM public.equipo_empowerlink e
         WHERE public._byp_norm2(f.nombre) LIKE public._byp_norm2(e.nombre) || '%'
         ORDER BY length(public._byp_norm2(e.nombre)) DESC
         LIMIT 1
      ) eq ON true
     GROUP BY f.empresa_id, f.nombre
  ),
  empresas_metricas AS (
    SELECT public._byp_norm2(p.empresa) AS empresa_key,
           max(p.empresa_id) AS empresa_id,
           max(p.empresa) AS empresa,
           count(*)::integer AS agentes,
           round(sum(p.horas_producidas_14d), 2) AS horas_producidas_14d,
           round(sum(p.horas_aprobadas_14d), 2) AS horas_aprobadas_14d,
           jsonb_agg(
             jsonb_build_object(
               'nombre', p.nombre,
               'horas_producidas_14d', p.horas_producidas_14d,
               'horas_aprobadas_14d', p.horas_aprobadas_14d
             )
             ORDER BY p.horas_producidas_14d DESC, p.horas_aprobadas_14d DESC, p.nombre
           ) AS personas
      FROM personas_por_empresa p
     WHERE nullif(btrim(p.empresa), '') IS NOT NULL
     GROUP BY public._byp_norm2(p.empresa)
  ),
  calidad_base AS (
    SELECT c.data_id,
           c.nombre,
           coalesce(
             nullif(btrim(c.empresa), ''),
             CASE WHEN lower(btrim(e.fuente)) = 'gente directa' THEN NULL ELSE nullif(btrim(e.fuente), '') END,
             pc.empresa,
             'Sin empresa'
           ) AS empresa,
           c.categoria,
           c.feedback_titulo,
           c.lo_que_pide_cliente,
           c.feedback_detalles,
           c.aviso_cliente,
           c.detalle_mejora,
           c.tendencia,
           c.avisos_numero,
           c.avisos_limite,
           c.aviso_expira,
           c.actualizado_at
      FROM public.empowerlink_calidad c
      LEFT JOIN public.equipo_empowerlink e ON e.nombre = c.nombre
      LEFT JOIN LATERAL (
        SELECT p.empresa
          FROM public.podio_comercios p
         WHERE p.vista = 'empresa'
           AND p.fecha >= (now() AT TIME ZONE 'America/Caracas')::date - 30
           AND public._byp_norm2(p.nombre) LIKE public._byp_norm2(c.nombre) || '%'
         ORDER BY p.fecha DESC, p.created_at DESC
         LIMIT 1
      ) pc ON true
     WHERE coalesce(c.notificado, false) = false
       AND (
         v_role = 'admin'
         OR EXISTS (
           SELECT 1
             FROM public.equipo_empowerlink e2
            WHERE e2.nombre = c.nombre
              AND e2.suppervisot_id::text = v_uid::text
         )
       )
  ),
  calidad_personas AS (
    SELECT q.data_id,
           q.nombre,
           q.empresa,
           q.categoria,
           q.feedback_titulo,
           q.lo_que_pide_cliente,
           q.feedback_detalles,
           q.aviso_cliente,
           q.detalle_mejora,
           q.tendencia,
           q.avisos_numero,
           q.avisos_limite,
           q.aviso_expira,
           q.actualizado_at,
           coalesce((
             SELECT jsonb_agg(
               jsonb_build_object(
                 'etiqueta', a.etiqueta,
                 'es_actual', a.es_actual,
                 'estado', a.estado,
                 'horas_subidas', a.horas_subidas,
                 'horas_aceptadas', a.horas_aceptadas,
                 'horas_pendientes', a.horas_pendientes,
                 'horas_rechazadas', a.horas_rechazadas,
                 'porcentaje_rechazado', a.porcentaje_rechazado,
                 'rechazos_14d', a.rechazos_14d,
                 'ultima_actividad', a.ultima_actividad
               )
               ORDER BY a.es_actual DESC, a.cuenta_key
             )
               FROM public.empowerlink_calidad_cuentas a
              WHERE a.data_id = q.data_id
                AND (a.empresa IS NULL OR public._byp_norm2(a.empresa) = public._byp_norm2(q.empresa))
           ), '[]'::jsonb) AS cuentas
      FROM calidad_base q
  ),
  feedback_por_empresa AS (
    SELECT public._byp_norm2(q.empresa) AS empresa_key,
           max(q.empresa) AS empresa,
           jsonb_agg(
             jsonb_build_object(
               'data_id', q.data_id,
               'nombre', q.nombre,
               'categoria', q.categoria,
               'feedback_titulo', q.feedback_titulo,
               'lo_que_pide_cliente', q.lo_que_pide_cliente,
               'feedback_detalles', q.feedback_detalles,
               'aviso_cliente', q.aviso_cliente,
               'detalle_mejora', q.detalle_mejora,
               'tendencia', q.tendencia,
               'avisos_numero', q.avisos_numero,
               'avisos_limite', q.avisos_limite,
               'aviso_expira', q.aviso_expira,
               'actualizado_at', q.actualizado_at,
               'cuentas', q.cuentas
             )
             ORDER BY q.actualizado_at DESC, q.nombre
           ) AS feedback
      FROM calidad_personas q
     GROUP BY public._byp_norm2(q.empresa)
  ),
  todas_empresas AS (
    SELECT x.empresa_key, max(x.empresa_id) AS empresa_id, max(x.empresa) AS empresa
      FROM (
        SELECT m.empresa_key, m.empresa_id, m.empresa FROM empresas_metricas m
        UNION ALL
        SELECT q.empresa_key, NULL::text AS empresa_id, q.empresa FROM feedback_por_empresa q
      ) x
     WHERE nullif(x.empresa_key, '') IS NOT NULL
     GROUP BY x.empresa_key
  )
  SELECT coalesce(m.empresa_id, e.empresa_id),
         coalesce(m.empresa, e.empresa),
         coalesce(m.agentes, 0),
         coalesce(m.horas_producidas_14d, 0),
         coalesce(m.horas_aprobadas_14d, 0),
         coalesce(m.personas, '[]'::jsonb),
         coalesce(q.feedback, '[]'::jsonb)
    FROM todas_empresas e
    LEFT JOIN empresas_metricas m ON m.empresa_key = e.empresa_key
    LEFT JOIN feedback_por_empresa q ON q.empresa_key = e.empresa_key
   ORDER BY coalesce(m.horas_producidas_14d, 0) DESC, coalesce(m.empresa, e.empresa);
END;
$$;

REVOKE ALL ON FUNCTION public.get_empresas_ranking_calidad() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_empresas_ranking_calidad() TO authenticated;
