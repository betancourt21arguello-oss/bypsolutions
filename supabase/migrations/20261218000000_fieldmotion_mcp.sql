-- ============================================================================
-- 20261218000000_fieldmotion_mcp.sql
-- Tercera fuente de horas del Podio: FieldMotion (via MCP admin, solo lectura)
--
-- 1) Tabla public.equipo_fieldmotion
--    Snapshots diarios por email y fecha (zona America/Caracas) con segundos y
--    horas de grabaciones aprobadas / pendientes / rechazadas. La alimenta la
--    Edge Function `fieldmotion-sync` cada hora desde el MCP de FieldMotion.
-- 2) RPC public.get_podio_fieldmotion_daily(p_dias)
--    Lectura SECURITY DEFINER para el Podio (mismo patron que Tier 2 daily).
-- 3) Alias eod_agent_aliases para los correos FieldMotion conocidos.
-- 4) podio_cierre_mes actualizado: cierre del mes =
--      aprobadas Tier 1 + aprobadas TTAI (equipo_tier2_daily)
--      + aprobadas FieldMotion (equipo_fieldmotion) + ajuste manual en horas.
-- 5) Cron horario pg_cron -> Edge Function fieldmotion-sync.
-- ============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1) Tabla de horas diarias FieldMotion
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.equipo_fieldmotion (
  id               bigserial PRIMARY KEY,
  email            text NOT NULL,
  nombre           text,
  fecha            date NOT NULL,
  approved_seconds numeric(12,3) NOT NULL DEFAULT 0,
  pending_seconds  numeric(12,3) NOT NULL DEFAULT 0,
  rejected_seconds numeric(12,3) NOT NULL DEFAULT 0,
  approved_hours   numeric(10,4) NOT NULL DEFAULT 0,
  pending_hours    numeric(10,4) NOT NULL DEFAULT 0,
  rejected_hours   numeric(10,4) NOT NULL DEFAULT 0,
  approved_count   integer NOT NULL DEFAULT 0,
  pending_count    integer NOT NULL DEFAULT 0,
  rejected_count   integer NOT NULL DEFAULT 0,
  total_recordings integer NOT NULL DEFAULT 0,
  synced_at        timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.equipo_fieldmotion IS
  'Horas diarias por contribuyente desde FieldMotion (MCP admin, solo lectura). Snapshots por email y fecha America/Caracas. Las horas aprobadas se suman en Podio junto a EmpowerLink y TTAI.';
COMMENT ON COLUMN public.equipo_fieldmotion.approved_hours IS
  'Horas aprobadas del dia = SUM(duration_seconds de grabaciones review_status=approved)/3600.';
COMMENT ON COLUMN public.equipo_fieldmotion.pending_hours IS
  'Horas pendientes (incluye review_status pending y flagged). No se pagan hasta aprobarse.';
COMMENT ON COLUMN public.equipo_fieldmotion.rejected_hours IS
  'Horas de grabaciones rechazadas. Solo informativo, no se pagan.';

CREATE UNIQUE INDEX IF NOT EXISTS equipo_fieldmotion_email_fecha_key
  ON public.equipo_fieldmotion (email, fecha);
CREATE INDEX IF NOT EXISTS equipo_fieldmotion_email_idx
  ON public.equipo_fieldmotion (email);
CREATE INDEX IF NOT EXISTS equipo_fieldmotion_fecha_idx
  ON public.equipo_fieldmotion (fecha DESC);

ALTER TABLE public.equipo_fieldmotion ENABLE ROW LEVEL SECURITY;
-- Sin policies para anon/authenticated: solo service_role y RPC SECURITY DEFINER.

-- ---------------------------------------------------------------------------
-- 2) RPC de lectura para el Podio
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_podio_fieldmotion_daily(p_dias integer DEFAULT 90)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'nombre', nombre,
        'email', email,
        'fecha', fecha,
        'approved_seconds', approved_seconds,
        'pending_seconds', pending_seconds,
        'rejected_seconds', rejected_seconds,
        'approved_hours', approved_hours,
        'pending_hours', pending_hours,
        'rejected_hours', rejected_hours,
        'approved_count', approved_count,
        'pending_count', pending_count,
        'rejected_count', rejected_count,
        'total_recordings', total_recordings
      )
      ORDER BY email, fecha
    ),
    '[]'::jsonb
  )
  FROM public.equipo_fieldmotion
  WHERE fecha >= (now() AT TIME ZONE 'America/Caracas')::date
                - GREATEST(COALESCE(p_dias, 90), 1);
$$;

GRANT EXECUTE ON FUNCTION public.get_podio_fieldmotion_daily(integer) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) Alias de correos FieldMotion -> agente del Podio
--    (eod_agent_aliases ademas alimenta get_podio_equipo().emails, que es la
--    lista contra la que se atribuyen las horas por correo en el Podio.)
-- ---------------------------------------------------------------------------
INSERT INTO public.eod_agent_aliases (minute_email, podio_agent, note) VALUES
  ('villegas140577+torin@gmail.com', 'Maria Del Valle Villegas De Torin',
   'FieldMotion MCP: cuenta Minute/FieldMotion de Maria Del Valle Villegas De Torin'),
  ('sofiblaza+ninoska@gmail.com', 'Sofia Ninoska Blanco Zamora',
   'FieldMotion MCP: cuenta Minute/FieldMotion de Sofia Ninoska Blanco Zamora')
ON CONFLICT (minute_email) DO UPDATE
  SET podio_agent = EXCLUDED.podio_agent,
      note = EXCLUDED.note;

-- Normalizacion de email para cruzar FieldMotion con el roster:
-- Gmail ignora el sufijo +alias (villegas140577+torin@gmail.com -> villegas140577@gmail.com).
CREATE OR REPLACE FUNCTION public._podio_alias_email(p_email text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $fn$
  SELECT CASE
    WHEN lower(split_part(btrim(COALESCE(p_email, '')), '@', 2)) IN ('gmail.com', 'googlemail.com')
      THEN split_part(split_part(lower(btrim(COALESCE(p_email, ''))), '@', 1), '+', 1) || '@gmail.com'
    ELSE lower(btrim(COALESCE(p_email, '')))
  END;
$fn$;

-- ---------------------------------------------------------------------------
-- 4) Cierre del mes con las 3 fuentes (SYNC con cierreMes() en tierEstado.ts)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.podio_cierre_mes(
  p_nombre_norm text,
  p_emails      text[],
  p_mes         text
)
RETURNS TABLE (con_datos boolean, horas numeric)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_ini date;
  v_fin date;
  v_hay_fila boolean;
  v_t1 numeric := 0;
  v_ttai_filas bigint := 0;
  v_ttai_horas numeric := 0;
  v_fm_filas bigint := 0;
  v_fm_horas numeric := 0;
  v_hay_ajuste boolean := false;
  v_aj_monto numeric := 0;
  v_aj_dolares numeric := 0;
BEGIN
  IF p_mes IS NULL OR p_mes !~ '^\d{4}-\d{2}$' THEN
    RAISE EXCEPTION 'podio_cierre_mes: p_mes inválido (%)', p_mes;
  END IF;
  v_ini := to_date(p_mes || '-01', 'YYYY-MM-DD');
  v_fin := (v_ini + interval '1 month')::date;

  -- (a) Aprobadas Tier 1: mismo criterio que get_podio_mes(p_mes).
  SELECT EXISTS (
    SELECT 1 FROM public.daily_podio d
    WHERE d.fecha >= v_ini AND d.fecha < v_fin
      AND public._byp_norm(unaccent(d.nombre)) = p_nombre_norm
  ),
  CASE WHEN COUNT(*) FILTER (WHERE d.horas_aprobadas_dia IS NOT NULL) > 0
       THEN COALESCE(SUM(d.horas_aprobadas_dia), 0)
       ELSE 0 END
  INTO v_hay_fila, v_t1
  FROM public.daily_podio d
  WHERE d.fecha >= v_ini AND d.fecha < v_fin
    AND public._byp_norm(unaccent(d.nombre)) = p_nombre_norm;

  -- (b) Aprobadas Tier 2 (TTAI): deltas diarios atribuidos POR EMAIL del
  --     roster, igual que emailToName/tier2DailyMapped en App.tsx.
  SELECT COUNT(*), COALESCE(SUM(t.approved_hours), 0)
  INTO v_ttai_filas, v_ttai_horas
  FROM public.equipo_tier2_daily t
  WHERE t.fecha >= v_ini AND t.fecha < v_fin
    AND p_emails IS NOT NULL
    AND lower(btrim(t.email)) = ANY (p_emails);

  -- (b2) Aprobadas FieldMotion (MCP): mismas fechas y matching por email con
  --      normalizacion de +alias de Gmail.
  IF p_emails IS NOT NULL AND array_length(p_emails, 1) > 0 THEN
    SELECT COUNT(*), COALESCE(SUM(f.approved_hours), 0)
    INTO v_fm_filas, v_fm_horas
    FROM public.equipo_fieldmotion f
    WHERE f.fecha >= v_ini AND f.fecha < v_fin
      AND public._podio_alias_email(f.email) = ANY (
        SELECT public._podio_alias_email(e) FROM unnest(p_emails) AS e
      );
  END IF;

  -- (c) Ajuste manual del mes (más reciente por fecha, como idxAjustesPorNombre
  --     del frontend): los ajustes en dólares no suman horas.
  SELECT a.ajuste_manual_monto, COALESCE(a.ajuste_manual_dolares, 0)
  INTO v_aj_monto, v_aj_dolares
  FROM public.ajustes_manuales a
  WHERE a.ajuste_manual_fecha >= v_ini
    AND a.ajuste_manual_fecha < v_fin
    AND public._byp_norm(unaccent(a.nombre)) = p_nombre_norm
  ORDER BY a.ajuste_manual_fecha DESC, a.created_at DESC
  LIMIT 1;
  v_hay_ajuste := FOUND;

  con_datos := v_hay_fila OR v_ttai_filas > 0 OR v_fm_filas > 0 OR v_hay_ajuste;
  horas := GREATEST(0,
      (CASE WHEN v_hay_fila THEN GREATEST(0, COALESCE(v_t1, 0)) ELSE 0 END)
    + (CASE WHEN v_ttai_filas > 0 THEN GREATEST(0, COALESCE(v_ttai_horas, 0)) ELSE 0 END)
    + (CASE WHEN v_fm_filas > 0 THEN GREATEST(0, COALESCE(v_fm_horas, 0)) ELSE 0 END)
    + (CASE WHEN v_hay_ajuste AND COALESCE(v_aj_dolares, 0) <= 0
            THEN COALESCE(v_aj_monto, 0) ELSE 0 END)
  );
  RETURN NEXT;
END;
$fn$;

COMMENT ON FUNCTION public.podio_cierre_mes(text, text[], text) IS
  'ESPEJO de cierreMes() en aitrainer/podio/src/utils/tierEstado.ts (aprobadas T1 + TTAI por email + FieldMotion por email + ajuste en horas). SYNC si cambian las fuentes allá.';

-- ---------------------------------------------------------------------------
-- 5) Cron horario -> Edge Function fieldmotion-sync
-- ---------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

DELETE FROM vault.secrets WHERE name IN ('fieldmotion_sync_secret');
SELECT vault.create_secret(
  'f6f199272838fc1a0e000e307000441a474981285a97c0b6',
  'fieldmotion_sync_secret'
);

SELECT cron.unschedule('fieldmotion_sync_horas')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'fieldmotion_sync_horas');

SELECT cron.schedule(
  'fieldmotion_sync_horas',
  '15 * * * *',
  $job$
  SELECT net.http_post(
    url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'tier2_project_url')
           || '/functions/v1/fieldmotion-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'tier2_anon_key'),
      'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'tier2_anon_key'),
      'x-sync-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'fieldmotion_sync_secret')
    ),
    body := '{"action":"sync"}'::jsonb,
    timeout_milliseconds := 120000
  );
  $job$
);

COMMIT;
