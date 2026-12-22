-- =============================================================================
-- Envios de headmount: datos de entrega y seguimiento en public.headmount_envios
-- =============================================================================
-- Antes, los datos de entrega que revisaba el supervisor solo salian en un
-- mensaje de WhatsApp y se perdian. Ahora:
--   * rpc_onboarding_decidir guarda el envio (parametro opcional p_envio; el
--     portal anterior sigue funcionando sin el).
--   * El portal (seccion Envios) lo gestiona con rpc_envios_list y
--     rpc_envio_actualizar (admin: todos; supervisor: su equipo).
--   * Cada envio nuevo, cambiado o cancelado avisa por correo con la Edge
--     Function envios-notificar, que se dispara con pg_net.
--   * v_headmount_envios (hoja de calculo) usa los datos del envio y conserva
--     sus columnas; las nuevas van al final.
-- Idempotente.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.headmount_envios (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recruit_id       uuid NOT NULL UNIQUE
                     REFERENCES public.recruits(id) ON DELETE CASCADE,
  estatus          text NOT NULL DEFAULT 'pendiente'
                     CHECK (estatus IN ('pendiente', 'enviado', 'entregado', 'cancelado')),
  shipping_mode    text NOT NULL
                     CHECK (shipping_mode IN ('cobro_destino', 'envio_pagado')),
  -- Datos de entrega: copia editable, no modifica public.recruits.
  nombre           text NOT NULL DEFAULT '',
  cedula           text NOT NULL DEFAULT '',
  telefono         text NOT NULL DEFAULT '',
  direccion        text NOT NULL DEFAULT '',
  estado           text NOT NULL DEFAULT '',
  municipio        text NOT NULL DEFAULT '',
  parroquia        text NOT NULL DEFAULT '',
  oficina_zoom     text NOT NULL DEFAULT '',
  -- Seguimiento (las columnas que antes se llenaban a mano en la hoja).
  guia             text NOT NULL DEFAULT '',
  link_tracking    text NOT NULL DEFAULT ''
                     CHECK (link_tracking = '' OR link_tracking ~* '^https?://'),
  guia_pdf         text NOT NULL DEFAULT ''
                     CHECK (guia_pdf = '' OR guia_pdf ~* '^https?://'),
  estatus_pago     text NOT NULL DEFAULT ''
                     CHECK (estatus_pago IN ('', 'pendiente', 'pagado')),
  fecha_envio      date,
  comentario       text NOT NULL DEFAULT '',
  solicitado_por   uuid,
  solicitado_at    timestamptz NOT NULL DEFAULT now(),
  entregado_at     timestamptz,
  -- true si marcar "entregado" fue lo que puso tiene_headmount (para revertirlo).
  marco_headmount  boolean NOT NULL DEFAULT false,
  actualizado_por  uuid,
  updated_at       timestamptz NOT NULL DEFAULT now(),
  -- Aviso por correo pendiente de salir (lo consume envios-notificar).
  aviso_pendiente  text CHECK (aviso_pendiente IN ('nuevo', 'actualizado', 'cancelado')),
  aviso_enviado_at timestamptz,
  aviso_error      text
);

COMMENT ON TABLE public.headmount_envios IS
  'Envios de headmount: datos de entrega y seguimiento. Acceso solo por RPC (supervisor/admin) y service_role.';

ALTER TABLE public.headmount_envios ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.headmount_envios FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.headmount_envios TO service_role;

-- -----------------------------------------------------------------------------
-- Helpers internos
-- -----------------------------------------------------------------------------
-- El llamante es admin, o supervisor de la persona (o quien pidio el envio).
CREATE OR REPLACE FUNCTION public._headmount_envio_gestionable(
  p_recruit_id uuid,
  p_solicitado_por uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.recruiters r
     WHERE r.id = auth.uid()
       AND (
         r.role = 'admin'
         OR (r.role = 'supervisor' AND (
           r.id = p_solicitado_por
           OR EXISTS (
             SELECT 1
               FROM public.equipo_empowerlink e
              WHERE COALESCE(NULLIF(e.id::text, ''), e.participante_id::text) = p_recruit_id::text
                AND e.suppervisot_id::text = r.id::text
           )
         ))
       )
  );
$$;

CREATE OR REPLACE FUNCTION public._headmount_envio_supervisor(
  p_recruit_id uuid,
  p_solicitado_por uuid
)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    (SELECT s.full_name
       FROM public.equipo_empowerlink e
       JOIN public.recruiters s ON s.id::text = e.suppervisot_id::text
      WHERE COALESCE(NULLIF(e.id::text, ''), e.participante_id::text) = p_recruit_id::text
      LIMIT 1),
    (SELECT s.full_name FROM public.recruiters s WHERE s.id = p_solicitado_por),
    ''
  );
$$;

REVOKE ALL ON FUNCTION public._headmount_envio_gestionable(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._headmount_envio_supervisor(uuid, uuid) FROM PUBLIC, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Aviso por correo
-- -----------------------------------------------------------------------------
-- pg_net encola el POST y lo manda despues del commit. La URL y la anon key son
-- publicas y ya estan en vault (las creo la migracion del cron de Tier 2).
CREATE OR REPLACE FUNCTION public._headmount_envios_disparar_aviso()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_url text;
  v_key text;
BEGIN
  BEGIN
    SELECT decrypted_secret INTO v_url FROM vault.decrypted_secrets WHERE name = 'tier2_project_url';
    SELECT decrypted_secret INTO v_key FROM vault.decrypted_secrets WHERE name = 'tier2_anon_key';
    IF v_url IS NOT NULL AND v_key IS NOT NULL THEN
      PERFORM net.http_post(
        url := v_url || '/functions/v1/envios-notificar',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'apikey', v_key,
          'Authorization', 'Bearer ' || v_key
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 30000
      );
    END IF;
  EXCEPTION WHEN OTHERS THEN
    -- El envio se guarda igual; el aviso queda pendiente y se puede reenviar.
    RAISE WARNING '[headmount_envios] no se pudo disparar el aviso: %', SQLERRM;
  END;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public._headmount_envios_disparar_aviso() FROM PUBLIC, anon, authenticated;

-- aviso_error no nulo = el ultimo intento fallo: restaurarlo NO vuelve a disparar
-- (evita un bucle de reintentos).
DROP TRIGGER IF EXISTS headmount_envios_aviso ON public.headmount_envios;
CREATE TRIGGER headmount_envios_aviso
  AFTER INSERT OR UPDATE OF aviso_pendiente, aviso_error ON public.headmount_envios
  FOR EACH ROW
  WHEN (NEW.aviso_pendiente IS NOT NULL AND NEW.aviso_error IS NULL)
  EXECUTE FUNCTION public._headmount_envios_disparar_aviso();

-- La Edge Function reclama los avisos pendientes (cada uno una sola vez).
CREATE OR REPLACE FUNCTION public.headmount_envios_reclamar_avisos(p_limite integer DEFAULT 20)
RETURNS TABLE (
  id            uuid,
  tipo          text,
  nombre        text,
  cedula        text,
  telefono      text,
  shipping_mode text,
  direccion     text,
  estado        text,
  municipio     text,
  parroquia     text,
  oficina_zoom  text,
  supervisor    text
)
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH pendientes AS (
    SELECT h.id, h.aviso_pendiente AS tipo
      FROM public.headmount_envios h
     WHERE h.aviso_pendiente IS NOT NULL
     ORDER BY h.solicitado_at
     LIMIT GREATEST(p_limite, 0)
       FOR UPDATE SKIP LOCKED
  ), marcados AS (
    UPDATE public.headmount_envios h
       SET aviso_pendiente = NULL, aviso_error = NULL
      FROM pendientes p
     WHERE h.id = p.id
    RETURNING h.*, p.tipo
  )
  SELECT m.id, m.tipo, m.nombre, m.cedula, m.telefono, m.shipping_mode, m.direccion,
         m.estado, m.municipio, m.parroquia, m.oficina_zoom,
         public._headmount_envio_supervisor(m.recruit_id, m.solicitado_por)
    FROM marcados m;
$$;

REVOKE ALL ON FUNCTION public.headmount_envios_reclamar_avisos(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.headmount_envios_reclamar_avisos(integer) TO service_role;

-- -----------------------------------------------------------------------------
-- rpc_onboarding_decidir: la decision ahora guarda tambien el envio
-- -----------------------------------------------------------------------------
-- Se borra la firma de 3 argumentos: si convivieran las dos, PostgREST no sabria
-- cual llamar (PGRST203).
DROP FUNCTION IF EXISTS public.rpc_onboarding_decidir(uuid, text, text);

CREATE OR REPLACE FUNCTION public.rpc_onboarding_decidir(
  p_recruit_id    uuid,
  p_decision      text,
  p_shipping_mode text DEFAULT NULL,
  p_envio         jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid       uuid := auth.uid();
  v_is_admin  boolean;
  v_decision  text := lower(btrim(coalesce(p_decision, '')));
  v_shipping  text := NULLIF(lower(btrim(coalesce(p_shipping_mode, ''))), '');
  v_envio     public.headmount_envios%ROWTYPE;
  v_envio_id  uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'No autenticado';
  END IF;

  IF NOT public._onboarding_es_supervisor_o_admin() THEN
    RAISE EXCEPTION 'Solo supervisores y admins pueden aprobar';
  END IF;

  IF v_decision NOT IN ('enviar', 'vender', 'propio') THEN
    RAISE EXCEPTION 'Decision invalida: %', p_decision;
  END IF;

  IF v_decision = 'enviar' THEN
    IF v_shipping IS NULL OR v_shipping NOT IN ('cobro_destino', 'envio_pagado') THEN
      RAISE EXCEPTION 'Para enviar headmount hay que indicar el modo de envio';
    END IF;
  ELSE
    v_shipping := NULL;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.recruiters r WHERE r.id = v_uid AND r.role = 'admin'
  ) INTO v_is_admin;

  -- El recluta tiene que ser del equipo del supervisor (el admin pasa).
  IF NOT v_is_admin AND NOT EXISTS (
    SELECT 1
      FROM public.equipo_empowerlink e
     WHERE COALESCE(NULLIF(e.id::text, ''), e.participante_id::text) = p_recruit_id::text
       AND e.suppervisot_id::text = v_uid::text
  ) THEN
    RAISE EXCEPTION 'Ese recluta no pertenece a tu equipo';
  END IF;

  SELECT * INTO v_envio
    FROM public.headmount_envios h
   WHERE h.recruit_id = p_recruit_id
     FOR UPDATE;

  IF v_decision <> 'enviar' AND v_envio.estatus IN ('enviado', 'entregado') THEN
    RAISE EXCEPTION 'El headmount de esta persona ya fue enviado. Actualiza primero el envio en la seccion Envios.';
  END IF;

  INSERT INTO public.recruit_headmount_decision (
    recruit_id, decision, shipping_mode, decided_by, decided_at, updated_at
  )
  VALUES (p_recruit_id, v_decision, v_shipping, v_uid, now(), now())
  ON CONFLICT (recruit_id) DO UPDATE
     SET decision      = EXCLUDED.decision,
         shipping_mode = EXCLUDED.shipping_mode,
         decided_by    = EXCLUDED.decided_by,
         decided_at    = EXCLUDED.decided_at,
         updated_at    = now();

  IF v_decision = 'enviar' THEN
    -- Cada dato: lo que confirmo el supervisor; si no llego (portal anterior),
    -- lo que ya tenia el envio; si no, lo del registro.
    INSERT INTO public.headmount_envios AS h (
      recruit_id, shipping_mode, nombre, cedula, telefono, direccion, estado,
      municipio, parroquia, oficina_zoom, solicitado_por, aviso_pendiente
    )
    SELECT
      r.id,
      v_shipping,
      left(COALESCE(NULLIF(btrim(p_envio->>'nombre'), ''), NULLIF(v_envio.nombre, ''), r.full_name, ''), 200),
      left(COALESCE(NULLIF(btrim(p_envio->>'cedula'), ''), NULLIF(v_envio.cedula, ''), r.id_number, ''), 40),
      left(COALESCE(NULLIF(btrim(p_envio->>'telefono'), ''), NULLIF(v_envio.telefono, ''), r.whatsapp, ''), 40),
      left(COALESCE(NULLIF(btrim(p_envio->>'direccion'), ''), NULLIF(v_envio.direccion, ''), r.address, ''), 500),
      left(COALESCE(NULLIF(btrim(p_envio->>'estado'), ''), NULLIF(v_envio.estado, ''), r.estado, ''), 100),
      left(COALESCE(NULLIF(btrim(p_envio->>'municipio'), ''), NULLIF(v_envio.municipio, ''), r.municipio, ''), 100),
      left(COALESCE(NULLIF(btrim(p_envio->>'parroquia'), ''), NULLIF(v_envio.parroquia, ''), r.parroquia, ''), 100),
      left(COALESCE(NULLIF(btrim(p_envio->>'oficina_zoom'), ''), NULLIF(v_envio.oficina_zoom, ''), r.zoom_office, ''), 200),
      v_uid,
      -- Sin p_envio (portal anterior) no hay correo: los datos del registro
      -- pueden no ser los que el supervisor confirmo por WhatsApp.
      CASE WHEN p_envio IS NOT NULL THEN 'nuevo' END
    FROM public.recruits r
    WHERE r.id = p_recruit_id
    ON CONFLICT (recruit_id) DO UPDATE SET
      shipping_mode = EXCLUDED.shipping_mode,
      nombre        = EXCLUDED.nombre,
      cedula        = EXCLUDED.cedula,
      telefono      = EXCLUDED.telefono,
      direccion     = EXCLUDED.direccion,
      estado        = EXCLUDED.estado,
      municipio     = EXCLUDED.municipio,
      parroquia     = EXCLUDED.parroquia,
      oficina_zoom  = EXCLUDED.oficina_zoom,
      estatus       = CASE WHEN h.estatus = 'cancelado' THEN 'pendiente' ELSE h.estatus END,
      solicitado_por = CASE WHEN h.estatus = 'cancelado' THEN EXCLUDED.solicitado_por ELSE h.solicitado_por END,
      solicitado_at  = CASE WHEN h.estatus = 'cancelado' THEN now() ELSE h.solicitado_at END,
      aviso_pendiente = CASE
        WHEN p_envio IS NULL THEN CASE WHEN h.estatus <> 'cancelado' THEN h.aviso_pendiente END
        WHEN h.estatus = 'cancelado' THEN 'nuevo'
        WHEN h.estatus = 'pendiente' AND
             (h.shipping_mode, h.nombre, h.cedula, h.telefono, h.direccion, h.estado, h.municipio, h.parroquia, h.oficina_zoom)
             IS DISTINCT FROM
             (EXCLUDED.shipping_mode, EXCLUDED.nombre, EXCLUDED.cedula, EXCLUDED.telefono, EXCLUDED.direccion, EXCLUDED.estado, EXCLUDED.municipio, EXCLUDED.parroquia, EXCLUDED.oficina_zoom)
          THEN CASE WHEN h.aviso_enviado_at IS NULL THEN 'nuevo' ELSE 'actualizado' END
        ELSE h.aviso_pendiente
      END,
      aviso_error     = NULL,
      actualizado_por = v_uid,
      updated_at      = now()
    RETURNING h.id INTO v_envio_id;
  ELSE
    -- Ya no hay que enviarlo. Si operaciones ya recibio el correo, se le avisa.
    UPDATE public.headmount_envios h
       SET estatus = 'cancelado',
           aviso_pendiente = CASE WHEN h.aviso_enviado_at IS NOT NULL THEN 'cancelado' END,
           aviso_error = NULL,
           actualizado_por = v_uid,
           updated_at = now()
     WHERE h.recruit_id = p_recruit_id
       AND h.estatus = 'pendiente';
  END IF;

  -- "Ya tiene headmount" es el unico caso en que el roster ya puede decir que
  -- tiene equipo. En los otros dos el equipo se marca cuando llega.
  IF v_decision = 'propio' THEN
    UPDATE public.equipo_empowerlink e
       SET tiene_headmount = true
     WHERE COALESCE(NULLIF(e.id::text, ''), e.participante_id::text) = p_recruit_id::text;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'recruit_id', p_recruit_id,
    'decision', v_decision,
    'shipping_mode', v_shipping,
    'envio_id', v_envio_id
  );
END;
$$;

COMMENT ON FUNCTION public.rpc_onboarding_decidir(uuid, text, text, jsonb) IS
  'Registra la decision de headmount (enviar, vender o propio) y, si es enviar, los datos de entrega.';

REVOKE ALL ON FUNCTION public.rpc_onboarding_decidir(uuid, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_onboarding_decidir(uuid, text, text, jsonb) TO authenticated;

-- -----------------------------------------------------------------------------
-- rpc_onboarding_eliminar: ademas cancela un envio que aun no salio
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_onboarding_eliminar(p_recruit_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid      uuid := auth.uid();
  v_is_admin boolean;
  v_filas    integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'No autenticado';
  END IF;

  IF NOT public._onboarding_es_supervisor_o_admin() THEN
    RAISE EXCEPTION 'Solo supervisores y admins pueden eliminar';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.recruiters r WHERE r.id = v_uid AND r.role = 'admin'
  ) INTO v_is_admin;

  UPDATE public.equipo_empowerlink e
     SET inactivados = true,
         motivo_inactivacion = COALESCE(e.motivo_inactivacion, 'eliminado_onboarding')
   WHERE COALESCE(NULLIF(e.id::text, ''), e.participante_id::text) = p_recruit_id::text
     AND (v_is_admin OR e.suppervisot_id::text = v_uid::text)
     AND COALESCE(e.inactivados, false) = false;

  GET DIAGNOSTICS v_filas = ROW_COUNT;

  IF v_filas = 0 THEN
    RAISE EXCEPTION 'No se encontro a esa persona activa en el equipo';
  END IF;

  UPDATE public.headmount_envios h
     SET estatus = 'cancelado',
         aviso_pendiente = CASE WHEN h.aviso_enviado_at IS NOT NULL THEN 'cancelado' END,
         aviso_error = NULL,
         actualizado_por = v_uid,
         updated_at = now()
   WHERE h.recruit_id = p_recruit_id
     AND h.estatus = 'pendiente';

  RETURN jsonb_build_object('ok', true, 'inactivados', true, 'filas', v_filas);
END;
$$;

-- -----------------------------------------------------------------------------
-- RPC del portal
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.rpc_envios_list();

CREATE FUNCTION public.rpc_envios_list()
RETURNS TABLE (
  id               uuid,
  recruit_id       uuid,
  estatus          text,
  shipping_mode    text,
  nombre           text,
  cedula           text,
  telefono         text,
  direccion        text,
  estado           text,
  municipio        text,
  parroquia        text,
  oficina_zoom     text,
  guia             text,
  link_tracking    text,
  guia_pdf         text,
  estatus_pago     text,
  fecha_envio      date,
  comentario       text,
  solicitado_at    timestamptz,
  entregado_at     timestamptz,
  aviso_pendiente  text,
  aviso_enviado_at timestamptz,
  aviso_error      text,
  supervisor       text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'No autenticado';
  END IF;

  IF NOT public._onboarding_es_supervisor_o_admin() THEN
    RAISE EXCEPTION 'Solo supervisores y admins pueden ver los envios';
  END IF;

  RETURN QUERY
  SELECT h.id, h.recruit_id, h.estatus, h.shipping_mode, h.nombre, h.cedula, h.telefono,
         h.direccion, h.estado, h.municipio, h.parroquia, h.oficina_zoom, h.guia,
         h.link_tracking, h.guia_pdf, h.estatus_pago, h.fecha_envio, h.comentario,
         h.solicitado_at, h.entregado_at, h.aviso_pendiente, h.aviso_enviado_at, h.aviso_error,
         public._headmount_envio_supervisor(h.recruit_id, h.solicitado_por)
    FROM public.headmount_envios h
   WHERE public._headmount_envio_gestionable(h.recruit_id, h.solicitado_por)
   ORDER BY h.solicitado_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_envios_list() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_envios_list() TO authenticated;

CREATE OR REPLACE FUNCTION public.rpc_envio_actualizar(p_id uuid, p_cambios jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid     uuid := auth.uid();
  v_env     public.headmount_envios%ROWTYPE;
  v_estatus text;
  v_filas   integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'No autenticado';
  END IF;

  IF p_cambios IS NULL OR jsonb_typeof(p_cambios) <> 'object' THEN
    RAISE EXCEPTION 'Cambios invalidos';
  END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_object_keys(p_cambios) k
     WHERE k NOT IN ('estatus', 'shipping_mode', 'nombre', 'cedula', 'telefono', 'direccion',
                     'estado', 'municipio', 'parroquia', 'oficina_zoom', 'guia', 'link_tracking',
                     'guia_pdf', 'estatus_pago', 'fecha_envio', 'comentario', 'avisar')
  ) THEN
    RAISE EXCEPTION 'Campo no editable';
  END IF;

  IF COALESCE(p_cambios->>'link_tracking', '') <> '' AND p_cambios->>'link_tracking' !~* '^\s*https?://' THEN
    RAISE EXCEPTION 'El link de tracking debe empezar con http:// o https://';
  END IF;
  IF COALESCE(p_cambios->>'guia_pdf', '') <> '' AND p_cambios->>'guia_pdf' !~* '^\s*https?://' THEN
    RAISE EXCEPTION 'El link de la guia PDF debe empezar con http:// o https://';
  END IF;

  SELECT * INTO v_env FROM public.headmount_envios h WHERE h.id = p_id FOR UPDATE;

  IF v_env.id IS NULL
     OR NOT public._headmount_envio_gestionable(v_env.recruit_id, v_env.solicitado_por) THEN
    RAISE EXCEPTION 'Envio no encontrado';
  END IF;

  v_estatus := COALESCE(p_cambios->>'estatus', v_env.estatus);

  UPDATE public.headmount_envios h SET
    estatus       = v_estatus,
    shipping_mode = COALESCE(p_cambios->>'shipping_mode', h.shipping_mode),
    nombre        = COALESCE(left(btrim(p_cambios->>'nombre'), 200), h.nombre),
    cedula        = COALESCE(left(btrim(p_cambios->>'cedula'), 40), h.cedula),
    telefono      = COALESCE(left(btrim(p_cambios->>'telefono'), 40), h.telefono),
    direccion     = COALESCE(left(btrim(p_cambios->>'direccion'), 500), h.direccion),
    estado        = COALESCE(left(btrim(p_cambios->>'estado'), 100), h.estado),
    municipio     = COALESCE(left(btrim(p_cambios->>'municipio'), 100), h.municipio),
    parroquia     = COALESCE(left(btrim(p_cambios->>'parroquia'), 100), h.parroquia),
    oficina_zoom  = COALESCE(left(btrim(p_cambios->>'oficina_zoom'), 200), h.oficina_zoom),
    guia          = COALESCE(left(btrim(p_cambios->>'guia'), 60), h.guia),
    link_tracking = COALESCE(left(btrim(p_cambios->>'link_tracking'), 500), h.link_tracking),
    guia_pdf      = COALESCE(left(btrim(p_cambios->>'guia_pdf'), 500), h.guia_pdf),
    estatus_pago  = COALESCE(p_cambios->>'estatus_pago', h.estatus_pago),
    comentario    = COALESCE(left(btrim(p_cambios->>'comentario'), 1000), h.comentario),
    fecha_envio   = CASE
      WHEN p_cambios ? 'fecha_envio' THEN NULLIF(p_cambios->>'fecha_envio', '')::date
      WHEN v_estatus = 'enviado' AND h.fecha_envio IS NULL THEN (now() AT TIME ZONE 'America/Caracas')::date
      ELSE h.fecha_envio
    END,
    entregado_at  = CASE WHEN v_estatus = 'entregado' THEN COALESCE(h.entregado_at, now()) END,
    aviso_pendiente = CASE
      WHEN v_estatus = 'cancelado' AND h.estatus <> 'cancelado'
        THEN CASE WHEN h.aviso_enviado_at IS NOT NULL THEN 'cancelado' END
      WHEN v_estatus IN ('enviado', 'entregado') THEN NULL
      WHEN v_estatus = 'pendiente' AND (h.estatus = 'cancelado' OR p_cambios ? 'avisar')
        THEN CASE WHEN h.aviso_enviado_at IS NULL THEN 'nuevo' ELSE 'actualizado' END
      ELSE h.aviso_pendiente
    END,
    aviso_error     = CASE WHEN p_cambios ? 'avisar' OR v_estatus <> h.estatus THEN NULL ELSE h.aviso_error END,
    actualizado_por = v_uid,
    updated_at      = now()
  WHERE h.id = p_id;

  -- Entregado: el roster ya puede decir que tiene headmount. Si se corrige un
  -- "entregado" marcado por error, se deshace solo lo que hicimos nosotros.
  IF v_estatus = 'entregado' AND v_env.estatus <> 'entregado' THEN
    UPDATE public.equipo_empowerlink e
       SET tiene_headmount = true
     WHERE COALESCE(NULLIF(e.id::text, ''), e.participante_id::text) = v_env.recruit_id::text
       AND e.tiene_headmount IS NOT TRUE;
    GET DIAGNOSTICS v_filas = ROW_COUNT;
    UPDATE public.headmount_envios h SET marco_headmount = (v_filas > 0) WHERE h.id = p_id;
  ELSIF v_estatus <> 'entregado' AND v_env.marco_headmount THEN
    UPDATE public.equipo_empowerlink e
       SET tiene_headmount = false
     WHERE COALESCE(NULLIF(e.id::text, ''), e.participante_id::text) = v_env.recruit_id::text;
    UPDATE public.headmount_envios h SET marco_headmount = false WHERE h.id = p_id;
  END IF;

  RETURN jsonb_build_object('ok', true, 'id', p_id, 'estatus', v_estatus);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_envio_actualizar(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_envio_actualizar(uuid, jsonb) TO authenticated;

-- -----------------------------------------------------------------------------
-- Decisiones "enviar" anteriores a esta tabla (sin aviso por correo)
-- -----------------------------------------------------------------------------
INSERT INTO public.headmount_envios (
  recruit_id, shipping_mode, nombre, cedula, telefono, direccion, estado,
  municipio, parroquia, oficina_zoom, solicitado_por, solicitado_at
)
SELECT d.recruit_id, d.shipping_mode, COALESCE(r.full_name, ''), COALESCE(r.id_number, ''),
       COALESCE(r.whatsapp, ''), COALESCE(r.address, ''), COALESCE(r.estado, ''),
       COALESCE(r.municipio, ''), COALESCE(r.parroquia, ''), COALESCE(r.zoom_office, ''),
       d.decided_by, d.decided_at
  FROM public.recruit_headmount_decision d
  JOIN public.recruits r ON r.id = d.recruit_id
 WHERE d.decision = 'enviar'
ON CONFLICT (recruit_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- Vista para la hoja de calculo: mismas columnas, con los datos del envio
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.v_headmount_envios AS
SELECT
  d.id            AS decision_id,
  d.recruit_id,
  d.decision,
  d.shipping_mode,
  d.decided_at,
  COALESCE(NULLIF(h.nombre, ''), r.full_name)          AS full_name,
  COALESCE(NULLIF(h.cedula, ''), r.id_number)          AS id_number,
  COALESCE(NULLIF(h.telefono, ''), r.whatsapp)         AS whatsapp,
  COALESCE(NULLIF(h.direccion, ''), r.address)         AS address,
  COALESCE(NULLIF(h.estado, ''), r.estado)             AS estado,
  COALESCE(NULLIF(h.municipio, ''), r.municipio)       AS municipio,
  COALESCE(NULLIF(h.parroquia, ''), r.parroquia)       AS parroquia,
  COALESCE(NULLIF(h.oficina_zoom, ''), r.zoom_office)  AS zoom_office,
  h.estatus       AS estatus_envio,
  h.guia,
  h.link_tracking,
  h.fecha_envio,
  h.estatus_pago
FROM public.recruit_headmount_decision d
JOIN public.recruits r
  ON r.id = d.recruit_id
LEFT JOIN public.headmount_envios h
  ON h.recruit_id = d.recruit_id
WHERE d.decision IN ('enviar', 'vender');

REVOKE ALL ON public.v_headmount_envios FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.v_headmount_envios TO service_role;
