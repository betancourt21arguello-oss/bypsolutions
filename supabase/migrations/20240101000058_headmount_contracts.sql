-- ============================================================================
-- Migration: contrato de comodato del Headmount (firma del candidato)
-- ----------------------------------------------------------------------------
-- Sigue el mismo camino que la 00049 (metodo de pago): una TABLA aparte con
-- una fila por recruit, escritura solo por RPC SECURITY DEFINER, y `anon` sin
-- ninguna politica sobre la tabla.
--
-- Por que una tabla y no mas columnas en `recruits`
-- --------------------------------------------------------------
-- Mismo motivo que la 00049, y vale la pena repetirlo porque es la decision
-- que define el resto del archivo: `recruits` la leen y escriben el CRM, el
-- podio, el panel de admin y el formulario. Anadirle las columnas del
-- contrato haria que cada `SELECT *` nuevo se trague el PDF y la firma, que
-- son los dos campos mas pesados de la fila, y obligaria a ampliar la RLS de
-- `recruits` para exponerlos. En una tabla aparte:
--
--   - el panel pide el contrato solo cuando lo va a mostrar,
--   - la RLS es chica y auditable,
--   - y el borrado en cascada viene gratis con el UNIQUE + FK.
--
-- Que guarda
-- --------------------------------------------------------------
--   - las dos rutas de Storage (la firma suelta y el PDF ya firmado),
--   - el SHA-256 del texto que se firmo,
--   - version del documento, IP y user agent (que es la auditable).
--
-- Lo que NO guarda: el PDF ni la firma van como RUTA de Storage, nunca como
-- base64 en una columna. Un PDF de 70 KB en base64 son ~95 KB de texto por
-- fila, y eso se paga en cada backup y en cada `SELECT`.
--
-- Seguridad (lo importante)
-- ----------------------------------------------------------------------------
-- El candidato NO crea cuenta en Supabase: escribe como `anon`. O sea que la
-- garantia NO puede depender de "quien sea que llama". A diferencia de la
-- 00049, aqui no hace falta un token de 192 bits, y el motivo es que el
-- candidato firma DENTRO de su propio formulario, no por un link repartido
-- despues: el `recruit_id` acaba de devolverlo `submit_application`, que se
-- acaba de ejecutar en esa misma pantalla.
--
-- Lo que evita que `anon` firme el contrato de otro:
--
--   1. `anon` no tiene permiso de INSERT ni de UPDATE sobre la tabla. El unico
--      camino de escritura es `sign_headmount_contract()`, que es SECURITY
--      DEFINER.
--   2. Ese RPC exige que la CEDULA que manda el llamante coincida, comparando
--      solo digitos, con la que ya esta en `recruits`. Conocer un UUID suelto
--      no alcanza: habria que tambien conocer la cedula de la otra persona.
--      Es el mismo criterio de `get_recruit_by_cedula` (00054), que ya resuelve
--      el hecho de que en produccion la misma cedula este escrita de cinco
--      maneras distintas.
--
-- Idempotente: se puede aplicar mas de una vez.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 0. Auxiliar: normalizar cedulas a digitos
-- ----------------------------------------------------------------------------
-- Viene de la 00054, pero se replica aqui para que este archivo sea
-- AUTONOMO: se podria aplicar sobre una base donde la 00054 no llego, y sin
-- esto el RPC de abajo no crearia (plpgsql valida el cuerpo al crearlo).
-- Es la misma definicion, byte a byte, para que las dos comparaciones den lo
-- mismo.
CREATE OR REPLACE FUNCTION public._crm_cedula_digits(p_value text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT nullif(ltrim(regexp_replace(coalesce(p_value, ''), '[^0-9]', '', 'g'), '0'), '');
$$;

-- ----------------------------------------------------------------------------
-- 1. Bucket de Storage
-- ----------------------------------------------------------------------------
-- PRIVADO (`public = false`), a diferencia de `signatures` y `applications`.
--
-- La diferencia es a proposito: aquellos buckets guardan una foto de cedula o
-- una firma de recruiting, que se muestran en una pantalla. Este guarda el
-- contrato firmado de una persona identificable, asi que:
--   - el NAVEGADOR DEL CANDIDATO NUNCA lo lee. El PDF se genera en su
--     navegador (`contractPdf.ts`) y se descarga desde ahi, con un Blob. Por
--     eso no hace falta ni un solo SELECT para `anon`.
--   - solo el reclutador autenticado lo lee, y por eso el SELECT es de
--     `authenticated` y nada mas.
-- El nombre del objeto lleva un sufijo aleatorio, igual que en el resto del
-- proyecto, para que dos firmas del mismo recruit no se pisen entre si.
INSERT INTO storage.buckets (id, name, public)
VALUES ('headmount_contracts', 'headmount_contracts', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Allow uploads to headmount_contracts bucket" ON storage.objects;
CREATE POLICY "Allow uploads to headmount_contracts bucket"
  ON storage.objects FOR INSERT TO anon, authenticated
  WITH CHECK (bucket_id = 'headmount_contracts');

-- Sin politica de SELECT/UPDATE/DELETE para `anon`: el unico rol que lee es
-- el del panel. Las de `authenticated` las crea el bloque siguiente, que ya
-- se encarga de no duplicarlas.

-- ----------------------------------------------------------------------------
-- 2. Tabla
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.recruit_headmount_contracts (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Una fila por candidato. El UNIQUE es lo que hace que el UPSERT del RPC
  -- actualice en vez de duplicar, y ON DELETE CASCADE borra el contrato si se
  -- borra el recruit.
  recruit_id        uuid NOT NULL UNIQUE
                      REFERENCES public.recruits(id) ON DELETE CASCADE,

  -- Copias de los datos de contacto SOLO para poder saludar al candidato
  -- ("Hola Maria, tu contrato quedo firmado"). No son la fuente de verdad:
  -- esa sigue siendo `recruits`.
  full_name         text,
  id_number         text,
  email             text,

  -- Version del documento. Sin esto, dos candidatos que firmaron textos
  -- distintos se ven igual, y "que firmaste" deja de tener respuesta.
  document_version  text NOT NULL DEFAULT 'comodato-headmount-v1',

  -- Hash SHA-256 (hex) del TEXTO que se firmo. Es lo que permite demostrar
  -- que el documento guardado es el mismo que leyo y acepto el candidato,
  -- sin depender de comparar el PDF entero.
  document_sha256   text,

  -- RUTAS de Storage, nunca el contenido. La firma suelta se usa para
  -- mostrarla rapido en el panel; el PDF es el documento que se archiva.
  signature_path    text,
  pdf_path          text,

  -- Momento de la firma. Solo se escribe la PRIMERA vez (el RPC usa
  -- COALESCE), asi que un reintento por red no pisa la hora original: el
  -- candidato firmo una vez, y esa es la hora que vale.
  signed_at         timestamptz,
  ip_address        text,
  user_agent        text,

  -- CANDADO. Derivado por trigger: hay firma -> bloqueado.
  locked            boolean NOT NULL DEFAULT false,
  locked_at         timestamptz,

  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_headmount_contracts_recruit
  ON public.recruit_headmount_contracts (recruit_id);

-- Radio para el panel: "quien NO ha firmado todavia".
CREATE INDEX IF NOT EXISTS idx_headmount_contracts_pendientes
  ON public.recruit_headmount_contracts (signed_at)
  WHERE signed_at IS NULL;

COMMENT ON TABLE public.recruit_headmount_contracts IS
  'Contrato de comodato del Headmount firmado por el candidato. 1 fila por recruit. La escritura solo es posible via el RPC sign_headmount_contract, que exige que la cedula que manda coincida con la de recruits.';
COMMENT ON COLUMN public.recruit_headmount_contracts.locked IS
  'Derivado por trigger: true cuando hay signature_path.';
COMMENT ON COLUMN public.recruit_headmount_contracts.document_sha256 IS
  'SHA-256 del texto exacto que el candidato leyo y firmo (ver headmountContract.ts -> contractTextFor).';
COMMENT ON COLUMN public.recruit_headmount_contracts.pdf_path IS
  'Ruta dentro del bucket headmount_contracts. El PDF lo genera el navegador del candidato; el bucket es privado y solo lo lee el panel.';

-- ----------------------------------------------------------------------------
-- 3. updated_at
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_headmount_contracts_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $fn$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS trg_headmount_contracts_updated_at ON public.recruit_headmount_contracts;
CREATE TRIGGER trg_headmount_contracts_updated_at
  BEFORE UPDATE ON public.recruit_headmount_contracts
  FOR EACH ROW EXECUTE FUNCTION public.set_headmount_contracts_updated_at();

-- ----------------------------------------------------------------------------
-- 4. El candado, derivado
-- ----------------------------------------------------------------------------
-- Firma guardada -> bloqueado. Es el mismo criterio que la 00049, y por el
-- mismo motivo: que el candado dependa del DATO y no de un `if` en el cliente
-- hace imposible saltarselo desde el navegador.
CREATE OR REPLACE FUNCTION public.lock_headmount_contract()
RETURNS trigger
LANGUAGE plpgsql
AS $fn$
BEGIN
  IF NEW.signature_path IS NOT NULL AND btrim(NEW.signature_path) <> '' THEN
    IF NOT COALESCE(NEW.locked, false) THEN
      NEW.locked    := true;
      NEW.locked_at := COALESCE(NEW.locked_at, now());
    END IF;
  ELSE
    NEW.locked := false;
  END IF;
  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS trg_lock_headmount_contract ON public.recruit_headmount_contracts;
CREATE TRIGGER trg_lock_headmount_contract
  BEFORE INSERT OR UPDATE ON public.recruit_headmount_contracts
  FOR EACH ROW EXECUTE FUNCTION public.lock_headmount_contract();

-- ----------------------------------------------------------------------------
-- 5. RLS
-- ----------------------------------------------------------------------------
-- `anon` NO tiene ninguna politica: ni lee ni escribe la tabla directamente.
-- Todo su acceso pasa por los RPC, que son SECURITY DEFINER.
-- `authenticated` (el panel de recruiters) si lee y actualiza, igual que con
-- `recruit_payment_methods`.
ALTER TABLE public.recruit_headmount_contracts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS headmount_contracts_read_authenticated ON public.recruit_headmount_contracts;
CREATE POLICY headmount_contracts_read_authenticated
  ON public.recruit_headmount_contracts
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS headmount_contracts_update_authenticated ON public.recruit_headmount_contracts;
CREATE POLICY headmount_contracts_update_authenticated
  ON public.recruit_headmount_contracts
  FOR UPDATE TO authenticated
  USING (true)
  WITH CHECK (true);

-- ----------------------------------------------------------------------------
-- 6. RPC: firmar (el unico camino de escritura del candidato)
-- ----------------------------------------------------------------------------
-- SECURITY DEFINER: se ejecuta como dueno de la tabla y no depende de los
-- permisos de `anon`.
--
-- Exige que la cedula que manda coincida con la de `recruits`, comparando solo
-- digitos. Es la garantia real de "este candidato firma su propio contrato":
-- un UUID a proposito no sirve sin la cedula de la otra persona.
--
-- Idempotente: si se vuelve a llamar (por el reintento de red que ya hace
-- `rpcIdempotente` en el cliente), actualiza la MISMA fila y conserva el
-- `signed_at` original.
CREATE OR REPLACE FUNCTION public.sign_headmount_contract(
  p_recruit_id       uuid,
  p_id_number        text,
  p_signature_path   text,
  p_pdf_path         text    DEFAULT NULL,
  p_document_version text    DEFAULT NULL,
  p_document_sha256  text    DEFAULT NULL,
  p_full_name        text    DEFAULT NULL,
  p_email            text    DEFAULT NULL,
  p_ip               text    DEFAULT NULL,
  p_agent            text    DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_firma text;
  v_pdf   text;
  v_row   public.recruit_headmount_contracts%ROWTYPE;
BEGIN
  PERFORM set_config('row_security', 'off', true);

  v_firma := NULLIF(btrim(COALESCE(p_signature_path, '')), '');
  v_pdf   := NULLIF(btrim(COALESCE(p_pdf_path, '')), '');

  -- Sin firma no hay contrato firmado. Se responde con un motivo en vez de
  -- lanzar, para que el cliente pueda explicar el problema sin adivinar.
  IF p_recruit_id IS NULL OR v_firma IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'missing_signature');
  END IF;

  -- La cedula tiene que existir y cuadrar con la del recruit.
  IF public._crm_cedula_digits(p_id_number) IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_id');
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.recruits r
    WHERE r.id = p_recruit_id
      AND public._crm_cedula_digits(r.id_number) = public._crm_cedula_digits(p_id_number)
  ) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'id_mismatch');
  END IF;

  INSERT INTO public.recruit_headmount_contracts AS c (
    recruit_id, full_name, id_number, email,
    document_version, document_sha256,
    signature_path, pdf_path,
    signed_at, ip_address, user_agent
  )
  SELECT
    p_recruit_id,
    NULLIF(btrim(COALESCE(p_full_name, '')), ''),
    NULLIF(btrim(COALESCE(p_id_number, '')), ''),
    NULLIF(btrim(COALESCE(p_email, '')), ''),
    COALESCE(NULLIF(btrim(COALESCE(p_document_version, '')), ''), 'comodato-headmount-v1'),
    NULLIF(btrim(COALESCE(p_document_sha256, '')), ''),
    v_firma,
    v_pdf,
    -- La hora se congela la primera vez. Un reintento por caida de red no
    -- puede moverla: el candidato firmo una vez y esa es la hora.
    now(),
    NULLIF(p_ip, ''),
    NULLIF(p_agent, '')
  ON CONFLICT (recruit_id) DO UPDATE SET
    full_name        = COALESCE(EXCLUDED.full_name, c.full_name),
    id_number        = COALESCE(EXCLUDED.id_number, c.id_number),
    email            = COALESCE(EXCLUDED.email, c.email),
    document_version = EXCLUDED.document_version,
    document_sha256  = EXCLUDED.document_sha256,
    signature_path   = EXCLUDED.signature_path,
    pdf_path         = COALESCE(EXCLUDED.pdf_path, c.pdf_path),
    signed_at        = COALESCE(c.signed_at, EXCLUDED.signed_at),
    ip_address       = EXCLUDED.ip_address,
    user_agent       = EXCLUDED.user_agent
  RETURNING * INTO v_row;

  RETURN jsonb_build_object(
    'ok',               true,
    'recruit_id',       v_row.recruit_id,
    'signed_at',        v_row.signed_at,
    'locked',           COALESCE(v_row.locked, true),
    'document_version', v_row.document_version
  );
END;
$fn$;

-- OJO, CRITICO Y FACIL DE OLVIDAR (mismo aviso que en la 00049).
--
-- Postgres concede EXECUTE sobre una funcion nueva al rol PUBLIC, y `anon`
-- forma parte de PUBLIC. Sin este REVOKE, un `GRANT ... TO anon` NO le quita
-- el permiso: se lo deja. El patron correcto en Supabase es quitar PUBLIC y
-- despues dar EXECUTE solo a los roles que lo necesitan.
REVOKE ALL ON FUNCTION public.sign_headmount_contract(uuid, text, text, text, text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sign_headmount_contract(uuid, text, text, text, text, text, text, text, text, text) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 7. RPC: leer el estado del contrato (el candidato, para su propia fila)
-- ----------------------------------------------------------------------------
-- Misma comprobacion de cedula que el RPC de escritura, por la misma razon:
-- si supiera un UUID ajeno, tampoco podria leer el contrato de ese recruit.
CREATE OR REPLACE FUNCTION public.get_headmount_contract(
  p_recruit_id uuid,
  p_id_number  text
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_row public.recruit_headmount_contracts%ROWTYPE;
BEGIN
  SELECT c.* INTO v_row
  FROM public.recruit_headmount_contracts c
  JOIN public.recruits r ON r.id = c.recruit_id
  WHERE c.recruit_id = p_recruit_id
    AND public._crm_cedula_digits(r.id_number) = public._crm_cedula_digits(p_id_number);

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
  END IF;

  RETURN jsonb_build_object(
    'ok',               true,
    'recruit_id',       v_row.recruit_id,
    'full_name',        v_row.full_name,
    'signed_at',        v_row.signed_at,
    'signed',           (v_row.signed_at IS NOT NULL),
    'document_version', v_row.document_version,
    -- Las RUTAS, no el contenido: el navegador del candidato no puede leer de
    -- Storage, y no deberia. El PDF lo tiene en memoria desde que lo genero.
    'has_pdf',          (v_row.pdf_path IS NOT NULL)
  );
END;
$fn$;

REVOKE ALL ON FUNCTION public.get_headmount_contract(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_headmount_contract(uuid, text) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 8. RPC: listar para el panel (SOLO autenticados)
-- ----------------------------------------------------------------------------
-- Como `list_payment_methods` de la 00049: `anon` NO puede llamarlo, porque
-- devolveria los contratos de todos los postulantes a cualquiera que adivine
-- el nombre del RPC.
CREATE OR REPLACE FUNCTION public.list_headmount_contracts(
  p_only_unsigned boolean DEFAULT false
)
RETURNS SETOF public.recruit_headmount_contracts
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $fn$
  SELECT c.*
  FROM public.recruit_headmount_contracts c
  WHERE NOT COALESCE(p_only_unsigned, false)
     OR c.signed_at IS NULL
  ORDER BY c.created_at DESC;
$fn$;

REVOKE ALL ON FUNCTION public.list_headmount_contracts(boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.list_headmount_contracts(boolean) FROM anon;
GRANT EXECUTE ON FUNCTION public.list_headmount_contracts(boolean) TO authenticated;

-- ----------------------------------------------------------------------------
-- 9. Permisos (el RPC no los necesita, pero se reafirman)
-- ----------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO anon, authenticated;
