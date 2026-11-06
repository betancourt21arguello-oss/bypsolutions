-- Vault secrets + pg_cron schedule for the Tier 2 sync.
-- Se aplica con: node scripts/apply-migration.mjs supabase/migrations/20261103000003_tier2_sync_cron.sql
-- Idempotente: borra secrets previos por nombre y los vuelve a crear, luego
-- reprograma el job (cron.unschedule es no-op si no existe).

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- vault.create_secret falla si el nombre ya existe, así que borramos primero.
DELETE FROM vault.secrets WHERE name IN ('tier2_sync_secret', 'tier2_project_url', 'tier2_anon_key');

SELECT vault.create_secret('a113912a90494044b18cd60e4ae7fae5::7db10afd7ac242698aae583c74bcab2f', 'tier2_sync_secret');
SELECT vault.create_secret('https://gqairkxdsezjodrlvsue.supabase.co', 'tier2_project_url');
SELECT vault.create_secret('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxYWlya3hkc2V6am9kcmx2c3VlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE4OTcwOTEsImV4cCI6MjA5NzQ3MzA5MX0.UwQloCJ3-hcpGKLleADk5HDYfHJs3efEL6ItJfdPdsk', 'tier2_anon_key');

SELECT cron.unschedule('tier2_sync_horas')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'tier2_sync_horas');

SELECT cron.schedule(
  'tier2_sync_horas',
  '20 */6 * * *',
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