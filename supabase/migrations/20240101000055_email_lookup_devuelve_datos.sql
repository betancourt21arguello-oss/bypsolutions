-- ============================================================
-- 00055 · El lookup por correo devuelve datos cuando la cedula coincide
-- ------------------------------------------------------------
-- QUE CAMBIA Y POR QUE
--
-- El paso 0b hace esta pregunta: la cedula escrita no esta en `recruits`, asi
-- que se pide el correo. Con ese correo:
--
--   - si NO esta en recruits        -> se crea el registro y se sigue
--   - si esta y es la MISMA cedula   -> es la misma persona, y hay que
--                                       cargarle los datos que ya habia
--                                       enviado en vez de pedirle que los
--                                       escriba otra vez
--   - si esta y es OTRA cedula      -> cruce de identidades, se frena
--
-- La version anterior (00054) solo devolvia dos booleanos, asi que el caso
-- intermedio no se podia resolver: sabia que el correo era el correcto pero
-- no tenia con que llenarle el formulario.
--
-- LA REGLA QUE SE MANTIENE
--
-- La fila completa se devuelve SOLO cuando la cedula coincide. Cuando el
-- correo pertenece a otra cedula, la respuesta trae los booleanos y las
-- columnas de PII en NULL, igual que antes.
--
-- La razon es que el cruce es justamente el caso en el que NO hay que seguir:
-- no puede ser que quien escribe un correo ajeno lea la fila de un tercero. Con
-- este criterio, escribir un correo que no es suyo no da ni el nombre ni el
-- telefono ni la direccion: solo el "ya esta atado a otra cedula" que el
-- formulario necesita para mostrar el aviso de contactar al supervisor.
--
-- La cedula es la que se verifica, y comparar es una afirmacion del que
-- escribe, no un secreto. Por eso se la da por probada y se devuelve la fila.
-- ============================================================

-- Postgres no permite cambiar el tipo de retorno de una función existente con
-- CREATE OR REPLACE: 42P13 "cannot change return type of existing function".
-- Se elimina primero. Es seguro porque entre la 00054 y esta no habia llamadas
-- dependientes de la firma: el cliente es el propio formulario, que se despliega
-- junto con la migracion.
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
    -- A partir de aqui, NULL salvo que la cedula coincida.
    --
    -- Los casts explicitos no son cosmeticos. Sin ellos Postgres infiere el
    -- tipo del CASE a partir de la rama THEN y, como la ELSE es un NULL sin
    -- tipo, acabase resolviendo las columnas uuid como text y el CREATE
    -- fallaba con 42P13 "return type mismatch ... returns text instead of uuid
    -- at column 16".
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
    CASE WHEN (SELECT matches FROM binding) THEN (SELECT empowerlink_account_created_at FROM binding) END::timestamptz
                                                        AS empowerlink_account_created_at,
    CASE WHEN (SELECT matches FROM binding) THEN (SELECT empowerlink_email_sent_at FROM binding) END::timestamptz
                                                        AS empowerlink_email_sent_at;
$$;

COMMENT ON FUNCTION public.check_email_cedula_binding(text, text) IS
  'Verifica si un correo ya esta atado a otra cedula. La fila completa se devuelve solo si la cedula coincide; en un cruce, las columnas de PII quedan en NULL.';

GRANT EXECUTE ON FUNCTION public.check_email_cedula_binding(text, text) TO anon, authenticated;
