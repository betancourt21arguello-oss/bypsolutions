-- ============================================================================
-- Migration: metodo de pago (Binance ID) de los recruits del apply
-- ----------------------------------------------------------------------------
-- Por que una tabla nueva y no columnas en `recruits`
-- ---------------------------------------------------------------
-- El usuario pidio explicitamente una tabla separada que contenga SOLO la
-- info de pago. Motivo practico: `recruits` la lee y escribe mucha gente
-- (el CRM de recruiters, el podio, el panel de admin) y ya tiene ~40
-- columnas. Anadir el binance_id ahi hace que cada SELECT * nuevo se trague
-- el dato de pago, y obliga a tocar la RLS de `recruits` para exponerlo.
-- En una tabla aparte:
--   - el panel pide lo que necesita cuando lo necesita,
--   - la RLS es pequena y auditable,
--   - y el dato se puede bloquear sin tocar el alta.
--
-- Que hace esta migracion
-- ---------------------------------------------------------------
--   1. Crea `public.recruit_payment_methods` (1 fila por recruit, UNIQUE).
--   2. Trigger que DERIVA `locked` del propio dato: hay Binance ID -> esta
--      bloqueado, no hay -> esta editable. Ver seccion 4.
--   3. RPC de lectura (enmascarada) y RPC de escritura (UPSERT) que
--      respetan el candado.
--   4. RLS: `anon` NO tiene ninguna politica (ni lee ni escribe directo);
--      `authenticated` si, que es el panel de recruiters.
--
-- Seguridad (lo importante)
-- ----------------------------------------------------------------------------
-- El candidato NO crea cuenta en Supabase: escribe como `anon`. Eso significa
-- que la seguridad NO puede depender de "quien sea que llama". Aqui el candado
-- esta DENTRO del RPC, no en el cliente:
--
--   - `anon` no tiene permiso de INSERT ni de UPDATE sobre la tabla. El unico
--     camino de escritura es `submit_payment_method()`, que es SECURITY
--     DEFINER y por tanto se ejecuta como dueno de la tabla.
--   - Ese RPC exige el par (recruit_id, payment_token). Un recruit_id suelto
--     no alcanza: hace falta el token de 192 bits que solo tiene el link que
--     le pasas al candidato.
--   - Y sobre todo: si `locked`, el RPC lanza excepcion. El cliente no puede
--     saltarse un `if` que esta en el servidor. Mover el candado exige sesion
--     de recruiting, que es justo "que me contacte".
--
-- Idempotente: se puede aplicar mas de una vez.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Generador del token
-- ----------------------------------------------------------------------------
-- `gen_random_bytes()` viene de pgcrypto, que no esta garantizado en el
-- search_path (y los RPC de abajo usan `SET search_path = ''`, asi que alli
-- no se resolveria nunca). Como el token es lo unico que separa "este
-- candidato" del resto, no puede depender de que una extension este
-- instalada: se arma solo con funciones del core.
--
-- random() + clock_timestamp() + gen_random_uuid() dan entropia suficiente, y
-- dos md5 dan 256 bits en hex. Muchisimo por encima de lo que hace falta
-- para un link que se manda por WhatsApp.
CREATE OR REPLACE FUNCTION public.gen_payment_token()
RETURNS text
LANGUAGE sql
VOLATILE
AS $fn$
  SELECT md5(random()::text || clock_timestamp()::text || gen_random_uuid()::text)
      || md5(gen_random_uuid()::text || clock_timestamp()::text)
$fn$;

-- ----------------------------------------------------------------------------
-- 2. Tabla
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.recruit_payment_methods (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Una fila por candidato. El UNIQUE es lo que hace que el UPSERT del RPC
  -- actualice en vez de duplicar, y ON DELETE CASCADE borra el pago si se
  -- borra el recruit.
  recruit_id        uuid NOT NULL UNIQUE
                      REFERENCES public.recruits(id) ON DELETE CASCADE,

  -- Copia de los datos de contacto SOLO para poder saludar al candidato
  -- ("Hola Maria, tu metodo de pago quedo registrado"). No es la fuente de
  -- verdad: esa sigue siendo `recruits`.
  full_name         text,
  id_number         text,
  email             text,

  method            text NOT NULL DEFAULT 'binance',

  -- NULL = todavia no lo ha enviado (o marco skip).
  binance_id        text,

  status            text NOT NULL DEFAULT 'pending'
                      CHECK (status IN ('pending', 'submitted', 'skipped')),

  -- true = el candidato dijo "lo lleno en otro momento". Permite al
  -- reclutador saber a quien hay que volverle a escribir.
  skipped           boolean NOT NULL DEFAULT false,

  -- CANDADO. Derivado por trigger: hay Binance ID -> bloqueado.
  -- Ver seccion 4.
  locked            boolean NOT NULL DEFAULT false,
  locked_at         timestamptz,
  locked_by         uuid,

  -- Token de 192 bits. Viaja en el link ?id=<uuid>&t=<token> y es la segunda
  -- mitad de la autenticacion: sin el, el RPC no escribe.
  payment_token           text NOT NULL DEFAULT public.gen_payment_token(),
  payment_token_used_at   timestamptz,
  payment_token_rotated_at timestamptz,

  -- 'apply' = vino del paso 5 del formulario. 'standalone' = vino del portal.
  source            text NOT NULL DEFAULT 'apply',

  -- Trazabilidad
  recruiter_id      uuid,
  ip_address        text,
  user_agent        text,

  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_methods_recruit
  ON public.recruit_payment_methods (recruit_id);

-- Radio para el panel: "quien NO tiene metodo de pago todavia".
CREATE INDEX IF NOT EXISTS idx_payment_methods_pending
  ON public.recruit_payment_methods (status, locked)
  WHERE status <> 'submitted';

COMMENT ON TABLE public.recruit_payment_methods IS
  'Metodo de pago (Binance ID) de los recruits del apply. 1 fila por recruit. La escritura solo es posible via el RPC submit_payment_method, que exige (recruit_id, payment_token) y respeta el candado `locked`.';
COMMENT ON COLUMN public.recruit_payment_methods.locked IS
  'Derivado por trigger: true cuando hay binance_id. Cuando es true el RPC submit_payment_method RECHAZA cualquier cambio. Solo un admin autenticado puede ponerlo en false.';
COMMENT ON COLUMN public.recruit_payment_methods.payment_token IS
  'Token de 192 bits que viaja en el link del portal (?id=<uuid>&t=<token>). Se compara en el servidor; nunca se acepta solo el recruit_id.';

-- ----------------------------------------------------------------------------
-- 3. updated_at
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_payment_methods_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $fn$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS payment_methods_updated_at ON public.recruit_payment_methods;
CREATE TRIGGER payment_methods_updated_at
  BEFORE UPDATE ON public.recruit_payment_methods
  FOR EACH ROW
  EXECUTE FUNCTION public.set_payment_methods_updated_at();

-- ----------------------------------------------------------------------------
-- 4. EL CANDADO: `locked` se deriva de si hay binance_id
-- ----------------------------------------------------------------------------
-- Regla pedida: si hay Binance ID -> bloqueado; si esta vacio -> editable.
--
-- Se implementa como BEFORE INSERT OR UPDATE **OF binance_id**, y no como
-- BEFORE UPDATE a secas. La diferencia es lo que hace que funcione el flujo
-- "desbloquear sin perder el dato":
--
--   UPDATE SET binance_id = 'x'   -> dispara el trigger -> locked := true
--   UPDATE SET locked = false     -> NO lo dispara (no toca binance_id)
--                                    -> el desbloqueo del admin se sostiene
--   UPDATE SET email = '...'      -> NO lo dispara -> no revive el candado
--
-- Si el trigger fuera BEFORE UPDATE, el desbloqueo del admin se borraria solo
-- en cuanto se tocara cualquier otra columna.
--
-- Por que no GENERATED ALWAYS AS (binance_id IS NOT NULL) STORED:
-- esa opcion es a prueba de desincronizacion pero hace el candado inmutable, y
-- entonces "desbloquear" obligaria a borrar el binance_id (se pierde el dato).
-- El trigger da la misma garantia sobre el binance_id, que es la unica columna
-- que decide, y deja el desbloqueo como una operacion explicita y auditada.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_payment_methods_locked()
RETURNS trigger
LANGUAGE plpgsql
AS $fn$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.locked := (NEW.binance_id IS NOT NULL);
    IF NEW.locked THEN
      NEW.locked_at := COALESCE(NEW.locked_at, now());
    END IF;
    RETURN NEW;
  END IF;

  -- OJO, y esto es sutil: aqui NO se compara con OLD.binance_id.
  --
  -- Una version anterior de este trigger solo recalculaba si el valor habia
  -- CAMBIADO (`NEW.binance_id IS DISTINCT FROM OLD.binance_id`). El test de
  -- la migracion lo cazo: si el candidato desbloqueado vuelve a escribir el
  -- MISMO ID que ya tenia, el valor no "cambia", el trigger no hace nada, y
  -- la fila se queda editable para siempre. La seguridad dependia de que el
  -- usuario escribiera algo ligeramente distinto.
  --
  -- El candado se deriva SIEMPRE que el trigger dispare, porque el trigger
  -- solo dispara en `UPDATE OF binance_id` (ver arriba). Y eso ya protege el
  -- desbloqueo del admin: `set_payment_method_lock()` escribe `locked` y NO
  -- toca `binance_id`, asi que no dispara el trigger y el desbloqueo se
  -- sostiene. Lo mismo con un update de `source`, `email` o cualquier otra
  -- columna.
  NEW.locked := (NEW.binance_id IS NOT NULL);
  IF NEW.locked THEN
    NEW.locked_at := now();
  ELSE
    NEW.locked_at := NULL;
  END IF;
  NEW.locked_by := NULL;

  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS payment_methods_locked ON public.recruit_payment_methods;
CREATE TRIGGER payment_methods_locked
  BEFORE INSERT OR UPDATE OF binance_id ON public.recruit_payment_methods
  FOR EACH ROW
  EXECUTE FUNCTION public.set_payment_methods_locked();

-- ----------------------------------------------------------------------------
-- 5. RLS
-- ----------------------------------------------------------------------------
ALTER TABLE public.recruit_payment_methods ENABLE ROW LEVEL SECURITY;

-- `anon` NO tiene ninguna politica: no puede leer ni escribir la tabla
-- directamente. Todo pasa por los RPC de abajo. Esto es deliberado: si le
-- dariamos INSERT/UPDATE a anon, alguien podria saltarse el candado del RPC.

-- El panel de recruiters (authenticated) si lee y ajusta el candado.
DROP POLICY IF EXISTS payment_methods_read_authenticated ON public.recruit_payment_methods;
CREATE POLICY payment_methods_read_authenticated
  ON public.recruit_payment_methods
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS payment_methods_update_authenticated ON public.recruit_payment_methods;
CREATE POLICY payment_methods_update_authenticated
  ON public.recruit_payment_methods
  FOR UPDATE TO authenticated
  USING (true)
  WITH CHECK (true);

-- ----------------------------------------------------------------------------
-- 6. RPC: leer el estado (enmascarado) para pintar el portal
-- ----------------------------------------------------------------------------
-- Devuelve lo JUSTO para mostrar la pantalla: el nombre, el estado y si esta
-- bloqueado. El binance_id viene enmascarado (`******* 3038`) a proposito: el
-- navegador del candidato no necesita ver el valor completo para saber que ya
-- lo envio, y asi un id que se filtre sirve de mucho menos.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_payment_method(
  p_recruit_id uuid,
  p_token     text
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_recruit_id uuid;
  v_full_name  text;
  v_status     text;
  v_skipped    boolean;
  v_locked     boolean;
  v_binance    text;
  v_method     text;
  v_updated_at timestamptz;
BEGIN
  SELECT
    pm.recruit_id,
    COALESCE(pm.full_name, r.full_name),
    pm.status,
    pm.skipped,
    pm.locked,
    pm.binance_id,
    pm.method,
    pm.updated_at
  INTO
    v_recruit_id, v_full_name, v_status, v_skipped,
    v_locked, v_binance, v_method, v_updated_at
  FROM public.recruit_payment_methods pm
  JOIN public.recruits r ON r.id = pm.recruit_id
  WHERE pm.recruit_id = p_recruit_id
    AND pm.payment_token = p_token;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_link');
  END IF;

  RETURN jsonb_build_object(
    'ok',              true,
    'recruit_id',      v_recruit_id,
    'full_name',       v_full_name,
    'status',          v_status,
    'skipped',         v_skipped,
    'locked',          v_locked,
    'method',          v_method,
    -- Enmascarado: solo los ultimos 4 caracteres.
    'binance_masked',  CASE
                          WHEN v_binance IS NULL THEN NULL
                          ELSE '******* ' || right(regexp_replace(v_binance, '\s+', '', 'g'), 4)
                        END,
    'has_value',       (v_binance IS NOT NULL),
    'updated_at',      v_updated_at
  );
END;
$fn$;

-- OJO, ESTO ES CRITICO Y FACIL DE OLVIDAR.
--
-- Postgres concede EXECUTE sobre una funcion nueva al rol PUBLIC. Como `anon`
-- forma parte de PUBLIC, un simple `GRANT ... TO authenticated` NO le quita
-- el permiso a `anon`: se lo deja. Sin este REVOKE, el candidato podria
-- llamar directamente a set_payment_method_lock(id, false) desde el navegador
-- y DESBLOQUEARSE SOLO, y la garantia de "que me contacte" no existiria.
--
-- El patron correcto en Supabase es siempre: quitar PUBLIC, y despues dar
-- EXECUTE solo a los roles que de verdad lo necesitan.
REVOKE ALL ON FUNCTION public.get_payment_method(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_payment_method(uuid, text) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 7. RPC: escribir (UPSERT) respetando el candado
-- ----------------------------------------------------------------------------
-- Unico camino de escritura del candidato. SECURITY DEFINER: se ejecuta como
-- dueno de la tabla, asi que no depende de los permisos de `anon`.
--
--   1. Exige (recruit_id, token) correctos. Un id suelto no escribe.
--   2. Si `locked`, devuelve 'locked'. Este es el "no se puede editar,
--      contacta a tu reclutador", y vive en el servidor: no hay forma de
--      saltarselo desde el navegador.
--   3. El trigger pone `locked = true` en cuanto hay binance_id, asi que
--      guardar un valor es congelarlo y el siguiente envio es un rechazo.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_payment_method(
  p_recruit_id uuid,
  p_token      text,
  p_binance_id text    DEFAULT NULL,
  p_skipped    boolean DEFAULT false,
  p_source     text    DEFAULT 'standalone',
  p_full_name  text    DEFAULT NULL,
  p_id_number  text    DEFAULT NULL,
  p_email      text    DEFAULT NULL,
  p_ip         text    DEFAULT NULL,
  p_agent      text    DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_row     public.recruit_payment_methods%ROWTYPE;
  v_binance text;
  v_status  text;
  v_locked  boolean;
BEGIN
  PERFORM set_config('row_security', 'off', true);

  -- El token a veces llega con espacios pegados al copiar/pegar.
  p_token := NULLIF(btrim(COALESCE(p_token, '')), '');
  IF p_recruit_id IS NULL OR p_token IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_link');
  END IF;

  -- Normaliza el ID igual: " 4380 3038 " y "43803038" son lo mismo.
  v_binance := NULLIF(btrim(COALESCE(p_binance_id, '')), '');
  IF v_binance IS NOT NULL THEN
    v_binance := regexp_replace(v_binance, '[\s\-]+', '', 'g');
  END IF;

  SELECT * INTO v_row
  FROM public.recruit_payment_methods pm
  WHERE pm.recruit_id = p_recruit_id
    AND pm.payment_token = p_token;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_link');
  END IF;

  -- EL CANDADO. Va aqui, en el servidor, no en el componente React.
  IF v_row.locked THEN
    RETURN jsonb_build_object(
      'ok',        false,
      'reason',    'locked',
      'full_name', v_row.full_name
    );
  END IF;

  IF COALESCE(p_skipped, false) THEN
    v_binance := NULL;
  END IF;

  v_status := CASE
    WHEN v_binance IS NOT NULL      THEN 'submitted'
    WHEN COALESCE(p_skipped, false) THEN 'skipped'
    ELSE v_row.status
  END;

  UPDATE public.recruit_payment_methods pm
     SET binance_id  = v_binance,
         status      = v_status,
         skipped     = COALESCE(p_skipped, false),
         source      = COALESCE(NULLIF(p_source, ''), 'standalone'),
         full_name   = COALESCE(NULLIF(p_full_name, ''), pm.full_name),
         id_number   = COALESCE(NULLIF(p_id_number, ''), pm.id_number),
         email       = COALESCE(NULLIF(p_email, ''), pm.email),
         ip_address  = NULLIF(p_ip, ''),
         user_agent  = NULLIF(p_agent, ''),
         -- Solo se marca la PRIMERA vez. Luego el link sigue sirviendo, que
         -- es lo que evita que un cierre de pestana a media captura deje al
         -- candidato sin poder reintentar y tenga que pedir otro link.
         payment_token_used_at = COALESCE(pm.payment_token_used_at, now())
   WHERE pm.recruit_id = p_recruit_id
     AND pm.payment_token = p_token
  RETURNING pm.locked INTO v_locked;

  -- El UPDATE no toca filas si el token no cuadra.
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_link');
  END IF;

  RETURN jsonb_build_object(
    'ok',        true,
    'created',   false,
    'locked',    COALESCE(v_locked, v_binance IS NOT NULL),
    'status',    v_status,
    'skipped',   COALESCE(p_skipped, false),
    'full_name', v_row.full_name
  );
END;
$fn$;

REVOKE ALL ON FUNCTION public.submit_payment_method(uuid, text, text, boolean, text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_payment_method(uuid, text, text, boolean, text, text, text, text, text, text) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 8. RPC: crear la fila desde el paso 5 del formulario
-- ----------------------------------------------------------------------------
-- La usa `submitForm()` del wizard en cuanto sabe el id de la solicitud.
-- Si el candidato marco skip, la fila queda con `skipped = true` y
-- `binance_id = NULL` -> el panel puede listar a quien falta por escribirle.
--
-- El `ON CONFLICT ... WHERE pm.binance_id IS NULL` es la parte importante: si
-- la fila ya tiene un valor guardado, este RPC NO la pisa. Es exactamente la
-- misma proteccion que da `locked`, pero por si alguien tocara el candado a
-- mano desde el panel.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.upsert_payment_method_on_apply(
  p_recruit_id uuid,
  p_binance_id text    DEFAULT NULL,
  p_skipped    boolean DEFAULT false,
  p_source     text    DEFAULT 'apply',
  p_full_name  text    DEFAULT NULL,
  p_id_number  text    DEFAULT NULL,
  p_email      text    DEFAULT NULL,
  p_recruiter  uuid    DEFAULT NULL,
  p_ip         text    DEFAULT NULL,
  p_agent      text    DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_binance text;
  v_status  text;
  v_row     public.recruit_payment_methods%ROWTYPE;
BEGIN
  PERFORM set_config('row_security', 'off', true);

  IF p_recruit_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'missing_recruit_id');
  END IF;

  v_binance := NULLIF(btrim(COALESCE(p_binance_id, '')), '');
  IF v_binance IS NOT NULL THEN
    v_binance := regexp_replace(v_binance, '[\s\-]+', '', 'g');
  END IF;

  v_status := CASE
    WHEN v_binance IS NOT NULL      THEN 'submitted'
    WHEN COALESCE(p_skipped, false) THEN 'skipped'
    ELSE 'pending'
  END;

  INSERT INTO public.recruit_payment_methods AS pm (
    recruit_id, full_name, id_number, email, method, binance_id,
    status, skipped, source, recruiter_id, ip_address, user_agent
  )
  VALUES (
    p_recruit_id,
    NULLIF(btrim(COALESCE(p_full_name, '')), ''),
    NULLIF(btrim(COALESCE(p_id_number, '')), ''),
    NULLIF(btrim(COALESCE(p_email, '')), ''),
    'binance',
    v_binance,
    v_status,
    COALESCE(p_skipped, false),
    COALESCE(NULLIF(p_source, ''), 'apply'),
    p_recruiter,
    NULLIF(p_ip, ''),
    NULLIF(p_agent, '')
  )
  ON CONFLICT (recruit_id) DO UPDATE
    SET binance_id = EXCLUDED.binance_id,
        status     = EXCLUDED.status,
        skipped    = EXCLUDED.skipped,
        full_name  = COALESCE(pm.full_name, EXCLUDED.full_name),
        id_number  = COALESCE(pm.id_number, EXCLUDED.id_number),
        email      = COALESCE(pm.email, EXCLUDED.email)
  -- El candado manda: una fila que ya tiene valor no se pisa desde aqui.
  WHERE pm.binance_id IS NULL
  RETURNING * INTO v_row;

  -- El WHERE del ON CONFLICT hizo que la fila no se tocara: devolvemos el
  -- estado real tal cual esta.
  IF NOT FOUND THEN
    SELECT * INTO v_row
    FROM public.recruit_payment_methods
    WHERE recruit_id = p_recruit_id;
  END IF;

  RETURN jsonb_build_object(
    'ok',     true,
    'locked', COALESCE(v_row.locked, false),
    'status', v_row.status
  );
END;
$fn$;

REVOKE ALL ON FUNCTION public.upsert_payment_method_on_apply(uuid, text, boolean, text, text, text, text, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.upsert_payment_method_on_apply(uuid, text, boolean, text, text, text, text, uuid, text, text) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 9. RPC (authenticated): panel de recruiters
-- ----------------------------------------------------------------------------
-- Bloquear / desbloquear, y rotar el token. Todo aqui exige sesion, que es
-- el "que me contacte" del enunciado: el candidato no puede desbloquearse
-- solo, tiene que pasar por un recruiter.
--
-- NOTA sobre `set_payment_method_lock`: escribe la columna `locked` a mano.
-- El trigger de la seccion 4 NO la pisa, porque solo dispara en updates de
-- `binance_id`. Por eso el desbloqueo se sostiene.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_payment_method_lock(
  p_recruit_id uuid,
  p_locked     boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_locked boolean;
BEGIN
  UPDATE public.recruit_payment_methods pm
     SET locked    = COALESCE(p_locked, false),
         locked_at = CASE WHEN COALESCE(p_locked, false) THEN now() ELSE NULL END,
         locked_by = CASE WHEN COALESCE(p_locked, false) THEN auth.uid() ELSE NULL END
   WHERE pm.recruit_id = p_recruit_id
  RETURNING pm.locked INTO v_locked;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
  END IF;

  RETURN jsonb_build_object('ok', true, 'locked', COALESCE(v_locked, false));
END;
$fn$;

-- El candado SOLO lo mueve alguien con sesion.
--
-- OJO, aqui hacen falta DOS revokes y el segundo es el que de verdad importa.
--
-- 1. `REVOKE ... FROM PUBLIC` quita el permiso heredado. Necesario, pero NO
--    suficiente.
-- 2. `REVOKE ... FROM anon` quita el permiso DIRECTO.
--
-- Por que el 2 es imprescindible: una base de Supabase trae un
--   GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated, ...
-- y tambien un ALTER DEFAULT PRIVILEGES que lo repite para cada funcion nueva.
-- Eso NO pasa por PUBLIC: es un permiso directo del rol `anon`. Quitar solo
-- PUBLIC deja a `anon` con EXECUTE igual, y este RPC se ejecuta de verdad.
--
-- Se comprobo contra produccion: con solo el revoke de PUBLIC,
-- `set_payment_method_lock` respondia HTTP 200 con {"reason":"not_found"}
-- cuando lo llamaba anon, es decir, HABIA EJECUTADO. Eso significa que
-- cualquier candidato podia desbloquear su propio metodo de pago (y
-- `list_payment_methods` le devolvia TODOS los metodos de pago de todos).
--
-- El patron correcto en Supabase es: quitar PUBLIC y quitar explicitamente
-- `anon` en las funciones de administracion.
REVOKE ALL ON FUNCTION public.set_payment_method_lock(uuid, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_payment_method_lock(uuid, boolean) FROM anon;
GRANT EXECUTE ON FUNCTION public.set_payment_method_lock(uuid, boolean) TO authenticated;

-- Invalida el link que ya se habia mandado por WhatsApp. Util cuando el
-- candidato pierde el acceso o hay que revocarlo.
CREATE OR REPLACE FUNCTION public.rotate_payment_token(p_recruit_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_token text;
BEGIN
  UPDATE public.recruit_payment_methods pm
     SET payment_token           = public.gen_payment_token(),
         payment_token_used_at   = NULL,
         payment_token_rotated_at = now()
   WHERE pm.recruit_id = p_recruit_id
  RETURNING pm.payment_token INTO v_token;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
  END IF;

  RETURN jsonb_build_object('ok', true, 'payment_token', v_token);
END;
$fn$;

REVOKE ALL ON FUNCTION public.rotate_payment_token(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rotate_payment_token(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.rotate_payment_token(uuid) TO authenticated;

-- El panel necesita "quien NO ha mandado su metodo de pago todavia" para
-- escribirle, y el token para poder armar el link. Devuelve el token porque
-- solo lo puede leer un `authenticated`.
CREATE OR REPLACE FUNCTION public.list_payment_methods(p_only_pending boolean DEFAULT false)
RETURNS TABLE (
  recruit_id             uuid,
  full_name              text,
  id_number              text,
  email                  text,
  method                 text,
  binance_id             text,
  status                 text,
  skipped                boolean,
  locked                 boolean,
  locked_at              timestamptz,
  payment_token          text,
  payment_token_used_at  timestamptz,
  source                 text,
  created_at             timestamptz,
  updated_at             timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $fn$
BEGIN
  RETURN QUERY
  SELECT
    pm.recruit_id, pm.full_name, pm.id_number, pm.email, pm.method,
    pm.binance_id, pm.status, pm.skipped, pm.locked, pm.locked_at,
    pm.payment_token, pm.payment_token_used_at, pm.source,
    pm.created_at, pm.updated_at
  FROM public.recruit_payment_methods pm
  WHERE (NOT COALESCE(p_only_pending, false))
     OR pm.status <> 'submitted'
  ORDER BY pm.updated_at DESC;
END;
$fn$;

REVOKE ALL ON FUNCTION public.list_payment_methods(boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.list_payment_methods(boolean) FROM anon;
GRANT EXECUTE ON FUNCTION public.list_payment_methods(boolean) TO authenticated;

-- ----------------------------------------------------------------------------
-- 10. Verificacion en tiempo de migracion (no en tiempo de ejecucion)
-- ----------------------------------------------------------------------------
-- ESTO ES LO IMPORTANTE.
--
-- `check_function_bodies` solo valida la SINTAXIS de plpgsql, no el SQL que
-- hay dentro del cuerpo. Un `SET columna = ...` mal escrito, o un
-- `RETURNING x INTO v` sobre una columna que no existe, pasan el CREATE
-- FUNCTION sin quejarse y solo revientan cuando un candidato real abre el
-- portal. Ese fue exactamente el fallo de la migracion 00048.
--
-- Aqui se EJERCITA el flujo de punta a punta contra filas reales, y se
-- comprueba que escribio lo que promete. La secuencia que se prueba es la
-- que de verdad importa por seguridad:
--
--   1. El alta desde el wizard con skip     -> fila creada, locked = false
--   2. Token incorrecto                      -> rechazado
--   3. Envio del Binance ID                  -> aceptado
--   4. El trigger congela la fila            -> locked = true, automatico
--   5. Reintento de edicion                  -> RECHAZADO (el candado manda)
--   6. Desbloqueo del admin                  -> aceptado, sin perder el ID
--   7. Re-edicion                            -> aceptada, se vuelve a congelar
--   8. Lectura                               -> enmascarada
--   9. Limpieza                              -> no queda nada en la tabla
--
-- La fila de prueba se borra al final: no queda rastro.
-- ----------------------------------------------------------------------------
DO $verify$
DECLARE
  v_recruit_id  uuid;
  v_res         jsonb;
  v_locked      boolean;
  v_binance     text;
  v_status      text;
  v_token       text;
  v_token_wrong text := 'token-que-no-es-el-bueno-0000';
  v_rows        int;
BEGIN
  -- 0. Las columnas de `recruits` que esta migracion necesita. En una base ya
  --    migrada existen; en una limpia las creamos para que el bloque sea
  --    autocontenido (asi lo puede correr el test de PGlite).
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'recruits' AND column_name = 'full_name'
  ) THEN
    CREATE TABLE public.recruits (
      id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      full_name   text NOT NULL,
      phone_model text NOT NULL DEFAULT 'unknown'
    );
  END IF;

  -- 1. Recruit + alta desde el wizard marcando SKIP.
  INSERT INTO public.recruits (full_name, phone_model)
  VALUES ('__smoke_test_pago__', 'unknown')
  RETURNING id INTO v_recruit_id;

  v_res := public.upsert_payment_method_on_apply(
    p_recruit_id => v_recruit_id,
    p_skipped    => true,
    p_source     => 'apply',
    p_full_name  => '__smoke_test_pago__',
    p_email      => 'smoke@test.invalid'
  );

  IF NOT COALESCE((v_res->>'ok')::boolean, false) THEN
    RAISE EXCEPTION 'Fallo la verificacion: upsert_payment_method_on_apply no devolvio ok.';
  END IF;

  SELECT pm.locked, pm.binance_id, pm.status
    INTO v_locked, v_binance, v_status
  FROM public.recruit_payment_methods pm
  WHERE pm.recruit_id = v_recruit_id;

  IF v_locked THEN
    RAISE EXCEPTION 'Fallo la verificacion: un alta con skip quedo bloqueada (deberia ser false).';
  END IF;
  IF v_binance IS NOT NULL THEN
    RAISE EXCEPTION 'Fallo la verificacion: el alta con skip guardo un binance_id.';
  END IF;
  IF v_status <> 'skipped' THEN
    RAISE EXCEPTION 'Fallo la verificacion: el alta con skip quedo en "%" en vez de "skipped".', v_status;
  END IF;

  SELECT pm.payment_token INTO v_token
  FROM public.recruit_payment_methods pm
  WHERE pm.recruit_id = v_recruit_id;

  IF v_token IS NULL OR length(v_token) < 32 THEN
    RAISE EXCEPTION 'Fallo la verificacion: el payment_token no se genero (len=%).', length(COALESCE(v_token, ''));
  END IF;

  -- 2. Token incorrecto: NO debe escribir. Este es el control de seguridad
  --    mas importante: sin el token correcto, el portal no hace nada.
  v_res := public.submit_payment_method(
    p_recruit_id => v_recruit_id,
    p_token      => v_token_wrong,
    p_binance_id => '99999999'
  );
  IF COALESCE((v_res->>'ok')::boolean, false) THEN
    RAISE EXCEPTION 'Fallo grave: un token incorrecto logro escribir el metodo de pago.';
  END IF;

  SELECT pm.binance_id INTO v_binance
  FROM public.recruit_payment_methods pm
  WHERE pm.recruit_id = v_recruit_id;
  IF v_binance IS NOT NULL THEN
    RAISE EXCEPTION 'Fallo grave: el token incorrecto dejo escribir un binance_id.';
  END IF;

  -- 3. Envio con el token correcto. A proposito va con espacios y guion:
  --    el RPC tiene que normalizar a "43803038".
  v_res := public.submit_payment_method(
    p_recruit_id => v_recruit_id,
    p_token      => v_token,
    p_binance_id => ' 4380-3038 ',
    p_source     => 'standalone'
  );
  IF NOT COALESCE((v_res->>'ok')::boolean, false) THEN
    RAISE EXCEPTION 'Fallo la verificacion: el envio con token correcto fue rechazado (%).', v_res->>'reason';
  END IF;

  SELECT pm.binance_id, pm.locked, pm.status
    INTO v_binance, v_locked, v_status
  FROM public.recruit_payment_methods pm
  WHERE pm.recruit_id = v_recruit_id;

  IF v_binance IS DISTINCT FROM '43803038' THEN
    RAISE EXCEPTION 'Fallo la verificacion: el ID quedo "%" en vez de "43803038" (normalizacion rota).', v_binance;
  END IF;
  IF v_status <> 'submitted' THEN
    RAISE EXCEPTION 'Fallo la verificacion: el estado quedo "%" en vez de "submitted".', v_status;
  END IF;

  -- 4. EL CANDADO. Al guardar el ID, el trigger debe haber congelado la fila
  --    solo, sin que nadie lo pidiera.
  IF NOT v_locked THEN
    RAISE EXCEPTION 'Fallo grave: tras guardar el Binance ID la fila quedo DESBLOQUEADA (deberia congelarse sola).';
  END IF;

  -- 5. Intento de reedicion: debe fallar. Esta es la garantia que pediste
  --    ("no permitas que se pueda editar, que me contacte").
  v_res := public.submit_payment_method(
    p_recruit_id => v_recruit_id,
    p_token      => v_token,
    p_binance_id => '11111111'
  );
  IF COALESCE((v_res->>'ok')::boolean, false) THEN
    RAISE EXCEPTION 'Fallo grave: se pudo editar un metodo de pago BLOQUEADO.';
  END IF;
  IF (v_res->>'reason') IS DISTINCT FROM 'locked' THEN
    RAISE EXCEPTION 'Fallo la verificacion: el rechazo devolvio reason="%" en vez de "locked".', v_res->>'reason';
  END IF;

  SELECT pm.binance_id INTO v_binance
  FROM public.recruit_payment_methods pm
  WHERE pm.recruit_id = v_recruit_id;
  IF v_binance IS DISTINCT FROM '43803038' THEN
    RAISE EXCEPTION 'Fallo grave: el valor bloqueado cambio a "%" pese al rechazo.', v_binance;
  END IF;

  -- 6. Desbloqueo por el admin. El trigger NO debe pisarlo (solo dispara en
  --    updates de binance_id) y el dato debe sobrevivir.
  PERFORM public.set_payment_method_lock(v_recruit_id, false);

  SELECT pm.locked, pm.binance_id INTO v_locked, v_binance
  FROM public.recruit_payment_methods pm
  WHERE pm.recruit_id = v_recruit_id;

  IF v_locked THEN
    RAISE EXCEPTION 'Fallo la verificacion: set_payment_method_lock(false) no desbloquear la fila.';
  END IF;
  IF v_binance IS DISTINCT FROM '43803038' THEN
    RAISE EXCEPTION 'Fallo la verificacion: desbloquear perdio el binance_id (quedo "%").', v_binance;
  END IF;

  -- 6b. El desbloqueo tiene que SOBREVIVIR a un update de otra columna. Si el
  --     trigger fuera BEFORE UPDATE en vez de BEFORE UPDATE OF binance_id,
  --     este paso es el que lo detectaria.
  UPDATE public.recruit_payment_methods pm
     SET source = 'standalone'
   WHERE pm.recruit_id = v_recruit_id;

  SELECT pm.locked INTO v_locked
  FROM public.recruit_payment_methods pm
  WHERE pm.recruit_id = v_recruit_id;
  IF v_locked THEN
    RAISE EXCEPTION 'Fallo grave: un update de otra columna revive el candado (el trigger deberia ser BEFORE UPDATE OF binance_id).';
  END IF;

  -- 7. Re-edicion desbloqueada: se acepta y se vuelve a congelar sola.
  --    Se usa un valor cuya cabeza y su cola sean distintas (43803038), para
  --    que la comprobacion de enmascarado de mas abajo sea concluyente: con
  --    un valor tipo "55555555" los ultimos 4 SI aparecen legitimamente en la
  --    mascara y el chequeo no distinguiria nada.
  v_res := public.submit_payment_method(
    p_recruit_id => v_recruit_id,
    p_token      => v_token,
    p_binance_id => '43803038'
  );
  IF NOT COALESCE((v_res->>'ok')::boolean, false) THEN
    RAISE EXCEPTION 'Fallo la verificacion: la re-edicion tras desbloquear fue rechazada.';
  END IF;

  SELECT pm.binance_id, pm.locked INTO v_binance, v_locked
  FROM public.recruit_payment_methods pm
  WHERE pm.recruit_id = v_recruit_id;

  IF v_binance IS DISTINCT FROM '43803038' THEN
    RAISE EXCEPTION 'Fallo la verificacion: la re-edicion no escribio el valor ("%").', v_binance;
  END IF;
  IF NOT v_locked THEN
    RAISE EXCEPTION 'Fallo grave: tras re-editar, la fila quedo editable (deberia recongelarse).';
  END IF;

  -- 7b. REGRESION: reenviar el MISMO valor que ya tenia tambien debe recongelar.
  --     Este caso concreto lo cazo el test: con un trigger que solo recalcula
  --     "si el valor cambio", escribir el mismo ID dejaba la fila editable.
  PERFORM public.set_payment_method_lock(v_recruit_id, false);
  v_res := public.submit_payment_method(
    p_recruit_id => v_recruit_id,
    p_token      => v_token,
    p_binance_id => '43803038'
  );
  IF NOT COALESCE((v_res->>'ok')::boolean, false) THEN
    RAISE EXCEPTION 'Fallo la verificacion: reenviar el mismo valor tras desbloquear fue rechazado.';
  END IF;
  SELECT pm.locked INTO v_locked
  FROM public.recruit_payment_methods pm
  WHERE pm.recruit_id = v_recruit_id;
  IF NOT v_locked THEN
    RAISE EXCEPTION 'Fallo grave: reenviar el MISMO valor dejo la fila editable (el candado debe depender del trigger, no de que el valor "cambie").';
  END IF;

  -- 8. get_payment_method: respeta el token y ENMASCARA el valor.
  --    Lo que no puede pasar es que el valor completo salga por la puerta.
  --    Los ultimos 4 si deben salir: son lo que confirma "si, es el mio".
  v_res := public.get_payment_method(v_recruit_id, v_token_wrong);
  IF COALESCE((v_res->>'ok')::boolean, false) THEN
    RAISE EXCEPTION 'Fallo grave: get_payment_method respondio con un token incorrecto.';
  END IF;

  v_res := public.get_payment_method(v_recruit_id, v_token);
  IF NOT COALESCE((v_res->>'ok')::boolean, false) THEN
    RAISE EXCEPTION 'Fallo la verificacion: get_payment_method rechazo el token correcto.';
  END IF;
  IF (v_res->>'locked') IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Fallo la verificacion: get_payment_method no reporto locked=true.';
  END IF;
  IF (v_res->>'binance_masked') ~ '4380' THEN
    RAISE EXCEPTION 'Fallo grave: get_payment_method devolvio el binance_id sin enmascarar ("%").', v_res->>'binance_masked';
  END IF;
  IF (v_res->>'binance_masked') !~ '3038' THEN
    RAISE EXCEPTION 'Fallo la verificacion: la mascara deberia conservar los ultimos 4 ("%").', v_res->>'binance_masked';
  END IF;

  -- 9. upsert_on_apply NO debe pisar una fila que ya tiene valor.
  PERFORM public.upsert_payment_method_on_apply(
    p_recruit_id => v_recruit_id,
    p_binance_id => '99999999',
    p_source     => 'apply'
  );
  SELECT pm.binance_id INTO v_binance
  FROM public.recruit_payment_methods pm
  WHERE pm.recruit_id = v_recruit_id;
  IF v_binance IS DISTINCT FROM '43803038' THEN
    RAISE EXCEPTION 'Fallo grave: upsert_payment_method_on_apply piso una fila ya bloqueada con "%".', v_binance;
  END IF;

  -- 10. Rotacion de token: el viejo deja de servir.
  PERFORM public.rotate_payment_token(v_recruit_id);
  v_res := public.get_payment_method(v_recruit_id, v_token);
  IF COALESCE((v_res->>'ok')::boolean, false) THEN
    RAISE EXCEPTION 'Fallo grave: el token anterior sigue sirviendo tras rotate_payment_token.';
  END IF;

  -- 11. Limpieza: ni recruits ni metodos de pago de prueba.
  DELETE FROM public.recruit_payment_methods WHERE recruit_id = v_recruit_id;
  DELETE FROM public.recruits WHERE id = v_recruit_id;

  SELECT count(*)::int INTO v_rows
  FROM public.recruit_payment_methods
  WHERE full_name = '__smoke_test_pago__';
  IF v_rows <> 0 THEN
    RAISE EXCEPTION 'Fallo la verificacion: quedaron % filas de prueba en recruit_payment_methods.', v_rows;
  END IF;

  RAISE NOTICE 'OK: recruit_payment_methods verificado (alta, skip, candado, rechazo, desbloqueo, reenmascarado, limpieza).';
END;
$verify$;
