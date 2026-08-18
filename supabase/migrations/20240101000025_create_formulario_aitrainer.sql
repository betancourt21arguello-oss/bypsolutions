-- ============================================================================
-- Create formulario-aitrainer table
-- ============================================================================

CREATE TABLE IF NOT EXISTS public."formulario-aitrainer" (
  nombre             text,
  whatsapp           text,
  dispositivo        text,
  disponibilidad_100h text,
  confirmo_venezuela boolean,
  confirmo_fibra     boolean,
  confirmo_calidad   boolean,
  confirmo_sin_caras boolean,
  confirmo_headmount boolean,
  fit_score          integer,
  created_at         timestamptz default now()
);

ALTER TABLE IF EXISTS public."formulario-aitrainer" ENABLE ROW LEVEL SECURITY;

GRANT INSERT ON public."formulario-aitrainer" TO anon, authenticated;
