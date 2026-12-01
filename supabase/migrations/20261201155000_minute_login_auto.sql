-- ============================================================================
-- Login automatico a Minute (segunda fuente de verdad)
-- ----------------------------------------------------------------------------
-- El scraper horario (unified_scraper.js -> podio_hoy / daily_podio) sigue
-- siendo la PRIMERA fuente: si el agente tiene horas producidas hoy, cuenta
-- como login. Esta migracion agrega una SEGUNDA fuente independiente que corre
-- dos veces al dia (9:00 am y 2:00 pm, America/Caracas) contra la API de
-- Minute usando las credenciales de public.minute_credenciales.
--
-- Reglas que implementa:
--   - "Hoy" = ventana operativa de Venezuela: dia anterior 20:01 -> dia en
--     curso 20:01 (UTC-4, sin horario de verano). Es la misma ventana que usa
--     portal-app/src/components/InformeDiario/lib/fechas.ts.
--   - Hay login si el agente INICIO al menos una sesion, o produjo al menos
--     1 minuto de grabacion, dentro de esa ventana.
--   - Se registra como 'login' (origen = login), NUNCA como finalizacion de
--     jornada: no escribe en eod_minute_residencial, que sigue siendo el
--     snapshot del checkout EoD.
--   - `confiable=false` cuando no se pudo leer la actividad (login fallido,
--     API caida, parte de las organizaciones sin leer). El portal NO debe
--     tratar una fila no confiable como "no hizo login": simplemente no aporta
--     evidencia y manda la fuente primaria.
--
-- Idempotente: se puede aplicar varias veces.
-- ============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Resultado por (correo, dia operativo)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.minute_login_dia (
  id              bigserial PRIMARY KEY,
  email_minute    text        NOT NULL,
  agente_nombre   text,
  -- Etiqueta del dia operativo que TERMINA a las 20:00 (America/Caracas).
  -- Entre las 20:01 y las 23:59 ese dia ya es el siguiente.
  fecha           date        NOT NULL,
  logged_in       boolean     NOT NULL DEFAULT false,
  minutos         numeric(10,2) NOT NULL DEFAULT 0,
  sesiones        integer     NOT NULL DEFAULT 0,
  videos          integer     NOT NULL DEFAULT 0,
  -- false = la lectura no fue concluyente (error de login/API/org parcial).
  confiable       boolean     NOT NULL DEFAULT false,
  -- 'login' para dejar explicito que NO es una finalizacion de jornada.
  origen          text        NOT NULL DEFAULT 'login',
  fuente          text        NOT NULL DEFAULT 'minute-api',
  ventana_inicio  timestamptz,
  ventana_fin     timestamptz,
  error           text,
  checked_at      timestamptz NOT NULL DEFAULT now(),
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT minute_login_dia_email_fecha_key UNIQUE (email_minute, fecha)
);

COMMENT ON TABLE public.minute_login_dia IS
  'Login automatico a Minute: una fila por correo y dia operativo (Venezuela 20:01 -> 20:01). Segunda fuente de verdad, distinta del EoD.';
COMMENT ON COLUMN public.minute_login_dia.fecha IS
  'Dia operativo que termina a las 20:00 America/Caracas. Despues de 20:01 ya es el dia siguiente.';
COMMENT ON COLUMN public.minute_login_dia.confiable IS
  'false si la consulta a Minute no fue concluyente. El portal debe ignorar estas filas para no inventar ausencias.';
COMMENT ON COLUMN public.minute_login_dia.origen IS
  'Siempre login: este registro no representa una finalizacion de jornada (EoD).';

CREATE INDEX IF NOT EXISTS idx_minute_login_dia_fecha
  ON public.minute_login_dia (fecha);

CREATE INDEX IF NOT EXISTS idx_minute_login_dia_agente_norm
  ON public.minute_login_dia (lower(btrim(agente_nombre)));

-- Solo el Worker (service_role) escribe. La lectura del portal va por la RPC
-- SECURITY DEFINER get_minute_login_dia(), que no expone el correo ni el error.
ALTER TABLE public.minute_login_dia ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.minute_login_dia FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.minute_login_dia TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.minute_login_dia_id_seq TO service_role;

-- ---------------------------------------------------------------------------
-- 2. Estado del ultimo chequeo automatico en minute_credenciales
--    (separado de ultimo_login_ok, que es el login real del checkout EoD)
-- ---------------------------------------------------------------------------
ALTER TABLE public.minute_credenciales
  ADD COLUMN IF NOT EXISTS ultimo_check_login_at timestamptz,
  ADD COLUMN IF NOT EXISTS ultimo_check_login_ok boolean;

COMMENT ON COLUMN public.minute_credenciales.ultimo_check_login_at IS
  'Ultima vez que el chequeo automatico de login consulto esta credencial.';
COMMENT ON COLUMN public.minute_credenciales.ultimo_check_login_ok IS
  'Resultado del ultimo chequeo automatico: true si se pudo leer la actividad (haya o no sesiones).';

-- ---------------------------------------------------------------------------
-- 3. Guardado por lote (una sola llamada del Worker)
--    Upsert de minute_login_dia + actualizacion de minute_credenciales.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.minute_login_sync_save(p_rows jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  r            jsonb;
  v_email      text;
  v_fecha      date;
  v_ok         boolean;
  v_confiable  boolean;
  v_error      text;
  v_nombre     text;
  v_min        numeric;
  v_ses        integer;
  v_vid        integer;
  v_win_i      timestamptz;
  v_win_f      timestamptz;
  v_now        timestamptz := now();
  v_saved      integer := 0;
BEGIN
  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' THEN
    RAISE EXCEPTION 'p_rows debe ser un arreglo jsonb';
  END IF;

  FOR r IN SELECT * FROM jsonb_array_elements(p_rows)
  LOOP
    v_email := lower(btrim(coalesce(r->>'email_minute', '')));
    CONTINUE WHEN v_email = '';

    v_fecha := NULLIF(btrim(coalesce(r->>'fecha', '')), '')::date;
    CONTINUE WHEN v_fecha IS NULL;

    v_ok        := coalesce((r->>'logged_in')::boolean, false);
    v_confiable := coalesce((r->>'confiable')::boolean, false);
    v_error     := nullif(btrim(coalesce(r->>'error', '')), '');
    v_nombre    := nullif(btrim(coalesce(r->>'agente_nombre', '')), '');
    v_min       := coalesce((r->>'minutos')::numeric, 0);
    v_ses       := coalesce((r->>'sesiones')::integer, 0);
    v_vid       := coalesce((r->>'videos')::integer, 0);
    v_win_i     := NULLIF(btrim(coalesce(r->>'ventana_inicio', '')), '')::timestamptz;
    v_win_f     := NULLIF(btrim(coalesce(r->>'ventana_fin', '')), '')::timestamptz;

    INSERT INTO public.minute_login_dia (
      email_minute, agente_nombre, fecha, logged_in, minutos, sesiones, videos,
      confiable, origen, fuente, ventana_inicio, ventana_fin, error,
      checked_at, updated_at
    ) VALUES (
      v_email, v_nombre, v_fecha, v_ok, v_min, v_ses, v_vid,
      v_confiable, 'login', 'minute-api', v_win_i, v_win_f, v_error,
      v_now, v_now
    )
    ON CONFLICT (email_minute, fecha) DO UPDATE SET
      agente_nombre = COALESCE(EXCLUDED.agente_nombre, public.minute_login_dia.agente_nombre),
      logged_in     = EXCLUDED.logged_in,
      minutos       = EXCLUDED.minutos,
      sesiones      = EXCLUDED.sesiones,
      videos        = EXCLUDED.videos,
      confiable     = EXCLUDED.confiable,
      origen        = EXCLUDED.origen,
      fuente        = EXCLUDED.fuente,
      ventana_inicio = COALESCE(EXCLUDED.ventana_inicio, public.minute_login_dia.ventana_inicio),
      ventana_fin    = COALESCE(EXCLUDED.ventana_fin, public.minute_login_dia.ventana_fin),
      error         = EXCLUDED.error,
      checked_at    = EXCLUDED.checked_at,
      updated_at    = EXCLUDED.updated_at;

    UPDATE public.minute_credenciales c
       SET ultimo_check_login_at = v_now,
           ultimo_check_login_ok = v_confiable,
           ultimo_error = CASE
             WHEN v_error IS NOT NULL THEN v_error
             WHEN v_confiable THEN NULL
             ELSE c.ultimo_error
           END,
           updated_at = v_now
     WHERE lower(btrim(c.email_minute)) = v_email;

    v_saved := v_saved + 1;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'saved', v_saved);
END;
$fn$;

COMMENT ON FUNCTION public.minute_login_sync_save(jsonb) IS
  'Upsert por lote del login automatico de Minute y actualizacion del estado del ultimo chequeo en minute_credenciales.';

REVOKE ALL ON FUNCTION public.minute_login_sync_save(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.minute_login_sync_save(jsonb) TO service_role;

-- ---------------------------------------------------------------------------
-- 4. Lectura del portal (anon/authenticated), por dia operativo
--    Devuelve solo lo que la UI necesita. Sin correo ni password ni error.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_minute_login_dia(p_fecha date DEFAULT NULL)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $fn$
  WITH base AS (
    SELECT DISTINCT ON (lower(btrim(l.email_minute)))
      l.fecha,
      COALESCE(
        NULLIF(btrim(l.agente_nombre), ''),
        NULLIF(btrim(c.agente_nombre), ''),
        NULLIF(btrim(a.podio_agent), ''),
        NULLIF(btrim(eq.nombre), '')
      ) AS agente_nombre,
      l.logged_in,
      l.confiable,
      l.minutos,
      l.sesiones,
      l.videos,
      l.checked_at
    FROM public.minute_login_dia l
    LEFT JOIN public.minute_credenciales c
      ON lower(btrim(c.email_minute)) = lower(btrim(l.email_minute))
    LEFT JOIN public.eod_agent_aliases a
      ON lower(btrim(a.minute_email)) = lower(btrim(l.email_minute))
    LEFT JOIN public.equipo_empowerlink eq
      ON lower(btrim(eq.email)) = lower(btrim(l.email_minute))
    WHERE p_fecha IS NULL OR l.fecha = p_fecha
    ORDER BY lower(btrim(l.email_minute)), l.checked_at DESC
  )
  SELECT COALESCE(
    jsonb_agg(to_jsonb(base) ORDER BY base.agente_nombre NULLS LAST, base.fecha),
    '[]'::jsonb
  )
  FROM base;
$fn$;

COMMENT ON FUNCTION public.get_minute_login_dia(date) IS
  'Login automatico de Minute por dia operativo: agente, logged_in, confiable y minutos. La usa el portal-app.';

REVOKE ALL ON FUNCTION public.get_minute_login_dia(date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_minute_login_dia(date) TO anon, authenticated;

COMMIT;
