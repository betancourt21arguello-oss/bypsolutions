-- ============================================================================
-- Migration: tablas de tokens del portal QA de Minute (multi-token)
--
-- Contexto:
--   Hasta ahora el portal QA se protegía con un unico token en env var
--   (QA_TOKEN / MINUTE_QA_PORTAL_TOKEN). Con esta migration se añade una tabla
--   de tokens en Supabase para permitir:
--     - Varios tokens activos a la vez (uno por operador/equipo).
--     - Tokens de administrador (is_admin) que pueden gestionar otros tokens.
--     - Seguimiento de uso: ultima vez usado, IP y contador.
--
-- Seguridad:
--   RLS habilitada sin policies para anon/authenticated: solo accesible con
--   service_role key. `token` esta indexado para busqueda rapida.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.minute_qa_tokens (
  id            BIGSERIAL PRIMARY KEY,
  token         TEXT NOT NULL UNIQUE,
  name          TEXT,
  is_admin      BOOLEAN NOT NULL DEFAULT false,
  active        BOOLEAN NOT NULL DEFAULT true,
  last_used_at  TIMESTAMPTZ,
  last_used_ip  TEXT,
  use_count     INTEGER NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_minute_qa_tokens_token
  ON public.minute_qa_tokens (token);
CREATE INDEX IF NOT EXISTS idx_minute_qa_tokens_active
  ON public.minute_qa_tokens (active);

ALTER TABLE public.minute_qa_tokens ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.minute_qa_tokens_touch_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_minute_qa_tokens_updated_at ON public.minute_qa_tokens;
CREATE TRIGGER trg_minute_qa_tokens_updated_at
  BEFORE UPDATE ON public.minute_qa_tokens
  FOR EACH ROW EXECUTE FUNCTION public.minute_qa_tokens_touch_updated_at();

COMMENT ON TABLE public.minute_qa_tokens IS
  'Tokens de acceso al portal QA de Minute. Multi-token: is_admin para gestion, active para habilitar/deshabilitar sin borrar.';
