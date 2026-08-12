-- Tabla de configuración global
CREATE TABLE IF NOT EXISTS global_settings (
  id            INT PRIMARY KEY DEFAULT 1,
  total_spots   INT NOT NULL DEFAULT 100,
  updated_at    TIMESTAMPTZ DEFAULT now() NOT NULL,
  CONSTRAINT single_row CHECK (id = 1)
);

-- Insertar fila inicial
INSERT INTO global_settings (id, total_spots) VALUES (1, 100) ON CONFLICT (id) DO NOTHING;

-- Tabla de reclutadores (perfil extendido más allá de auth.users)
CREATE TABLE IF NOT EXISTS recruiters (
  id              UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name       TEXT NOT NULL,
  email           TEXT NOT NULL,
  team_capacity   INT NOT NULL DEFAULT 20,
  created_at      TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Tabla de leads/candidatos (pool general + embudo personal)
CREATE TABLE IF NOT EXISTS recruits (
  id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  full_name       TEXT NOT NULL,
  phone_model     TEXT NOT NULL,
  score_test      INT,
  status          TEXT NOT NULL DEFAULT 'new',
  notes           TEXT,
  recruiter_id    UUID REFERENCES recruiters(id),
  created_at      TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at      TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_recruits_recruiter_id ON recruits(recruiter_id);
CREATE INDEX IF NOT EXISTS idx_recruits_status ON recruits(status);

-- Tabla de agentes activos (convertidos desde recruits aprobados)
CREATE TABLE IF NOT EXISTS agents (
  id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  recruit_id      UUID NOT NULL REFERENCES recruits(id) ON DELETE CASCADE,
  recruiter_id    UUID NOT NULL REFERENCES recruiters(id) ON DELETE CASCADE,
  active_hours    NUMERIC(6,2) NOT NULL DEFAULT 0,
  has_headmount   BOOLEAN NOT NULL DEFAULT false,
  status          TEXT NOT NULL DEFAULT 'active',
  last_upload_at  TIMESTAMPTZ,
  created_at      TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at      TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_agents_recruiter_id ON agents(recruiter_id);
CREATE INDEX IF NOT EXISTS idx_agents_status ON agents(status);

-- Trigger updated_at para recruits
CREATE OR REPLACE FUNCTION update_recruits_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS recruits_updated_at ON recruits;
CREATE TRIGGER recruits_updated_at
  BEFORE UPDATE ON recruits
  FOR EACH ROW
  EXECUTE FUNCTION update_recruits_updated_at();

-- Trigger updated_at para agents
CREATE OR REPLACE FUNCTION update_agents_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS agents_updated_at ON agents;
CREATE TRIGGER agents_updated_at
  BEFORE UPDATE ON agents
  FOR EACH ROW
  EXECUTE FUNCTION update_agents_updated_at();

-- Habilitar RLS
ALTER TABLE global_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE recruiters ENABLE ROW LEVEL SECURITY;
ALTER TABLE recruits ENABLE ROW LEVEL SECURITY;
ALTER TABLE agents ENABLE ROW LEVEL SECURITY;

-- global_settings: lectura para authenticated
CREATE POLICY "authenticated_read_global_settings"
  ON global_settings FOR SELECT TO authenticated USING (true);

-- recruiters: cada usuario ve/edita su propio perfil
CREATE POLICY "recruiter_own_profile"
  ON recruiters FOR ALL TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- recruits: SELECT si recruiter_id es NULL (pool general) o es el propio auth.uid()
CREATE POLICY "recruits_read_own_or_pool"
  ON recruits FOR SELECT TO authenticated
  USING (recruiter_id IS NULL OR recruiter_id = auth.uid());

-- recruits: UPDATE solo si recruiter_id IS NULL (para reclamar lead)
CREATE POLICY "recruits_claim_pool"
  ON recruits FOR UPDATE TO authenticated
  USING (recruiter_id IS NULL)
  WITH CHECK (recruiter_id = auth.uid());

-- recruits: INSERT solo para authenticated (crear leads manuales)
CREATE POLICY "recruits_insert_authenticated"
  ON recruits FOR INSERT TO authenticated
  WITH CHECK (true);

-- recruits: UPDATE propio recruiter_id para mover entre columnas
CREATE POLICY "recruits_update_own"
  ON recruits FOR UPDATE TO authenticated
  USING (recruiter_id = auth.uid())
  WITH CHECK (recruiter_id = auth.uid());

-- agents: cada recruiter ve sus propios agentes
CREATE POLICY "agents_read_own"
  ON agents FOR SELECT TO authenticated
  USING (recruiter_id = auth.uid());

-- agents: INSERT/UPDATE solo si recruiter_id = auth.uid()
CREATE POLICY "agents_write_own"
  ON agents FOR INSERT TO authenticated
  WITH CHECK (recruiter_id = auth.uid());

CREATE POLICY "agents_update_own"
  ON agents FOR UPDATE TO authenticated
  USING (recruiter_id = auth.uid())
  WITH CHECK (recruiter_id = auth.uid());

-- Función de métricas públicas
CREATE OR REPLACE FUNCTION get_public_metrics()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'rejected_candidates', (SELECT COUNT(*) FROM recruits WHERE status = 'rejected'),
    'inactive_agents',     (SELECT COUNT(*) FROM agents WHERE status = 'inactive'),
    'active_agents',       (SELECT COUNT(*) FROM agents WHERE status = 'active'),
    'at_risk_agents',      (SELECT COUNT(*) FROM agents WHERE status = 'at_risk'),
    'total_recruits',      (SELECT COUNT(*) FROM recruits),
    'total_spots',         (SELECT total_spots FROM global_settings LIMIT 1),
    'spots_remaining',     (SELECT GREATEST(total_spots - (SELECT COUNT(*) FROM agents WHERE status IN ('active','at_risk')), 0) FROM global_settings LIMIT 1)
  ) INTO result;
  RETURN result;
END;
$$;
