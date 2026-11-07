-- ============================================================================
-- Migration: tablas QA de Minute (scraper multi-cuenta + portal de revision)
--
-- Contexto:
--   El scraper horario (scripts/firebaseai/minute-scraper.cjs) guarda el detalle
--   de cada video en `minute_scrapper`, pero:
--     - usa una sola contrasena compartida para todas las cuentas (no sirve para
--       una lista de 100-200 usuarios con contrasenas distintas),
--     - no guarda el detalle de la revision (motivos del flag) ni el estado de
--       la sesion por separado,
--     - no guarda la cuenta misma (correo -> estado de login, videos, flags).
--
--   Estas 4 tablas cubren eso. La clave de idempotencia es `dedupe_key`
--   (video:<uploadId> | session:<sessionId>), asi que correr el scraper varias
--   veces actualiza la misma fila en vez de duplicar.
--
-- Seguridad:
--   RLS habilitada sin policies para anon/authenticated: las 4 tablas solo son
--   accesibles con la service_role key (el scraper y el portal local).
--   `minute_qa_accounts.password` guarda credenciales: es un SENSIBLE.
-- ============================================================================

-- 1) Corridas del scraper --------------------------------------------------
CREATE TABLE IF NOT EXISTS public.minute_qa_runs (
  id                BIGSERIAL PRIMARY KEY,
  run_id            TEXT NOT NULL UNIQUE,
  started_at        TIMESTAMPTZ,
  finished_at       TIMESTAMPTZ,
  source            TEXT,            -- manual | file | supabase
  mode              TEXT,            -- full | quick
  accounts_total    INTEGER,
  accounts_ok       INTEGER,
  accounts_failed   INTEGER,
  sessions_total    INTEGER,
  videos_total      INTEGER,
  flagged_total     INTEGER,
  approved_total    INTEGER,
  requests_total    INTEGER,
  duration_ms       INTEGER,
  status            TEXT,            -- running | done | failed
  notes             TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_minute_qa_runs_started
  ON public.minute_qa_runs (started_at DESC);

-- 2) Cuentas (credenciales + estado del ultimo scrape) ---------------------
CREATE TABLE IF NOT EXISTS public.minute_qa_accounts (
  id                BIGSERIAL PRIMARY KEY,
  email             TEXT NOT NULL UNIQUE,
  password          TEXT,             -- SENSIBLE: credencial de Minute
  label             TEXT,
  enabled           BOOLEAN NOT NULL DEFAULT true,
  last_run_id       TEXT,
  last_status       TEXT,             -- ok | login_failed | disabled | error
  last_error        TEXT,
  last_login_at     TIMESTAMPTZ,
  last_seen_at      TIMESTAMPTZ,
  user_uid          TEXT,
  user_resource_key TEXT,
  sessions_count    INTEGER,
  videos_count      INTEGER,
  flagged_count     INTEGER,
  minutes_total     NUMERIC(14,2),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_minute_qa_accounts_status
  ON public.minute_qa_accounts (last_status);

-- 3) Sesiones de grabacion (una fila por sesion) ---------------------------
CREATE TABLE IF NOT EXISTS public.minute_qa_sessions (
  id                  BIGSERIAL PRIMARY KEY,
  dedupe_key          TEXT NOT NULL UNIQUE,   -- session:<sessionId>
  run_id              TEXT,
  user_email          TEXT NOT NULL,
  user_label          TEXT,
  user_uid            TEXT,
  user_resource_key   TEXT,
  organization_name   TEXT,
  organization_key    TEXT,
  organization_role   TEXT,

  session_id          TEXT NOT NULL,
  task_id             TEXT,
  task_name           TEXT,
  task_category       TEXT,
  task_priority       INTEGER,

  file_count          INTEGER,
  duration_ms         BIGINT,
  duration_minutes    NUMERIC(12,2),
  bonus_rate          BOOLEAN,

  -- revision
  flagged             BOOLEAN NOT NULL DEFAULT false,
  approval            TEXT,                  -- approved | rejected
  review_verdict      TEXT,                  -- feedback | fraud (solo admin)
  flagged_video_count INTEGER,
  flag_reasons        JSONB,                 -- [{key,title,description}]

  -- calidad
  quality_value       TEXT,                  -- needs_work | good | great
  quality_label       TEXT,
  quality_json        JSONB,

  recorded_at         TIMESTAMPTZ,
  uploaded_at         TIMESTAMPTZ,
  created_at          TIMESTAMPTZ,
  last_modified       TIMESTAMPTZ,
  session_date        DATE,

  scraped_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_minute_qa_sessions_user_date
  ON public.minute_qa_sessions (user_email, session_date DESC);
CREATE INDEX IF NOT EXISTS idx_minute_qa_sessions_flagged
  ON public.minute_qa_sessions (flagged) WHERE flagged;
CREATE INDEX IF NOT EXISTS idx_minute_qa_sessions_task
  ON public.minute_qa_sessions (task_id);
CREATE INDEX IF NOT EXISTS idx_minute_qa_sessions_session
  ON public.minute_qa_sessions (session_id);

-- 4) Videos / uploads (una fila por video, con su estado de revision) ------
CREATE TABLE IF NOT EXISTS public.minute_qa_videos (
  id                  BIGSERIAL PRIMARY KEY,
  dedupe_key          TEXT NOT NULL UNIQUE,   -- video:<uploadId>
  run_id              TEXT,
  user_email          TEXT NOT NULL,
  user_label          TEXT,
  user_uid            TEXT,
  user_resource_key   TEXT,

  organization_name   TEXT,
  organization_key    TEXT,
  organization_role   TEXT,

  session_id          TEXT,
  upload_id           TEXT,
  log_id              TEXT,
  file_name           TEXT,
  content_type        TEXT,
  size_bytes          BIGINT,
  size_mb             NUMERIC(12,2),
  blob_path           TEXT,                  -- ruta permanente en Azure Blob (sin SAS)
  preview_url         TEXT,                  -- URL firmada (caduca ~1h)
  preview_expires_at  TIMESTAMPTZ,

  task_id             TEXT,
  task_name           TEXT,
  task_category       TEXT,
  task_priority       INTEGER,

  duration_ms         BIGINT,
  duration_minutes    NUMERIC(12,2),
  session_minutes     NUMERIC(12,2),
  bonus_rate          BOOLEAN,
  upload_status       TEXT,                  -- uploaded | processed | failed | ...

  -- revision (lo que pide el QA: revisado?, aprobado o rechazado?)
  flagged             BOOLEAN NOT NULL DEFAULT false,
  approval            TEXT,                  -- approved | rejected
  review_verdict      TEXT,                  -- feedback | fraud | null
  flagged_video_count INTEGER,               -- videos marcados dentro de la sesion
  flag_key            TEXT,
  flag_title          TEXT,
  flag_description    TEXT,
  flag_reasons        JSONB,                 -- [{key,title,description}]
  rejection_reason    TEXT,

  -- calidad
  quality_overall     TEXT,                  -- etiqueta: Great / Good / Needs work
  quality_value       TEXT,                  -- great | good | needs_work
  quality_clarity     TEXT,
  quality_variety     TEXT,
  quality_task        TEXT,
  quality_json        JSONB,

  -- metadatos de QA (solo con rol admin: uploads/report)
  device_type         TEXT,
  phone_model         TEXT,
  country_from_ip     TEXT,
  environment         TEXT,
  chunk_count         INTEGER,

  recorded_at         TIMESTAMPTZ,
  uploaded_at         TIMESTAMPTZ,
  created_at          TIMESTAMPTZ,
  video_date          DATE,

  session_meta        JSONB,
  upload_meta         JSONB,
  scraped_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_minute_qa_videos_user_date
  ON public.minute_qa_videos (user_email, video_date DESC);
CREATE INDEX IF NOT EXISTS idx_minute_qa_videos_approval
  ON public.minute_qa_videos (approval);
CREATE INDEX IF NOT EXISTS idx_minute_qa_videos_flagged
  ON public.minute_qa_videos (flagged) WHERE flagged;
CREATE INDEX IF NOT EXISTS idx_minute_qa_videos_task
  ON public.minute_qa_videos (task_id);
CREATE INDEX IF NOT EXISTS idx_minute_qa_videos_session
  ON public.minute_qa_videos (session_id);
CREATE INDEX IF NOT EXISTS idx_minute_qa_videos_run
  ON public.minute_qa_videos (run_id);

-- 5) RLS: solo service_role ------------------------------------------------
ALTER TABLE public.minute_qa_runs    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.minute_qa_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.minute_qa_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.minute_qa_videos   ENABLE ROW LEVEL SECURITY;

-- 6) updated_at de la tabla de cuentas --------------------------------------
CREATE OR REPLACE FUNCTION public.minute_qa_accounts_touch_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_minute_qa_accounts_updated_at ON public.minute_qa_accounts;
CREATE TRIGGER trg_minute_qa_accounts_updated_at
  BEFORE UPDATE ON public.minute_qa_accounts
  FOR EACH ROW EXECUTE FUNCTION public.minute_qa_accounts_touch_updated_at();

-- 7) Comentarios ------------------------------------------------------------
COMMENT ON TABLE public.minute_qa_accounts IS
  'Cuentas de Minute que scrapea el portal QA. password es SENSIBLE: la tabla solo es legible con service_role.';
COMMENT ON COLUMN public.minute_qa_videos.approval IS
  'approved = sin flag de revision; rejected = el video fue marcado en revision (motivo en rejection_reason / flag_*).';
COMMENT ON COLUMN public.minute_qa_videos.review_verdict IS
  'feedback = rechazado por revision de calidad; fraud = marcado por caso de fraude. Solo lo expone el endpoint admin uploads/report.';
COMMENT ON COLUMN public.minute_qa_videos.preview_url IS
  'URL firmada de Azure Blob; caduca ~1h. blob_path es la ruta permanente.';
COMMENT ON COLUMN public.minute_qa_sessions.flag_reasons IS
  'Motivos de la revision, tal como los ve el dueno de la sesion (solo casos de feedback).';
