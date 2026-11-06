-- ============================================================================
-- Migration: diagnostico y resiliencia del worker Tier 2
--
-- * tier2_worker_kick: ya no traga errores en silencio. Si los secretos de
--   Vault faltan, emite un WARNING visible en los logs de Postgres.
-- * tier2_worker_health: funcion publica (solo service_role) que devuelve el
--   estado de cada prerequisito para que se pueda diagnosticar sin revisar
--   Vault a mano.
--
-- Idempotente: se puede aplicar varias veces.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. tier2_worker_kick con logs
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.tier2_worker_kick()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_url text;
  v_key text;
  v_secret text;
  v_faltan text[];
BEGIN
  SELECT decrypted_secret INTO v_url
  FROM vault.decrypted_secrets WHERE name = 'tier2_project_url';

  SELECT decrypted_secret INTO v_key
  FROM vault.decrypted_secrets WHERE name = 'tier2_anon_key';

  SELECT decrypted_secret INTO v_secret
  FROM vault.decrypted_secrets WHERE name = 'tier2_sync_secret';

  IF nullif(v_url, '') IS NULL THEN
    v_faltan := array_append(v_faltan, 'tier2_project_url');
  END IF;
  IF nullif(v_key, '') IS NULL THEN
    v_faltan := array_append(v_faltan, 'tier2_anon_key');
  END IF;
  IF nullif(v_secret, '') IS NULL THEN
    v_faltan := array_append(v_faltan, 'tier2_sync_secret');
  END IF;

  IF array_length(v_faltan, 1) > 0 THEN
    RAISE WARNING '[tier2_worker_kick] Faltan secretos en Vault: %. '
      'El worker NO se disparo. El cron de cada minuto y el frontend '
      '(via tier2-partner/trigger_approval) son la red de seguridad.',
      array_to_string(v_faltan, ', ');
    RETURN;
  END IF;

  BEGIN
    PERFORM net.http_post(
      url := v_url || '/functions/v1/tier2-approve',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', v_key,
        'Authorization', 'Bearer ' || v_key,
        'x-sync-secret', v_secret
      ),
      body := '{"action":"work"}'::jsonb,
      timeout_milliseconds := 120000
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING '[tier2_worker_kick] pg_net falló: %. '
      'El worker NO se disparo. El cron y el frontend reintentaran.',
      SQLERRM;
  END;
END;
$$;

REVOKE ALL ON FUNCTION public.tier2_worker_kick() FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. tier2_worker_health: diagnostico de prerequisitos
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.tier2_worker_health()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_has_url boolean;
  v_has_key boolean;
  v_has_secret boolean;
  v_has_pg_net boolean;
  v_has_cron boolean;
  v_pendientes int;
  v_procesando int;
  v_error int;
  v_aprobados_hoy int;
BEGIN
  SELECT decrypted_secret IS NOT NULL AND decrypted_secret <> ''
    INTO v_has_url
  FROM vault.decrypted_secrets WHERE name = 'tier2_project_url';

  SELECT decrypted_secret IS NOT NULL AND decrypted_secret <> ''
    INTO v_has_key
  FROM vault.decrypted_secrets WHERE name = 'tier2_anon_key';

  SELECT decrypted_secret IS NOT NULL AND decrypted_secret <> ''
    INTO v_has_secret
  FROM vault.decrypted_secrets WHERE name = 'tier2_sync_secret';

  SELECT EXISTS (
    SELECT 1 FROM pg_extension WHERE extname = 'pg_net'
  ) INTO v_has_pg_net;

  SELECT EXISTS (
    SELECT 1 FROM pg_extension WHERE extname = 'pg_cron'
  ) INTO v_has_cron;

  SELECT count(*) INTO v_pendientes
  FROM public.pendiente_aprobar_tier2 WHERE estado = 'pendiente';

  SELECT count(*) INTO v_procesando
  FROM public.pendiente_aprobar_tier2 WHERE estado = 'procesando';

  SELECT count(*) INTO v_error
  FROM public.pendiente_aprobar_tier2 WHERE estado = 'error';

  SELECT count(*) INTO v_aprobados_hoy
  FROM public.pendiente_aprobar_tier2
  WHERE estado = 'aprobado'
    AND actualizado_at >= now() - interval '24 hours';

  RETURN jsonb_build_object(
    'ok', true,
    'vault_secrets', jsonb_build_object(
      'tier2_project_url', v_has_url,
      'tier2_anon_key', v_has_key,
      'tier2_sync_secret', v_has_secret,
      'all_present', (v_has_url AND v_has_key AND v_has_secret)
    ),
    'extensions', jsonb_build_object(
      'pg_net', v_has_pg_net,
      'pg_cron', v_has_cron
    ),
    'queue', jsonb_build_object(
      'pendientes', v_pendientes,
      'procesando', v_procesando,
      'error', v_error,
      'aprobados_24h', v_aprobados_hoy
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.tier2_worker_health() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tier2_worker_health() TO service_role;
