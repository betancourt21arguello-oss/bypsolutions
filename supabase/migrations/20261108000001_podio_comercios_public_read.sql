-- ============================================================================
-- Migration: lectura pública de podio_comercios (panel /aitrainer/empresas)
-- ----------------------------------------------------------------------------
-- El panel de empresas consulta public.podio_comercios con la clave ANON
-- (página pública, sin sesión). La tabla tiene RLS habilitada y ninguna
-- política SELECT para anon, así que PostgREST devuelve { data: [], error: null }
-- y el panel renderiza "0 datos" sin error de consola (mismo patrón que
-- 20240101000031_podio_public_read.sql para el podio de agentes).
--
-- Verificado en vivo:
--   GET /rest/v1/podio_comercios?select=count  (anon)        -> 0 filas
--   GET /rest/v1/podio_comercios?select=count  (service_role)-> 816 filas
--
-- Fix: política SELECT pública (anon + authenticated), igual que
-- public_read_podio_comercios_asignado. Migración aditiva.
-- ============================================================================

ALTER TABLE IF EXISTS public.podio_comercios ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_podio_comercios" ON public.podio_comercios;
CREATE POLICY "public_read_podio_comercios"
  ON public.podio_comercios
  FOR SELECT TO anon, authenticated
  USING (true);

GRANT SELECT ON TABLE public.podio_comercios TO anon, authenticated;

COMMENT ON TABLE public.podio_comercios IS
  'Datos de produccion del scraper de EmpowerLink (panel publico de empresas). Lectura publica via politica public_read_podio_comercios.';
