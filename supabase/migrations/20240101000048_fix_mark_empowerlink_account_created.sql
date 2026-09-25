-- ============================================================================
-- Migration: fix del UPDATE en mark_empowerlink_account_created()
-- ----------------------------------------------------------------------------
-- El navegador sí completaba el alta en el portal, pero OurSite no la
-- registraba: el RPC devolvia HTTP 400 y `empowerlink_account_created_at`
-- se quedaba en NULL, asi que Google Sheets nunca recibia la solicitud.
--
-- El error era este:
--
--     42703  SET target columns cannot be qualified with the relation name
--
-- La 00046 escribio el UPDATE asi:
--
--     UPDATE public.recruits r
--        SET r.empowerlink_account_created_at = now(),   -- <-- invalido
--            ...
--      WHERE r.id = p_id;
--
-- En el `SET` de un UPDATE las columnas destino NO se pueden cualificar con
-- el alias de la tabla: Postgres las lee como "la columna `r` de la tabla", y
-- `recruits` no tiene ninguna columna llamada `r`:
--
--     column "r" of relation "recruits" does not exist
--
-- El alias en el `FROM`/`WHERE` si es valido; el problema es solo el `SET`.
--
-- POR QUE ESTO LLEGO A PRODUCCION SIN QUE NADA LO DETECTARA:
-- PL/pgSQL no parsea el SQL del cuerpo de la funcion cuando se hace el
-- CREATE FUNCTION; lo parsea en la PRIMERA ejecucion. `supabase db push` y
-- los "smoke tests" de la migracion dandose por buenos solo comprobaban que
-- la funcion existia, no que su UPDATE se ejecutara. El bug no appeared hasta
-- que un usuario real completo el formulario en el portal.
--
-- Por eso la correccion no es solo quitar el `r.` del `SET`: ademas se anade
-- un chequeo explicito al final que obliga a Postgres a parsear el UPDATE
-- durante la propia migracion. Asi, si alguien reintroduce el error, la
-- migracion falla ruidosamente en vez de volver a fallar en silencio en
-- produccion.
--
-- Idempotente: se puede aplicar mas de una vez.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.mark_empowerlink_account_created(
  p_id uuid,
  p_email_sent boolean DEFAULT false
)
RETURNS TABLE (account_created_at timestamptz, email_sent_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_status text;
  v_created_at timestamptz;
BEGIN
  PERFORM set_config('row_security', 'off', true);

  SELECT r.empowerlink_registration_status, r.empowerlink_account_created_at
    INTO v_status, v_created_at
    FROM public.recruits r
   WHERE r.id = p_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No existe la solicitud indicada.';
  END IF;

  -- Reintento del mismo navegador: no es un error, devolvemos lo que hay.
  -- Es lo que permite recargar la pagina y que el bridge vuelva a disparar.
  IF v_created_at IS NOT NULL THEN
    RETURN QUERY
      SELECT r.empowerlink_account_created_at, r.empowerlink_email_sent_at
        FROM public.recruits r WHERE r.id = p_id;
    RETURN;
  END IF;

  IF v_status <> 'awaiting_user_form' THEN
    RAISE EXCEPTION 'La solicitud no esta esperando el registro del usuario (estado actual: %).', v_status;
  END IF;

  -- El alias `r` vale en el FROM/WHERE, pero las columnas destino van SIN
  -- cualificar. Ver la cabecera de esta migracion.
  UPDATE public.recruits r
     SET empowerlink_account_created_at  = now(),
         empowerlink_email_sent_at       = CASE WHEN p_email_sent THEN now() ELSE NULL END,
         empowerlink_registration_status = 'created',
         empowerlink_registration_error  = NULL
   WHERE r.id = p_id;

  RETURN QUERY
    SELECT r.empowerlink_account_created_at, r.empowerlink_email_sent_at
      FROM public.recruits r WHERE r.id = p_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.mark_empowerlink_account_created(uuid, boolean) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- Verificacion en tiempo de migracion (no en tiempo de ejecucion).
-- ----------------------------------------------------------------------------
-- ESTO ES LO IMPORTANTE DE ESTA MIGRACION.
--
-- `check_function_bodies` solo valida la SINTAXIS de plpgsql, no el SQL que
-- hay dentro del cuerpo. Un `SET r.columna = ...` mal escrito pasa el CREATE
-- FUNCTION sin quejarse y solo revienta (42703) la primera vez que se ejecuta
-- en produccion. Asi fue exactamente como la 00046 llego a produccion: la
-- migracion se aplico "bien" y el fallo aparecio semanas despues, con un
-- usuario real completing el formulario.
--
-- Para que eso no vuelva a pasar, aqui se EJERCUITA la funcion de punta a
-- punta contra una fila real, y luego se comprueba que escribio lo que
-- promete. Si alguien reintroduce el `SET` cualificado, la migracion ABORTA
-- aqui, en el deploy, y no un dia a las 3 de la manana en un celular.
--
-- La fila de prueba se borra al final: no queda rastro en `recruits`.
DO $$
DECLARE
  v_id uuid := gen_random_uuid();
  v_created timestamptz;
  v_email timestamptz;
  v_status text;
BEGIN
  -- 1. Fila minima en el estado que el navegador espera encontrar.
  INSERT INTO public.recruits (
    full_name, phone_model, empowerlink_registration_status
  ) VALUES (
    '__smoke_test_mark_empowerlink__', 'unknown', 'awaiting_user_form'
  )
  RETURNING id INTO v_id;

  -- 2. La llamada que antes fallaba con 42703. Aqui es donde se parsea de
  --    verdad el UPDATE del cuerpo de la funcion.
  SELECT m.account_created_at, m.email_sent_at
    INTO v_created, v_email
    FROM public.mark_empowerlink_account_created(v_id, true) m;

  -- 3. Comprobaciones sobre lo que realmente quedo en la tabla.
  SELECT r.empowerlink_registration_status
    INTO v_status
    FROM public.recruits r
   WHERE r.id = v_id;

  IF v_created IS NULL THEN
    RAISE EXCEPTION 'Fallo la verificacion: empowerlink_account_created_at quedo NULL.';
  END IF;
  IF v_email IS NULL THEN
    RAISE EXCEPTION 'Fallo la verificacion: empowerlink_email_sent_at quedo NULL siendo p_email_sent = true.';
  END IF;
  IF v_status <> 'created' THEN
    RAISE EXCEPTION 'Fallo la verificacion: el estado quedo "%" en vez de "created".', v_status;
  END IF;

  -- 4. Idempotencia: la segunda llamada debe devolver lo mismo y no fallar.
  PERFORM public.mark_empowerlink_account_created(v_id, true);

  -- 5. Limpieza.
  DELETE FROM public.recruits WHERE id = v_id;

  RAISE NOTICE 'OK: mark_empowerlink_account_created() ejecuta su UPDATE y escribe correctamente.';
END;
$$;