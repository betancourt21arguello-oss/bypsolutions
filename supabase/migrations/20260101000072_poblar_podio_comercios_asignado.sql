-- ============================================================================
-- Migration: poblar podio_comercios_asignado (una sola vez)
--
-- Asigna cada nombre sucio de public.podio_comercios al supervisor de
-- public.equipo_empowerlink cuyo nombre limpio es prefijo del nombre sucio,
-- y de ese equipo toma suppervisot_id (uuid del supervisor en recruiters).
--
-- Reglas:
--   * Se excluyen los nombres puramente numericos ("1", "2", ...) que son
--     filas legacy del scraper antes de la correccion.
--   * La union es por prefijo normalizado: pc.nombre ILIKE e.nombre || '%'.
--     Justificacion: el nombre limpio es prefijo del nombre sucio
--     (ej. "Alejandro Eduardo Davila Gutierrez" es prefijo de
--     "Alejandro Eduardo Davila Gutierrezcon el celular desde el 15 octalejandro barber").
--   * Sin match -> no se inserta (supervisor_id = NULL efectivo: ese comercio no
--     aparecera para ningun supervisor; ajustar manualmente INSERT despues).
--   * Idempotente: ON CONFLICT (nombre_comercio) DO UPDATE reasigna si vuelve a
--     correr.
-- ============================================================================

INSERT INTO public.podio_comercios_asignado (nombre_comercio, supervisor_id, supervisor_nombre)
SELECT DISTINCT
  pc.nombre,
  e.suppervisot_id,
  r.full_name
FROM (
  SELECT DISTINCT nombre
  FROM public.podio_comercios
  WHERE (nombre ~ '^[0-9]+$') IS FALSE
) pc
JOIN public.equipo_empowerlink e
  ON pc.nombre ILIKE e.nombre || '%'
JOIN public.recruiters r
  ON r.id = e.suppervisot_id
ON CONFLICT (nombre_comercio) DO UPDATE
SET supervisor_id     = EXCLUDED.supervisor_id,
    supervisor_nombre = EXCLUDED.supervisor_nombre;

-- Verificacion: cuántos comercios quedaron asignados y cuántos sin supervisor
SELECT count(*) AS comercios_asignados,
       count(supervisor_id) AS con_supervisor,
       count(*) FILTER (WHERE supervisor_id IS NULL) AS sin_supervisor
FROM public.podio_comercios_asignado;

-- Muestra de asignaciones (supervisor de Daniela como ejemplo)
SELECT nombre_comercio, supervisor_id, supervisor_nombre
FROM public.podio_comercios_asignado
WHERE supervisor_id = '96f596b5-27a1-4b36-ba45-1efb3c46da3b'
ORDER BY nombre_comercio
LIMIT 20;
