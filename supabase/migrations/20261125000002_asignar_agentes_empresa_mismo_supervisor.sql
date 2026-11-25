-- ============================================================================
-- Migration: todos los agentes de una empresa -> mismo supervisor
-- ----------------------------------------------------------------------------
-- Regla: cada asesor comercial (public.podio_comercios.nombre) debe quedar
-- asignado al MISMO supervisor que el resto de los agentes de su empresa
-- (public.podio_comercios.empresa).
--
-- Deriva el supervisor de cada empresa a partir de las asignaciones que ya
-- existen (una sola por empresa) y hace upsert de TODOS los nombres de esa
-- empresa con ese supervisor. Corrige los agentes que quedaron sin asignar
-- (p. ej. Armando Jose Ferrer González, de MecaGarage) y reafirma el resto.
--
-- Guarda: solo propaga empresas que ya tienen UN supervisor unico entre sus
-- agentes asignados (HAVING count(DISTINCT supervisor_id) = 1). Las empresas
-- sin fuente de supervisor, o con supervisores en conflicto, se dejan intactas.
--
-- Idempotente: ON CONFLICT (nombre_comercio) DO UPDATE.
-- ============================================================================

WITH empresa_supervisor AS (
  SELECT pc.empresa,
         (array_agg(a.supervisor_id   ORDER BY a.supervisor_id))[1]   AS supervisor_id,
         (array_agg(a.supervisor_nombre ORDER BY a.supervisor_id))[1] AS supervisor_nombre
    FROM public.podio_comercios pc
    JOIN public.podio_comercios_asignado a
      ON a.nombre_comercio = pc.nombre
   WHERE pc.empresa IS NOT NULL
     AND btrim(pc.empresa) <> ''
   GROUP BY pc.empresa
  HAVING count(DISTINCT a.supervisor_id) = 1
)
INSERT INTO public.podio_comercios_asignado (nombre_comercio, supervisor_id, supervisor_nombre)
SELECT DISTINCT
  pc.nombre,
  es.supervisor_id,
  es.supervisor_nombre
FROM public.podio_comercios pc
JOIN empresa_supervisor es ON es.empresa = pc.empresa
WHERE pc.nombre IS NOT NULL
  AND btrim(pc.nombre) <> ''
ON CONFLICT (nombre_comercio) DO UPDATE
SET supervisor_id     = EXCLUDED.supervisor_id,
    supervisor_nombre = EXCLUDED.supervisor_nombre;

-- Verificacion: agentes de MecaGarage y su supervisor.
SELECT pc.nombre, a.supervisor_id, a.supervisor_nombre
FROM public.podio_comercios pc
LEFT JOIN public.podio_comercios_asignado a ON a.nombre_comercio = pc.nombre
WHERE pc.empresa = 'MecaGarage'
GROUP BY pc.nombre, a.supervisor_id, a.supervisor_nombre
ORDER BY pc.nombre;

-- Verificacion: ninguna empresa queda con agentes sin asignar.
SELECT pc.empresa,
       count(DISTINCT pc.nombre) AS agentes,
       count(DISTINCT pc.nombre) FILTER (WHERE a.nombre_comercio IS NOT NULL) AS asignados
FROM public.podio_comercios pc
LEFT JOIN public.podio_comercios_asignado a ON a.nombre_comercio = pc.nombre
GROUP BY pc.empresa
HAVING count(DISTINCT pc.nombre) <> count(DISTINCT pc.nombre) FILTER (WHERE a.nombre_comercio IS NOT NULL)
ORDER BY pc.empresa;
