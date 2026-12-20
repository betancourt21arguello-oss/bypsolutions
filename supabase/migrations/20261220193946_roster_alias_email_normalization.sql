-- Enforce case-insensitive, whitespace-normalized email identity for explicit roster aliases.
-- Keep the newest existing mapping if historical case/spacing variants exist.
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
