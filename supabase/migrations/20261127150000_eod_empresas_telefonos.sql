-- ============================================================================
-- EoD Empresas: meta por TELEFONO (dispositivo), no por cuenta
-- ----------------------------------------------------------------------------
-- La meta de 3 h/dia (15 h/semana) se mide por telefono fisico. Varias cuentas
-- pueden compartir un mismo telefono; en ese caso esas cuentas se SUMAN y el
-- telefono debe producir 3 h entre todas.
--
-- Ejemplos sembrados por operaciones:
--   MECA GARAGE: 3 cuentas, 2 telefonos -> meta 6 h/dia.
--     MECA-1: kevinmecaia@proton.me (MECA) + peroljack@gmail.com (Telotengo)
--     MECA-2: andymecaia@proton.me + ajferrer1993@gmail.com
--   58Cars: 2 telefonos -> meta 6 h/dia.
--     58Cars-1: r9jrod@gmail.com
--     58Cars-2: sotoalvarezantoniojesus@gmail.com
--   Resto de empresas: 1 cuenta = 1 telefono -> meta 3 h/dia.
--
-- `telefono` es una etiqueta legible del dispositivo. Cuentas con la misma
-- etiqueta comparten telefono. NULL = telefono propio (1 cuenta = 1 telefono).
--
-- Idempotente: se puede aplicar varias veces.
-- ============================================================================

BEGIN;

ALTER TABLE public.eod_agent_aliases
  ADD COLUMN IF NOT EXISTS telefono text;

COMMENT ON COLUMN public.eod_agent_aliases.telefono IS
  'Etiqueta del telefono/dispositivo asignado. Cuentas con la misma etiqueta comparten telefono y suman horas para la meta de 3 h/dia. NULL = telefono propio.';

UPDATE public.eod_agent_aliases SET telefono = v.telefono
FROM (VALUES
  ('kevinmecaia@proton.me',              'MECA-1'),
  ('peroljack@gmail.com',                 'MECA-1'),
  ('andymecaia@proton.me',                'MECA-2'),
  ('ajferrer1993@gmail.com',              'MECA-2'),
  ('r9jrod@gmail.com',                    '58Cars-1'),
  ('sotoalvarezantoniojesus@gmail.com',   '58Cars-2'),
  ('jgpp8262@gmail.com',                  'Polar-1'),
  ('miguelalbertoalvarez2@gmail.com',     'ALKO-1'),
  ('juan.carlos5@empowerlinkbpo.net',     'JCPM-1'),
  ('visetecagmcay2026@gmail.com',         'VISETECA-1')
) AS v(email, telefono)
WHERE lower(btrim(public.eod_agent_aliases.minute_email)) = v.email;

-- ---------------------------------------------------------------------------
-- RPC: agrega telefono a la salida (una fila por correo y dia).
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
  telefono              text,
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
           nullif(btrim(a.telefono), '')                   AS telefono,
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
           b.telefono,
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
      INNER JOIN public.eod_minute_residencial s
        ON lower(btrim(s.email_minute)) = lower(btrim(b.email))
       AND s.fecha >= r.desde
       AND s.fecha <= r.hasta
  )
  SELECT f.email,
         f.agente,
         f.empresa_nombre,
         f.modo,
         f.telefono,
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
   ORDER BY f.telefono NULLS LAST, f.agente, f.fecha DESC NULLS LAST;
$$;

COMMENT ON FUNCTION public.get_empresas_eod(date, date) IS
  'Filas diarias EoD de los correos marcados como empresa (note LIKE empresa-%). Incluye telefono para agrupar cuentas que comparten dispositivo. Solo devuelve filas con fechas existentes en eod_minute_residencial.';

GRANT EXECUTE ON FUNCTION public.get_empresas_eod(date, date) TO anon, authenticated;

COMMIT;