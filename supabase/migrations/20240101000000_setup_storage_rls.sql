-- Storage RLS policies for the candidates bucket

-- Allow anonymous uploads to the candidates bucket
CREATE POLICY "Allow anonymous uploads to candidates bucket"
ON storage.objects FOR INSERT TO anon WITH CHECK (bucket_id = 'candidates');

-- Allow public read access to the candidates bucket
CREATE POLICY "Allow public read from candidates bucket"
ON storage.objects FOR SELECT TO anon USING (bucket_id = 'candidates');
