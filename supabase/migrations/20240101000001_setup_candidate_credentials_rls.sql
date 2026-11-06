-- RLS policies for the candidate_credentials table

-- Allow anonymous inserts into candidate_credentials
CREATE POLICY "Allow anonymous inserts into candidate_credentials"
ON candidate_credentials FOR INSERT TO anon WITH CHECK (true);

-- Allow anonymous selects from candidate_credentials (needed for resend lookups)
CREATE POLICY "Allow anonymous selects from candidate_credentials"
ON candidate_credentials FOR SELECT TO anon USING (true);
