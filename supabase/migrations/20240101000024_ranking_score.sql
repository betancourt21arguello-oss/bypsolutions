-- ============================================================================
-- Improved recruiter ranking (portal-app)
--
-- The old leaderboard ranked recruiters by "recruit_count" from the recruits
-- table, which produced wrong ordering (people with 0/1 recruits appearing
-- above others). This adds a data-driven ranking based on each recruiter's
-- EmpowerLink team, scoring:
--
--   1 point  per person in the team
--   2 points per person with >= 100 approved hours
--   5 points per person with >= 150 approved hours
--
-- Each member with 150+ hours contributes 1 + 2 + 5 = 8 points, a member with
-- 100-149 hours contributes 1 + 2 = 3, and a member below 100 contributes 1.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_ranking()
RETURNS TABLE (
  recruiter_id   uuid,
  recruiter_name text,
  team_size      bigint,
  over_100       bigint,
  over_150       bigint,
  score          bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT
    r.id,
    r.full_name,
    COUNT(e.suppervisot_id)::bigint                                      AS team_size,
    COUNT(e.suppervisot_id) FILTER (WHERE e.h >= 100)::bigint            AS over_100,
    COUNT(e.suppervisot_id) FILTER (WHERE e.h >= 150)::bigint            AS over_150,
    (
      COUNT(e.suppervisot_id)::bigint
      + 2 * COUNT(e.suppervisot_id) FILTER (WHERE e.h >= 100)::bigint
      + 5 * COUNT(e.suppervisot_id) FILTER (WHERE e.h >= 150)::bigint
    )::bigint                                                            AS score
  FROM recruiters r
  LEFT JOIN (
    SELECT
      suppervisot_id,
      CASE
        WHEN horas_aprobadas IS NOT NULL
             AND horas_aprobadas ~ '^[0-9]+(\.[0-9]+)?$'
        THEN horas_aprobadas::numeric
        ELSE 0
      END AS h
    FROM equipo_empowerlink
    WHERE COALESCE(origen, 'equipo') <> 'apply'
  ) e ON e.suppervisot_id::text = r.id::text
  GROUP BY r.id, r.full_name
  ORDER BY
    score DESC,
    team_size DESC,
    over_150 DESC,
    r.full_name ASC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_ranking() TO anon, authenticated;
