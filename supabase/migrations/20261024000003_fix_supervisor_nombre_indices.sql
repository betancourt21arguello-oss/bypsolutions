-- ============================================================================
-- Correcciones de datos posteriores a la auto-asignacion.
--
-- 1) `supervisor_nombre` quedo NULL/'' en filas viejas de
--    podio_comercios_asignado (4 de 6 antes de la migracion 71). La RPC del
--    portal lo muestra tal cual, asi que el supervisor veia un nombre vacio.
--    Se rellena desde recruiters.full_name: la FK ya garantiza que existe.
--
-- 2) Indice de apoyo para las RPC nuevas, que agrupan por empresa_id y por
--    nombre+fecha.
-- ============================================================================

UPDATE public.podio_comercios_asignado a
   SET supervisor_nombre = r.full_name
  FROM public.recruiters r
 WHERE r.id = a.supervisor_id
   AND (a.supervisor_nombre IS NULL OR btrim(a.supervisor_nombre) = '');

CREATE INDEX IF NOT EXISTS idx_podio_comercios_empresa_fecha
  ON public.podio_comercios(empresa_id, fecha);

CREATE INDEX IF NOT EXISTS idx_podio_comercios_nombre_fecha
  ON public.podio_comercios(nombre, fecha DESC);

-- Verificacion (solo lectura):
-- SELECT count(*) AS con_nombre, count(*) FILTER (WHERE btrim(coalesce(supervisor_nombre,'')) = '') AS vacios
--   FROM public.podio_comercios_asignado;
