-- minute_app_sessions_sync / _read quedaron desplegadas con '\\.' en la
-- validacion del correo: rechazaban todos los correos y app_minute_sessions
-- nunca se lleno. Se usa [.] para que no dependa de como se escape la barra.
--
-- Ademas:
-- * sync no reescribe filas identicas en cada refresco; solo renueva synced_at
--   como maximo una vez por hora.
-- * read esta concedida a authenticated y el registro del CRM es abierto. Un
--   usuario con sesion de Supabase debe ser del equipo (recruiters); el backend
--   de /aitrainer/app usa service_role, sin auth.uid(), y no cambia.

BEGIN;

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
  IF v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' THEN
    RAISE EXCEPTION 'Correo inválido.' USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(coalesce(p_rows, '[]'::jsonb)) <> 'array' OR jsonb_array_length(coalesce(p_rows, '[]'::jsonb)) > 500 THEN
    RAISE EXCEPTION 'La carga de sesiones debe ser un arreglo de hasta 500 filas.' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.app_minute_sessions AS s (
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
    synced_at = now()
  WHERE s.synced_at < now() - interval '1 hour'
     OR (s.recorded_at, s.recorded_date, s.task, s.workplace, s.organization,
         s.duration_seconds, s.video_count, s.review_status)
        IS DISTINCT FROM
        (EXCLUDED.recorded_at, EXCLUDED.recorded_date, EXCLUDED.task, EXCLUDED.workplace,
         EXCLUDED.organization, EXCLUDED.duration_seconds, EXCLUDED.video_count,
         EXCLUDED.review_status);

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
  IF auth.uid() IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.recruiters r WHERE r.id = auth.uid()) THEN
    RAISE EXCEPTION 'Solo el equipo puede leer sesiones de Minute.' USING ERRCODE = '42501';
  END IF;
  IF v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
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

COMMIT;
