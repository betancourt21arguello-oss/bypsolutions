-- ============================================================================
-- check_minute_experience: validación pasiva de experiencia en Minute
--
-- El quiz pide correo + código de organización cuando el candidato dice que ya
-- grabó con Minute. No se piden credenciales ni contraseñas: solo se contrasta
-- el correo contra los datos que YA tenemos scrapeados (minute_qa_* y
-- minute_scrapper) y se compara el código contra organization_key/name.
--
-- Si no hay datos, code_match = null y el candidato puede continuar: el lead
-- queda como tier2_pendiente para revisión manual del supervisor.
--
-- SECURITY DEFINER porque las tablas minute_* tienen RLS solo para service_role.
-- Devuelve agregados (minutos, sesiones, videos, rechazados), nunca PII extra.
-- ============================================================================

create or replace function public.check_minute_experience(
  p_email text,
  p_code  text default null
)
returns table (
  found         boolean,
  code_match    boolean,
  minutes_total numeric,
  sessions_count integer,
  videos_count  integer,
  rejected_count integer,
  source        text,
  checked_at    timestamptz
)
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_email      text := lower(btrim(coalesce(p_email, '')));
  v_code       text := lower(btrim(coalesce(p_code, '')));
  v_now        timestamptz := now();
  v_found      boolean := false;
  v_code_match boolean := null;
  v_minutes    numeric := 0;
  v_sessions   integer := 0;
  v_videos     integer := 0;
  v_rejected   integer := 0;
  v_source     text := 'none';
begin
  -- Las tablas minute_* no tienen policies para anon/authenticated; el owner
  -- de la función las lee sin RLS (mismo patrón que check_minute_email).
  perform set_config('row_security', 'off', true);

  if v_email = '' then
    return query
      select false, null::boolean, 0::numeric, 0, 0, 0, 'none'::text, v_now;
    return;
  end if;

  -- Fuente preferida: tablas QA (una fila por sesión / video).
  if to_regclass('public.minute_qa_sessions') is not null then
    select count(*)::integer, coalesce(sum(duration_minutes), 0)
      into v_sessions, v_minutes
      from public.minute_qa_sessions
     where lower(btrim(user_email)) = v_email;

    if v_sessions > 0 then
      v_found := true;
      v_source := 'qa';

      if to_regclass('public.minute_qa_videos') is not null then
        select count(*)::integer,
               (count(*) filter (where approval = 'rejected' or flagged))::integer
          into v_videos, v_rejected
          from public.minute_qa_videos
         where lower(btrim(user_email)) = v_email;
      end if;
    end if;
  end if;

  -- Fallback: minute_scrapper (snapshot del scraper).
  if not v_found and to_regclass('public.minute_scrapper') is not null then
    select (count(*) filter (where row_type = 'video'))::integer,
           (count(distinct session_id) filter (where row_type = 'video'))::integer,
           coalesce(sum(duration_minutes) filter (where row_type = 'video'), 0),
           (count(*) filter (
             where row_type = 'video'
               and (approval = 'rejected' or flag_reasons is not null)
           ))::integer
      into v_videos, v_sessions, v_minutes, v_rejected
      from public.minute_scrapper
     where lower(btrim(user_email)) = v_email;

    if v_videos > 0 or v_sessions > 0 then
      v_found := true;
      v_source := 'scrapper';
    end if;
  end if;

  -- El código solo se compara si hay datos y el candidato envió uno.
  if v_found and v_code <> '' then
    if v_source = 'qa' then
      select exists (
        select 1
          from public.minute_qa_sessions
         where lower(btrim(user_email)) = v_email
           and (lower(coalesce(organization_key, '')) = v_code
                or lower(coalesce(organization_name, '')) = v_code)
      ) into v_code_match;
    else
      select exists (
        select 1
          from public.minute_scrapper
         where lower(btrim(user_email)) = v_email
           and (lower(coalesce(organization_key, '')) = v_code
                or lower(coalesce(organization_name, '')) = v_code)
      ) into v_code_match;
    end if;
  end if;

  -- Auditoría / caché. Solo agregados; sin PII adicional.
  insert into public.minute_email_checks (email, found, source, details, checked_at)
  values (
    v_email,
    v_found,
    'experience:' || v_source,
    jsonb_build_object(
      'code', p_code,
      'code_match', v_code_match,
      'minutes', v_minutes,
      'sessions', v_sessions,
      'videos', v_videos,
      'rejected', v_rejected
    ),
    v_now
  )
  on conflict (email) do update
    set found      = excluded.found,
        source     = excluded.source,
        details    = excluded.details,
        checked_at = excluded.checked_at;

  return query
    select v_found, v_code_match, v_minutes, v_sessions, v_videos, v_rejected,
           v_source, v_now;
end;
$fn$;

revoke all on function public.check_minute_experience(text, text) from public;
grant execute on function public.check_minute_experience(text, text) to anon, authenticated;

comment on function public.check_minute_experience(text, text) is
  'Validación pasiva de experiencia en Minute por correo + código de organización. Devuelve agregados, nunca credenciales.';
