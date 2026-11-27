-- ============================================================================
-- EoD: credenciales unificadas + snapshot diario confiable
-- ----------------------------------------------------------------------------
-- 1. public.minute_credenciales
--    UNA sola tabla con TODAS las credenciales de Minute (Tier 1, Tier 2 y las
--    que se capturan en el checkout EoD). El Worker la escribe con
--    service_role; RLS sin politicas para anon/authenticated, asi que la clave
--    nunca se expone a traves de la API publica de Supabase. Se puede revisar
--    desde el Table Editor del dashboard (que usa un rol privilegiado).
--
-- 2. public.eod_minute_residencial
--    Snapshot diario (una fila por fecha + correo). Se agregan las columnas
--    que el panel y el Podio necesitan para no recalcular todo en cada lectura
--    (horas pagables, rechazadas, metas y carrera), se vuelve opcional la
--    columna legacy clave_minute y se cierran las policies anon: solo el Worker
--    (service_role) y las RPC SECURITY DEFINER leen/escriben esta tabla.
--
-- 3. Correccion de fechas
--    Los checkouts hechos despues de las 8:01 pm se guardaron con la fecha del
--    dia siguiente (el corte operativo viejo). Se reetiquetan a la fecha real
--    de Venezuela, sin pisar otra fila existente.
--
-- Idempotente: se puede aplicar varias veces.
-- ============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Tabla unica de credenciales de Minute
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.minute_credenciales (
  email_minute    text PRIMARY KEY,
  clave_minute    text NOT NULL,
  agente_nombre   text,
  origen          text NOT NULL DEFAULT 'eod',
  verificado      boolean NOT NULL DEFAULT false,
  ultimo_login_ok timestamptz,
  ultimo_error    text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.minute_credenciales IS
  'Credenciales de Minute por correo (Tier 1, Tier 2 y checkout EoD). Solo service_role: no hay policies para anon/authenticated.';
COMMENT ON COLUMN public.minute_credenciales.email_minute IS
  'Correo de Minute normalizado (minusculas, sin espacios).';
COMMENT ON COLUMN public.minute_credenciales.clave_minute IS
  'Clave de Minute. Se guarda en claro para poder autenticar contra Firebase; la tabla nunca se expone a anon/authenticated.';
COMMENT ON COLUMN public.minute_credenciales.origen IS
  'Origen de la credencial: eod (checkout verificado), tier1, tier2 o eod_legacy.';
COMMENT ON COLUMN public.minute_credenciales.verificado IS
  'true si el ultimo login contra Firebase se completo correctamente.';

ALTER TABLE public.minute_credenciales ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.minute_credenciales FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.minute_credenciales TO service_role;

-- Backfill 1: credenciales capturadas por checkouts anteriores (son las mas
-- recientes y ya fueron validadas contra Firebase).
INSERT INTO public.minute_credenciales (
  email_minute, clave_minute, agente_nombre, origen, verificado,
  ultimo_login_ok, created_at, updated_at
)
SELECT DISTINCT ON (lower(btrim(e.email_minute)))
  lower(btrim(e.email_minute)),
  e.clave_minute,
  e.agente_nombre,
  'eod_legacy',
  true,
  e.created_at,
  e.created_at,
  now()
FROM public.eod_minute_residencial e
WHERE nullif(btrim(e.clave_minute), '') IS NOT NULL
  AND nullif(btrim(e.email_minute), '') IS NOT NULL
ORDER BY lower(btrim(e.email_minute)), e.created_at DESC
ON CONFLICT (email_minute) DO NOTHING;

-- Backfill 2: cuentas Tier 1 creadas desde el formulario de apply.
INSERT INTO public.minute_credenciales (
  email_minute, clave_minute, agente_nombre, origen, verificado,
  ultimo_login_ok, created_at, updated_at
)
SELECT DISTINCT ON (lower(btrim(r.minute_email)))
  lower(btrim(r.minute_email)),
  r.minute_password,
  r.full_name,
  'tier1',
  (r.minute_status = 'created'),
  r.minute_created_at,
  coalesce(r.minute_created_at, now()),
  now()
FROM public.recruits r
WHERE nullif(btrim(r.minute_email), '') IS NOT NULL
  AND nullif(btrim(r.minute_password), '') IS NOT NULL
ORDER BY lower(btrim(r.minute_email)), r.minute_created_at DESC NULLS LAST
ON CONFLICT (email_minute) DO NOTHING;

-- Backfill 3: cuentas Tier 2 (tabla historica minute_credentials).
INSERT INTO public.minute_credenciales (
  email_minute, clave_minute, agente_nombre, origen, verificado,
  ultimo_login_ok, created_at, updated_at
)
SELECT DISTINCT ON (lower(btrim(mc.email)))
  lower(btrim(mc.email)),
  mc.password,
  t.full_name,
  'tier2',
  (mc.created_at IS NOT NULL),
  mc.created_at,
  coalesce(mc.created_at, now()),
  now()
FROM public.minute_credentials mc
LEFT JOIN public.equipo_tier2 t ON t.id = mc.equipo_tier2_id
WHERE nullif(btrim(mc.email), '') IS NOT NULL
  AND nullif(mc.password, '') IS NOT NULL
ORDER BY lower(btrim(mc.email)), mc.created_at DESC NULLS LAST
ON CONFLICT (email_minute) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 2. Snapshot diario: columnas nuevas y columna legacy de clave
-- ---------------------------------------------------------------------------
ALTER TABLE public.eod_minute_residencial
  ALTER COLUMN clave_minute DROP NOT NULL,
  ALTER COLUMN clave_minute SET DEFAULT '',
  ADD COLUMN IF NOT EXISTS updated_at                    timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS minutos_grabados_exactos      numeric(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS minutos_rechazados            numeric(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS horas_grabadas                numeric(8,2)  NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS horas_pagables_semana         numeric(8,2)  NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS horas_pagables_mes            numeric(8,2)  NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS horas_rechazadas_semana       numeric(8,2)  NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS horas_rechazadas_mes          numeric(8,2)  NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS metas                         jsonb,
  ADD COLUMN IF NOT EXISTS carrera                       jsonb,
  ADD COLUMN IF NOT EXISTS fuente                        text NOT NULL DEFAULT 'minute-api',
  ADD COLUMN IF NOT EXISTS checkins                      integer NOT NULL DEFAULT 1;

COMMENT ON TABLE public.eod_minute_residencial IS
  'Snapshot diario del checkout EoD: una fila por fecha (America/Caracas) y correo de Minute. Escrito por el Worker con service_role.';
COMMENT ON COLUMN public.eod_minute_residencial.horas_grabadas IS
  'Horas de produccion del dia calendario de Venezuela (minutos_grabados_exactos / 60).';
COMMENT ON COLUMN public.eod_minute_residencial.horas_pagables_semana IS
  'Horas de la semana menos las horas rechazadas por Minute.';
COMMENT ON COLUMN public.eod_minute_residencial.horas_pagables_mes IS
  'Horas del mes menos las horas rechazadas por Minute.';
COMMENT ON COLUMN public.eod_minute_residencial.fuente IS
  'Fuente del snapshot. Hoy siempre minute-api (sesiones consultadas en vivo).';

-- La clave ya vive en minute_credenciales: se limpia el duplicado legacy.
UPDATE public.eod_minute_residencial
   SET clave_minute = ''
 WHERE nullif(btrim(clave_minute), '') IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 3. Seguridad del snapshot: solo el Worker (service_role) y las RPC
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Permitir insertar desde Cloudflare Functions" ON public.eod_minute_residencial;
DROP POLICY IF EXISTS "Permitir lectura desde Cloudflare Functions"   ON public.eod_minute_residencial;
REVOKE ALL ON TABLE public.eod_minute_residencial FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.eod_minute_residencial TO service_role;

-- ---------------------------------------------------------------------------
-- 4. Reetiquetar filas guardadas con la fecha del corte viejo (8:01 pm)
--    Solo fechas, sin tocar metricas; nunca pisa una fila que ya exista.
-- ---------------------------------------------------------------------------
UPDATE public.eod_minute_residencial e
   SET fecha = (e.created_at AT TIME ZONE 'America/Caracas')::date
 WHERE e.fecha <> (e.created_at AT TIME ZONE 'America/Caracas')::date
   AND (e.created_at AT TIME ZONE 'America/Caracas')::date <= current_date
   AND NOT EXISTS (
     SELECT 1
       FROM public.eod_minute_residencial x
      WHERE x.email_minute = e.email_minute
        AND x.id <> e.id
        AND x.fecha = (e.created_at AT TIME ZONE 'America/Caracas')::date
   );

COMMIT;
