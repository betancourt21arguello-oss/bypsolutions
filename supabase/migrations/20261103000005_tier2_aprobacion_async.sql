-- ============================================================================
-- Migration: aprobacion Tier 2 asincrona (cola + worker)
--
-- El portal ya no llama a la Edge Function para aprobar. Solo encola con
-- `tier2_solicitar_aprobacion` (UPDATE rapido). Un cron cada minuto invoca
-- `tier2-approve` con `{"action":"work"}`; el worker reclama una fila de forma
-- atomica, hace roster + Minute y persiste el resultado.
--
-- Idempotente: se puede aplicar varias veces.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Estado de la cola
-- ---------------------------------------------------------------------------
ALTER TABLE public.pendiente_aprobar_tier2
  ADD COLUMN IF NOT EXISTS intentos int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS procesando_desde timestamptz;

-- El CHECK original no permite 'procesando'; hay que recrearlo.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'pendiente_aprobar_tier2_estado_check'
      AND conrelid = 'public.pendiente_aprobar_tier2'::regclass
  ) THEN
    ALTER TABLE public.pendiente_aprobar_tier2
      DROP CONSTRAINT pendiente_aprobar_tier2_estado_check;
  END IF;

  ALTER TABLE public.pendiente_aprobar_tier2
    ADD CONSTRAINT pendiente_aprobar_tier2_estado_check
    CHECK (estado IN ('pendiente','procesando','aprobado','rechazado','error'));
END $$;

CREATE INDEX IF NOT EXISTS pendiente_aprobar_tier2_worker_idx
  ON public.pendiente_aprobar_tier2 (estado, procesando_desde, created_at);

-- ---------------------------------------------------------------------------
-- 2. Encolar aprobacion (solo supervisor)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.tier2_solicitar_aprobacion(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_estado text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.recruiters r
    WHERE r.id = auth.uid() AND r.role = 'supervisor'
  ) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_supervisor');
  END IF;

  UPDATE public.pendiente_aprobar_tier2
     SET estado = 'procesando',
         aprobado_por = auth.uid(),
         aprobado_at = now(),
         procesando_desde = NULL,
         intentos = 0,
         error = NULL
   WHERE id = p_id
     AND estado IN ('pendiente','error');

  IF FOUND THEN
    RETURN jsonb_build_object('ok', true, 'estado', 'procesando');
  END IF;

  SELECT estado INTO v_estado
  FROM public.pendiente_aprobar_tier2
  WHERE id = p_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
  END IF;

  IF v_estado IN ('procesando','aprobado') THEN
    RETURN jsonb_build_object('ok', true, 'estado', v_estado, 'already', true);
  END IF;

  RETURN jsonb_build_object('ok', false, 'reason', 'estado_' || v_estado);
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Reclamar una fila (solo service role)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.tier2_worker_claim(p_max_intentos int DEFAULT 5)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pending public.pendiente_aprobar_tier2%ROWTYPE;
  v_row public.equipo_tier2%ROWTYPE;
  v_has_minute boolean;
BEGIN
  -- Red de seguridad: si un worker murio antes de llamar a finish y la fila ya
  -- agoto los intentos, no puede quedar "procesando" para siempre.
  UPDATE public.pendiente_aprobar_tier2
     SET estado = 'error',
         procesando_desde = NULL,
         error = coalesce(error, 'Reintentos agotados.'),
         actualizado_at = now()
   WHERE estado = 'procesando'
     AND intentos >= p_max_intentos
     AND procesando_desde IS NOT NULL
     AND procesando_desde < now() - interval '3 minutes';

  SELECT p.* INTO v_pending
  FROM public.pendiente_aprobar_tier2 p
  WHERE p.estado = 'procesando'
    AND (p.procesando_desde IS NULL
         OR p.procesando_desde < now() - interval '3 minutes')
    AND p.intentos < p_max_intentos
  ORDER BY p.created_at ASC
  FOR UPDATE SKIP LOCKED
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('claimed', false);
  END IF;

  UPDATE public.pendiente_aprobar_tier2
     SET procesando_desde = now(),
         intentos = intentos + 1
   WHERE id = v_pending.id
   RETURNING * INTO v_pending;

  SELECT * INTO v_row
  FROM public.equipo_tier2
  WHERE id = v_pending.equipo_tier2_id;

  SELECT EXISTS (
    SELECT 1 FROM public.minute_credentials m
    WHERE m.equipo_tier2_id = v_pending.equipo_tier2_id
      AND m.created_at IS NOT NULL
  ) INTO v_has_minute;

  RETURN jsonb_build_object(
    'claimed', true,
    'pending_id', v_pending.id,
    'equipo_tier2_id', v_pending.equipo_tier2_id,
    'intentos', v_pending.intentos,
    'email', coalesce(v_row.email, v_pending.email),
    'full_name', coalesce(v_row.full_name, v_pending.nombre),
    'ttai_roster_status', v_row.ttai_roster_status,
    'has_minute', coalesce(v_has_minute, false)
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Guardar resultado del worker (solo service role)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.tier2_worker_finish(
  p_pending_id uuid,
  p_equipo_id uuid,
  p_roster_status text,
  p_minute_status text,
  p_minute_email text,
  p_minute_password text,
  p_error text,
  p_retry boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_intentos int;
  v_success boolean;
BEGIN
  SELECT intentos INTO v_intentos
  FROM public.pendiente_aprobar_tier2
  WHERE id = p_pending_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  v_success :=
    p_roster_status IN ('added','duplicate')
    AND (p_minute_status IS NULL OR p_minute_status IN ('created','existing','skipped'));

  UPDATE public.equipo_tier2
     SET ttai_roster_status = CASE
           WHEN nullif(p_roster_status, '') IS NOT NULL THEN p_roster_status
           ELSE ttai_roster_status
         END,
         ttai_roster_error = CASE
           WHEN p_roster_status IN ('error','invalid','email_on_another_org') THEN p_error
           WHEN nullif(p_roster_status, '') IS NOT NULL THEN NULL
           ELSE ttai_roster_error
         END,
         ttai_roster_synced_at = CASE
           WHEN nullif(p_roster_status, '') IS NOT NULL THEN now()
           ELSE ttai_roster_synced_at
         END,
         aprobacion_status = CASE
           WHEN v_success AND NOT p_retry THEN 'aprobado'
           WHEN p_retry THEN 'pendiente'
           ELSE 'error'
         END,
         updated_at = now()
   WHERE id = p_equipo_id;

  IF p_minute_password IS NOT NULL AND p_minute_email IS NOT NULL THEN
    INSERT INTO public.minute_credentials (
      equipo_tier2_id, email, password, created_at, error
    ) VALUES (
      p_equipo_id, lower(btrim(p_minute_email)), p_minute_password, now(), NULL
    )
    ON CONFLICT (equipo_tier2_id) DO UPDATE
      SET email = excluded.email,
          password = excluded.password,
          created_at = excluded.created_at,
          error = NULL;
  END IF;

  IF p_retry THEN
    IF v_intentos >= 5 THEN
      UPDATE public.pendiente_aprobar_tier2
         SET estado = 'error',
             procesando_desde = NULL,
             roster_status = coalesce(p_roster_status, roster_status),
             minute_status = coalesce(p_minute_status, minute_status),
             error = p_error
       WHERE id = p_pending_id;
    ELSE
      UPDATE public.pendiente_aprobar_tier2
         SET estado = 'procesando',
             procesando_desde = NULL,
             roster_status = coalesce(p_roster_status, roster_status),
             minute_status = coalesce(p_minute_status, minute_status),
             error = p_error
       WHERE id = p_pending_id;
    END IF;
  ELSIF v_success THEN
    UPDATE public.pendiente_aprobar_tier2
       SET estado = 'aprobado',
           procesando_desde = NULL,
           roster_status = coalesce(p_roster_status, roster_status),
           minute_status = coalesce(p_minute_status, minute_status),
           error = NULL
     WHERE id = p_pending_id;
  ELSE
    UPDATE public.pendiente_aprobar_tier2
       SET estado = 'error',
           procesando_desde = NULL,
           roster_status = coalesce(p_roster_status, roster_status),
           minute_status = coalesce(p_minute_status, minute_status),
           error = p_error
     WHERE id = p_pending_id;
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. Lista del portal: pendientes, en proceso y con error
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.pendientes_tier2_list()
RETURNS SETOF public.pendiente_aprobar_tier2
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.recruiters r
    WHERE r.id = auth.uid() AND r.role = 'supervisor'
  ) THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT * FROM public.pendiente_aprobar_tier2
  WHERE estado IN ('pendiente','procesando','error')
  ORDER BY
    CASE estado WHEN 'pendiente' THEN 0 WHEN 'procesando' THEN 1 ELSE 2 END,
    created_at ASC;
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. Permisos
-- ---------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.tier2_solicitar_aprobacion(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tier2_solicitar_aprobacion(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.tier2_worker_claim(int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tier2_worker_claim(int) TO service_role;

REVOKE ALL ON FUNCTION public.tier2_worker_finish(uuid, uuid, text, text, text, text, text, boolean)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tier2_worker_finish(uuid, uuid, text, text, text, text, text, boolean)
  TO service_role;

GRANT EXECUTE ON FUNCTION public.pendientes_tier2_list() TO authenticated;
GRANT EXECUTE ON FUNCTION public.pendientes_tier2_eliminar(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- 7. Cron: invoca el worker cada minuto (reutiliza los secretos de Vault)
-- ---------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

SELECT cron.unschedule('tier2_aprobar_worker')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'tier2_aprobar_worker');

SELECT cron.schedule(
  'tier2_aprobar_worker',
  '* * * * *',
  $job$
  SELECT net.http_post(
    url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'tier2_project_url')
           || '/functions/v1/tier2-approve',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'tier2_anon_key'),
      'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'tier2_anon_key'),
      'x-sync-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'tier2_sync_secret')
    ),
    body := '{"action":"work"}'::jsonb,
    timeout_milliseconds := 120000
  );
  $job$
);
