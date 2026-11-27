-- ============================================================================
-- EoD Empresas: telefonos asignados (comodato/propio) + dashboard de cumplimiento
-- ----------------------------------------------------------------------------
-- 1. eod_agent_aliases gana la columna `empresa` para conservar el nombre de la
--    empresa aunque el `note` se use como bandera de modo EoD.
--    note = 'empresa-comodato'  -> telefono/equipo asignado por la empresa
--    note = 'empresa-propio'    -> el agente usa su propio telefono
--    Cualquier note que empiece con 'empresa-' activa el EoD de empresas.
--
-- 2. Se marcan los correos/telefonos de empresa indicados por operaciones.
--    El `podio_agent` existente NUNCA se pisa (solo se actualiza note/empresa)
--    para no romper la resolucion de identidad que ya usa /aitrainer/eod/.
--
-- 3. eod_minute_residencial guarda tambien el modo y la empresa del snapshot
--    (historico), por si un alias cambia de empresa o de comodato mas adelante.
--
-- 4. RPC get_empresas_eod(p_desde, p_hasta): devuelve una fila por correo
--    empresa y por dia reportado, incluyendo a quienes NO han reportado
--    (fecha NULL) para que el dashboard pueda alertar.
--
-- Idempotente: se puede aplicar varias veces.
-- ============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Columnas nuevas
-- ---------------------------------------------------------------------------
ALTER TABLE public.eod_agent_aliases
  ADD COLUMN IF NOT EXISTS empresa text;

COMMENT ON COLUMN public.eod_agent_aliases.empresa IS
  'Empresa del agente (nombre legible). Se conserva aunque note cambie a empresa-comodato/empresa-propio.';

COMMENT ON COLUMN public.eod_agent_aliases.note IS
  'Modo EoD: empresa-comodato | empresa-propio activan el panel de empresas. Otros valores conservan el uso historico (tipo: ...).';

ALTER TABLE public.eod_minute_residencial
  ADD COLUMN IF NOT EXISTS empresa_modo text,
  ADD COLUMN IF NOT EXISTS empresa text;

COMMENT ON COLUMN public.eod_minute_residencial.empresa_modo IS
  'Modo EoD del snapshot: empresa-comodato | empresa-propio. NULL = operador normal (Tier 1/2).';
COMMENT ON COLUMN public.eod_minute_residencial.empresa IS
  'Empresa reportada por el agente de empresa al momento del checkout.';

-- ---------------------------------------------------------------------------
-- 2. Telefonos asignados de empresa
--    Solo se actualiza note/empresa: podio_agent se mantiene si ya existia.
-- ---------------------------------------------------------------------------
INSERT INTO public.eod_agent_aliases (minute_email, podio_agent, note, empresa) VALUES
  ('andymecaia@proton.me',                  'Andy Meca',                        'empresa-comodato', 'MECA GARAGE'),
  ('kevinmecaia@proton.me',                 'Kevin Rodriguez',                  'empresa-comodato', 'MECA GARAGE'),
  ('ajferrer1993@gmail.com',                'Armando Jose Ferrer González',     'empresa-comodato', 'MECA GARAGE'),
  ('jgpp8262@gmail.com',                    'Jose Gregorio Pino Pimentel',      'empresa-comodato', 'Empresas Polar'),
  ('miguelalbertoalvarez2@gmail.com',       'Miguel Alberto Alvarez Moreno',    'empresa-comodato', 'INVERSIONES ALKO, C.A'),
  ('juan.carlos5@empowerlinkbpo.net',       'Juan Carlos Prado Music',          'empresa-comodato', 'Juan Carlos Prado Music'),
  ('r9jrod@gmail.com',                      'Jesus Rodriguez Rodriguez',        'empresa-comodato', '58Cars'),
  ('sotoalvarezantoniojesus@gmail.com',     'Jesus Rodriguez',                  'empresa-comodato', '58Cars'),
  ('peroljack@gmail.com',                   'Alvaro Sepulveda',                 'empresa-comodato', 'Inversiones Telotengo CA'),
  ('visetecagmcay2026@gmail.com',           'Luis Miguel Villegas Olarte',      'empresa-comodato', 'VISETECA')
ON CONFLICT (minute_email) DO UPDATE
  SET note    = EXCLUDED.note,
      empresa = EXCLUDED.empresa;

-- ---------------------------------------------------------------------------
-- 3. RPC del dashboard de empresas
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_empresas_eod(date, date);

CREATE OR REPLACE FUNCTION public.get_empresas_eod(
  p_desde date DEFAULT NULL,
  p_hasta date DEFAULT NULL
)
RETURNS TABLE (
  minute_email          text,
  podio_agent           text,
  empresa               text,
  empresa_modo          text,
  supervisor_nombre     text,
  fecha                 date,
  horas_grabadas        numeric,
  horas_validas         numeric,
  horas_rechazadas      numeric,
  videos                integer,
  sesiones              integer,
  estado                text,
  horas_semana_snapshot numeric,
  horas_mes_snapshot    numeric,
  updated_at            timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH rango AS (
    SELECT coalesce(p_desde, (current_date - 62)) AS desde,
           coalesce(p_hasta, current_date)        AS hasta
  ),
  base AS (
    SELECT a.minute_email                                  AS email,
           coalesce(nullif(btrim(a.podio_agent), ''), a.minute_email) AS agente,
           a.note                                          AS modo,
           coalesce(
             nullif(btrim(a.empresa), ''),
             (
               SELECT p.empresa
                 FROM public.podio_comercios p
                WHERE btrim(coalesce(p.empresa, '')) <> ''
                  AND public._byp_norm2(p.nombre) = public._byp_norm2(a.podio_agent)
                ORDER BY p.fecha DESC NULLS LAST
                LIMIT 1
             )
           ) AS empresa_nombre
      FROM public.eod_agent_aliases a
     WHERE lower(btrim(coalesce(a.note, ''))) LIKE 'empresa-%'
  ),
  filas AS (
    SELECT b.email,
           b.agente,
           b.modo,
           b.empresa_nombre,
           s.fecha,
           coalesce(
             nullif(s.horas_grabadas, 0),
             s.minutos_grabados_exactos / 60.0,
             s.minutos_grabados / 60.0,
             0
           )::numeric AS grabadas,
           greatest(
             0,
             coalesce(
               nullif(s.horas_grabadas, 0),
               s.minutos_grabados_exactos / 60.0,
               s.minutos_grabados / 60.0,
               0
             ) - coalesce(s.minutos_rechazados, 0) / 60.0
           )::numeric AS validas,
           coalesce(s.minutos_rechazados, 0) / 60.0 AS rechazadas,
           coalesce(s.videos_subidos, 0)::integer  AS videos,
           coalesce(s.sesiones_grabadas, 0)::integer AS sesiones,
           s.estado_aprobado_hoy                   AS estado,
           s.horas_pagables_semana,
           s.horas_pagables_mes,
           s.updated_at
      FROM base b
      LEFT JOIN rango r ON true
      LEFT JOIN public.eod_minute_residencial s
        ON lower(btrim(s.email_minute)) = lower(btrim(b.email))
       AND s.fecha >= r.desde
       AND s.fecha <= r.hasta
  )
  SELECT f.email,
         f.agente,
         f.empresa_nombre,
         f.modo,
         (
           SELECT asg.supervisor_nombre
             FROM public.podio_comercios_asignado asg
            WHERE public._byp_norm2(asg.nombre_comercio) = public._byp_norm2(f.agente)
            ORDER BY asg.created_at DESC
            LIMIT 1
         ) AS supervisor_nombre,
         f.fecha,
         round(f.grabadas, 2),
         round(f.validas, 2),
         round(f.rechazadas, 2),
         f.videos,
         f.sesiones,
         f.estado,
         f.horas_pagables_semana,
         f.horas_pagables_mes,
         f.updated_at
    FROM filas f
   ORDER BY f.agente, f.fecha DESC NULLS LAST;
$$;

COMMENT ON FUNCTION public.get_empresas_eod(date, date) IS
  'Filas diarias EoD de los correos marcados como empresa (note LIKE empresa-%). Incluye agentes sin reportes (fecha NULL) para alertas del dashboard /aitrainer/empresas.';

GRANT EXECUTE ON FUNCTION public.get_empresas_eod(date, date) TO anon, authenticated;

COMMIT;
