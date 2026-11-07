-- AITrainer application tables (separate from legacy candidates/leads)

-- Main applications table
CREATE TABLE IF NOT EXISTS applications (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  recruiter_id UUID REFERENCES recruiters(id),

  -- Hard gates (filters eliminatorios)
  device_type TEXT NOT NULL,
  connection_type TEXT NOT NULL,
  upload_speed_text TEXT,
  upload_speed_file_url TEXT,

  -- Perfil y trazabilidad
  full_name TEXT NOT NULL,
  id_number TEXT NOT NULL,
  whatsapp TEXT NOT NULL,
  email TEXT NOT NULL,
  referred_by TEXT,

  -- Logística y ubicación
  address TEXT NOT NULL,
  address_components JSONB,
  lat NUMERIC(9,6),
  lng NUMERIC(9,6),
  reference_point TEXT,
  environment_type TEXT NOT NULL DEFAULT 'domestic',
  business_name TEXT,

  -- Compromiso y pagos
  payment_method TEXT NOT NULL,
  time_commitment BOOLEAN NOT NULL DEFAULT false,
  privacy_accepted BOOLEAN NOT NULL DEFAULT false,

  -- Status y metadata
  status TEXT NOT NULL DEFAULT 'pending_review',
  rejection_reason TEXT,
  notes TEXT,

  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_applications_recruiter_id ON applications(recruiter_id);
CREATE INDEX IF NOT EXISTS idx_applications_status ON applications(status);
CREATE INDEX IF NOT EXISTS idx_applications_created_at ON applications(created_at DESC);

-- Uploaded files for applications
CREATE TABLE IF NOT EXISTS application_files (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  application_id UUID NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  file_type TEXT NOT NULL,
  file_url TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_size INTEGER,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_application_files_app_id ON application_files(application_id);

-- Trigger updated_at for applications
CREATE OR REPLACE FUNCTION update_applications_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS applications_updated_at ON applications;
CREATE TRIGGER applications_updated_at
  BEFORE UPDATE ON applications
  FOR EACH ROW
  EXECUTE FUNCTION update_applications_updated_at();

-- RLS policies
ALTER TABLE applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE application_files ENABLE ROW LEVEL SECURITY;

-- applications: authenticated users can read their own
CREATE POLICY "applications_read_own"
  ON applications FOR SELECT TO authenticated
  USING (recruiter_id = auth.uid());

-- applications: authenticated users can insert their own
CREATE POLICY "applications_insert_own"
  ON applications FOR INSERT TO authenticated
  WITH CHECK (recruiter_id = auth.uid());

-- applications: authenticated users can update their own
CREATE POLICY "applications_update_own"
  ON applications FOR UPDATE TO authenticated
  USING (recruiter_id = auth.uid())
  WITH CHECK (recruiter_id = auth.uid());

-- application_files: read own
CREATE POLICY "application_files_read_own"
  ON application_files FOR SELECT TO authenticated
  USING (application_id IN (SELECT id FROM applications WHERE recruiter_id = auth.uid()));

-- application_files: insert own
CREATE POLICY "application_files_insert_own"
  ON application_files FOR INSERT TO authenticated
  WITH CHECK (application_id IN (SELECT id FROM applications WHERE recruiter_id = auth.uid()));

-- Function to auto-reject applications that fail hard gates
CREATE OR REPLACE FUNCTION reject_failed_applications()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.device_type IS NULL OR NEW.connection_type IS NULL THEN
    NEW.status = 'rejected';
    NEW.rejection_reason = 'Failed hard gate filters';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS applications_reject_hard_gates ON applications;
CREATE TRIGGER applications_reject_hard_gates
  BEFORE INSERT ON applications
  FOR EACH ROW
  EXECUTE FUNCTION reject_failed_applications();
