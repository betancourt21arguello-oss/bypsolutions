-- ============================================================================
-- Migration: equipo_empowerlink tracker fields
--
-- Adds columns required by the Global dashboard tracker:
--   - tiene_headmount   : boolean (does the agent have a headmount device?)
--   - justificacion     : text    (free-text justification when alert fires)
--   - justificacion_at  : timestamptz
--   - justificacion_by  : uuid    (auth.uid of supervisor who set it)
--
-- Also adds:
--   - RLS UPDATE policy: supervisors can only update rows assigned to them
--     (i.e. suppervisot_id = auth.uid()).
--   - RPC get_equipo_global(): SECURITY DEFINER helper that returns the full
--     table. Used by the Global dashboard to show all supervisors' teams
--     without re-implementing RLS bypass in the client. The existing RLS
--     supervisor_read_own_team only allows reading your own team, so a
--     SECDEF RPC is the cleanest way to expose cross-team data.
-- ============================================================================

-- 1) Tiene headmount: booleano, default false
ALTER TABLE public.equipo_empowerlink
  ADD COLUMN IF NOT EXISTS tiene_headmount boolean NOT NULL DEFAULT false;

-- 2) Justificación (cuando se dispara la alerta amarilla)
ALTER TABLE public.equipo_empowerlink
  ADD COLUMN IF NOT EXISTS justificacion text;

ALTER TABLE public.equipo_empowerlink
  ADD COLUMN IF NOT EXISTS justificacion_at timestamptz;

ALTER TABLE public.equipo_empowerlink
  ADD COLUMN IF NOT EXISTS justificacion_by uuid;

-- 3) RLS: supervisor puede escribir solo en su propio equipo
DROP POLICY IF EXISTS "supervisor_update_own_team" ON public.equipo_empowerlink;
CREATE POLICY "supervisor_update_own_team"
  ON public.equipo_empowerlink
  FOR UPDATE TO authenticated
  USING (suppervisot_id::text = auth.uid()::text)
  WITH CHECK (suppervisot_id::text = auth.uid()::text);

-- 4) RPC: get_equipo_global — devuelve TODO equipo_empowerlink agrupable
--    (los supervisores ya pueden leer su propio equipo con get_equipo;
--     este RPC es para Global y debe devolver TODOS los miembros
--     sin filtrar por supervisor, porque Global los muestra todos).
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
  justificacion_by uuid
)
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT nombre, horas_aprobadas, no_aprobadas, supervisor, flag,
         suppervisot_id, fuente, created_at, updated_at,
         tiene_headmount, justificacion, justificacion_at, justificacion_by
  FROM public.equipo_empowerlink
  WHERE COALESCE(origen, 'equipo') <> 'apply';
$$;

GRANT EXECUTE ON FUNCTION public.get_equipo_global() TO authenticated;
