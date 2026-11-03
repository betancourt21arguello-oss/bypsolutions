-- ============================================================================
-- Cron opcional del sync Tier 2 (NO es una migracion: se aplica a mano).
--
-- Requisitos:
--   1. La Edge Function `tier2-partner` desplegada con los secretos
--      TTAI_API_KEY y TTAI_SYNC_SECRET (`supabase secrets set ...`).
--   2. Guardar en Vault el secreto del sync y la anon key:
--
--        select vault.create_secret('<mismo TTAI_SYNC_SECRET>', 'tier2_sync_secret');
--        select vault.create_secret('<VITE_SUPABASE_URL>',        'tier2_project_url');
--        select vault.create_secret('<VITE_SUPABASE_ANON_KEY>',   'tier2_anon_key');
--
--   3. Aplicar este archivo con `node scripts/apply-migration.mjs` apuntando a
--      una copia versionada, o pegarlo en el SQL Editor.
--
-- Por que cada 6 horas: TTAI refresca sus datos cada hora, pero TikTok no
-- publica una tabla nueva cada minuto; el plan fijo 6h (minuto 20) para no
-- martillar el payload de /contributors, que es pesado.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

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
