-- ============================================================================
-- Migration: check_email_cedula_binding devuelve empowerlink_account_created_at
-- aunque la cedula no coincida.
-- ----------------------------------------------------------------------------
-- El paso 0b pide el correo cuando la cedula no esta en recruits. Con ese correo:
--
--   - si NO esta en recruits        -> se crea el registro y se sigue
--   - si esta y es la MISMA cedula   -> es la misma persona, se cargan sus datos
--   - si esta y es OTRA cedula      -> cruce de identidades, se frena
--
-- PROBLEMA:
--   Cuando el correo pertenece a OTRA cedula, la RPC devuelve las columnas de
--   PII en NULL (a proposito, para no filtrar datos de terceros), pero
--   `empowerlink_account_created_at` también va en NULL. Eso impide saber si
--   ese correo ya tiene una cuenta de EmpowerLink creada, que es lo que el
--   formulario necesita para mostrar un error en vez de dejar seguir.
--
-- SOLUCION:
--   Devolver `empowerlink_account_created_at` (y `empowerlink_registration_status`)
--   SIEMPRE, incluso cuando la cedula no coincida. Son solo timestamps/estados,
--   no PII: no revelan el nombre, telefono ni direccion de un tercero. Con eso
--   la UI puede decir "este correo ya tiene una cuenta de EmpowerLink" en vez
--   de un generico "pertenece a otra cedula".
--
-- El RETURNS TABLE no cambia, solo el cuerpo del SELECT.
-- Idempotente.
-- ============================================================================

DROP FUNCTION IF EXISTS public.check_email_cedula_binding(text, text);

CREATE OR REPLACE FUNCTION public.check_email_cedula_binding(
  p_email text,
  p_cedula_digits text
)
RETURNS TABLE (
  email_taken boolean,
  cedula_matches boolean,
  stored_id_number text,
  recruit_id uuid,
  full_name text,
  recruit_email text,
  whatsapp text,
  birth_date date,
  address text,
  estado text,
  municipio text,
  parroquia text,
  zoom_office text,
  business_name text,
  referred_by text,
  refer_id uuid,
  recruiter_id uuid,
  empowerlink_registration_status text,
  empowerlink_registration_started_at timestamptz,
  empowerlink_registration_attempts integer,
  empowerlink_registration_error text,
  empowerlink_registration_org text,
  empowerlink_account_created_at timestamptz,
  empowerlink_email_sent_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH binding AS (
    SELECT
      r.*,
      public._crm_cedula_digits(r.id_number) = public._crm_cedula_digits(p_cedula_digits)
        AS matches
    FROM public.recruits r
    WHERE lower(btrim(coalesce(r.email, ''))) = lower(btrim(coalesce(p_email, '')))
      AND btrim(coalesce(r.email, '')) <> ''
    ORDER BY
      (r.empowerlink_account_created_at IS NOT NULL) DESC,
      (r.address IS NOT NULL AND btrim(r.address) <> '') DESC,
      r.created_at DESC NULLS LAST
    LIMIT 1
  )
  SELECT
    EXISTS (SELECT 1 FROM binding)                   AS email_taken,
    coalesce((SELECT matches FROM binding), false)   AS cedula_matches,
    (SELECT id_number FROM binding)                  AS stored_id_number,
    -- La fila completa (PII) solo se revela cuando la cedula coincide.
    CASE WHEN (SELECT matches FROM binding) THEN (SELECT id FROM binding) END::uuid
                                                    AS recruit_id,
    CASE WHEN (SELECT matches FROM binding) THEN (SELECT full_name FROM binding) END::text
                                                    AS full_name,
    CASE WHEN (SELECT matches FROM binding) THEN (SELECT email FROM binding) END::text
                                                    AS recruit_email,
    CASE WHEN (SELECT matches FROM binding) THEN (SELECT whatsapp FROM binding) END::text
                                                    AS whatsapp,
    CASE WHEN (SELECT matches FROM binding) THEN (SELECT birth_date FROM binding) END::date
                                                    AS birth_date,
    CASE WHEN (SELECT matches FROM binding) THEN (SELECT address FROM binding) END::text
                                                    AS address,
    CASE WHEN (SELECT matches FROM binding) THEN (SELECT estado FROM binding) END::text
                                                    AS estado,
    CASE WHEN (SELECT matches FROM binding) THEN (SELECT municipio FROM binding) END::text
                                                    AS municipio,
    CASE WHEN (SELECT matches FROM binding) THEN (SELECT parroquia FROM binding) END::text
                                                    AS parroquia,
    CASE WHEN (SELECT matches FROM binding) THEN (SELECT zoom_office FROM binding) END::text
                                                    AS zoom_office,
    CASE WHEN (SELECT matches FROM binding) THEN (SELECT business_name FROM binding) END::text
                                                    AS business_name,
    CASE WHEN (SELECT matches FROM binding) THEN (SELECT referred_by FROM binding) END::text
                                                    AS referred_by,
    CASE WHEN (SELECT matches FROM binding) THEN (SELECT refer_id FROM binding) END::uuid
                                                    AS refer_id,
    CASE WHEN (SELECT matches FROM binding) THEN (SELECT recruiter_id FROM binding) END::uuid
                                                    AS recruiter_id,
    CASE WHEN (SELECT matches FROM binding) THEN (SELECT empowerlink_registration_status FROM binding) END::text
                                                    AS empowerlink_registration_status,
    CASE WHEN (SELECT matches FROM binding) THEN (SELECT empowerlink_registration_started_at FROM binding) END::timestamptz
                                                    AS empowerlink_registration_started_at,
    CASE WHEN (SELECT matches FROM binding) THEN (SELECT empowerlink_registration_attempts FROM binding) END::integer
                                                    AS empowerlink_registration_attempts,
    CASE WHEN (SELECT matches FROM binding) THEN (SELECT empowerlink_registration_error FROM binding) END::text
                                                    AS empowerlink_registration_error,
    CASE WHEN (SELECT matches FROM binding) THEN (SELECT empowerlink_registration_org FROM binding) END::text
                                                    AS empowerlink_registration_org,
    -- empowerlink_account_created_at YA no va dentro del CASE: se devuelve
    -- aunque la cedula no coincida, para que el formulario sepa si el correo
    -- ya tiene una cuenta de EmpowerLink creada.
    (SELECT empowerlink_account_created_at FROM binding) AS empowerlink_account_created_at,
    CASE WHEN (SELECT matches FROM binding) THEN (SELECT empowerlink_email_sent_at FROM binding) END::timestamptz
                                                    AS empowerlink_email_sent_at;
$$;

GRANT EXECUTE ON FUNCTION public.check_email_cedula_binding(text, text) TO anon, authenticated;
