-- ============================================================================
-- Migration: activacion automatica de Tier 2 (Minute -> roster)
--
-- Cambio de procedimiento:
--   * Al cerrar el formulario (/aitrainer/registro) la solicitud se encola
--     automaticamente; ya no espera la aprobacion manual de un supervisor.
--   * Un disparo inmediato (pg_net) arranca el worker; el cron de cada minuto
--     queda como red de seguridad.
--   * El worker crea PRIMERO la cuenta de Minute. Solo si existe una fila en
--     `minute_credentials` con created_at, se agrega el correo al roster de
--     Train Them AI.
--   * Si Minute falla, la solicitud queda visible en "Agentes aún sin aprobar"
--     (estado error) para reintento manual.
--
-- Idempotente: se puede aplicar varias veces.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- ---------------------------------------------------------------------------
-- 1. Disparo inmediato del worker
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
BEGIN
  SELECT decrypted_secret INTO v_url
  FROM vault.decrypted_secrets WHERE name = 'tier2_project_url';

  SELECT decrypted_secret INTO v_key
  FROM vault.decrypted_secrets WHERE name = 'tier2_anon_key';

  SELECT decrypted_secret INTO v_secret
  FROM vault.decrypted_secrets WHERE name = 'tier2_sync_secret';

  IF nullif(v_url, '') IS NULL
     OR nullif(v_key, '') IS NULL
     OR nullif(v_secret, '') IS NULL THEN
    RETURN;
  END IF;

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
  -- El cron de cada minuto reintenta. Nunca debe romper el cierre del registro.
  NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.tier2_worker_kick() FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. tier2_finalize: cerrar, encolar y disparar el worker
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.tier2_finalize(p_id uuid, p_token uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.equipo_tier2%ROWTYPE;
  v_fuente text;
BEGIN
  SELECT * INTO v_row
  FROM public.equipo_tier2
  WHERE id = p_id AND form_token = p_token
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_or_locked');
  END IF;
  IF v_row.status <> 'incomplete' THEN
    RETURN jsonb_build_object('ok', true, 'already', true);
  END IF;

  IF NOT (v_row.headmount_propio OR v_row.headmount_contract_signed) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'missing_headmount');
  END IF;
  IF NOT v_row.agreement_signed THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'missing_agreement');
  END IF;
  IF NOT coalesce(v_row.payment_skipped, false)
     AND (
       nullif(btrim(coalesce(v_row.binance_id, '')), '') IS NULL
       OR coalesce(v_row.usdt_wallet, '') !~ '^0x[a-fA-F0-9]{40}$'
     ) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'missing_payment');
  END IF;
  IF nullif(btrim(coalesce(v_row.full_name, '')), '') IS NULL
     OR nullif(btrim(coalesce(v_row.whatsapp, '')), '') IS NULL
     OR nullif(btrim(coalesce(v_row.address, '')), '') IS NULL
     OR nullif(btrim(coalesce(v_row.estado, '')), '') IS NULL
     OR nullif(btrim(coalesce(v_row.municipio, '')), '') IS NULL
     OR nullif(btrim(coalesce(v_row.parroquia, '')), '') IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'missing_personal_data');
  END IF;
  IF coalesce(v_row.environment_type, '') = 'commercial'
     AND nullif(btrim(coalesce(v_row.business_name, '')), '') IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'missing_business_name');
  END IF;
  IF NOT v_row.headmount_propio
     AND nullif(btrim(coalesce(v_row.zoom_office, '')), '') IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'missing_zoom_office');
  END IF;

  UPDATE public.equipo_tier2
     SET status = 'complete',
         submitted_at = now(),
         progress_step = 9,
         aprobacion_status = CASE
           WHEN aprobacion_status = 'aprobado' THEN 'aprobado'
           ELSE 'pendiente'
         END
   WHERE id = v_row.id;

  v_fuente := coalesce(
    nullif(btrim(coalesce(v_row.reclutador_alias, '')), ''),
    nullif(btrim(coalesce(v_row.supervisor, '')), ''),
    'registro'
  );

  INSERT INTO public.pendiente_aprobar_tier2 (
    equipo_tier2_id, nombre, whatsapp, fuente, email, estado
  ) VALUES (
    v_row.id, v_row.full_name, v_row.whatsapp, v_fuente, v_row.email, 'pendiente'
  )
  ON CONFLICT (equipo_tier2_id) DO NOTHING;

  PERFORM public.tier2_worker_kick();

  RETURN jsonb_build_object('ok', true, 'status', 'pendiente_aprobar');
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Worker: reclamar tambien filas pendientes (flujo automatico)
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
  WHERE (
      p.estado = 'pendiente'
      OR (
        p.estado = 'procesando'
        AND (
          p.procesando_desde IS NULL
          OR p.procesando_desde < now() - interval '3 minutes'
        )
      )
    )
    AND p.intentos < p_max_intentos
  ORDER BY p.created_at ASC
  FOR UPDATE SKIP LOCKED
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('claimed', false);
  END IF;

  UPDATE public.pendiente_aprobar_tier2
     SET estado = 'procesando',
         procesando_desde = now(),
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
-- 4. Worker: guardar resultado con la regla Minute -> roster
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
  v_has_minute boolean;
  v_roster_status text := nullif(p_roster_status, '');
  v_minute_status text := nullif(p_minute_status, '');
  v_error text := nullif(p_error, '');
  v_success boolean;
BEGIN
  SELECT intentos INTO v_intentos
  FROM public.pendiente_aprobar_tier2
  WHERE id = p_pending_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  -- La credencial se guarda antes de decidir cualquier cosa del roster.
  IF nullif(p_minute_email, '') IS NOT NULL
     AND nullif(p_minute_password, '') IS NOT NULL THEN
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

  SELECT EXISTS (
    SELECT 1 FROM public.minute_credentials m
    WHERE m.equipo_tier2_id = p_equipo_id
      AND m.created_at IS NOT NULL
  ) INTO v_has_minute;

  -- Regla dura: sin credencial de Minute no puede quedar agregado al roster.
  IF v_roster_status IN ('added', 'duplicate') AND NOT coalesce(v_has_minute, false) THEN
    v_roster_status := 'error';
    v_error := 'Sin credenciales de Minute: no se agregó al roster.';
  END IF;

  v_success := coalesce(v_has_minute, false)
    AND v_roster_status IN ('added', 'duplicate');

  UPDATE public.equipo_tier2
     SET ttai_roster_status = CASE
           WHEN v_roster_status IS NOT NULL THEN v_roster_status
           ELSE ttai_roster_status
         END,
         ttai_roster_error = CASE
           WHEN v_roster_status IN ('error', 'invalid', 'email_on_another_org') THEN v_error
           WHEN v_roster_status IS NOT NULL THEN NULL
           ELSE ttai_roster_error
         END,
         ttai_roster_synced_at = CASE
           WHEN v_roster_status IS NOT NULL THEN now()
           ELSE ttai_roster_synced_at
         END,
         aprobacion_status = CASE
           WHEN v_success AND NOT p_retry THEN 'aprobado'
           WHEN p_retry THEN 'pendiente'
           ELSE 'error'
         END,
         updated_at = now()
   WHERE id = p_equipo_id;

  IF p_retry THEN
    IF v_intentos >= 5 THEN
      UPDATE public.pendiente_aprobar_tier2
         SET estado = 'error',
             procesando_desde = NULL,
             roster_status = coalesce(v_roster_status, roster_status),
             minute_status = coalesce(v_minute_status, minute_status),
             error = v_error
       WHERE id = p_pending_id;
    ELSE
      UPDATE public.pendiente_aprobar_tier2
         SET estado = 'pendiente',
             procesando_desde = NULL,
             roster_status = coalesce(v_roster_status, roster_status),
             minute_status = coalesce(v_minute_status, minute_status),
             error = v_error
       WHERE id = p_pending_id;
    END IF;
  ELSIF v_success THEN
    UPDATE public.pendiente_aprobar_tier2
       SET estado = 'aprobado',
           procesando_desde = NULL,
           roster_status = coalesce(v_roster_status, roster_status),
           minute_status = coalesce(v_minute_status, minute_status),
           error = NULL
     WHERE id = p_pending_id;
  ELSE
    UPDATE public.pendiente_aprobar_tier2
       SET estado = 'error',
           procesando_desde = NULL,
           roster_status = coalesce(v_roster_status, roster_status),
           minute_status = coalesce(v_minute_status, minute_status),
           error = v_error
     WHERE id = p_pending_id;
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. Reintento manual: reencolar y disparar el worker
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
    WHERE r.id = auth.uid() AND r.role IN ('supervisor', 'admin')
  ) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_supervisor');
  END IF;

  UPDATE public.pendiente_aprobar_tier2
     SET estado = 'pendiente',
         aprobado_por = auth.uid(),
         aprobado_at = now(),
         procesando_desde = NULL,
         intentos = 0,
         error = NULL
   WHERE id = p_id
     AND estado IN ('pendiente', 'error');

  IF FOUND THEN
    PERFORM public.tier2_worker_kick();
    RETURN jsonb_build_object('ok', true, 'estado', 'pendiente');
  END IF;

  SELECT estado INTO v_estado
  FROM public.pendiente_aprobar_tier2
  WHERE id = p_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
  END IF;

  IF v_estado IN ('pendiente', 'procesando', 'aprobado') THEN
    RETURN jsonb_build_object('ok', true, 'estado', v_estado, 'already', true);
  END IF;

  RETURN jsonb_build_object('ok', false, 'reason', 'estado_' || v_estado);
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
