-- Tabla de control diario de asistencia (Login / Proyección / EoD) desde /aitrainer/app
-- Reemplaza gradualmente @eod manteniendo histórico intacto.

CREATE TABLE IF NOT EXISTS public.app_daily_checkins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fecha date NOT NULL,
  email_norm text NOT NULL,
  podio_agent text,
  login_at timestamptz NOT NULL DEFAULT now(),
  logout_at timestamptz,
  projected_hours numeric(5,2) NOT NULL CHECK (projected_hours >= 0 AND projected_hours <= 24),
  actual_hours numeric(5,2),
  note text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT app_daily_checkins_fecha_email_key UNIQUE (fecha, email_norm)
);

CREATE INDEX IF NOT EXISTS idx_app_daily_checkins_fecha
  ON public.app_daily_checkins (fecha DESC);

CREATE INDEX IF NOT EXISTS idx_app_daily_checkins_podio_agent_fecha
  ON public.app_daily_checkins (podio_agent, fecha DESC);

ALTER TABLE public.app_daily_checkins ENABLE ROW LEVEL SECURITY;

-- Lectura para supervisores / portal-app (anon/authenticated) y control total via service_role.
DROP POLICY IF EXISTS "app_daily_checkins_select_public" ON public.app_daily_checkins;
CREATE POLICY "app_daily_checkins_select_public"
  ON public.app_daily_checkins
  FOR SELECT
  TO anon, authenticated
  USING (true);

GRANT SELECT ON public.app_daily_checkins TO anon, authenticated;
GRANT ALL ON public.app_daily_checkins TO service_role;
