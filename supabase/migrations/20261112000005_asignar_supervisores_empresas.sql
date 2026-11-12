-- ============================================================================
-- Migration: asignar supervisores a empresas del panel /aitrainer/empresas
-- ============================================================================
-- Asigna cada nombre (pc.nombre) de public.podio_comercios al supervisor
-- correspondiente según la empresa (pc.empresa), siguiendo el patrón de
-- 20261107000010_asignar_comercios_carian.sql.
--
-- Supervisores:
--   Francisco Eloy Campos Medrano  (83723f7d-4195-4f3a-9cae-775a512b9be6) -> MecaGarage
--   Carian Carolina Silvera Reyes  (fac442dc-b8c4-4eb0-9d4e-f4cfd78002c5) -> +58Cars, Inversiones Telotengo CA, VISETECA CA Suc Maracay, Stop Food, VGnails Las uñas de vicky
--   Daniela Andrea Paez            (96f596b5-27a1-4b36-ba45-1efb3c46da3b) -> alejandro barber, Barberia, Taller Amador
--
-- Idempotente: ON CONFLICT (nombre_comercio) DO UPDATE reasigna si vuelve a correr.
-- ============================================================================

-- Francisco Eloy Campos Medrano -> MecaGarage
INSERT INTO public.podio_comercios_asignado (nombre_comercio, supervisor_id, supervisor_nombre)
SELECT DISTINCT
  pc.nombre,
  '83723f7d-4195-4f3a-9cae-775a512b9be6'::uuid,
  'Francisco Eloy Campos Medrano'
FROM public.podio_comercios pc
WHERE pc.empresa = 'MecaGarage'
ON CONFLICT (nombre_comercio) DO UPDATE
SET supervisor_id     = EXCLUDED.supervisor_id,
    supervisor_nombre = EXCLUDED.supervisor_nombre;

-- Carian Carolina Silvera Reyes -> +58Cars, Inversiones Telotengo CA, VISETECA CA Suc Maracay, Stop Food, VGnails Las uñas de vicky
INSERT INTO public.podio_comercios_asignado (nombre_comercio, supervisor_id, supervisor_nombre)
SELECT DISTINCT
  pc.nombre,
  'fac442dc-b8c4-4eb0-9d4e-f4cfd78002c5'::uuid,
  'Carian Carolina Silvera Reyes'
FROM public.podio_comercios pc
WHERE pc.empresa IN ('+58Cars', 'Inversiones Telotengo CA', 'VISETECA CA Suc Maracay', 'Stop Food', 'VGnails Las uñas de vicky')
ON CONFLICT (nombre_comercio) DO UPDATE
SET supervisor_id     = EXCLUDED.supervisor_id,
    supervisor_nombre = EXCLUDED.supervisor_nombre;

-- Daniela Andrea Paez -> alejandro barber, Barberia, Taller Amador
INSERT INTO public.podio_comercios_asignado (nombre_comercio, supervisor_id, supervisor_nombre)
SELECT DISTINCT
  pc.nombre,
  '96f596b5-27a1-4b36-ba45-1efb3c46da3b'::uuid,
  'Daniela Andrea Paez'
FROM public.podio_comercios pc
WHERE pc.empresa IN ('alejandro barber', 'Barberia', 'Taller Amador')
ON CONFLICT (nombre_comercio) DO UPDATE
SET supervisor_id     = EXCLUDED.supervisor_id,
    supervisor_nombre = EXCLUDED.supervisor_nombre;

-- Verificacion
SELECT nombre_comercio, supervisor_id, supervisor_nombre
FROM public.podio_comercios_asignado
ORDER BY supervisor_nombre, nombre_comercio;
