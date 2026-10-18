-- ============================================================================
-- Migration: tabla podio_comercios_asignado (asesor comercial -> supervisor)
--
-- Asigna a cada asesor comercial del scraper (public.podio_comercios) un
-- supervisor de public.recruiters, para que el supervisor vea su produccion al
-- entrar al dashboard.
--
-- Diseno:
--   * nombre_comercio UNIQUE: clave del comercio (nombre sucio del scraper).
--   * supervisor_id FK recruiters(id): supervisor asignado.
--   * supervisor_nombre: nombre legible del supervisor (para evitar join en la
--     RPC y para mostrar sin dependir de recruiters).
--   * RLS habilitado con politica SELECT publico (anon + authenticated) y lectura
--     principal via la RPC SECURITY DEFINER get_podio_comercios_asignados
--     (migracion C).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.podio_comercios_asignado (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre_comercio   text NOT NULL UNIQUE,
  supervisor_id     uuid NOT NULL REFERENCES public.recruiters(id) ON DELETE CASCADE,
  supervisor_nombre text NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_podio_comercios_asignado_supervisor
  ON public.podio_comercios_asignado(supervisor_id);

ALTER TABLE public.podio_comercios_asignado ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_podio_comercios_asignado" ON public.podio_comercios_asignado;
CREATE POLICY "public_read_podio_comercios_asignado"
  ON public.podio_comercios_asignado
  FOR SELECT TO anon, authenticated
  USING (true);

GRANT SELECT ON TABLE public.podio_comercios_asignado TO anon, authenticated;

COMMENT ON TABLE public.podio_comercios_asignado IS
  'Asignacion de asesores comerciales (datos del scraper en podio_comercios) a un supervisor de recruiters. nombre_comercio = nombre sucio del scraper (clave unica). supervisor_id = id del supervisor en recruiters. Rellenado una sola vez por migracion B (prefijo normalizado) y ajustable manualmente despues.';
COMMENT ON COLUMN public.podio_comercios_asignado.nombre_comercio IS 'Nombre sucio del scraper en podio_comercios (clave de union). Ej: "Alejandro Eduardo Davila Gutierrezcon el celular desde el 15 octalejandro barber".';
COMMENT ON COLUMN public.podio_comercios_asignado.supervisor_id IS 'Id del supervisor en public.recruiters (FK). NULL no permitido: filas sin match quedan fuera de esta tabla.';
COMMENT ON COLUMN public.podio_comercios_asignado.supervisor_nombre IS 'Nombre legible del supervisor (full_name de recruiters en el momento de la asignacion).';
