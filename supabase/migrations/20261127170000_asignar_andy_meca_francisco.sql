-- ============================================================================
-- Migration: asignar "Andy Meca" (MECA GARAGE) a Francisco Eloy Campos Medrano
-- ----------------------------------------------------------------------------
-- Asesor:     Andy Meca  (alias EoD andymecaia@proton.me, podio_agent = 'Andy Meca',
--             telefono MECA-2, empresa 'MECA GARAGE')
-- Supervisor: Francisco Eloy Campos Medrano (83723f7d-4195-4f3a-9cae-775a512b9be6)
--
-- Contexto: el panel /aitrainer/empresas mostraba "Sin supervisor" porque no
-- existia fila en podio_comercios_asignado para este asesor. La RPC
-- get_empresas_eod resuelve el supervisor por nombre
-- (_byp_norm2(nombre_comercio) = _byp_norm2(podio_agent)).
--
-- Idempotente: ON CONFLICT (nombre_comercio) DO UPDATE reasigna si vuelve a correr.
-- ============================================================================

INSERT INTO public.podio_comercios_asignado (nombre_comercio, supervisor_id, supervisor_nombre)
VALUES
  ('Andy Meca', '83723f7d-4195-4f3a-9cae-775a512b9be6'::uuid, 'Francisco Eloy Campos Medrano')
ON CONFLICT (nombre_comercio) DO UPDATE
SET supervisor_id     = EXCLUDED.supervisor_id,
    supervisor_nombre = EXCLUDED.supervisor_nombre;

-- Verificacion
SELECT nombre_comercio, supervisor_id, supervisor_nombre
FROM public.podio_comercios_asignado
WHERE nombre_comercio = 'Andy Meca';