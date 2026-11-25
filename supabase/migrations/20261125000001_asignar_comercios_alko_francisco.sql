-- ============================================================================
-- Migration: asignar empresa INVERSIONES ALKO, C.A a Francisco Eloy Campos Medrano
-- ----------------------------------------------------------------------------
-- Empresa:   INVERSIONES ALKO, C.A  (empresa_id 32214fd1-cbcc-4cb7-807b-343a9fbbf253)
-- Asesor:    Miguel Alberto Alvarez Moreno
-- Supervisor: Francisco Eloy Campos Medrano (83723f7d-4195-4f3a-9cae-775a512b9be6)
--
-- Sigue el patron de 20261112000005_asignar_supervisores_empresas.sql.
-- Al crear la fila en podio_comercios_asignado:
--   * el panel publico /aitrainer/empresas muestra el supervisor de la empresa,
--   * la RPC get_podio_comercios_asignados del portal-app devuelve al asesor,
--     con sus horas del mes, totales de empresa y bono,
--   * la comision "Comercial" del portal (sum(horas_mes) * $0.70) incluye al
--     asesor porque se calcula sobre get_podio_comercios_asignados.
--
-- Idempotente: ON CONFLICT (nombre_comercio) DO UPDATE reasigna si vuelve a correr.
-- ============================================================================

INSERT INTO public.podio_comercios_asignado (nombre_comercio, supervisor_id, supervisor_nombre)
SELECT DISTINCT
  pc.nombre,
  '83723f7d-4195-4f3a-9cae-775a512b9be6'::uuid,
  'Francisco Eloy Campos Medrano'
FROM public.podio_comercios pc
WHERE pc.empresa = 'INVERSIONES ALKO, C.A'
ON CONFLICT (nombre_comercio) DO UPDATE
SET supervisor_id     = EXCLUDED.supervisor_id,
    supervisor_nombre = EXCLUDED.supervisor_nombre;

-- Verificacion
SELECT nombre_comercio, supervisor_id, supervisor_nombre
FROM public.podio_comercios_asignado
WHERE supervisor_id = '83723f7d-4195-4f3a-9cae-775a512b9be6'
ORDER BY nombre_comercio;
