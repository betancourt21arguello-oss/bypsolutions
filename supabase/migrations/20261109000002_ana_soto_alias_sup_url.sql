-- Migration: Set alias and Sup_URL for Ana Soto (recruiter/supervisor)
-- Ana Soto (id: 62592548-2c53-4f0b-b6d1-604e204ead65) was missing her alias
-- and Sup_URL, which caused her dashboard to show no affiliate link and
-- the apply/registro flows to not resolve her as a recruiter.
UPDATE public.recruiters
SET
  alias = 'ana',
  "Sup_URL" = 'https://app.empowerlinkbpo.com/validacion.html?org=TEAM-ANA'
WHERE id = '62592548-2c53-4f0b-b6d1-604e204ead65';
