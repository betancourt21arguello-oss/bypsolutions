-- ============================================================================
-- Migration: equipo_empowerlink agent status (estado)
--
-- Adds a `estado` text column to equipo_empowerlink so a supervisor can mark
-- each agent as one of:
--   NULL          → Activo (default; not marked as anything special)
--   'inactivo'    → Agente desactivado
--   'debe entregar headmount'
--                 → El agente tiene headmount aún sin entregar
--   'en proceso'  → Aún no recibe su headmount para iniciar
--
-- Also:
--   * Extends the existing supervisor_update_own_team policy so it allows
--     the same column writes it already allowed.
--   * Extends get_equipo_global() to return the new column.
-- ============================================================================

-- 1) Columna estado con CHECK que solo acepta los 3 valores permitidos
--    (NULL = Activo se permite implícitamente al no tener NOT NULL).
ALTER TABLE public.equipo_empowerlink
  ADD COLUMN IF NOT EXISTS estado text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'equipo_empowerlink_estado_check'
  ) THEN
    ALTER TABLE public.equipo_empowerlink
      ADD CONSTRAINT equipo_empowerlink_estado_check
      CHECK (estado IS NULL OR estado IN ('inactivo', 'debe entregar headmount', 'en proceso'));
  END IF;
END $$;

-- 2) Índice opcional para filtrar por estado rápidamente
CREATE INDEX IF NOT EXISTS idx_equipo_empowerlink_estado
  ON public.equipo_empowerlink USING btree (estado)
  TABLESPACE pg_default;

-- 3) RLS: la política existente supervisor_update_own_team cubre UPDATE de
--    cualquier columna de las filas del propio supervisor, así que
--    escribir `estado` ya está autorizado. No hay que recrearla.

-- 4) RPC: get_equipo_global — exponer la nueva columna
--    EXCLUYE filas origen='apply' (candidatos con datos de pago).
DROP FUNCTION IF EXISTS public.get_equipo_global();
CREATE OR REPLACE FUNCTION public.get_equipo_global()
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
  estado text
)
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT nombre, horas_aprobadas, no_aprobadas, supervisor, flag,
         suppervisot_id, fuente, created_at, updated_at,
         tiene_headmount, justificacion, justificacion_at, justificacion_by,
         estado
  FROM public.equipo_empowerlink
  WHERE COALESCE(origen, 'equipo') <> 'apply';
$$;

GRANT EXECUTE ON FUNCTION public.get_equipo_global() TO authenticated;
