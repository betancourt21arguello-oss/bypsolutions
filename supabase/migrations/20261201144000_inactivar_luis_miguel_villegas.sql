-- ============================================================================
-- Inactivar Luis Miguel Villegas Olarte (VISETECA-1)
-- ============================================================================
-- 1. Quitar del panel /aitrainer/empresas (eod_agent_aliases: desmarcar empresa-comodato)
-- 2. Quitar la supervisora (podio_comercios_asignado: eliminar su fila)
-- 3. Quitar del portal (agentes: supervisor = NULL, estado = 'Sin supervisor')
-- ============================================================================

BEGIN;

-- 1. Quitar del panel de empresas: desmarcar note/empresa/telefono
--    El RPC get_empresas_eod filtra por note LIKE 'empresa-%', por lo que
--    dejar note en NULL lo saca del dashboard de empresas.
UPDATE public.eod_agent_aliases
SET note = NULL,
    empresa = NULL,
    telefono = NULL
WHERE lower(btrim(minute_email)) = 'visetecagmcay2026@gmail.com';

-- 2. Quitar la supervisora: eliminar su fila de podio_comercios_asignado
--    El RPC get_empresas_eod busca supervisor por _byp_norm2(nombre_comercio)
--    = _byp_norm2(podio_agent), donde podio_agent = 'Luis Miguel Villegas Olarte'.
DELETE FROM public.podio_comercios_asignado
WHERE public._byp_norm2(nombre_comercio) = public._byp_norm2('Luis Miguel Villegas Olarte');

-- 3. Quitar del portal: inactivar en agentes
UPDATE public.agentes
SET supervisor = NULL,
    estado = 'Sin supervisor'
WHERE nombre = 'Luis Miguel Villegas Olarte';

COMMIT;
