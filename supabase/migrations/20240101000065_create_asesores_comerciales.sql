-- ============================================================================
-- asesores_comerciales: datos del panel de cada asesor comercial (EmpowerLink)
-- Creado para el scraper scripts/empowerlink/empower-scraper.mjs
-- ============================================================================
--
-- Que guarda, por `asesor` (el prefijo de la variable de entorno, p.ej. la
-- variable `frank_EMAIL` produce asesor = 'frank'):
--
--   row_type = 'diario'  -> una fila por dia con la tendencia de horas
--                           (empresa_horas_por_dia): producidas, aprobadas y
--                           cuantas personasubrieron algo ese dia.
--   row_type = 'persona' -> una fila por asesor comercial del equipo
--                           (empresa_mi_gente): aprobadas, rechazadas y en
--                           espera del QC.
--   row_type = 'resumen' -> una fila por scrape con los totales de la empresa
--                           (empresa_resumen) y los datos de la cuenta.
--
-- El panel /aitrainer/empresas/?asesor=frank lee esta tabla con la clave anon
-- (politica SELECT publica de solo lectura), asi que aqui NO se guarda nada
-- sensible: solo contadores de horas, como los que ya muestra el panel de
-- EmpowerLink al propio asesor.
-- ============================================================================

CREATE TABLE IF NOT EXISTS asesores_comerciales (
  id                  BIGSERIAL PRIMARY KEY,
  dedupe_key          TEXT NOT NULL UNIQUE,

  -- ------------------------------------------------------------------ scrape
  scraped_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  run_id              TEXT NOT NULL,

  -- ------------------------------------------------------------------ origen
  -- 'diario' | 'persona' | 'resumen'
  row_type            TEXT NOT NULL
                        CHECK (row_type IN ('diario', 'persona', 'resumen')),

  -- Prefijo de la variable de entorno del .env: 'frank', 'carian', 'doris'...
  asesor              TEXT NOT NULL,
  asesor_email        TEXT,
  asesor_nombre       TEXT,
  asesor_uid          TEXT,
  rol                 TEXT,

  -- ----------------------------------------------------------------- empresa
  empresa_id          UUID,
  empresa_nombre      TEXT,

  -- ------------------------------------------------------ row_type = 'diario'
  fecha               DATE,
  horas               NUMERIC(12,3),   -- horas producidas ese dia
  horas_aprobadas     NUMERIC(12,3),   -- subconjunto ya aprobado
  personas            INTEGER,         -- quantas personas produjeron

  -- ----------------------------------------------------- row_type = 'persona'
  nombre              TEXT,
  horas_rechazadas    NUMERIC(12,3),
  horas_en_espera     NUMERIC(12,3),   -- en espera del QC
  falta_capacitacion  BOOLEAN,
  falta_examen        BOOLEAN,
  falta_firma         BOOLEAN,
  falta_datos_bancarios BOOLEAN,

  -- ----------------------------------------------------- row_type = 'resumen'
  horas_totales       NUMERIC(12,3),   -- aprobadas + rechazadas + en espera
  personas_total      INTEGER,
  faltan_capacitacion INTEGER,
  faltan_examen       INTEGER,
  faltan_firma        INTEGER,
  faltan_datos_bancarios INTEGER,

  -- --------------------------------------------------- metadatos / respaldo
  payload             JSONB            -- respuesta cruda de la RPC
);

-- El panel filtra siempre por asesor y ordena por fecha.
CREATE INDEX IF NOT EXISTS idx_asesores_asesor_fecha
  ON asesores_comerciales (asesor, fecha DESC);

CREATE INDEX IF NOT EXISTS idx_asesores_tipo
  ON asesores_comerciales (asesor, row_type);

CREATE INDEX IF NOT EXISTS idx_asesores_run
  ON asesores_comerciales (run_id);

-- ---------------------------------------------------------------------------
-- RLS
--
-- El panel de /aitrainer/empresas/ es una pagina publica que se lee con la
-- clave anon, asi que hace falta una politica SELECT para anon/authenticated.
-- Se deja a la vista SOLO lo que el propio panel de EmpowerLink ya le
-- muestra a esa persona (contadores de horas). Escritura: unicamente
-- service_role, o sea el scraper.
-- ---------------------------------------------------------------------------
ALTER TABLE IF EXISTS asesores_comerciales ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "publico_lectura_asesores_comerciales" ON public.asesores_comerciales;
CREATE POLICY "publico_lectura_asesores_comerciales"
  ON public.asesores_comerciales
  FOR SELECT
  TO anon, authenticated
  USING (true);

COMMENT ON TABLE asesores_comerciales IS
  'Scraping del panel de cada asesor comercial en EmpowerLink (app.empowerlinkbpo.com/app). asesor = prefijo de la variable *_EMAIL del .env. row_type: diario (tendencia por dia), persona (desglose por asesor del equipo), resumen (totales de la empresa).';
COMMENT ON COLUMN asesores_comerciales.asesor IS
  'Prefijo de la variable de entorno que define la cuenta, p.ej. la variable frank_EMAIL=... produce asesor=''frank''. Es la llave con la que el panel /aitrainer/empresas/?asesor=frank consulta.';
COMMENT ON COLUMN asesores_comerciales.dedupe_key IS
  'Idempotencia del upsert: diario:<asesor>:<fecha> | persona:<asesor>:<nombre> | resumen:<asesor>:<fecha del scrape>';
