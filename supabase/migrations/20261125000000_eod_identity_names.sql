-- ============================================================================
-- EoD <-> Podio: resolucion de identidad por correo de Minute
-- ----------------------------------------------------------------------------
-- El panel EoD se autentica con el correo de Minute, pero
-- equipo_empowerlink.email esta vacio en casi todas las filas; el correo
-- institucional (correo_institucional) y las cuentas Tier 2 son las fuentes
-- reales. Esta migracion concentra el cruce en una sola RPC para que el
-- backend haga UN subrequest y el match no dependa de un unico campo.
--
-- Orden de prioridad (1 = gana):
--   1. eod_agent_aliases          alias explicito Minute -> agente Podio
--   2. equipo_empowerlink.email   (rara vez poblado)
--   3. equipo_empowerlink.correo_institucional
--   4. equipo_tier2.email         (cuenta Train Them AI)
--   5. podio_roster_links         correo Tier 2 -> nombre canonico de Podio
--   6. rooster_interno
--   7. recruits / recruits_sinaprobar (postulacion: full_name)
--   8. eod_minute_residencial     historial del propio EoD (ultimas 3 filas)
--
-- El nombre devuelto se compara en el backend con get_podio_equipo() usando:
-- email exacto -> nombre normalizado -> subconjunto de tokens (nombre corto
-- contenido en el nombre completo). Ver matchPodioMember() en
-- functions/aitrainer/eod/api/[[path]].js.
-- ============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Alias explicitos (escape hatch auditable)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.eod_agent_aliases (
  minute_email text PRIMARY KEY,
  podio_agent  text NOT NULL,
  note         text,
  created_at   timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.eod_agent_aliases IS
  'Alias manuales correo Minute -> nombre canonico del agente en Podio (?agente=). Solo service_role.';

ALTER TABLE public.eod_agent_aliases ENABLE ROW LEVEL SECURITY;
-- Sin policies: la lee la RPC SECURITY DEFINER y el backend con service_role.

-- Caso reportado: Minute usa un Gmail personal y Podio/Tier 2 otro correo,
-- sin registro en equipo_empowerlink.email ni en podio_roster_links.
INSERT INTO public.eod_agent_aliases (minute_email, podio_agent, note)
VALUES (
  'richardandrade330@gmail.com',
  'Richard Rafael Andrade Pinto',
  'Minute: richardandrade330@gmail.com · Tier 2: richardandrade.voz@gmail.com · institucional: richard.rafael@empowerlinkbpo.net'
)
ON CONFLICT (minute_email) DO UPDATE
  SET podio_agent = EXCLUDED.podio_agent,
      note = EXCLUDED.note;

-- ---------------------------------------------------------------------------
-- 2. RPC de identidad
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.eod_identity_names(p_email text)
RETURNS TABLE (nombre text, fuente text, prioridad int)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $fn$
  WITH e AS (
    SELECT lower(btrim(coalesce(p_email, ''))) AS email
  ),
  candidatos AS (
    SELECT a.podio_agent AS nombre, 'alias'::text AS fuente, 1 AS prioridad
    FROM public.eod_agent_aliases a, e
    WHERE lower(btrim(a.minute_email)) = e.email

    UNION ALL

    SELECT eq.nombre, 'equipo_email'::text, 2
    FROM public.equipo_empowerlink eq, e
    WHERE lower(btrim(coalesce(eq.email, ''))) = e.email

    UNION ALL

    SELECT eq.nombre, 'equipo_correo_institucional'::text, 3
    FROM public.equipo_empowerlink eq, e
    WHERE lower(btrim(coalesce(eq.correo_institucional, ''))) = e.email

    UNION ALL

    SELECT t2.full_name, 'tier2'::text, 4
    FROM public.equipo_tier2 t2, e
    WHERE lower(btrim(coalesce(t2.email, ''))) = e.email

    UNION ALL

    SELECT l.podio_agent, 'roster_link'::text, 5
    FROM public.podio_roster_links l, e
    WHERE lower(btrim(l.tier2_email)) = e.email

    UNION ALL

    SELECT ri.nombre, 'rooster_interno'::text, 6
    FROM public.rooster_interno ri, e
    WHERE lower(btrim(coalesce(ri.email, ''))) = e.email

    UNION ALL

    SELECT r.full_name, 'recruits'::text, 7
    FROM public.recruits r, e
    WHERE lower(btrim(coalesce(r.email, ''))) = e.email

    UNION ALL

    SELECT rs.full_name, 'recruits_sinaprobar'::text, 8
    FROM public.recruits_sinaprobar rs, e
    WHERE lower(btrim(coalesce(rs.email, ''))) = e.email

    UNION ALL

    SELECT em.agente_nombre, 'eod_historial'::text, 9
    FROM (
      SELECT x.agente_nombre, x.fecha
      FROM public.eod_minute_residencial x, e
      WHERE lower(btrim(x.email_minute)) = e.email
        AND x.agente_nombre IS NOT NULL
        AND btrim(x.agente_nombre) <> ''
      ORDER BY x.fecha DESC
      LIMIT 3
    ) em
  )
  SELECT DISTINCT ON (lower(btrim(c.nombre)))
    btrim(c.nombre) AS nombre,
    c.fuente,
    c.prioridad
  FROM candidatos c, e
  WHERE e.email <> ''
    AND c.nombre IS NOT NULL
    AND btrim(c.nombre) <> ''
  ORDER BY lower(btrim(c.nombre)), c.prioridad;
$fn$;

COMMENT ON FUNCTION public.eod_identity_names(text) IS
  'Nombres candidatos del agente en Podio para un correo de Minute. Usada por functions/aitrainer/eod/api.';

GRANT EXECUTE ON FUNCTION public.eod_identity_names(text) TO anon, authenticated;

COMMIT;
