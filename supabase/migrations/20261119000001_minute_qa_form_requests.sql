-- ============================================================================
-- Migration: tabla de solicitudes QA de Minute (portal /qa-form/)
--
-- Contexto:
--   Portal publico y sencillo (sin token de operador) que pide correo y
--   clave de Minute, valida contra la API de Minute, cuenta los videos
--   rechazados en los ultimos 30 dias y permite al usuario solicitar una
--   revision. Cada consulta y cada solicitud de revision se guarda como una
--   fila en esta tabla.
--
-- Seguridad:
--   RLS habilitada sin policies para anon/authenticated: solo accesible con
--   la service_role key (la Pages Function de /qa-form/api/*). El navegador
--   nunca ve credenciales de Supabase ni de Minute.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.minute_qa_form_requests (
  id                BIGSERIAL PRIMARY KEY,
  email             TEXT NOT NULL,
  password          TEXT,             -- SENSIBLE: contrasena de Minute
  rejected_count    INTEGER NOT NULL DEFAULT 0,
  revision_requested BOOLEAN NOT NULL DEFAULT false,
  revision_requested_at TIMESTAMPTZ,
  status            TEXT NOT NULL DEFAULT 'pending',
  note              TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_minute_qa_form_requests_email
  ON public.minute_qa_form_requests (email, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_minute_qa_form_requests_revision
  ON public.minute_qa_form_requests (revision_requested) WHERE revision_requested;

ALTER TABLE public.minute_qa_form_requests ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.minute_qa_form_requests IS
  'Solicitudes del portal publico /qa-form/: consultas de videos rechazados y peticiones de revision. Solo accesible con service_role.';
