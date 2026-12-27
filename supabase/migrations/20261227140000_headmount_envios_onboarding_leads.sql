-- ============================================================================
-- headmount_envios acepta tambien las solicitudes de comodato del registro
-- (onboarding_leads), ademas de los reclutas de EmpowerLink.
-- ----------------------------------------------------------------------------
-- Cada envio tiene exactamente un origen:
--   recruit_id          -> flujo EmpowerLink (rpc_onboarding_decidir)
--   onboarding_lead_id  -> comodato del registro (onboarding_decidir)
-- Las funciones de permisos (_headmount_envio_gestionable / _supervisor) usan
-- solicitado_por, asi que sirven para los dos origenes sin cambios.
-- Idempotente.
-- ============================================================================

ALTER TABLE public.headmount_envios ALTER COLUMN recruit_id DROP NOT NULL;

ALTER TABLE public.headmount_envios
  ADD COLUMN IF NOT EXISTS onboarding_lead_id uuid UNIQUE
    REFERENCES public.onboarding_leads (id) ON DELETE CASCADE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'headmount_envios_origen_unico'
  ) THEN
    ALTER TABLE public.headmount_envios
      ADD CONSTRAINT headmount_envios_origen_unico
      CHECK ((recruit_id IS NULL) <> (onboarding_lead_id IS NULL));
  END IF;
END $$;

COMMENT ON COLUMN public.headmount_envios.onboarding_lead_id IS
  'Solicitud de comodato del registro (onboarding_leads). Null si el envio viene de un recluta.';

-- ----------------------------------------------------------------------------
-- Decision del supervisor sobre una solicitud de comodato.
--   aprobar   -> estado aprobado + envio pendiente (avisa por correo)
--   descartar -> estado rechazado + cancela el envio si aun no salio
-- Solo el supervisor que la tomo (o admin). Reemplaza la version de 3 argumentos.
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.onboarding_decidir(uuid, text, text);

CREATE OR REPLACE FUNCTION public.onboarding_decidir(
  p_lead_id  uuid,
  p_accion   text,
  p_shipping text DEFAULT NULL,
  p_envio    jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid       uuid := auth.uid();
  v_accion    text := lower(btrim(coalesce(p_accion, '')));
  v_shipping  text := nullif(lower(btrim(coalesce(p_shipping, ''))), '');
  v_es_admin  boolean;
  l           public.onboarding_leads%ROWTYPE;
  v_env       public.headmount_envios%ROWTYPE;
  v_envio_id  uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'No autenticado';
  END IF;

  IF NOT public.onboarding_es_equipo(v_uid) THEN
    RAISE EXCEPTION 'no autorizado';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.recruiters r
     WHERE r.id = v_uid AND r.role IN ('admin', 'super_admin', 'director', 'gerente')
  ) INTO v_es_admin;

  SELECT * INTO l FROM public.onboarding_leads WHERE id = p_lead_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'lead no encontrado';
  END IF;

  IF l.headmount_choice IS DISTINCT FROM 'comodato' THEN
    RAISE EXCEPTION 'la solicitud no es de comodato';
  END IF;

  IF l.supervisor_id IS NULL THEN
    RAISE EXCEPTION 'primero toma la solicitud del pool';
  END IF;

  IF l.supervisor_id <> v_uid::text AND NOT v_es_admin THEN
    RAISE EXCEPTION 'la solicitud esta asignada a otro supervisor';
  END IF;

  SELECT * INTO v_env FROM public.headmount_envios h WHERE h.onboarding_lead_id = l.id FOR UPDATE;

  IF v_accion = 'aprobar' THEN
    IF v_shipping IS NULL OR v_shipping NOT IN ('cobro_destino', 'envio_pagado') THEN
      RAISE EXCEPTION 'Para enviar headmount hay que indicar el modo de envio';
    END IF;

    IF v_env.estatus IN ('enviado', 'entregado') THEN
      RAISE EXCEPTION 'El headmount de esta solicitud ya fue enviado. Actualiza el envio en la seccion Envios.';
    END IF;

    IF coalesce(btrim(p_envio->>'direccion'), '') = ''
       OR coalesce(btrim(p_envio->>'telefono'), '') = ''
       OR coalesce(btrim(p_envio->>'estado'), '') = '' THEN
      RAISE EXCEPTION 'Faltan datos de entrega: direccion, telefono y estado';
    END IF;

    UPDATE public.onboarding_leads
       SET estado = 'aprobado',
           shipping_mode = v_shipping,
           decidido_at = now(),
           decidido_por = v_uid::text,
           actualizado_at = now()
     WHERE id = l.id;

    INSERT INTO public.headmount_envios AS h (
      onboarding_lead_id, shipping_mode, nombre, cedula, telefono, direccion, estado,
      municipio, parroquia, oficina_zoom, solicitado_por, aviso_pendiente
    )
    VALUES (
      l.id,
      v_shipping,
      left(coalesce(nullif(btrim(p_envio->>'nombre'), ''), l.nombre, ''), 200),
      left(coalesce(nullif(btrim(p_envio->>'cedula'), ''), l.cedula, ''), 40),
      left(btrim(p_envio->>'telefono'), 40),
      left(btrim(p_envio->>'direccion'), 500),
      left(btrim(p_envio->>'estado'), 100),
      left(coalesce(btrim(p_envio->>'municipio'), ''), 100),
      left(coalesce(btrim(p_envio->>'parroquia'), ''), 100),
      left(coalesce(nullif(btrim(p_envio->>'oficina_zoom'), ''), l.oficina->>'oficina', ''), 200),
      v_uid,
      'nuevo'
    )
    ON CONFLICT (onboarding_lead_id) DO UPDATE SET
      estatus         = 'pendiente',
      shipping_mode   = EXCLUDED.shipping_mode,
      nombre          = EXCLUDED.nombre,
      cedula          = EXCLUDED.cedula,
      telefono        = EXCLUDED.telefono,
      direccion       = EXCLUDED.direccion,
      estado          = EXCLUDED.estado,
      municipio       = EXCLUDED.municipio,
      parroquia       = EXCLUDED.parroquia,
      oficina_zoom    = EXCLUDED.oficina_zoom,
      solicitado_por  = EXCLUDED.solicitado_por,
      solicitado_at   = CASE WHEN h.estatus = 'cancelado' THEN now() ELSE h.solicitado_at END,
      aviso_pendiente = CASE WHEN h.aviso_enviado_at IS NULL THEN 'nuevo' ELSE 'actualizado' END,
      aviso_error     = NULL,
      actualizado_por = v_uid,
      updated_at      = now()
    RETURNING h.id INTO v_envio_id;

    RETURN jsonb_build_object('ok', true, 'estado', 'aprobado', 'envio_id', v_envio_id);
  ELSIF v_accion = 'descartar' THEN
    UPDATE public.onboarding_leads
       SET estado = 'rechazado',
           shipping_mode = NULL,
           decidido_at = now(),
           decidido_por = v_uid::text,
           actualizado_at = now()
     WHERE id = l.id;

    IF v_env.id IS NOT NULL AND v_env.estatus = 'pendiente' THEN
      UPDATE public.headmount_envios h
         SET estatus = 'cancelado',
             aviso_pendiente = CASE WHEN h.aviso_enviado_at IS NOT NULL THEN 'cancelado' END,
             aviso_error = NULL,
             actualizado_por = v_uid,
             updated_at = now()
       WHERE h.id = v_env.id;
    END IF;

    RETURN jsonb_build_object('ok', true, 'estado', 'rechazado');
  END IF;

  RAISE EXCEPTION 'accion invalida';
END;
$$;

REVOKE ALL ON FUNCTION public.onboarding_decidir(uuid, text, text, jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.onboarding_decidir(uuid, text, text, jsonb) TO authenticated;
