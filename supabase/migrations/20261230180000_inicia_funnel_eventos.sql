-- Fase 3 (inicia) — BORRADOR, NO APLICADO. Registro ligero del embudo ?v=2.
-- Separado de inicia_bonus_tasks e inicia-progress. Sin PII (solo session_id anónimo).
-- Solo service_role escribe (vía Edge Function inicia-funnel). RLS activa, sin políticas.
CREATE TABLE IF NOT EXISTS public.inicia_funnel_eventos (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  session_id  uuid NOT NULL,
  paso        smallint NOT NULL CHECK (paso BETWEEN 0 AND 4),
  camino      text CHECK (camino IS NULL OR camino IN ('vanguardia','overclock','striker')),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_inicia_funnel_session_paso ON public.inicia_funnel_eventos (session_id, paso);
CREATE INDEX IF NOT EXISTS idx_inicia_funnel_created_at ON public.inicia_funnel_eventos (created_at);
ALTER TABLE public.inicia_funnel_eventos ENABLE ROW LEVEL SECURITY;
