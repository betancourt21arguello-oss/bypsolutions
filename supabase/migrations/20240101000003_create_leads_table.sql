-- Create leads table for diagnostic quiz data
CREATE TABLE IF NOT EXISTS leads (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  whatsapp TEXT,
  industry TEXT NOT NULL,
  team_size TEXT,
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  utm_term TEXT,
  utm_content TEXT,
  referrer TEXT,
  language TEXT,
  status TEXT NOT NULL DEFAULT 'partial',
  quiz_answers JSONB,
  score INTEGER,
  operational_status TEXT,
  lead_info JSONB,
  diagnostic_results JSONB,
  sales_intelligence JSONB,
  raw_votes JSONB,
  raw_answers JSONB,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_leads_email ON leads(email);
CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);
CREATE INDEX IF NOT EXISTS idx_leads_created_at ON leads(created_at DESC);

-- RLS policies
ALTER TABLE leads ENABLE ROW LEVEL SECURITY;

-- Allow anonymous inserts
CREATE POLICY "Allow anonymous inserts into leads"
ON leads FOR INSERT TO anon WITH CHECK (true);

-- Allow anonymous reads (adjust as needed for your auth flow)
CREATE POLICY "Allow anonymous reads from leads"
ON leads FOR SELECT TO anon USING (true);

-- Allow anonymous updates
CREATE POLICY "Allow anonymous updates into leads"
ON leads FOR UPDATE TO anon USING (true) WITH CHECK (true);

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_leads_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS leads_updated_at ON leads;
CREATE TRIGGER leads_updated_at
  BEFORE UPDATE ON leads
  FOR EACH ROW
  EXECUTE FUNCTION update_leads_updated_at();