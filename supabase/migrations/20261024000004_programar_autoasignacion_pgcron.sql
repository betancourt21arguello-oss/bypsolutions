-- ============================================================================
-- Programacion de la reconciliacion de comercios con pg_cron.
--
-- `aplicar_auto_asignacion_comercios()` es idempotente: recorre las empresas
-- productivas, resuelve el referrer y solo escribe cuando hay un supervisor
-- valido. Correrla cada hora es barato (hoy son 7 empresas) y cubre:
--   * comercios nuevos que el scraper inserto,
--   * leads/referrers que se cargaron despues del scrape,
--   * empresas que pasaron a producir horas.
--
-- El trigger `trg_queue_comercio_pendiente` ya encola en el momento del INSERT;
-- este job es el que convierte la cola en asignaciones.
--
-- Minuto 7 (no 0): evita competir con otros jobs y con el arranque del scraper.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Idempotente: si el job ya existe, se reemplaza en vez de duplicarse.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'byp_autoasignacion_comercios') THEN
    PERFORM cron.unschedule('byp_autoasignacion_comercios');
  END IF;
END
$$;

SELECT cron.schedule(
  'byp_autoasignacion_comercios',
  '7 * * * *',
  $$SELECT public.aplicar_auto_asignacion_comercios()$$
) AS job_id;

-- Verificacion (solo lectura):
-- SELECT jobid, schedule, command, active FROM cron.job;
-- SELECT * FROM cron.job_run_details ORDER BY start_time DESC LIMIT 5;
