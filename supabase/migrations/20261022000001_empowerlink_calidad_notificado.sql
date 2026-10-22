-- ============================================================================
-- Migration: Feedback de calidad EmpowerLink para supervisores (portal-app)
--
-- Objetivo:
--   Los supervisores ven en su acceso de @portal-app/ solo las alertas de
--   calidad de public.empowerlink_calidad que pertenecen a su equipo propio.
--   El match es exacto por nombre: empowerlink_calidad.nombre =
--   equipo_empowerlink.nombre.
--
--   Cada alerta trae un boton "Notificado" que marca la fila como notificada
--   (nueva columna notificado), tras lo cual deja de aparecer en la app.
--   Solo alertas nuevas / no notificadas aparecen.
--
-- Columnas nuevas en public.empowerlink_calidad:
--   notificado       boolean   NOT NULL DEFAULT false
--   notificado_at    timestamptz
--   notificado_by    uuid      -> public.recruiters.id
-- ============================================================================

-- 1) Asegurar que la tabla existe y tiene las columnas base (por si acaso).
CREATE TABLE IF NOT EXISTS public.empowerlink_calidad (
  data_id            text      NOT NULL,
  nombre             text      NOT NULL,
  categoria          text,
  avisos_numero      integer,
  avisos_limite      integer,
  aviso_expira       date,
  aviso_cliente      text,
  detalle_mejora     text,
  tendencia          text,
  contexto           text,
  html_crudo         text,
  creado_at          timestamptz NOT NULL DEFAULT now(),
  actualizado_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT empowerlink_calidad_pkey PRIMARY KEY (data_id)
) TABLESPACE pg_default;

-- 2) Asegurar funcion trigger para actualizado_at (si no existe).
CREATE OR REPLACE FUNCTION public.set_updated_at_empowerlink_calidad()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.actualizado_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_set_updated_at_empowerlink_calidad
  ON public.empowerlink_calidad;

CREATE TRIGGER trg_set_updated_at_empowerlink_calidad
  BEFORE INSERT OR UPDATE ON public.empowerlink_calidad
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at_empowerlink_calidad();

-- 3) Añadir columnas de notificacion.
ALTER TABLE public.empowerlink_calidad
  ADD COLUMN IF NOT EXISTS notificado       boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS notificado_at    timestamptz,
  ADD COLUMN IF NOT EXISTS notificado_by    uuid REFERENCES public.recruiters(id);

-- 4) Indice para consultas pendientes por nombre / notificado.
CREATE INDEX IF NOT EXISTS idx_empowerlink_calidad_notificado_nombre
  ON public.empowerlink_calidad (notificado, nombre);

-- 5) Habilitar RLS.
ALTER TABLE IF EXISTS public.empowerlink_calidad ENABLE ROW LEVEL SECURITY;

-- 6) Politica de lectura: el supervisor ve solo filas de calidad de su equipo.
DROP POLICY IF EXISTS "supervisor_read_own_team_calidad" ON public.empowerlink_calidad;
CREATE POLICY "supervisor_read_own_team_calidad"
  ON public.empowerlink_calidad
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.equipo_empowerlink e
      WHERE e.nombre = empowerlink_calidad.nombre
        AND e.suppervisot_id::text = auth.uid()::text
    )
  );

-- 7) Politica de escritura (UPDATE): el supervisor marca notificado solo su equipo.
DROP POLICY IF EXISTS "supervisor_update_own_team_calidad" ON public.empowerlink_calidad;
CREATE POLICY "supervisor_update_own_team_calidad"
  ON public.empowerlink_calidad
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.equipo_empowerlink e
      WHERE e.nombre = empowerlink_calidad.nombre
        AND e.suppervisot_id::text = auth.uid()::text
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.equipo_empowerlink e
      WHERE e.nombre = empowerlink_calidad.nombre
        AND e.suppervisot_id::text = auth.uid()::text
    )
  );

-- 8) RPC SECURITY DEFINER para marcar como notificado.
--    Valida que el llamador sea supervisor y que la calidad pertenezca a su equipo.
DROP FUNCTION IF EXISTS public.rpc_marcar_calidad_notificado(text);
CREATE FUNCTION public.rpc_marcar_calidad_notificado(p_data_id text)
RETURNS TABLE (
  out_data_id      text,
  out_notificado   boolean,
  out_notificado_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
VOLATILE
AS $$
DECLARE
  v_uid  uuid := auth.uid();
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
    RAISE EXCEPTION 'Solo supervisores pueden notificar feedback de calidad';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.empowerlink_calidad c
    JOIN public.equipo_empowerlink e ON e.nombre = c.nombre
    WHERE c.data_id = p_data_id
      AND e.suppervisot_id::text = v_uid::text
      AND c.notificado = false
  ) THEN
    RAISE EXCEPTION 'No existe calidad pendiente para tu equipo con data_id %', p_data_id;
  END IF;

  UPDATE public.empowerlink_calidad
  SET notificado      = true,
      notificado_at   = now(),
      notificado_by   = v_uid,
      actualizado_at  = now()
  WHERE data_id = p_data_id;

  RETURN QUERY
  SELECT c.data_id, c.notificado, c.notificado_at
  FROM public.empowerlink_calidad c
  WHERE c.data_id = p_data_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.rpc_marcar_calidad_notificado(text) TO authenticated;
