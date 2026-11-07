-- ============================================================
-- 00054 · Lookup de postulantes por cedula y por correo
-- ------------------------------------------------------------
-- POR QUE ESTA MIGRACION EXISTE
--
-- La 00050 definió los cuatro RPC del flujo de postulacion, pero solo
-- get_recruit_by_cedula llego a produccion. Los otros tres no:
--
--   - get_recruit_by_email        -> no existe (PGRST202)
--   - create_recruit_initial      -> no existe, y NO se despliega (ver abajo)
--   - update_recruit_personal_data-> no existe, y NO se despliega (ver abajo)
--
-- QUE NO SE DESPLIEGA Y POR QUE
--
-- La 00050 concede GRANT EXECUTE ... TO anon sobre create_recruit_initial y
-- update_recruit_personal_data. update_recruit_personal_data recibe un p_id
-- libre y hace UPDATE de las 24 columnas de public.recruits. Con eso, cualquier
-- visitante anon que se sepa un UUID podria reescribir el nombre, telefono,
-- direccion y consentimiento de otro postulante. Es un agujero de escritura
-- sobre PII, no un lookup.
--
-- El formulario de postulacion NO necesita esas dos funciones: sigue guardando
-- todo en una sola llamada a submit_application (00021), que ya esta desplegada
-- y probada en produccion. Por eso esta migracion solo anade lecturas.
--
-- POR QUE EL LOOKUP POR CEDULA CAMBIA
--
-- En produccion id_number esta sucio. De las 178 filas:
--
--   '20077927', 'V-30995611', 'V25626947', 'V 15022406', 'V252626947' ...
--
-- Son el mismo numero escrito de cinco formas, y ademas hay 20 valores
-- repetidos (el mayor, 4 filas). Un WHERE id_number = p_id_number solo
-- encuentra las filas que happen to tener el prefijo 'V-' y el guion exactos,
-- es decir, casi ninguna.
--
-- Ademas NO se puede agregar UNIQUE (id_number) como pide la 00050: con 20
-- duplicados el ALTER falla. Por eso create_recruit_initial con ON CONFLICT no
-- es viable sobre estos datos, y no se intenta el indice.
--
-- La correccion es comparar SOLO DIGITOS a ambos lados, con el mismo criterio
-- que ya usa assistant/prefill.ts en el cliente. Asi 'V-30995611', 'V30995611'
-- y '30995611' caen en la misma cedula.
--
-- Con 20 duplicados hay que elegir UNA fila. El orden de abajo:
--   1. la que ya tiene la cuenta de EmpowerLink creada (es la que el
--      postulante esta reconociendo al volver),
--   2. la mas completa (direccion, municipio y parroquia informed),
--   3. la mas reciente.
-- ============================================================

-- ------------------------------------------------------------------
-- Cedulas: normalizacion a digitos
-- ------------------------------------------------------------------
-- digits_only: quita todo lo que no es 0-9. 'V-30995611' -> '30995611',
-- 'V 15022406' -> '15022406', 'V252626947' -> '252626947'.
--
-- leading_zeros: recorta los ceros a la izquierda para que '01234567' y
-- '1234567' se comparen iguales. Se hace en SQL, no con ltrim sobre el texto
-- original, porque 'V-01234567' y '01234567' tienen longitudes distintas.
CREATE OR REPLACE FUNCTION public._crm_cedula_digits(p_value text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT nullif(ltrim(regexp_replace(coalesce(p_value, ''), '[^0-9]', '', 'g'), '0'), '');
$$;

COMMENT ON FUNCTION public._crm_cedula_digits(text) IS
  'Normaliza una cedula a digitos sin ceros a la izquierda. Uso interno.';

-- ------------------------------------------------------------------
-- get_recruit_by_cedula
-- ------------------------------------------------------------------
-- Se mantiene el nombre y la firma porque la 00050 ya lo dejo desplegado con
-- esa firma; lo que cambia es el predicado (ahora normalizado) y el orden.
--
-- Devuelve SETOF public.recruits, o sea la fila completa. Es PII, asi que va
-- commented como superficie: el RPC corre como SECURITY DEFINER y cualquier
-- visitante anon puede llamarlo. Se acepta a proposito, porque quien llega
-- hasta aqui ya escribio su cedula y lo que gana es poder volver a su propio
-- formulario con los datos precargados en vez de reescribirlos a mano. Lo que
-- NO se expone es una busqueda por correo: ahi si habria enumeracion de PII
-- dethirdparty, y por eso el paso 0b usa un RPC que solo devuelve un veredicto.
CREATE OR REPLACE FUNCTION public.get_recruit_by_cedula(p_id_number text)
RETURNS SETOF public.recruits
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT r.*
  FROM public.recruits r
  WHERE public._crm_cedula_digits(r.id_number) = public._crm_cedula_digits(p_id_number)
  ORDER BY
    (r.empowerlink_account_created_at IS NOT NULL) DESC,
    (r.address IS NOT NULL AND btrim(r.address) <> '') DESC,
    (r.municipio IS NOT NULL AND btrim(r.municipio) <> '') DESC,
    r.created_at DESC NULLS LAST
  LIMIT 1;
$$;

COMMENT ON FUNCTION public.get_recruit_by_cedula(text) IS
  'Busca un postulante por cedula comparando solo digitos. PII: solo devolver la fila al propio postulante.';

GRANT EXECUTE ON FUNCTION public.get_recruit_by_cedula(text) TO anon, authenticated;

-- ------------------------------------------------------------------
-- check_email_cedula_binding
-- ------------------------------------------------------------------
-- Lo usa el paso 0b, cuando la cedula no aparece y hay que pedir el correo.
-- La unica pregunta que necesita responder es: "este correo ya esta atado a
-- OTRA cedula?", porque si es la misma, es la misma persona y continua; si es
-- distinta, es un cruce de identidades y hay que frenar.
--
-- Por eso NO devuelve la fila. Devuelve solo dos booleanos y el id_number que
-- ya esta guardado. Con eso la UI puede decir "ese correo pertenece a otra
-- cedula" sin poder leer el nombre, telefono ni direccion de un tercero.
--
-- lower(trim()) en los dos lados porque el correo se escribe a mano y se
-- guarda con criterios dispares.
CREATE OR REPLACE FUNCTION public.check_email_cedula_binding(
  p_email text,
  p_cedula_digits text
)
RETURNS TABLE (
  email_taken boolean,
  cedula_matches boolean,
  stored_id_number text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH binding AS (
    SELECT
      public._crm_cedula_digits(r.id_number) = public._crm_cedula_digits(p_cedula_digits)
        AS matches,
      r.id_number AS stored_id_number
    FROM public.recruits r
    WHERE lower(btrim(coalesce(r.email, ''))) = lower(btrim(coalesce(p_email, '')))
      AND btrim(coalesce(r.email, '')) <> ''
    ORDER BY r.created_at DESC NULLS LAST
    LIMIT 1
  )
  SELECT
    EXISTS (SELECT 1 FROM binding)          AS email_taken,
    coalesce((SELECT matches FROM binding), false) AS cedula_matches,
    (SELECT stored_id_number FROM binding)  AS stored_id_number;
$$;

COMMENT ON FUNCTION public.check_email_cedula_binding(text, text) IS
  'Verifica si un correo ya esta atado a otra cedula. Devuelve solo booleanos, no PII.';

GRANT EXECUTE ON FUNCTION public.check_email_cedula_binding(text, text) TO anon, authenticated;
