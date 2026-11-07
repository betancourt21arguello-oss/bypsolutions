-- ============================================================================
-- Disparo inmediato del worker al entrar una solicitud en la cola.
--
-- El workflow de GitHub Actions ya corre por cron cada 5 min, pero GitHub no
-- garantiza ese disparo: puede retrasarse o coalescer ejecuciones cuando la
-- cola esta saturada. Esta migracion anade un disparador event-driven para que
-- la cuenta se cree en segundos, dejando el cron como red de seguridad.
--
-- Flujo:
--   recruits INSERT/UPDATE con status 'pending'
--     -> pg_net hace POST a la Edge Function empowerlink-dispatch
--     -> la funcion llama a la API de GitHub (repository_dispatch)
--     -> corre el job create-accounts con EMPOWERLINK_BATCH_SIZE=1
--
-- El token de GitHub vive en Supabase Vault (clave 'github_actions_token'),
-- nunca en el codigo ni en la tabla. Ver supabase/functions/empowerlink-dispatch.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Indice para el "reaper" del worker.
--
-- claimPending() hace UPDATE ... WHERE status='processing' AND started_at < X.
-- El indice parcial existente solo cubre status='pending', asi que ese UPDATE
-- caia en seq scan sobre toda la tabla en cada corrida del cron.
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_recruits_empowerlink_stale
  ON public.recruits (empowerlink_registration_started_at)
  WHERE empowerlink_registration_status = 'processing';

-- ----------------------------------------------------------------------------
-- 2. Extensiones para el disparo asíncrono.
-- ----------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pg_net;
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS vault;

-- ----------------------------------------------------------------------------
-- 3. Funcion que encola la llamada HTTP a la Edge Function.
--
-- Solo dispara si la fila entra a la cola ('pending') y aun no tiene cuenta
-- creada. La comprobacion se repite contra la tabla (y no solo contra NEW)
-- porque el trigger corre AFTER y otra transaccion concurrente pudo haber
-- cambiado el estado entre medias.
--
-- La autorizacion de la llamada se saca de Vault: sin ella el gateway de
-- Supabase rechaza la peticion a la Edge Function con 401 aunque la funcion
-- tenga verify_jwt=false.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.dispatch_empowerlink_registration()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_url    text;
  v_id     uuid;
  v_done   timestamptz;
  v_st     text;
  v_key    text;
  v_secret text;
  v_headers jsonb;
BEGIN
  IF NEW.empowerlink_registration_status IS DISTINCT FROM 'pending' THEN
    RETURN;
  END IF;

  SELECT r.empowerlink_registration_status,
         r.empowerlink_account_created_at
    INTO v_st, v_done
    FROM public.recruits r
   WHERE r.id = NEW.id;

  IF NOT FOUND OR v_st <> 'pending' OR v_done IS NOT NULL THEN
    RETURN;
  END IF;

  v_id := NEW.id;
  v_url := current_setting('app.settings.project_url', true);
  IF v_url IS NULL OR v_url = '' THEN
    RAISE WARNING '[empowerlink] app.settings.project_url no esta definido; no se dispara.';
    RETURN;
  END IF;

  SELECT decrypted_secret INTO v_key
    FROM vault.decrypted_secrets
   WHERE name = 'supabase_service_role_key';
  IF v_key IS NULL THEN
    RAISE WARNING '[empowerlink] falta supabase_service_role_key en Vault; no se dispara.';
    RETURN;
  END IF;

  v_headers := jsonb_build_object(
    'Content-Type',  'application/json',
    'Authorization', 'Bearer ' || v_key
  );

  -- La Edge Function rechaza la llamada si se configuro
  -- EMPOWERLINK_DISPATCH_SECRET y el encabezado no coincide. El mismo valor
  -- se guarda en Vault bajo 'empowerlink_dispatch_secret'.
  SELECT decrypted_secret INTO v_secret
    FROM vault.decrypted_secrets
   WHERE name = 'empowerlink_dispatch_secret';
  IF v_secret IS NOT NULL THEN
    v_headers := v_headers || jsonb_build_object('x-webhook-secret', v_secret);
  END IF;

  PERFORM net.http_post(
    url     := v_url || '/functions/v1/empowerlink-dispatch',
    headers := v_headers || jsonb_build_object('x-empowerlink-row', v_id::text),
    body    := jsonb_build_object('row_id', v_id)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.dispatch_empowerlink_registration() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.dispatch_empowerlink_registration() TO service_role;

-- ----------------------------------------------------------------------------
-- 4. Triggers.
--
--   INSERT: submit_application() inserta directamente en 'pending'.
--
--   UPDATE: solo cuando la fila ENTRA a la cola desde un estado externo
--   ('needs-review' -> 'pending', una correccion manual). Se excluye
--   explicitamente OLD = 'processing' porque ese camino lo genera el propio
--   worker: al reintentar (catch de main en index.mjs) y al recuperar jobs
--   huerfanos (el "reaper" de claimPending) vuelve a poner la fila en
--   'pending'. Disparar en esos casos realimentaria el bucle
--   fallo -> pending -> dispatch -> fallo -> ... quemando minutos de Actions.
--   Esos reintentos los cubre el cron cada 5 min, que es lo que debe pasar.
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_dispatch_empowerlink_ins ON public.recruits;
CREATE TRIGGER trg_dispatch_empowerlink_ins
  AFTER INSERT ON public.recruits
  FOR EACH ROW
  WHEN (NEW.empowerlink_registration_status = 'pending')
  EXECUTE FUNCTION public.dispatch_empowerlink_registration();

DROP TRIGGER IF EXISTS trg_dispatch_empowerlink_upd ON public.recruits;
CREATE TRIGGER trg_dispatch_empowerlink_upd
  AFTER UPDATE OF empowerlink_registration_status ON public.recruits
  FOR EACH ROW
  WHEN (
    NEW.empowerlink_registration_status = 'pending'
    AND OLD.empowerlink_registration_status IS DISTINCT FROM 'processing'
  )
  EXECUTE FUNCTION public.dispatch_empowerlink_registration();

-- ----------------------------------------------------------------------------
-- 5. Red de seguridad en la base. Si pg_net falla, el token caduca o GitHub
--    esta saturado, la fila se sigue atendiendo. pg_cron no depende de que
--    GitHub Actions siga agendando.
--
--    Se reutiliza la funcion del punto 3: asi el respaldo hereda la lectura
--    del token desde Vault y no duplica la logica de autenticacion.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.empowerlink_fallback_dispatch()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_url    text;
  v_key    text;
  v_secret text;
  v_count  bigint;
  v_headers jsonb;
BEGIN
  v_url := current_setting('app.settings.project_url', true);
  IF v_url IS NULL OR v_url = '' THEN
    RAISE WARNING '[empowerlink] project_url no esta definido; fallback omitido.';
    RETURN;
  END IF;

  -- No despertar a GitHub si no hay nada que hacer: cada dispatch gasta
  -- minutos del runner aunque el worker salga en 2 segundos.
  SELECT count(*) INTO v_count
    FROM public.recruits
   WHERE empowerlink_registration_status = 'pending'
     AND empowerlink_account_created_at IS NULL;
  IF v_count = 0 THEN
    RETURN;
  END IF;

  SELECT decrypted_secret INTO v_key
    FROM vault.decrypted_secrets
   WHERE name = 'supabase_service_role_key';
  IF v_key IS NULL THEN
    RAISE WARNING '[empowerlink] falta supabase_service_role_key en Vault; fallback omitido.';
    RETURN;
  END IF;

  v_headers := jsonb_build_object(
    'Content-Type',  'application/json',
    'Authorization', 'Bearer ' || v_key
  );
  SELECT decrypted_secret INTO v_secret
    FROM vault.decrypted_secrets
   WHERE name = 'empowerlink_dispatch_secret';
  IF v_secret IS NOT NULL THEN
    v_headers := v_headers || jsonb_build_object('x-webhook-secret', v_secret);
  END IF;

  PERFORM net.http_post(
    url     := v_url || '/functions/v1/empowerlink-dispatch',
    headers := v_headers,
    body    := jsonb_build_object('fallback', true)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.empowerlink_fallback_dispatch() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.empowerlink_fallback_dispatch() TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'empowerlink-fallback-dispatch') THEN
    PERFORM cron.schedule(
      'empowerlink-fallback-dispatch',
      '*/10 * * * *',
      'SELECT public.empowerlink_fallback_dispatch()'
    );
  END IF;
END;
$$;
