-- ============================================================================
-- Migration: lectura pública para el dashboard podio (aitrainer/podio)
--
-- Root cause de la página podio vacía en producción:
--   equipo_empowerlink y recruits tienen RLS ENABLED y su única política
--   SELECT es TO authenticated. La app podio es una página pública que consulta
--   con la clave ANON (sin sesión), así que PostgREST filtra todas las filas y
--   devuelve { data: [], error: null }. La app renderiza solo header/footer ->
--   "página vacía" SIN errores de consola.
--
-- Verificado en vivo contra este proyecto:
--   GET /rest/v1/equipo_empowerlink con anon key -> 0 filas, HTTP 200
--   RPC get_equipo_count() (SECURITY DEFINER)    -> existen 26 filas
--
-- Fix (mismo patrón ya usado por get_leaderboard / get_ranking /
-- get_equipo_count): funciones SECURITY DEFINER que devuelven ÚNICAMENTE las
-- columnas que el podio muestra. El rol anon nunca obtiene acceso directo a las
-- tablas. Migración aditiva: no modifica políticas ni funciones existentes.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_podio_equipo()
RETURNS TABLE (
  nombre          text,
  horas_aprobadas text,
  no_aprobadas    text,
  supervisor      text,
  flag            text,
  suppervisot_id  uuid,
  updated_at      timestamptz,
  prev_month      text
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT nombre, horas_aprobadas, no_aprobadas, supervisor, flag,
         suppervisot_id, updated_at, prev_month
  FROM public.equipo_empowerlink
  WHERE COALESCE(origen, 'equipo') <> 'apply';
$$;

CREATE OR REPLACE FUNCTION public.get_podio_recruits()
RETURNS TABLE (
  id          uuid,
  full_name   text,
  phone_model text,
  status      text,
  created_at  timestamptz,
  refer_id    text,
  estado      text,
  municipio   text
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id, full_name, phone_model, status, created_at, refer_id, estado, municipio
  FROM public.recruits;
$$;

GRANT EXECUTE ON FUNCTION public.get_podio_equipo() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_podio_recruits() TO anon, authenticated;