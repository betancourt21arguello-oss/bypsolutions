-- Permite que el quiz público (export estático en Cloudflare Pages) guarde
-- leads con la anon key. Solo INSERT anónimo; la lectura sigue restringida
-- a usuarios autenticados (ver 20260324120000_create_quiz_leads.sql).

create policy "Anon can insert leads"
  on public.leads
  for insert
  to anon
  with check (true);