-- Pre-fill source for the public BYP onboarding form. Each row is looked up by
-- its uuid when someone opens /aitrainer/onboarding/?id=<id> so the form can
-- pre-populate nombre and email.
-- Like onboarding_fieldmotion, this table is never exposed to anon or
-- authenticated; the contributor-fieldmotion-lookup Edge Function reads it with
-- service_role.
CREATE TABLE IF NOT EXISTS public.contributor_fieldmotion (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre text NOT NULL,
  email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT contributor_fieldmotion_nombre_check
    CHECK (char_length(btrim(nombre)) BETWEEN 2 AND 120),
  CONSTRAINT contributor_fieldmotion_email_check
    CHECK (email ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$' AND char_length(email) <= 254)
);
ALTER TABLE public.contributor_fieldmotion ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.contributor_fieldmotion FROM anon, authenticated, PUBLIC;
GRANT SELECT ON public.contributor_fieldmotion TO service_role;
COMMENT ON TABLE public.contributor_fieldmotion IS
  'Pre-fill contacts for the BYP onboarding link (?id=<uuid>). Public clients must use the contributor-fieldmotion-lookup Edge Function; never expose through direct table access.';
