-- ============================================================================
-- Migration: modify get_ranking() to match supervisors by suppervisot_id
-- and recruiters by fuente = alias
--
-- Root cause:
--   The ranking function used a single ON clause joining equipo_empowerlink
--   only by suppervisot_id::text = recruiters.id::text. This meant that
--   recruiters (role = 'reclutador') who don't appear as supervisors in
--   equipo_empowerlink — but ARE referenced via the "fuente" column
--   (which stores their alias) — were excluded from the ranking and got
--   zero points.
--
-- Fix:
--   Split the LEFT JOIN ON logic by role:
--     - Supervisors match via suppervisot_id (existing behavior).
--     - Recruiters match via LOWER(TRIM(fuente)) = LOWER(TRIM(alias)).
--   This ensures each role only counts members assigned through its
--   own mechanism.
--
-- Example:
--   equipo_empowerlink row ({ nombre: "Juan", horas_aprobadas: "120",
--     suppervisot_id: NULL, fuente: "david" }) will now count for the
--     recruiter whose recruiters.alias = 'david'.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_ranking(p_period text DEFAULT 'global')
RETURNS TABLE (
  recruiter_id    uuid,
  recruiter_name  text,
  team_size       bigint,
  over_100        bigint,
  over_150        bigint,
  score           bigint,
  position_change integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_period_filter text;
BEGIN
  v_period_filter := lower(trim(p_period));

  -- 1. Capture previous snapshot (before overwriting) so we can compute position_change
  CREATE TEMP TABLE IF NOT EXISTS tmp_prev_snap AS
  SELECT recruiter_id, position AS prev_pos
  FROM ranking_snapshots
  WHERE period = v_period_filter;

  -- 2. Compute current ranking with optional date filter
  RETURN QUERY
  WITH ranked AS (
    SELECT
      r.id,
      r.full_name,
      -- Count on nombre (PK, NOT NULL) instead of suppervisot_id because rows
      -- matching a recruiter via "fuente" typically have suppervisot_id NULL
      -- (the sync trigger only works when supervisor is a UUID).
      COUNT(e.nombre)::bigint                                              AS team_size,
      COUNT(e.nombre) FILTER (WHERE e.h >= 100)::bigint                    AS over_100,
      COUNT(e.nombre) FILTER (WHERE e.h >= 150)::bigint                    AS over_150,
      (
        COUNT(e.nombre)::bigint
        + 2 * COUNT(e.nombre) FILTER (WHERE e.h >= 100)::bigint
        + 5 * COUNT(e.nombre) FILTER (WHERE e.h >= 150)::bigint
      )::bigint                                                            AS score,
      ROW_NUMBER() OVER (
        ORDER BY
          (
            COUNT(e.nombre)::bigint
            + 2 * COUNT(e.nombre) FILTER (WHERE e.h >= 100)::bigint
            + 5 * COUNT(e.nombre) FILTER (WHERE e.h >= 150)::bigint
          ) DESC,
          COUNT(e.nombre) DESC,
          COUNT(e.nombre) FILTER (WHERE e.h >= 150) DESC,
          r.full_name ASC
      )                                                                    AS rnk
    FROM recruiters r
    LEFT JOIN (
      SELECT
        nombre,
        suppervisot_id,
        fuente,  -- ← needed for the recruiter alias match
        CASE
          WHEN horas_aprobadas IS NOT NULL
               AND horas_aprobadas ~ '^[0-9]+(\.[0-9]+)?$'
          THEN horas_aprobadas::numeric
          ELSE 0
        END AS h
      FROM equipo_empowerlink
      WHERE
        CASE v_period_filter
          WHEN 'weekly'  THEN created_at >= now() - interval '7 days'
          WHEN 'monthly' THEN created_at >= now() - interval '1 month'
          ELSE true
        END
    ) e ON (
      -- Solo supervisores: match por UUID en suppervisot_id
      (r.role = 'supervisor'  AND e.suppervisot_id::text = r.id::text)
      OR
      -- Solo reclutadores: match por alias en la columna fuente
      (r.role = 'reclutador'  AND LOWER(TRIM(e.fuente)) = LOWER(TRIM(r.alias)))
    )
    GROUP BY r.id, r.full_name
  )
  SELECT
    r.id,
    r.full_name,
    r.team_size,
    r.over_100,
    r.over_150,
    r.score,
    COALESCE(p.prev_pos - r.rnk, 0)::integer AS position_change
  FROM ranked r
  LEFT JOIN tmp_prev_snap p ON p.recruiter_id = r.id
  ORDER BY r.rnk;

  -- 3. Persist current snapshot (replace previous for this period)
  INSERT INTO ranking_snapshots (period, recruiter_id, position, score)
  SELECT v_period_filter, id, rnk, score FROM ranked
  ON CONFLICT (period, recruiter_id) DO UPDATE SET
    position = EXCLUDED.position,
    score = EXCLUDED.score,
    created_at = now();

  DROP TABLE IF EXISTS tmp_prev_snap;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_ranking(text) TO anon, authenticated;