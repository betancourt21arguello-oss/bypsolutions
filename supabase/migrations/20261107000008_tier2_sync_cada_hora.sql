-- Cambia el cron del sync Tier 2 de cada 6 h a cada 1 h.
-- El usuario necesita datos actualizados del API TTAI cada hora.

SELECT cron.unschedule('tier2_sync_horas')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'tier2_sync_horas');

SELECT cron.schedule(
  'tier2_sync_horas',
  '20 * * * *',
  $job$
  SELECT net.http_post(
    url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'tier2_project_url')
           || '/functions/v1/tier2-partner',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'tier2_anon_key'),
      'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'tier2_anon_key'),
      'x-sync-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'tier2_sync_secret')
    ),
    body := '{"action":"sync"}'::jsonb,
    timeout_milliseconds := 120000
  );
  $job$
);
