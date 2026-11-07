-- Cron horario para tier1-metricas-diarias (cada hora en punto)
SELECT cron.schedule(
  'tier1-metricas-diarias-hourly',
  '0 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://gqairkxdsezjodrlvsue.supabase.co/functions/v1/tier1-metricas-diarias',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || current_setting('app.settings.service_role_key'),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb
  ) AS request_id;
  $$
);