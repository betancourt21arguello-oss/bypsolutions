-- ============================================================================
-- Roster general: índice vivo de identidades y administración de aliases.
--
-- `roster_general` es una VIEW (no una copia): cambios en los sistemas fuente
-- aparecen en la siguiente consulta, sin cron ni sincronización duplicada.
-- Las relaciones verificadas correo Minute -> nombre canónico de Podio siguen
-- guardándose en eod_agent_aliases, que ya consumen @EoD, @app y @Podio.
-- No se hace auto-match entre nombres parecidos: los correos exactos y los
-- vínculos manuales son los únicos criterios que pueden atribuir actividad.
-- ============================================================================

BEGIN;

-- Índices que alinean las búsquedas frecuentes del roster con las expresiones
-- usadas por el view/RPC; no cambian los datos fuente ni su política de escritura.
CREATE INDEX IF NOT EXISTS idx_eod_agent_aliases_minute_email_norm
  ON public.eod_agent_aliases (lower(btrim(minute_email)));
CREATE INDEX IF NOT EXISTS idx_equipo_ttai_email_fecha_norm
  ON public.equipo_ttai (lower(btrim(email)), fecha DESC, synced_at DESC);
CREATE INDEX IF NOT EXISTS idx_equipo_fieldmotion_email_fecha_norm
  ON public.equipo_fieldmotion (lower(btrim(email)), fecha DESC, synced_at DESC);
CREATE INDEX IF NOT EXISTS idx_recruits_minute_email_norm
  ON public.recruits (lower(btrim(minute_email)))
  WHERE NULLIF(btrim(minute_email), '') IS NOT NULL;

-- Normalizar vínculos históricos antes de hacer los upserts idempotentes por
-- email. Conserva la fila más reciente si hay duplicados con distinta casing.
WITH ranked_aliases AS (
  SELECT ctid,
         row_number() OVER (
           PARTITION BY lower(btrim(minute_email))
           ORDER BY created_at DESC NULLS LAST, minute_email ASC
         ) AS row_num
  FROM public.eod_agent_aliases
)
DELETE FROM public.eod_agent_aliases a
USING ranked_aliases d
WHERE a.ctid = d.ctid AND d.row_num > 1;

UPDATE public.eod_agent_aliases
SET minute_email = lower(btrim(minute_email))
WHERE minute_email IS DISTINCT FROM lower(btrim(minute_email));

CREATE UNIQUE INDEX IF NOT EXISTS idx_eod_agent_aliases_minute_email_ci
  ON public.eod_agent_aliases (lower(btrim(minute_email)));

-- Snapshots mínimos de sesiones Minute para que @app pueda listar actividad
-- EmpowerLink incluso si una carga posterior a Minute falla. No se guardan
-- contraseñas, tokens ni el payload bruto de sesiones/videos.
CREATE TABLE IF NOT EXISTS public.app_minute_sessions (
  email_norm text NOT NULL CHECK (email_norm = lower(btrim(email_norm))),
  minute_session_id text NOT NULL,
  recorded_at timestamptz NOT NULL,
  recorded_date date NOT NULL,
  task text NOT NULL DEFAULT '',
  workplace text NOT NULL DEFAULT '',
  organization text NOT NULL DEFAULT '',
  duration_seconds integer NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  video_count integer NOT NULL DEFAULT 0 CHECK (video_count >= 0),
  review_status text NOT NULL CHECK (review_status IN ('approved', 'pending', 'rejected')),
  synced_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (email_norm, minute_session_id)
);

CREATE INDEX IF NOT EXISTS idx_app_minute_sessions_email_date
  ON public.app_minute_sessions (email_norm, recorded_date DESC, recorded_at DESC);
ALTER TABLE public.app_minute_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.app_minute_sessions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.app_minute_sessions TO service_role;

CREATE OR REPLACE FUNCTION public.minute_app_sessions_sync(p_email text, p_rows jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_count integer := 0;
BEGIN
  IF v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN
    RAISE EXCEPTION 'Correo inválido.' USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(coalesce(p_rows, '[]'::jsonb)) <> 'array' OR jsonb_array_length(coalesce(p_rows, '[]'::jsonb)) > 500 THEN
    RAISE EXCEPTION 'La carga de sesiones debe ser un arreglo de hasta 500 filas.' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.app_minute_sessions (
    email_norm, minute_session_id, recorded_at, recorded_date, task, workplace,
    organization, duration_seconds, video_count, review_status, synced_at
  )
  SELECT v_email, r.id, r.recorded_at, r.recorded_date, left(coalesce(r.task, ''), 180),
         left(coalesce(r.workplace, ''), 120), left(coalesce(r.organization, ''), 120),
         greatest(coalesce(r.duration_seconds, 0), 0), greatest(coalesce(r.videos, 0), 0),
         r.status, now()
  FROM jsonb_to_recordset(coalesce(p_rows, '[]'::jsonb)) AS r(
    id text, recorded_at timestamptz, recorded_date date, task text, workplace text,
    organization text, duration_seconds integer, videos integer, status text
  )
  WHERE NULLIF(btrim(r.id), '') IS NOT NULL
    AND r.recorded_at IS NOT NULL
    AND r.recorded_date IS NOT NULL
    AND r.status IN ('approved', 'pending', 'rejected')
  ON CONFLICT (email_norm, minute_session_id) DO UPDATE SET
    recorded_at = EXCLUDED.recorded_at,
    recorded_date = EXCLUDED.recorded_date,
    task = EXCLUDED.task,
    workplace = EXCLUDED.workplace,
    organization = EXCLUDED.organization,
    duration_seconds = EXCLUDED.duration_seconds,
    video_count = EXCLUDED.video_count,
    review_status = EXCLUDED.review_status,
    synced_at = now();

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.minute_app_sessions_read(p_email text, p_month text)
RETURNS TABLE (
  id text, recorded_at timestamptz, recorded_date date, task text, workplace text,
  organization text, duration_seconds integer, videos integer, status text, synced_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_start date;
  v_end date;
BEGIN
  IF v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
     OR coalesce(p_month, '') !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' THEN
    RAISE EXCEPTION 'Correo o mes inválido.' USING ERRCODE = '22023';
  END IF;
  v_start := to_date(p_month || '-01', 'YYYY-MM-DD');
  v_end := (v_start + interval '1 month')::date;

  RETURN QUERY
  SELECT s.minute_session_id, s.recorded_at, s.recorded_date, s.task, s.workplace,
         s.organization, s.duration_seconds, s.video_count, s.review_status, s.synced_at
  FROM public.app_minute_sessions s
  WHERE s.email_norm = v_email AND s.recorded_date >= v_start AND s.recorded_date < v_end
  ORDER BY s.recorded_at DESC
  LIMIT 300;
END;
$fn$;

REVOKE ALL ON FUNCTION public.minute_app_sessions_sync(text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.minute_app_sessions_read(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.minute_app_sessions_sync(text, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.minute_app_sessions_read(text, text) TO service_role;

CREATE OR REPLACE VIEW public.roster_general AS
WITH source_rows AS (
  -- EmpowerLink: correo de registro e institucional son identidades distintas.
  SELECT 'empowerlink'::text AS source,
         'equipo_empowerlink:' || COALESCE(e.id::text, lower(btrim(e.nombre))) || ':email' AS source_key,
         lower(btrim(e.email)) AS email,
         NULLIF(btrim(e.nombre), '') AS display_name,
         e.updated_at AS last_seen_at
  FROM public.equipo_empowerlink e
  WHERE NULLIF(btrim(e.email), '') IS NOT NULL
  UNION ALL
  SELECT 'empowerlink',
         'equipo_empowerlink:' || COALESCE(e.id::text, lower(btrim(e.nombre))) || ':correo_institucional',
         lower(btrim(e.correo_institucional)), NULLIF(btrim(e.nombre), ''), e.updated_at
  FROM public.equipo_empowerlink e
  WHERE NULLIF(btrim(e.correo_institucional), '') IS NOT NULL

  -- Fuentes API diarias: solo la fila más reciente por correo para no exponer
  -- una línea por día al panel de administración.
  UNION ALL
  SELECT 'ttai_roster', 'ttai_contributors:' || lower(btrim(t.email)), lower(btrim(t.email)),
         NULLIF(btrim(t.nombre), ''), t.synced_at
  FROM public.ttai_contributors t
  WHERE NULLIF(btrim(t.email), '') IS NOT NULL
  UNION ALL
  SELECT 'ttai', 'equipo_ttai:' || lower(btrim(t.email)), lower(btrim(t.email)),
         NULLIF(btrim(t.nombre), ''), t.synced_at
  FROM (SELECT DISTINCT ON (lower(btrim(email))) email, nombre, synced_at
        FROM public.equipo_ttai WHERE NULLIF(btrim(email), '') IS NOT NULL
        ORDER BY lower(btrim(email)), fecha DESC, synced_at DESC) t
  UNION ALL
  SELECT 'fieldmotion_roster', 'onboarding_fieldmotion:' || f.id::text || ':' || f.estado,
         lower(btrim(f.email)), NULLIF(btrim(f.nombre), ''), f.updated_at
  FROM public.onboarding_fieldmotion f
  WHERE NULLIF(btrim(f.email), '') IS NOT NULL
  UNION ALL
  SELECT 'fieldmotion_invite', 'contributor_fieldmotion:' || f.id::text,
         lower(btrim(f.email)), NULLIF(btrim(f.nombre), ''), f.updated_at
  FROM public.contributor_fieldmotion f
  WHERE NULLIF(btrim(f.email), '') IS NOT NULL
  UNION ALL
  SELECT 'fieldmotion', 'equipo_fieldmotion:' || lower(btrim(f.email)), lower(btrim(f.email)),
         NULLIF(btrim(f.nombre), ''), f.synced_at
  FROM (SELECT DISTINCT ON (lower(btrim(email))) email, nombre, synced_at
        FROM public.equipo_fieldmotion WHERE NULLIF(btrim(email), '') IS NOT NULL
        ORDER BY lower(btrim(email)), fecha DESC, synced_at DESC) f

  -- Reclutamiento: se muestran ambos correos si están disponibles. No se
  -- promueven automáticamente a Podio ni se colapsan por nombre.
  UNION ALL
  SELECT 'recruits', 'recruits:' || r.id::text || ':email', lower(btrim(r.email)),
         NULLIF(btrim(r.full_name), ''), r.updated_at
  FROM public.recruits r WHERE NULLIF(btrim(r.email), '') IS NOT NULL
  UNION ALL
  SELECT 'recruits', 'recruits:' || r.id::text || ':minute_email', lower(btrim(r.minute_email)),
         NULLIF(btrim(r.full_name), ''), r.updated_at
  FROM public.recruits r WHERE NULLIF(btrim(r.minute_email), '') IS NOT NULL

  -- Señales comprobadas de Minute: login guardado, EoD y roster interno.
  UNION ALL
  SELECT 'minute_credentials', 'minute_credenciales:' || lower(btrim(c.email_minute)),
         lower(btrim(c.email_minute)), NULLIF(btrim(c.agente_nombre), ''), c.updated_at
  FROM public.minute_credenciales c WHERE NULLIF(btrim(c.email_minute), '') IS NOT NULL
  UNION ALL
  SELECT 'minute_eod', 'eod_minute_residencial:' || lower(btrim(x.email_minute)),
         lower(btrim(x.email_minute)), NULLIF(btrim(x.agente_nombre), ''), max(x.updated_at)
  FROM public.eod_minute_residencial x
  WHERE NULLIF(btrim(x.email_minute), '') IS NOT NULL
  GROUP BY lower(btrim(x.email_minute)), NULLIF(btrim(x.agente_nombre), '')
  UNION ALL
  SELECT 'minute_roster', 'rooster_interno:' || lower(btrim(r.email)),
         lower(btrim(r.email)), NULLIF(btrim(r.nombre), ''), NULL::timestamptz
  FROM public.rooster_interno r WHERE NULLIF(btrim(r.email), '') IS NOT NULL

  -- Mantener visibles los vínculos manuales aunque ya no haya actividad reciente.
  UNION ALL
  SELECT 'manual_alias', 'eod_agent_aliases:' || lower(btrim(a.minute_email)),
         lower(btrim(a.minute_email)), NULLIF(btrim(a.podio_agent), ''), a.created_at
  FROM public.eod_agent_aliases a WHERE NULLIF(btrim(a.minute_email), '') IS NOT NULL
)
SELECT s.source, s.source_key, s.email, s.display_name,
       a.podio_agent, s.last_seen_at
FROM source_rows s
LEFT JOIN public.eod_agent_aliases a
  ON lower(btrim(a.minute_email)) = s.email;

COMMENT ON VIEW public.roster_general IS
  'Índice de solo lectura construido al vuelo desde EmpowerLink, TTAI, FieldMotion, recruits y Minute. Los aliases verificados viven en eod_agent_aliases.';
REVOKE ALL ON public.roster_general FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_roster_general(p_search text DEFAULT NULL)
RETURNS TABLE (
  source text,
  source_key text,
  email text,
  display_name text,
  podio_agent text,
  last_seen_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.recruiters r
    WHERE r.id = auth.uid() AND lower(coalesce(r.role, '')) = 'admin'
  ) THEN
    RAISE EXCEPTION 'Solo un administrador puede consultar el roster general.'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT g.source, g.source_key, g.email, g.display_name, g.podio_agent, g.last_seen_at
  FROM public.roster_general g
  WHERE NULLIF(btrim(coalesce(p_search, '')), '') IS NULL
     OR g.email ILIKE '%' || btrim(p_search) || '%'
     OR coalesce(g.display_name, '') ILIKE '%' || btrim(p_search) || '%'
     OR coalesce(g.podio_agent, '') ILIKE '%' || btrim(p_search) || '%'
  ORDER BY (g.podio_agent IS NULL) DESC, g.display_name NULLS LAST, g.email, g.source
  LIMIT 1000;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.get_roster_podio_options()
RETURNS TABLE (podio_agent text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.recruiters r
    WHERE r.id = auth.uid() AND lower(coalesce(r.role, '')) = 'admin'
  ) THEN
    RAISE EXCEPTION 'Solo un administrador puede consultar los agentes Podio.'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT DISTINCT names.name
  FROM (
    SELECT NULLIF(btrim(p.nombre), '') AS name FROM public.get_podio_equipo() p
    UNION ALL SELECT NULLIF(btrim(e.nombre), '') FROM public.equipo_empowerlink e
    UNION ALL SELECT NULLIF(btrim(t.nombre), '') FROM public.equipo_ttai t
    UNION ALL SELECT NULLIF(btrim(f.nombre), '') FROM public.equipo_fieldmotion f
    UNION ALL SELECT NULLIF(btrim(a.podio_agent), '') FROM public.eod_agent_aliases a
  ) names
  WHERE names.name IS NOT NULL
  ORDER BY names.name;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.roster_upsert_minute_alias(
  p_minute_email text,
  p_podio_agent text,
  p_note text DEFAULT NULL,
  p_empresa text DEFAULT NULL,
  p_telefono text DEFAULT NULL
)
RETURNS TABLE (minute_email text, podio_agent text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_email text := lower(btrim(coalesce(p_minute_email, '')));
  v_agent text := btrim(coalesce(p_podio_agent, ''));
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.recruiters r
    WHERE r.id = auth.uid() AND lower(coalesce(r.role, '')) = 'admin'
  ) THEN
    RAISE EXCEPTION 'Solo un administrador puede editar los vínculos del roster.'
      USING ERRCODE = '42501';
  END IF;
  IF v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN
    RAISE EXCEPTION 'Correo Minute inválido.' USING ERRCODE = '22023';
  END IF;
  IF v_agent = '' THEN
    RAISE EXCEPTION 'Selecciona el nombre canónico de Podio.' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.eod_agent_aliases (minute_email, podio_agent, note, empresa, telefono)
  VALUES (v_email, v_agent, NULLIF(btrim(p_note), ''), NULLIF(btrim(p_empresa), ''), NULLIF(btrim(p_telefono), ''))
  ON CONFLICT ON CONSTRAINT eod_agent_aliases_pkey DO UPDATE SET
    podio_agent = EXCLUDED.podio_agent,
    note = coalesce(EXCLUDED.note, public.eod_agent_aliases.note),
    empresa = coalesce(EXCLUDED.empresa, public.eod_agent_aliases.empresa),
    telefono = coalesce(EXCLUDED.telefono, public.eod_agent_aliases.telefono);

  RETURN QUERY SELECT v_email, v_agent;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.get_podio_external_roster()
RETURNS TABLE (nombre text, email text, emails text[], fuente text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  WITH source_accounts AS (
    SELECT
      lower(btrim(t.email)) AS email,
      coalesce(nullif(btrim(a.podio_agent), ''), nullif(btrim(t.nombre), ''), lower(btrim(t.email))) AS nombre,
      'ttai_roster'::text AS fuente,
      (a.podio_agent IS NOT NULL) AS linked
    FROM public.ttai_contributors t
    LEFT JOIN public.eod_agent_aliases a ON lower(btrim(a.minute_email)) = lower(btrim(t.email))
    WHERE NULLIF(btrim(t.email), '') IS NOT NULL
    UNION ALL
    SELECT * FROM (
      SELECT DISTINCT ON (lower(btrim(t.email)))
        lower(btrim(t.email)) AS email,
        coalesce(nullif(btrim(a.podio_agent), ''), nullif(btrim(t.nombre), ''), lower(btrim(t.email))) AS nombre,
        'ttai'::text AS fuente,
        (a.podio_agent IS NOT NULL) AS linked
      FROM public.equipo_ttai t
      LEFT JOIN public.eod_agent_aliases a ON lower(btrim(a.minute_email)) = lower(btrim(t.email))
      WHERE NULLIF(btrim(t.email), '') IS NOT NULL
      ORDER BY lower(btrim(t.email)), t.fecha DESC, t.synced_at DESC
    ) ttai_accounts
    UNION ALL
    SELECT * FROM (
      SELECT DISTINCT ON (lower(btrim(f.email)))
        lower(btrim(f.email)) AS email,
        coalesce(nullif(btrim(a.podio_agent), ''), nullif(btrim(f.nombre), ''), lower(btrim(f.email))) AS nombre,
        'fieldmotion'::text AS fuente,
        (a.podio_agent IS NOT NULL) AS linked
      FROM public.equipo_fieldmotion f
      LEFT JOIN public.eod_agent_aliases a ON lower(btrim(a.minute_email)) = lower(btrim(f.email))
      WHERE NULLIF(btrim(f.email), '') IS NOT NULL
      ORDER BY lower(btrim(f.email)), f.fecha DESC, f.synced_at DESC
    ) fieldmotion_accounts
  ),
  current_roster AS (
    SELECT lower(btrim(p.email)) AS email
    FROM public.get_podio_equipo() p
    WHERE NULLIF(btrim(p.email), '') IS NOT NULL
    UNION
    SELECT lower(btrim(alias_email.email))
    FROM public.get_podio_equipo() p
    CROSS JOIN LATERAL unnest(coalesce(p.emails, ARRAY[]::text[])) AS alias_email(email)
    WHERE NULLIF(btrim(alias_email.email), '') IS NOT NULL
  ),
  unmatched AS (
    SELECT s.* FROM source_accounts s
    WHERE NOT EXISTS (SELECT 1 FROM current_roster p WHERE p.email = s.email)
  ),
  identity_groups AS (
    SELECT u.*,
           CASE WHEN u.linked
             THEN 'alias:' || lower(btrim(u.nombre))
             ELSE 'email:' || u.email
           END AS group_key
    FROM unmatched u
  )
  SELECT CASE WHEN bool_and(g.linked)
           THEN min(g.nombre)
           ELSE min(g.nombre) || ' [pendiente de vínculo · ' || min(g.email) || ']'
         END AS nombre,
         min(g.email) AS email,
         array_agg(DISTINCT g.email ORDER BY g.email) AS emails,
         string_agg(DISTINCT g.fuente, ', ' ORDER BY g.fuente) AS fuente
  FROM identity_groups g
  GROUP BY g.group_key;
$fn$;

COMMENT ON FUNCTION public.get_podio_external_roster() IS
  'Agentes TTAI/FieldMotion no presentes en el roster actual. La identidad se prioriza por alias explícito y correo exacto; no usa coincidencia parcial de nombre.';

CREATE OR REPLACE FUNCTION public.roster_delete_minute_alias(p_minute_email text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_email text := lower(btrim(coalesce(p_minute_email, '')));
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.recruiters r
    WHERE r.id = auth.uid() AND lower(coalesce(r.role, '')) = 'admin'
  ) THEN
    RAISE EXCEPTION 'Solo un administrador puede editar los vínculos del roster.'
      USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.eod_agent_aliases WHERE lower(btrim(minute_email)) = v_email;
  RETURN FOUND;
END;
$fn$;

REVOKE ALL ON FUNCTION public.get_roster_general(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_roster_podio_options() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_podio_external_roster() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.roster_upsert_minute_alias(text, text, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.roster_delete_minute_alias(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_roster_general(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_roster_podio_options() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_podio_external_roster() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.roster_upsert_minute_alias(text, text, text, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.roster_delete_minute_alias(text) TO authenticated, service_role;

COMMIT;
