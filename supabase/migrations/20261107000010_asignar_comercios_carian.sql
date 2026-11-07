-- ============================================================================
-- Migration: asignar 4 comercios a Carian Carolina Silvera Reyes
-- Supervisor ID: fac442dc-b8c4-4eb0-9d4e-f4cfd78002c5
-- Comercios: +58Cars, Stop Food, Inversiones Telotengo CA, VISETECA CA Suc Maracay
-- ============================================================================

INSERT INTO public.podio_comercios_asignado (nombre_comercio, supervisor_id, supervisor_nombre)
SELECT DISTINCT
  pc.nombre,
  'fac442dc-b8c4-4eb0-9d4e-f4cfd78002c5'::uuid,
  'Carian Carolina Silvera Reyes'
FROM public.podio_comercios pc
WHERE pc.empresa IN ('+58Cars', 'Stop Food', 'Inversiones Telotengo CA', 'VISETECA CA Suc Maracay')
ON CONFLICT (nombre_comercio) DO UPDATE
SET supervisor_id     = EXCLUDED.supervisor_id,
    supervisor_nombre = EXCLUDED.supervisor_nombre;

-- Verificacion
SELECT nombre_comercio, supervisor_id, supervisor_nombre
FROM public.podio_comercios_asignado
WHERE supervisor_id = 'fac442dc-b8c4-4eb0-9d4e-f4cfd78002c5'
ORDER BY nombre_comercio;
