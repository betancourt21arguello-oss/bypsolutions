-- ============================================================================
-- Migration: modify get_ranking() to match supervisors by suppervisot_id
-- and recruiters by fuente = alias
--
-- Root cause:
--   The ranking function used a single ON clause joining equipo_empowerlink
--   only by suppervisot_id::text = recruiters.id::text. This meant that
--   recruiters (role = 'reclutador') who don't appear as supervisors in
--   equipo_empowerlink -- but ARE referenced via the "fuente" column
--   (which stores their alias) -- were excluded from the ranking and got
--   zero points.
--
-- Fix:
--   Split the LEFT JOIN ON logic by role:
--     - Supervisors match via suppervisot_id (existing behavior).
--     - Recruiters match via LOWER(TRIM(fuente)) = LOWER(TRIM(alias)).
--   This ensures each role only counts members assigned through its
--   own mechanism.
--   Also adds created_at and fuente to equipo_empowerlink (idempotent),
--   and creates ranking_snapshots if missing, because previous migrations
--   may not have been applied to this database.
-- ============================================================================

-- 0a. Ensure created_at column exists on equipo_empowerlink (idempotent)
ALTER TABLE IF EXISTS public.equipo_empowerlink
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now();

-- Backfill existing NULLs from updated_at
UPDATE public.equipo_empowerlink
SET created_at = COALESCE(updated_at, now())
WHERE created_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_equipo_empowerlink_created_at
  ON public.equipo_empowerlink(created_at);

-- 0b. Ensure fuente column exists (idempotent)
ALTER TABLE IF EXISTS public.equipo_empowerlink
  ADD COLUMN IF NOT EXISTS fuente text;

CREATE INDEX IF NOT EXISTS idx_equipo_empowerlink_fuente
  ON public.equipo_empowerlink(fuente);

-- 0c. Ensure ranking_snapshots table exists (idempotent)
CREATE TABLE IF NOT EXISTS public.ranking_snapshots (
  period        text      NOT NULL,
  recruiter_id  uuid      NOT NULL,
  position      integer   NOT NULL,
  score         bigint    NOT NULL,
  created_at    timestamptz DEFAULT now(),
  PRIMARY KEY (period, recruiter_id)
);

CREATE INDEX IF NOT EXISTS idx_ranking_snapshots_period
  ON public.ranking_snapshots(period);

ALTER TABLE IF EXISTS public.ranking_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_read_ranking_snapshots" ON public.ranking_snapshots;
CREATE POLICY "anon_read_ranking_snapshots"
  ON public.ranking_snapshots
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "service_insert_ranking_snapshots" ON public.ranking_snapshots;
CREATE POLICY "service_insert_ranking_snapshots"
  ON public.ranking_snapshots
  FOR INSERT TO service_role
  WITH CHECK (true);

DROP POLICY IF EXISTS "service_update_ranking_snapshots" ON public.ranking_snapshots;
CREATE POLICY "service_update_ranking_snapshots"
  ON public.ranking_snapshots
  FOR UPDATE TO service_role
  USING (true);

-- 0d. Drop old function to ensure clean state
DROP FUNCTION IF EXISTS public.get_ranking(text);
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

  -- 1. Capture previous snapshot to compute position_change
  DROP TABLE IF EXISTS tmp_prev_snap;
  CREATE TEMP TABLE tmp_prev_snap AS
  SELECT s.recruiter_id, s.position AS prev_pos
  FROM ranking_snapshots s
  WHERE s.period = v_period_filter;

  -- 2. Materialize current ranking into a TEMP table
  --    (the CTE "ranked" is only visible within a single SQL statement,
  --     so we persist it in tmp_curr_rank to reuse later)
  DROP TABLE IF EXISTS tmp_curr_rank;
  CREATE TEMP TABLE tmp_curr_rank AS
  WITH ranked AS (
    SELECT
      r.id,
      r.full_name,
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
        eq.nombre,
        eq.suppervisot_id,
        eq.fuente,
        CASE
          WHEN eq.horas_aprobadas IS NOT NULL
               AND eq.horas_aprobadas ~ '^[0-9]+(\.[0-9]+)?$'
          THEN eq.horas_aprobadas::numeric
          ELSE 0
        END AS h
      FROM equipo_empowerlink eq
      WHERE COALESCE(eq.origen, 'equipo') <> 'apply'
        AND CASE v_period_filter
          WHEN 'weekly'  THEN eq.created_at >= now() - interval '7 days'
          WHEN 'monthly' THEN eq.created_at >= now() - interval '1 month'
          ELSE true
        END
    ) e ON (
      (r.role = 'supervisor'  AND e.suppervisot_id::text = r.id::text)
      OR
      (r.role = 'reclutador'  AND LOWER(TRIM(e.fuente)) = LOWER(TRIM(r.alias)))
    )
    GROUP BY r.id, r.full_name
  )
  SELECT r.id, r.full_name, r.team_size, r.over_100, r.over_150, r.score, r.rnk
  FROM ranked r;

  -- 3. Return the ranking with position_change
  RETURN QUERY
  SELECT
    cr.id,
    cr.full_name,
    cr.team_size,
    cr.over_100,
    cr.over_150,
    cr.score,
    COALESCE(p.prev_pos - cr.rnk, 0)::integer AS position_change
  FROM tmp_curr_rank cr
  LEFT JOIN tmp_prev_snap p ON p.recruiter_id = cr.id
  ORDER BY cr.rnk;

  -- 4. Persist current snapshot (reuse tmp_curr_rank)
  INSERT INTO ranking_snapshots (period, recruiter_id, position, score)
  SELECT v_period_filter, cr.id, cr.rnk, cr.score
  FROM tmp_curr_rank cr
  ON CONFLICT (period, recruiter_id) DO UPDATE SET
    position = EXCLUDED.position,
    score = EXCLUDED.score,
    created_at = now();

  DROP TABLE IF EXISTS tmp_prev_snap;
  DROP TABLE IF EXISTS tmp_curr_rank;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_ranking(text) TO anon, authenticated;