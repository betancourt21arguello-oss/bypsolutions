-- ============================================================================
-- Migration: pendiente_aprobar_tier2
--
-- El formulario /aitrainer/registro NO agrega ya al candidato al roster de
-- Train Them AI. Al cerrar (tier2_finalize) la solicitud se encola en
-- `pendiente_aprobar_tier2` y espera aprobacion de un supervisor desde el
-- portal (seccion Global). La Edge Function `tier2-approve` es la unica que:
--   1. agrega el correo al roster de TTAI,
--   2. crea la cuenta de Minute con clave generada,
--   3. guarda el correo y la clave en `minute_credentials` (solo service role).
--
-- Idempotente: se puede aplicar varias veces.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Columna de aprobacion en equipo_tier2
-- ---------------------------------------------------------------------------
ALTER TABLE public.equipo_tier2
  ADD COLUMN IF NOT EXISTS aprobacion_status text;

-- ---------------------------------------------------------------------------
-- 1.b Credenciales de Minute (solo service role)
-- ---------------------------------------------------------------------------
-- Deliberadamente SIN politicas RLS para anon/authenticated: ni el portal ni
-- el formulario pueden leer la clave. Solo la Edge Function (service role) la
-- escribe y la usa.
CREATE TABLE IF NOT EXISTS public.minute_credentials (
  equipo_tier2_id uuid PRIMARY KEY
    REFERENCES public.equipo_tier2(id) ON DELETE CASCADE,
  email text NOT NULL,
  password text NOT NULL,
  created_at timestamptz,
  error text
);

ALTER TABLE public.minute_credentials ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- 2. Tabla de pendientes
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pendiente_aprobar_tier2 (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  equipo_tier2_id uuid NOT NULL UNIQUE
    REFERENCES public.equipo_tier2(id) ON DELETE CASCADE,
  nombre text,
  whatsapp text,
  fuente text,
  email text,
  estado text NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente','aprobado','rechazado','error')),
  roster_status text,
  minute_status text,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  actualizado_at timestamptz NOT NULL DEFAULT now(),
  aprobado_at timestamptz,
  aprobado_por uuid
);

COMMENT ON TABLE public.pendiente_aprobar_tier2 IS
  'Solicitudes Tier 2 completas esperando aprobacion de un supervisor.';
COMMENT ON COLUMN public.pendiente_aprobar_tier2.fuente IS
  'Origen visible en el portal: alias del reclutador, supervisor o "registro".';

CREATE INDEX IF NOT EXISTS pendiente_aprobar_tier2_estado_idx
  ON public.pendiente_aprobar_tier2 (estado, created_at);

CREATE OR REPLACE FUNCTION public.trg_pendiente_aprobar_tier2_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.actualizado_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS pendiente_aprobar_tier2_updated_at ON public.pendiente_aprobar_tier2;
CREATE TRIGGER pendiente_aprobar_tier2_updated_at
  BEFORE UPDATE ON public.pendiente_aprobar_tier2
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_pendiente_aprobar_tier2_updated_at();

-- ---------------------------------------------------------------------------
-- 3. RLS
-- ---------------------------------------------------------------------------
ALTER TABLE public.pendiente_aprobar_tier2 ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pendiente_aprobar_tier2_select_supervisor
  ON public.pendiente_aprobar_tier2;
CREATE POLICY pendiente_aprobar_tier2_select_supervisor
  ON public.pendiente_aprobar_tier2
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.recruiters r
      WHERE r.id = auth.uid() AND r.role = 'supervisor'
    )
  );

REVOKE ALL ON public.pendiente_aprobar_tier2 FROM anon;
GRANT SELECT ON public.pendiente_aprobar_tier2 TO authenticated;

-- Credenciales de Minute: nadie salvo service role.
REVOKE ALL ON public.minute_credentials FROM anon, authenticated;
GRANT ALL ON public.minute_credentials TO service_role;

-- ---------------------------------------------------------------------------
-- 4. tier2_finalize: encolar en pendientes en lugar de completar directo
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.tier2_finalize(p_id uuid, p_token uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.equipo_tier2%ROWTYPE;
  v_fuente text;
BEGIN
  SELECT * INTO v_row
  FROM public.equipo_tier2
  WHERE id = p_id AND form_token = p_token
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_or_locked');
  END IF;
  IF v_row.status <> 'incomplete' THEN
    RETURN jsonb_build_object('ok', true, 'already', true, 'status', v_row.status);
  END IF;

  IF NOT (v_row.headmount_propio OR v_row.headmount_contract_signed) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'missing_headmount');
  END IF;
  IF NOT v_row.agreement_signed THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'missing_agreement');
  END IF;
  IF NOT coalesce(v_row.payment_skipped, false)
     AND (
       nullif(btrim(coalesce(v_row.binance_id, '')), '') IS NULL
       OR coalesce(v_row.usdt_wallet, '') !~ '^0x[a-fA-F0-9]{40}$'
     ) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'missing_payment');
  END IF;
  IF nullif(btrim(coalesce(v_row.full_name, '')), '') IS NULL
     OR nullif(btrim(coalesce(v_row.whatsapp, '')), '') IS NULL
     OR nullif(btrim(coalesce(v_row.address, '')), '') IS NULL
     OR nullif(btrim(coalesce(v_row.estado, '')), '') IS NULL
     OR nullif(btrim(coalesce(v_row.municipio, '')), '') IS NULL
     OR nullif(btrim(coalesce(v_row.parroquia, '')), '') IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'missing_personal_data');
  END IF;
  IF coalesce(v_row.environment_type, '') = 'commercial'
     AND nullif(btrim(coalesce(v_row.business_name, '')), '') IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'missing_business_name');
  END IF;
  IF NOT v_row.headmount_propio
     AND nullif(btrim(coalesce(v_row.zoom_office, '')), '') IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'missing_zoom_office');
  END IF;

  UPDATE public.equipo_tier2
     SET status = 'complete',
         submitted_at = now(),
         aprobacion_status = coalesce(aprobacion_status, 'pendiente')
   WHERE id = v_row.id;

  v_fuente := coalesce(
    nullif(btrim(coalesce(v_row.reclutador_alias, '')), ''),
    nullif(btrim(coalesce(v_row.supervisor, '')), ''),
    'registro'
  );

  INSERT INTO public.pendiente_aprobar_tier2 (
    equipo_tier2_id, nombre, whatsapp, fuente, email, estado
  ) VALUES (
    v_row.id, v_row.full_name, v_row.whatsapp, v_fuente, v_row.email, 'pendiente'
  )
  ON CONFLICT (equipo_tier2_id) DO NOTHING;

  RETURN jsonb_build_object('ok', true, 'status', 'pendiente_aprobar');
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. RPCs de la seccion Global
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.pendientes_tier2_list()
RETURNS SETOF public.pendiente_aprobar_tier2
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.recruiters r
    WHERE r.id = auth.uid() AND r.role = 'supervisor'
  ) THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT * FROM public.pendiente_aprobar_tier2
  WHERE estado = 'pendiente'
  ORDER BY created_at ASC;
END;
$$;

CREATE OR REPLACE FUNCTION public.pendientes_tier2_eliminar(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_equipo uuid;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.recruiters r
    WHERE r.id = auth.uid() AND r.role = 'supervisor'
  ) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_supervisor');
  END IF;

  SELECT equipo_tier2_id INTO v_equipo
  FROM public.pendiente_aprobar_tier2
  WHERE id = p_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
  END IF;

  DELETE FROM public.pendiente_aprobar_tier2 WHERE id = p_id;
  DELETE FROM public.equipo_tier2 WHERE id = v_equipo;

  RETURN jsonb_build_object('ok', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.pendientes_tier2_list() TO authenticated;
GRANT EXECUTE ON FUNCTION public.pendientes_tier2_eliminar(uuid) TO authenticated;
