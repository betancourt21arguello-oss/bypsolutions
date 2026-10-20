-- ============================================================================
-- Migration: tabla agente_standby (persistencia de stand-by del reclutador)
--
-- Contexto:
--   El panel "Mi equipo" (EquipoPreview) mantiene el estado de stand-by de cada
--   agente en un useState local: al recargar la pagina se pierde. Esta tabla
--   lo persiste por reclutador, de modo que el stand-by sobreviva al refresh
--   y al cambio de dispositivo.
--
--   Es una tabla aditiva, no toca ninguna de las existentes. Los agentes se
--   identifican por `nombre` (misma llave que usa get_equipo y que ya se
--   normaliza con normalizarNombre en el frontend).
--
-- Seguridad:
--   RLS habilitada con politica recruiter-scoped: cada autenticado solo lee y
--   escribe sus propias filas (recruiter_id = auth.uid()). Los RPC son
--   SECURITY DEFINER (mismo patron que rpc_toggle_headmount / rpc_set_agente_estado
--   y que get_podio_comercios_asignados) para poder upsertar sin depender de
--   la sesion del cliente.
-- ============================================================================

-- 1) Tabla
CREATE TABLE IF NOT EXISTS public.agente_standby (
  recruiter_id uuid NOT NULL REFERENCES public.recruiters(id) ON DELETE CASCADE,
  nombre       text NOT NULL,
  activo       boolean NOT NULL DEFAULT true,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (recruiter_id, nombre)
);

CREATE INDEX IF NOT EXISTS agente_standby_recruiter_idx
  ON public.agente_standby (recruiter_id);

-- 2) RLS: el reclutador autenticado solo toca sus propias filas
ALTER TABLE public.agente_standby ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS agente_standby_own_rows ON public.agente_standby;
CREATE POLICY agente_standby_own_rows ON public.agente_standby
  FOR ALL TO authenticated
  USING (recruiter_id = auth.uid())
  WITH CHECK (recruiter_id = auth.uid());

-- 3) RPC: leer el stand-by del reclutador autenticado
DROP FUNCTION IF EXISTS public.rpc_get_agente_standby();
CREATE OR REPLACE FUNCTION public.rpc_get_agente_standby()
RETURNS TABLE (
  out_recruiter_id uuid,
  out_nombre       text,
  out_activo       boolean,
  out_updated_at   timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
    SELECT s.recruiter_id, s.nombre, s.activo, s.updated_at
    FROM public.agente_standby s
    WHERE s.recruiter_id = auth.uid();
END;
$$;

GRANT EXECUTE ON FUNCTION public.rpc_get_agente_standby() TO authenticated;

COMMENT ON FUNCTION public.rpc_get_agente_standby() IS
  'Devuelve el stand-by del reclutador autenticado (agente_standby). SECURITY DEFINER: saltea RLS y filtra por auth.uid().';

-- 4) RPC: activar/desactivar el stand-by de un agente (upsert)
DROP FUNCTION IF EXISTS public.rpc_toggle_agente_standby(text, boolean);
CREATE OR REPLACE FUNCTION public.rpc_toggle_agente_standby(
  p_nombre text,
  p_activo boolean
)
RETURNS TABLE (
  out_recruiter_id uuid,
  out_nombre       text,
  out_activo       boolean,
  out_updated_at   timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
VOLATILE
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'No autenticado';
  END IF;

  IF p_nombre IS NULL OR length(trim(p_nombre)) = 0 THEN
    RAISE EXCEPTION 'El nombre del agente no puede estar vacio';
  END IF;

  INSERT INTO public.agente_standby (recruiter_id, nombre, activo, updated_at)
  VALUES (v_uid, trim(p_nombre), p_activo, now())
  ON CONFLICT (recruiter_id, nombre)
  DO UPDATE SET activo = EXCLUDED.activo, updated_at = now();

  RETURN QUERY
    SELECT s.recruiter_id, s.nombre, s.activo, s.updated_at
    FROM public.agente_standby s
    WHERE s.recruiter_id = v_uid AND s.nombre = trim(p_nombre);
END;
$$;

GRANT EXECUTE ON FUNCTION public.rpc_toggle_agente_standby(text, boolean) TO authenticated;

COMMENT ON FUNCTION public.rpc_toggle_agente_standby(text, boolean) IS
  'Upsert del stand-by de un agente para el reclutador autenticado. SECURITY DEFINER: saltea RLS y escribe solo en su propia fila.';
