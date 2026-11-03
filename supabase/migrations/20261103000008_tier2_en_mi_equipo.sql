-- ============================================================================
-- Migration: Tier 2 aprobado en "Mi equipo" + credenciales de Minute
--
-- Problema:
--   Al aprobar una solicitud Tier 2 en Global, el worker agrega el correo al
--   roster de Train Them AI y crea la cuenta de Minute, pero el agente queda
--   solo en `equipo_tier2`. Las RPC de "Mi equipo" (get_equipo) y de la
--   seccion Global (get_equipo_global) solo leen `equipo_empowerlink`, asi
--   que el agente nunca aparece en el equipo del reclutador que lo registro.
--
-- Solucion:
--   * get_equipo() y get_equipo_global() incluyen, en modo lectura, las filas
--     Tier 2 completas y aprobadas, asociadas por `recruiter_id`.
--   * Se agrega `tiene_minute` para que el portal sepa si puede ofrecer el
--     boton de copiar credenciales.
--   * `tier2_minute_credentials()` devuelve correo y clave SOLO al reclutador
--     dueno de la solicitud (o a un supervisor/admin). `minute_credentials`
--     sigue sin RLS publica: el secreto nunca se expone en un SELECT directo.
--
-- Idempotente: se puede aplicar varias veces.
-- ============================================================================

CREATE INDEX IF NOT EXISTS equipo_tier2_recruiter_idx
  ON public.equipo_tier2 (recruiter_id);

-- ---------------------------------------------------------------------------
-- 1. Credenciales de Minute para el reclutador dueno / supervisor
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.tier2_minute_credentials(p_equipo_tier2_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_owner uuid;
  v_is_supervisor boolean;
  v_email text;
  v_password text;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_authenticated');
  END IF;

  SELECT t.recruiter_id INTO v_owner
  FROM public.equipo_tier2 t
  WHERE t.id = p_equipo_tier2_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.recruiters r
    WHERE r.id = v_uid AND r.role IN ('supervisor', 'admin')
  ) INTO v_is_supervisor;

  IF NOT coalesce(v_is_supervisor, false) AND v_owner IS DISTINCT FROM v_uid THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_allowed');
  END IF;

  SELECT m.email, m.password INTO v_email, v_password
  FROM public.minute_credentials m
  WHERE m.equipo_tier2_id = p_equipo_tier2_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'no_credentials');
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'email', v_email,
    'password', v_password
  );
END;
$$;

REVOKE ALL ON FUNCTION public.tier2_minute_credentials(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tier2_minute_credentials(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- 2. get_equipo(): "Mi equipo" del reclutador (Tier 1 + Tier 2 aprobado)
-- ---------------------------------------------------------------------------
-- Cambia el tipo de retorno (se agrega `tiene_minute`): CREATE OR REPLACE no
-- puede hacerlo, por eso DROP. El GRANT final es obligatorio.
DROP FUNCTION IF EXISTS public.get_equipo(text);

CREATE FUNCTION public.get_equipo(p_supervisor_id text)
RETURNS TABLE (
  nombre text,
  horas_aprobadas text,
  no_aprobadas text,
  supervisor text,
  flag text,
  participante_id text,
  tiene_headmount boolean,
  estado text,
  inactivados boolean,
  estado_devolucion_headmount text,
  guia_devolucion_headmount text,
  reingreso_recomendado boolean,
  comentario_reingreso text,
  motivo_inactivacion text,
  tiene_minute boolean
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT e.nombre,
         e.horas_aprobadas,
         e.no_aprobadas,
         e.supervisor::text,
         e.flag,
         e.participante_id::text,
         COALESCE(e.tiene_headmount, false),
         e.estado,
         COALESCE(e.inactivados, false),
         e.estado_devolucion_headmount,
         e.guia_devolucion_headmount,
         e.reingreso_recomendado,
         e.comentario_reingreso,
         e.motivo_inactivacion,
         false AS tiene_minute
  FROM public.equipo_empowerlink e
  WHERE e.suppervisot_id::text = p_supervisor_id
    AND COALESCE(e.origen, 'equipo') <> 'apply'

  UNION ALL

  SELECT COALESCE(t.full_name, t.email) AS nombre,
         t.horas_aprobadas,
         t.no_aprobadas,
         COALESCE(r.full_name, NULLIF(t.reclutador_alias, ''), t.supervisor, '')::text AS supervisor,
         t.flag,
         't2:' || t.id::text AS participante_id,
         COALESCE(t.headmount_propio, false) OR COALESCE(t.headmount_contract_signed, false) AS tiene_headmount,
         NULL::text AS estado,
         false AS inactivados,
         NULL::text AS estado_devolucion_headmount,
         NULL::text AS guia_devolucion_headmount,
         NULL::boolean AS reingreso_recomendado,
         NULL::text AS comentario_reingreso,
         NULL::text AS motivo_inactivacion,
         (m.equipo_tier2_id IS NOT NULL) AS tiene_minute
  FROM public.equipo_tier2 t
  LEFT JOIN public.recruiters r ON r.id = t.recruiter_id
  LEFT JOIN public.minute_credentials m ON m.equipo_tier2_id = t.id
  WHERE t.status = 'complete'
    AND t.aprobacion_status = 'aprobado'
    AND t.recruiter_id::text = p_supervisor_id;
$$;

GRANT EXECUTE ON FUNCTION public.get_equipo(text) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. get_equipo_global(): Global incluye el Tier 2 ya aprobado
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_equipo_global();

CREATE FUNCTION public.get_equipo_global()
RETURNS TABLE (
  nombre text,
  horas_aprobadas text,
  no_aprobadas text,
  supervisor text,
  flag text,
  suppervisot_id uuid,
  participante_id text,
  fuente text,
  created_at timestamptz,
  updated_at timestamptz,
  tiene_headmount boolean,
  justificacion text,
  justificacion_at timestamptz,
  justificacion_by uuid,
  estado text,
  inactivados boolean,
  estado_devolucion_headmount text,
  guia_devolucion_headmount text,
  reingreso_recomendado boolean,
  comentario_reingreso text,
  motivo_inactivacion text,
  tiene_minute boolean,
  es_tier2 boolean
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT nombre,
         horas_aprobadas,
         no_aprobadas,
         supervisor,
         flag,
         suppervisot_id,
         participante_id::text,
         fuente,
         created_at,
         updated_at,
         tiene_headmount,
         justificacion,
         justificacion_at,
         justificacion_by,
         estado,
         COALESCE(inactivados, false),
         estado_devolucion_headmount,
         guia_devolucion_headmount,
         reingreso_recomendado,
         comentario_reingreso,
         motivo_inactivacion,
         false AS tiene_minute,
         false AS es_tier2
  FROM public.equipo_empowerlink
  WHERE COALESCE(origen, 'equipo') <> 'apply'

  UNION ALL

  SELECT COALESCE(t.full_name, t.email) AS nombre,
         t.horas_aprobadas,
         t.no_aprobadas,
         COALESCE(r.full_name, NULLIF(t.reclutador_alias, ''), t.supervisor, '')::text AS supervisor,
         t.flag,
         t.recruiter_id AS suppervisot_id,
         't2:' || t.id::text AS participante_id,
         'Tier 2'::text AS fuente,
         t.created_at,
         t.updated_at,
         COALESCE(t.headmount_propio, false) OR COALESCE(t.headmount_contract_signed, false) AS tiene_headmount,
         NULL::text AS justificacion,
         NULL::timestamptz AS justificacion_at,
         NULL::uuid AS justificacion_by,
         NULL::text AS estado,
         false AS inactivados,
         NULL::text AS estado_devolucion_headmount,
         NULL::text AS guia_devolucion_headmount,
         NULL::boolean AS reingreso_recomendado,
         NULL::text AS comentario_reingreso,
         NULL::text AS motivo_inactivacion,
         (m.equipo_tier2_id IS NOT NULL) AS tiene_minute,
         true AS es_tier2
  FROM public.equipo_tier2 t
  LEFT JOIN public.recruiters r ON r.id = t.recruiter_id
  LEFT JOIN public.minute_credentials m ON m.equipo_tier2_id = t.id
  WHERE t.status = 'complete'
    AND t.aprobacion_status = 'aprobado';
$$;

GRANT EXECUTE ON FUNCTION public.get_equipo_global() TO authenticated;
