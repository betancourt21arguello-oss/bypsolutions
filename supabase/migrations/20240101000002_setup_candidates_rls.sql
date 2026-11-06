-- RLS policies for the candidates table

-- Allow anonymous inserts into candidates
CREATE POLICY "Allow anonymous inserts into candidates"
ON candidates FOR INSERT TO anon WITH CHECK (true);
