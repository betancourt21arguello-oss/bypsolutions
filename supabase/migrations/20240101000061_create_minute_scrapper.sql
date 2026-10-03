-- ============================================================================
-- minute_scrapper: registro horario de actividad de agentes en Minute
-- Creado para el scraper scripts/firebaseai/minute-scraper.cjs
-- ============================================================================

CREATE TABLE IF NOT EXISTS minute_scrapper (
  id                  BIGSERIAL PRIMARY KEY,
  dedupe_key          TEXT NOT NULL UNIQUE,

  -- tipo de fila: 'video' = un video subido; 'daily_summary' = estado del dia
  row_type            TEXT NOT NULL DEFAULT 'video'
                        CHECK (row_type IN ('video', 'daily_summary')),

  -- ------------------------------------------------------------------ scrape
  scraped_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  run_id              TEXT NOT NULL,

  -- ------------------------------------------------------------------ usuario
  user_email          TEXT NOT NULL,
  user_label          TEXT,
  user_uid            TEXT,          -- Firebase uid
  user_resource_key   TEXT,          -- clave interna de Minute
  organization_name   TEXT,
  organization_key    TEXT,
  organization_role   TEXT,

  -- ------------------------------------------------------------------- sesion
  session_id          TEXT,
  upload_id           TEXT,
  log_id              TEXT,

  -- ------------------------------------------------------------------- video
  file_name           TEXT,
  content_type        TEXT,
  size_bytes          BIGINT,
  size_mb             NUMERIC(10,2),
  blob_path           TEXT,          -- ruta permanente, sin SAS
  signed_url_expires_at TIMESTAMPTZ,  -- informativo: la URL firmada caduca ~1h

  -- ------------------------------------------------------------------- tarea
  task_id             TEXT,
  task_name           TEXT,
  task_category       TEXT,
  task_priority       INTEGER,

  -- --------------------------------------------------------------- actividad
  duration_ms         BIGINT,
  duration_minutes    NUMERIC(12,2),
  session_minutes     NUMERIC(12,2),
  bonus_rate          BOOLEAN,

  -- ------------------------------------------------------------------ calidad
  quality_overall     TEXT,
  quality_clarity     TEXT,
  quality_variety     TEXT,
  quality_task        TEXT,
  quality_json        JSONB,

  -- ------------------------------------------------------------------ estado
  upload_status       TEXT,
  approval            TEXT,          -- approved | flagged
  flag_verdict        TEXT,
  flag_reasons        JSONB,
  rejection_reason    TEXT,

  recorded_at         TIMESTAMPTZ,
  uploaded_at         TIMESTAMPTZ,
  created_at          TIMESTAMPTZ,

  -- ------------------------------------------------- agregados por dia (VZ)
  video_date          DATE NOT NULL,          -- fecha local America/Caracas
  day_total_minutes   NUMERIC(12,2),          -- minutos totales del dia
  day_session_count   INTEGER,                -- cantidad de sesiones del dia
  day_video_count     INTEGER,                -- cantidad de videos del dia
  logged_in_today     BOOLEAN,                -- actividad en la app hoy
  last_activity_at    TIMESTAMPTZ,            -- ultima sesion/video del usuario

  -- ------------------------------------------------------------- metadatos
  session_meta        JSONB,
  upload_meta         JSONB
);

-- Indices para las consultas horarias y los reportes por dia
CREATE INDEX IF NOT EXISTS idx_minute_scrapper_user_date
  ON minute_scrapper (user_email, video_date DESC);
CREATE INDEX IF NOT EXISTS idx_minute_scrapper_date
  ON minute_scrapper (video_date DESC);
CREATE INDEX IF NOT EXISTS idx_minute_scrapper_type_date
  ON minute_scrapper (row_type, video_date DESC);
CREATE INDEX IF NOT EXISTS idx_minute_scrapper_task
  ON minute_scrapper (task_id);
CREATE INDEX IF NOT EXISTS idx_minute_scrapper_session
  ON minute_scrapper (session_id);
CREATE INDEX IF NOT EXISTS idx_minute_scrapper_run
  ON minute_scrapper (run_id);

-- RLS: solo service_role (el scraper). Sin policies para anon/authenticated,
-- de modo que la tabla no es legible desde el cliente ni con la anon key.
ALTER TABLE minute_scrapper ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE minute_scrapper IS
  'Scraping horario de actividad Minute (06:00-21:00 America/Caracas). row_type=video: un video subido con su metadata. row_type=daily_summary: estado del dia (minutos, sesiones, videos, logged_in_today).';
COMMENT ON COLUMN minute_scrapper.dedupe_key IS
  'Clave de idempotencia para upsert: video:<uploadId> | daily:<email>:<fecha>';
COMMENT ON COLUMN minute_scrapper.logged_in_today IS
  'true si el usuario tiene sesion o video con actividad hoy en America/Caracas. No se usa Firebase lastLoginAt porque el propio scraper actualiza ese valor en cada login.';
COMMENT ON COLUMN minute_scrapper.blob_path IS
  'Ruta permanente en Azure Blob Storage, sin la query SAS.';
COMMENT ON COLUMN minute_scrapper.signed_url_expires_at IS
  'Caducidad de la URL firmada consultada durante el scrape. No se guarda la URL porque caduca en ~1 hora.';

-- Idempotencia del scraper: si la fila existe, se actualiza en vez de duplicar.
CREATE OR REPLACE FUNCTION minute_scrapper_touch_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.scraped_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS minute_scrapper_touch ON minute_scrapper;
CREATE TRIGGER minute_scrapper_touch
  BEFORE UPDATE ON minute_scrapper
  FOR EACH ROW
  EXECUTE FUNCTION minute_scrapper_touch_updated_at();