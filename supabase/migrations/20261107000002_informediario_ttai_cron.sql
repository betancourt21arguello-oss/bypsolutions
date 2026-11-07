-- ============================================================================
-- pg_cron: tier1-informe-diario cada 60 minutos
--
-- Requisitos: pg_cron + pg_net extensions (ya creadas por migraciones previas).
-- Idempotente: borra el job anterior si existe y lo recrea.
--
-- Aplica con: node scripts/apply-migration.mjs supabase/migrations/20261107000002_informediario_ttai_cron.sql
-- ============================================================================

SELECT cron.unschedule('tier1_informe_diario_ttai')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'tier1_informe_diario_ttai');

SELECT cron.schedule(
  'tier1_informe_diario_ttai',
  '0 * * * *',
  $job$
  SELECT net.http_post(
    url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'tier2_project_url')
           || '/functions/v1/tier1-informe-diario',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'tier2_anon_key'),
      'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'tier2_anon_key')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
  $job$
);
