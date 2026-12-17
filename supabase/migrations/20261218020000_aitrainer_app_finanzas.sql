-- ============================================================================
-- aiTrainer App (/aitrainer/app) — Finanzas personales PWA
-- ----------------------------------------------------------------------------
-- Tablas privadas (RLS activado, sin politicas anon/authenticated). Solo se
-- consultan desde la Cloudflare Pages Function /aitrainer/app/api/* usando
-- SUPABASE_SERVICE_ROLE_KEY despues de verificar la sesion Firebase/Minute.
--
-- NO modifica public.ajustes_manuales ni los calculos de @podio.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.app_horas_manuales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  email_norm text GENERATED ALWAYS AS (lower(btrim(email))) STORED,
  nombre text,
  mes text NOT NULL CHECK (mes ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  fecha date NOT NULL DEFAULT (timezone('America/Caracas', now()))::date,
  horas numeric(10,4) NOT NULL CHECK (horas <> 0),
  tarifa_usd numeric(10,4) NOT NULL CHECK (tarifa_usd >= 0),
  monto_usd numeric(12,2) GENERATED ALWAYS AS (round(horas * tarifa_usd, 2)) STORED,
  concepto text NOT NULL DEFAULT 'Ajuste manual de horas',
  nota text,
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_app_horas_manuales_email_mes
  ON public.app_horas_manuales (email_norm, mes)
  WHERE activo;

ALTER TABLE public.app_horas_manuales ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.app_horas_manuales FROM anon, authenticated;
GRANT ALL ON public.app_horas_manuales TO service_role;

CREATE TABLE IF NOT EXISTS public.app_tarifas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope_type text NOT NULL CHECK (scope_type IN ('email', 'organization', 'default')),
  scope_value text NOT NULL,
  organization text NOT NULL DEFAULT '*',
  tarifa_usd numeric(10,4) NOT NULL CHECK (tarifa_usd >= 0),
  etiqueta text NOT NULL,
  nota text,
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT app_tarifas_scope_unique UNIQUE (scope_type, scope_value, organization),
  CONSTRAINT app_tarifas_scope_norm CHECK (scope_value = lower(btrim(scope_value))),
  CONSTRAINT app_tarifas_org_norm CHECK (organization = lower(btrim(organization)))
);

ALTER TABLE public.app_tarifas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.app_tarifas FROM anon, authenticated;
GRANT ALL ON public.app_tarifas TO service_role;

-- Regla vigente: solo TTAI Comercial cobra $4.00/h.
INSERT INTO public.app_tarifas (scope_type, scope_value, organization, tarifa_usd, etiqueta, nota)
VALUES
  ('organization', 'commercial', '*', 4.00, 'TTAI Comercial', 'Tarifa vigente para sesiones TTAI Commercial'),
  ('organization', 'residential', '*', 2.00, 'TTAI Residencial', 'Tarifa base TTAI Residential (no aplica tarifa comercial)'),
  ('default', '*', '*', 2.00, 'TTAI Base', 'Tarifa base por defecto')
ON CONFLICT (scope_type, scope_value, organization) DO UPDATE
SET
  tarifa_usd = EXCLUDED.tarifa_usd,
  etiqueta = EXCLUDED.etiqueta,
  nota = EXCLUDED.nota,
  activo = true,
  updated_at = now();

-- Carga manual inicial para Bleymer Jose Amador Perdomo: 2.5 h a $3.00/h ($7.50)
-- en diciembre 2026 (no afecta ajustes_manuales ni @podio).
INSERT INTO public.app_horas_manuales (email, nombre, mes, fecha, horas, tarifa_usd, concepto, nota)
SELECT
  'bleymerjoseperdomo+amador@gmail.com',
  'Bleymer Jose Amador Perdomo',
  '2026-12',
  DATE '2026-12-17',
  2.5,
  3.00,
  'Horas previas registradas manualmente',
  'Carga manual inicial (2.5 h x $3.00/h) fuera de Supabase/TTAI'
WHERE NOT EXISTS (
  SELECT 1
  FROM public.app_horas_manuales
  WHERE email_norm = 'bleymerjoseperdomo+amador@gmail.com'
    AND mes = '2026-12'
    AND horas = 2.5
    AND tarifa_usd = 3.00
    AND concepto = 'Horas previas registradas manualmente'
);
