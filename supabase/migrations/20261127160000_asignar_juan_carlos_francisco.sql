-- ============================================================================
-- Migration: asignar "Juan Carlos Prado Music" a Francisco Eloy Campos Medrano
-- ----------------------------------------------------------------------------
-- Asesor:     Juan Carlos Prado Music  (alias EoD juan.carlos5@empowerlinkbpo.net,
--             podio_agent = 'Juan Carlos Prado Music', empresa 'Juan Carlos Prado Music')
-- Supervisor: Francisco Eloy Campos Medrano (83723f7d-4195-4f3a-9cae-775a512b9be6)
--
-- Contexto: el panel /aitrainer/empresas mostraba "Sin supervisor" porque no
-- existia fila en podio_comercios_asignado para este asesor. La RPC
-- get_empresas_eod resuelve el supervisor por nombre
-- (_byp_norm2(nombre_comercio) = _byp_norm2(podio_agent)), asi que basta con
-- crear la fila con el nombre exacto del podio_agent.
--
-- Al crear la fila:
--   * el panel /aitrainer/empresas muestra a Francisco como su supervisor,
--   * la RPC get_podio_comercios_asignados del portal-app lo incluye,
--   * la comision "Comercial" del portal lo atribuye a Francisco.
--
-- Idempotente: ON CONFLICT (nombre_comercio) DO UPDATE reasigna si vuelve a correr.
-- ============================================================================

INSERT INTO public.podio_comercios_asignado (nombre_comercio, supervisor_id, supervisor_nombre)
VALUES
  ('Juan Carlos Prado Music', '83723f7d-4195-4f3a-9cae-775a512b9be6'::uuid, 'Francisco Eloy Campos Medrano')
ON CONFLICT (nombre_comercio) DO UPDATE
SET supervisor_id     = EXCLUDED.supervisor_id,
    supervisor_nombre = EXCLUDED.supervisor_nombre;

-- Verificacion
SELECT nombre_comercio, supervisor_id, supervisor_nombre
FROM public.podio_comercios_asignado
WHERE nombre_comercio = 'Juan Carlos Prado Music';