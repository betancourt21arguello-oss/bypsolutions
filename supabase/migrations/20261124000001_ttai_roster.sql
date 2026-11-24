-- ============================================================================
-- Migration: roster TTAI + clips rechazados en Supabase
--
-- POR QUE
--   El Podio llamaba la API de Train Them AI (TTAI) desde el navegador para
--   obtener los totales de /contributors, los clips de /rejected-recordings y
--   las semanas aprobadas de /contributors/daily. Eso obligaba a exponer la
--   clave de partner en el bundle público y mezclaba dos fuentes (TTAI en vivo
--   + Supabase) en la misma ficha.
--
--   Ahora la Edge Function `tier2-partner` (action=sync) guarda TODO en
--   Supabase cada hora:
--     - ttai_contributors          -> roster completo con accepted/pending/rejected
--     - ttai_rejected_recordings   -> detalle de clips rechazados y feedback
--     - equipo_tier2_daily         -> snapshots diarios (migracion previa)
--
--   El frontend lee estas tablas SOLO via RPC SECURITY DEFINER (RLS habilitado
--   sin policies para anon), igual que el resto de tablas del Podio.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.ttai_contributors (
  email            text PRIMARY KEY,
  nombre           text,
  status           text,
  quality          text,
  accepted_hours   numeric(10,2) NOT NULL DEFAULT 0,
  pending_hours    numeric(10,2) NOT NULL DEFAULT 0,
  rejected_hours   numeric(10,2) NOT NULL DEFAULT 0,
  uploaded_hours   numeric(10,2) NOT NULL DEFAULT 0,
  raw              jsonb,
  synced_at        timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.ttai_contributors IS
  'Snapshot del roster de Train Them AI (/api/v1/partner/contributors). Lo escribe la Edge Function tier2-partner cada hora.';

CREATE INDEX IF NOT EXISTS ttai_contributors_synced_idx
  ON public.ttai_contributors (synced_at DESC);

ALTER TABLE public.ttai_contributors ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.ttai_rejected_recordings (
  recording_id     text PRIMARY KEY,
  email            text,
  file_name        text,
  duration_seconds numeric(12,2),
  duration_hours   numeric(10,3),
  rejection_reason text,
  rejection_code   text,
  reviewed_at      timestamptz,
  synced_at        timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.ttai_rejected_recordings IS
  'Clips rechazados de Train Them AI (/api/v1/partner/rejected-recordings). Lo escribe la Edge Function tier2-partner cada hora.';

CREATE INDEX IF NOT EXISTS ttai_rejected_recordings_email_idx
  ON public.ttai_rejected_recordings (email);
CREATE INDEX IF NOT EXISTS ttai_rejected_recordings_synced_idx
  ON public.ttai_rejected_recordings (synced_at DESC);

ALTER TABLE public.ttai_rejected_recordings ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- RPC de lectura para el Podio (anon)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_podio_ttai_contributors()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'email', email,
        'nombre', nombre,
        'status', status,
        'quality', quality,
        'accepted_hours', accepted_hours,
        'pending_hours', pending_hours,
        'rejected_hours', rejected_hours,
        'uploaded_hours', uploaded_hours,
        'synced_at', synced_at
      )
      ORDER BY email
    ),
    '[]'::jsonb
  )
  FROM public.ttai_contributors;
$$;

GRANT EXECUTE ON FUNCTION public.get_podio_ttai_contributors() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_podio_ttai_rejected()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'recording_id', recording_id,
        'email', email,
        'file_name', file_name,
        'duration_seconds', duration_seconds,
        'duration_hours', duration_hours,
        'rejection_reason', rejection_reason,
        'rejection_code', rejection_code,
        'reviewed_at', reviewed_at
      )
      ORDER BY reviewed_at DESC NULLS LAST, recording_id
    ),
    '[]'::jsonb
  )
  FROM public.ttai_rejected_recordings;
$$;

GRANT EXECUTE ON FUNCTION public.get_podio_ttai_rejected() TO anon, authenticated;
