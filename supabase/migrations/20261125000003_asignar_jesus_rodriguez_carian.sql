-- ============================================================================
-- Migration: asignar "Jesus Rodriguez" (+58Cars) a Carian Carolina Silvera Reyes
-- ----------------------------------------------------------------------------
-- Asesor:     Jesus Rodriguez       (public.podio_comercios.nombre, empresa +58Cars)
-- Supervisor: Carian Carolina Silvera Reyes (fac442dc-b8c4-4eb0-9d4e-f4cfd78002c5)
--
-- Contexto: en +58Cars existen dos filas del scraper, "Jesus Rodriguez" y
-- "Jesus Rodriguez Rodriguez". Solo la segunda tenia fila en
-- podio_comercios_asignado, por eso "Jesus Rodriguez" salia sin supervisor en
-- /aitrainer/empresas y no aparecia en el portal de Carian.
--
-- Al crear la fila:
--   * el panel /aitrainer/empresas muestra a Carian como su supervisora,
--   * la RPC get_podio_comercios_asignados del portal-app devuelve al asesor
--     en "Asesores Comerciales activos" de Carian,
--   * la comision "Comercial" del portal (sum(horas_mes) * $0.70) lo incluye,
--   * el cierre de meses anteriores (get_horas_mes) tambien lo atribuye a ella.
--
-- Idempotente: ON CONFLICT (nombre_comercio) DO UPDATE.
-- ============================================================================

INSERT INTO public.podio_comercios_asignado (nombre_comercio, supervisor_id, supervisor_nombre)
SELECT DISTINCT
  pc.nombre,
  'fac442dc-b8c4-4eb0-9d4e-f4cfd78002c5'::uuid,
  'Carian Carolina Silvera Reyes'
FROM public.podio_comercios pc
WHERE pc.empresa = '+58Cars'
  AND btrim(pc.nombre) = 'Jesus Rodriguez'
ON CONFLICT (nombre_comercio) DO UPDATE
SET supervisor_id     = EXCLUDED.supervisor_id,
    supervisor_nombre = EXCLUDED.supervisor_nombre;

-- Verificacion: todos los agentes de +58Cars y su supervisor.
SELECT pc.nombre, a.supervisor_nombre
FROM public.podio_comercios pc
LEFT JOIN public.podio_comercios_asignado a ON a.nombre_comercio = pc.nombre
WHERE pc.empresa = '+58Cars'
GROUP BY pc.nombre, a.supervisor_nombre
ORDER BY pc.nombre;
