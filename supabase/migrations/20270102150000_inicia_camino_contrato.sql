-- ============================================================================
-- Inicia · camino como fuente de verdad del contrato + alta de Minute por el
-- propio agente (self-service) + semilla de recruit para OVERCLOCK.
--
-- Problemas que resuelve (auditoría 02-ene):
--   1) `onboarding_leads` no guardaba el camino: el enlace de contrato de la app
--      dependía de `minute_org`, y `minute_org` SOLO se escribe cuando el
--      supervisor crea la cuenta (onboarding_registrar_minute). En un cierre
--      zero-touch quedaba NULL -> la app no mostraba "Firmar contrato".
--   2) `contratoPara()` (functions/aitrainer/app/api) comparaba contra
--      'fieldmotion' y 'ttai', pero los tipos reales de `minute-orgs` son
--      'fieldmotion-residential' y 'ttai-residential': el enlace nunca aparecía
--      para STRIKER ni para VANGUARDIA.
--   3) La creación de la cuenta de Minute vivía en el portal del supervisor,
--      exponiendo la clave del agente a terceros y bloqueando el alta en un paso
--      humano. Aquí se abre un camino self-service desde la app del agente.
--
-- Diseño (una sola fuente de verdad = onboarding_leads.camino):
--   vanguardia -> minute-orgs.type 'ttai-residential'        -> /aitrainer/registro/
--   striker    -> minute-orgs.type 'fieldmotion-residential'  -> /aitrainer/vincular/
--   overclock  -> minute-orgs.type 'empowerlink'             -> portal EmpowerLink
--
-- Todo lo nuevo es SECURITY DEFINER y solo lo ejecuta service_role (las Edge
-- Functions y la API de la app con la clave de servicio).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) Camino del lead de onboarding (mismos valores que formulario-aitrainer).
-- ----------------------------------------------------------------------------
ALTER TABLE public.onboarding_leads
  ADD COLUMN IF NOT EXISTS camino text;

ALTER TABLE public.onboarding_leads
  DROP CONSTRAINT IF EXISTS onboarding_leads_camino_check;

ALTER TABLE public.onboarding_leads
  ADD CONSTRAINT onboarding_leads_camino_check
  CHECK (camino IS NULL OR camino IN ('vanguardia', 'overclock', 'striker'));

CREATE INDEX IF NOT EXISTS idx_onboarding_leads_camino
  ON public.onboarding_leads (camino);

-- ----------------------------------------------------------------------------
-- 2) Helpers internos: única equivalencia camino -> org de Minute.
--    (Antes estaba duplicada en la Edge Function minute-account-create.)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._org_type_por_camino(p_camino text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE lower(btrim(coalesce(p_camino, '')))
    WHEN 'vanguardia' THEN 'ttai-residential'
    WHEN 'overclock'  THEN 'empowerlink'
    WHEN 'striker'    THEN 'fieldmotion-residential'
    ELSE NULL
  END;
$$;

CREATE OR REPLACE FUNCTION public._minute_org_por_camino(p_camino text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT m.org
    FROM public."minute-orgs" m
   WHERE m.type = public._org_type_por_camino(p_camino)
   ORDER BY m.org
   LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public._org_type_por_camino(text) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public._minute_org_por_camino(text) FROM public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3) onboarding_guardar_paso: guarda el camino. Versión viva + columna camino;
--    conserva el resto del comportamiento (vault para la clave, estados cierre).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.onboarding_guardar_paso(
  p_token text,
  p_paso text,
  p_datos jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.onboarding_leads%ROWTYPE;
  v_camino text := lower(btrim(coalesce(p_datos->>'camino', '')));
BEGIN
  IF p_paso NOT IN ('email', 'device', 'details', 'entorno', 'popup', 'creando', 'headmount', 'comprar', 'comodato', 'revision') THEN
    RAISE EXCEPTION 'paso_invalido';
  END IF;
  IF v_camino NOT IN ('vanguardia', 'overclock', 'striker') THEN
    v_camino := NULL;
  END IF;

  SELECT * INTO v_row FROM public.onboarding_leads l WHERE l.token = p_token FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'token_invalido';
  END IF;
  IF v_row.estado IN ('revision', 'aprobado', 'activo', 'rechazado', 'eliminado') THEN
    -- Cerrado: solo se fija el camino si nunca se guardó (reaseguro de un envío
    -- que llegó a 'revision'/'activo' sin camino).
    IF v_camino IS NOT NULL AND v_row.camino IS NULL THEN
      UPDATE public.onboarding_leads l
         SET camino = v_camino, actualizado_at = now()
       WHERE l.id = v_row.id;
    END IF;
    RETURN jsonb_build_object('ok', true, 'paso', v_row.paso, 'estado', v_row.estado);
  END IF;

  UPDATE public.onboarding_leads l
     SET nombre = COALESCE(NULLIF(btrim(p_datos->>'nombre'), ''), l.nombre),
         telefono = COALESCE(NULLIF(btrim(p_datos->>'telefono'), ''), l.telefono),
         fecha_nacimiento = COALESCE(NULLIF(p_datos->>'fechaNacimiento', '')::date, l.fecha_nacimiento),
         referido_por = COALESCE(NULLIF(btrim(p_datos->>'referidoPor'), ''), l.referido_por),
         equipo = COALESCE(NULLIF(p_datos->>'equipo', ''), l.equipo),
         equipo_verificacion = COALESCE(NULLIF(p_datos->>'equipoVerificacion', ''), l.equipo_verificacion),
         entorno = COALESCE(NULLIF(p_datos->>'entorno', ''), l.entorno),
         camino = COALESCE(v_camino, l.camino),
         paso = p_paso,
         actualizado_at = now()
   WHERE l.id = v_row.id
   RETURNING * INTO v_row;

  PERFORM public._onboarding_guardar_clave(v_row.id, p_datos->>'minutePassword');

  RETURN jsonb_build_object('ok', true, 'paso', v_row.paso, 'estado', v_row.estado);
END;
$$;

REVOKE ALL ON FUNCTION public.onboarding_guardar_paso(text, text, jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.onboarding_guardar_paso(text, text, jsonb) TO service_role;

-- ----------------------------------------------------------------------------
-- 4) Backfill: camino conocido (desde la fila del cuestionario) y minute_org de
--    los zero-touch históricos, para que su botón de contrato exista hoy.
-- ----------------------------------------------------------------------------
WITH q AS (
  SELECT DISTINCT ON (lower(btrim(l.email))) l.email, lower(btrim(f.camino)) AS camino
    FROM public.onboarding_leads l
    JOIN public."formulario-aitrainer" f
      ON lower(btrim(f.email)) = lower(btrim(l.email))
   WHERE l.camino IS NULL
     AND lower(btrim(f.camino)) IN ('vanguardia', 'overclock', 'striker')
   ORDER BY lower(btrim(l.email)), f.created_at DESC
)
UPDATE public.onboarding_leads l
   SET camino = q.camino
  FROM q
 WHERE lower(btrim(l.email)) = q.email
   AND l.camino IS NULL;

UPDATE public.onboarding_leads l
   SET minute_org = public._minute_org_por_camino(l.camino),
       actualizado_at = now()
 WHERE l.minute_org IS NULL
   AND l.minute_created_at IS NOT NULL
   AND l.camino IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 5) Enlace de contrato del agente. Antes devolvía 5 columnas y dependía solo de
--    minute_org; ahora devuelve el estado completo del cierre (camino,
--    zero-touch, credenciales listas, reclutador) y la firma detectada con
--    evidencia real en las tablas de cada flujo (para que la app sepa cuándo
--    desbloquearse). Cambia la firma de retorno, así que requiere DROP.
--
--    Evidencia de firma por camino:
--      striker    -> onboarding_fieldmotion (invitación creada por /vincular)
--      overclock  -> recruits.empowerlink_account_created_at (alta en EmpowerLink)
--      vanguardia -> equipo_tier2.agreement_signed_at (acuerdo firmado en /registro)
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.onboarding_contrato_por_email(text);

CREATE OR REPLACE FUNCTION public.onboarding_contrato_por_email(p_email text)
RETURNS TABLE (
  lead_id uuid,
  nombre text,
  email text,
  camino text,
  estado text,
  minute_org text,
  org_type text,
  supervisor_alias text,
  reclutador text,
  contrato_firmado_at timestamptz,
  minute_listo boolean,
  zero_touch boolean,
  headmount_choice text,
  registrado boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH q AS (
    SELECT l.id, l.nombre, l.email, l.camino, l.estado, l.supervisor_id,
           coalesce(nullif(btrim(l.minute_org), ''),
                    public._minute_org_por_camino(l.camino)) AS org_resuelta,
           (
             SELECT r.alias
             FROM public.recruiters r
             WHERE r.id::text = l.supervisor_id
             LIMIT 1
           ) AS alias_supervisor,
           l.contrato_firmado_at, l.minute_created_at, l.activado_por,
           l.headmount_choice, l.creado_at
      FROM public.onboarding_leads l
     WHERE lower(btrim(coalesce(nullif(l.minute_email, ''), l.email))) = lower(btrim(coalesce(p_email, '')))
       AND l.estado <> 'eliminado'
  )
  SELECT q.id,
         q.nombre,
         q.email,
         q.camino,
         q.estado,
         q.org_resuelta,
         lower(btrim(m.type)),
         q.alias_supervisor,
         -- Reclutador del enlace: el supervisor asignado; si no lo hay
         -- (zero-touch), el equipo por defecto del programa.
         CASE
           WHEN nullif(btrim(coalesce(q.alias_supervisor, '')), '') IS NOT NULL
             THEN lower(btrim(q.alias_supervisor))
           WHEN q.supervisor_id IS NULL THEN 'daniela'
           ELSE NULL
         END,
         coalesce(q.contrato_firmado_at, ev.firmado_en),
         q.minute_created_at IS NOT NULL,
         coalesce(q.activado_por, '') = 'zero-touch',
         q.headmount_choice,
         true
    FROM q
    LEFT JOIN public."minute-orgs" m ON m.org = q.org_resuelta
    LEFT JOIN LATERAL (
      SELECT CASE q.camino
        WHEN 'striker' THEN (
          SELECT max(f.updated_at)
            FROM public.onboarding_fieldmotion f
           WHERE lower(btrim(f.email)) = lower(btrim(q.email))
             AND f.estado IN ('invitado', 'activo', 'activado')
        )
        WHEN 'overclock' THEN (
          SELECT max(r.empowerlink_account_created_at)
            FROM public.recruits r
           WHERE lower(btrim(r.email)) = lower(btrim(q.email))
             AND r.empowerlink_account_created_at IS NOT NULL
        )
        WHEN 'vanguardia' THEN (
          SELECT max(t.agreement_signed_at)
            FROM public.equipo_tier2 t
           WHERE lower(btrim(t.email)) = lower(btrim(q.email))
             AND t.agreement_signed = true
        )
        ELSE NULL
      END AS firmado_en
    ) ev ON true
   ORDER BY q.creado_at DESC
   LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.onboarding_contrato_por_email(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.onboarding_contrato_por_email(text) TO service_role;

-- ----------------------------------------------------------------------------
-- 6) Self-service del agente: lo necesario para crear SU cuenta de Minute desde
--    la app, sin pasar por el supervisor. Solo para casos ya resueltos a favor
--    del agente ('revision' no: todavía no tiene derecho). La clave viaja única
--    mente entre la Pages Function (service role) y las RPCs.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.onboarding_minute_clave_por_email(p_email text)
RETURNS TABLE (
  lead_id uuid,
  token text,
  nombre text,
  email text,
  clave text,
  org text,
  camino text,
  estado text,
  minute_listo boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, vault
AS $$
  SELECT l.id,
         l.token,
         l.nombre,
         coalesce(nullif(btrim(l.minute_email), ''), l.email),
         public._onboarding_leer_clave(l.id),
         coalesce(nullif(btrim(l.minute_org), ''), public._minute_org_por_camino(l.camino)),
         l.camino,
         l.estado,
         l.minute_created_at IS NOT NULL
    FROM public.onboarding_leads l
   WHERE lower(btrim(coalesce(nullif(l.minute_email, ''), l.email))) = lower(btrim(coalesce(p_email, '')))
     AND l.estado IN ('aprobado', 'activo')
   ORDER BY l.creado_at DESC
   LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.onboarding_minute_clave_por_email(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.onboarding_minute_clave_por_email(text) TO service_role;

-- Guarda credenciales de Minute SIN tocar el estado (onboarding_save_minute
-- devuelve el lead a 'headmount_pregunta', lo que sacaría del pool a un lead ya
-- enviado: nunca usarlo después del envío).
CREATE OR REPLACE FUNCTION public.onboarding_guardar_minute_por_email(
  p_email text,
  p_password text,
  p_org text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault
AS $$
DECLARE
  v_lead public.onboarding_leads%ROWTYPE;
  v_clave text := nullif(coalesce(p_password, ''), '');
BEGIN
  IF v_clave IS NULL THEN
    RAISE EXCEPTION 'clave_requerida';
  END IF;

  SELECT * INTO v_lead
    FROM public.onboarding_leads l
   WHERE lower(btrim(coalesce(nullif(l.minute_email, ''), l.email))) = lower(btrim(coalesce(p_email, '')))
     AND l.estado IN ('revision', 'aprobado', 'activo')
   ORDER BY l.creado_at DESC
   LIMIT 1
     FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'lead_no_encontrado';
  END IF;

  UPDATE public.onboarding_leads l
     SET minute_email = lower(btrim(coalesce(l.email, p_email))),
         minute_org = coalesce(nullif(btrim(coalesce(p_org, '')), ''), l.minute_org),
         minute_created_at = coalesce(l.minute_created_at, now()),
         minute_error = null,
         actualizado_at = now()
   WHERE l.id = v_lead.id;

  PERFORM public._onboarding_guardar_clave(v_lead.id, v_clave);

  RETURN jsonb_build_object('ok', true, 'lead_id', v_lead.id, 'email', lower(btrim(v_lead.email)));
END;
$$;

REVOKE ALL ON FUNCTION public.onboarding_guardar_minute_por_email(text, text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.onboarding_guardar_minute_por_email(text, text, text) TO service_role;

-- ----------------------------------------------------------------------------
-- 7) OVERCLOCK: sembrar la fila de `recruits` con los datos YA recogidos en
--    Inicia, para que la Edge Function `empowerlink-register` cree la cuenta de
--    EmpowerLink sin que el agente vuelva a escribir nada. Reutiliza los mismos
--    RPCs que usa /aitrainer/apply (no se duplica la lógica del alta).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.onboarding_recruit_seed(
  p_email text,
  p_reclutador text DEFAULT 'daniela'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lead public.onboarding_leads%ROWTYPE;
  v_id_number text;
  v_recruit uuid;
  v_recruiter uuid;
  v_whatsapp text;
  v_direccion text;
  v_existente record;
  v_nuevo boolean;
BEGIN
  SELECT * INTO v_lead
    FROM public.onboarding_leads l
   WHERE lower(btrim(coalesce(nullif(l.minute_email, ''), l.email))) = lower(btrim(coalesce(p_email, '')))
     AND l.estado IN ('revision', 'aprobado', 'activo')
   ORDER BY l.creado_at DESC
   LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'lead_no_encontrado';
  END IF;
  IF v_lead.cedula IS NULL OR length(btrim(v_lead.cedula)) < 6 THEN
    RAISE EXCEPTION 'cedula_requerida';
  END IF;

  v_id_number := upper(coalesce(nullif(btrim(v_lead.nacionalidad), ''), 'V')) || '-' || btrim(v_lead.cedula);

  SELECT r.id INTO v_recruiter
    FROM public.recruiters r
   WHERE lower(btrim(coalesce(nullif(r.alias, ''), r.full_name))) = lower(btrim(coalesce(p_reclutador, 'daniela')))
   LIMIT 1;

  v_recruit := public.create_recruit_initial(
    v_id_number,
    lower(btrim(v_lead.email)),
    v_recruiter,
    NULL,
    coalesce(nullif(btrim(p_reclutador), ''), 'daniela')
  );

  -- update_recruit_personal_data sobrescribe con NULL: solo se usa cuando la
  -- fila no tenia datos (asi no borra una postulacion hecha antes por apply).
  SELECT full_name, coalesce(nullif(address, ''), '') AS address
    INTO v_existente
    FROM public.recruits
   WHERE id = v_recruit;
  v_nuevo := v_existente.full_name IS NULL AND coalesce(v_existente.address, '') = '';

  IF v_nuevo THEN
    v_whatsapp := coalesce(nullif(btrim(v_lead.telefono), ''), '');
    IF v_whatsapp <> '' AND v_whatsapp !~ '^\+' THEN
      v_whatsapp := '+58' || regexp_replace(v_whatsapp, '\D', '', 'g');
    END IF;

    v_direccion := coalesce(
      nullif(btrim(coalesce(v_lead.oficina->>'direccion', '')), ''),
      nullif(btrim(coalesce(v_lead.oficina->>'nombre', '')), '')
    );

    PERFORM public.update_recruit_personal_data(
      v_recruit,
      v_lead.nombre,
      v_lead.fecha_nacimiento,
      true,                                   -- el gate de Inicia ya validó 18+
      coalesce(v_direccion, ''),
      coalesce(nullif(btrim(coalesce(v_lead.oficina->>'estado', '')), ''), ''),
      coalesce(nullif(btrim(coalesce(v_lead.oficina->>'ciudad', '')), ''), ''),
      coalesce(nullif(btrim(coalesce(v_lead.oficina->>'parroquia', '')), ''), ''),
      coalesce(nullif(btrim(coalesce(v_lead.oficina->>'zoom', '')), ''), ''),
      'domestic',
      NULL,
      nullif(v_whatsapp, ''),
      NULL,
      NULL,
      nullif(btrim(coalesce(v_lead.equipo, '')), ''),
      NULL,
      NULL,
      'inicia-lab',
      nullif(btrim(coalesce(v_lead.equipo_verificacion, '')), ''),
      NULL,
      NULL,
      NULL,
      true,
      true
    );
  END IF;

  RETURN jsonb_build_object(
    'recruit_id', v_recruit,
    'id_number', v_id_number,
    'email', lower(btrim(v_lead.email)),
    'nombre', v_lead.nombre,
    'reclutador', coalesce(nullif(btrim(p_reclutador), ''), 'daniela'),
    'sembrado', v_nuevo
  );
END;
$$;

REVOKE ALL ON FUNCTION public.onboarding_recruit_seed(text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.onboarding_recruit_seed(text, text) TO service_role;

-- ----------------------------------------------------------------------------
-- 8) Constancia del enlace de contrato entregado desde la app. `p_signed` solo
--    lo usa la API de la app cuando el backend completó el alta (EmpowerLink);
--    en los demás flujos la firma se detecta con evidencia (sección 5).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.onboarding_marcar_contrato(
  p_email text,
  p_contract_url text,
  p_signed boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lead public.onboarding_leads%ROWTYPE;
  v_firmado timestamptz;
BEGIN
  SELECT * INTO v_lead
    FROM public.onboarding_leads l
   WHERE lower(btrim(coalesce(nullif(l.minute_email, ''), l.email))) = lower(btrim(coalesce(p_email, '')))
     AND l.estado IN ('revision', 'aprobado', 'activo')
   ORDER BY l.creado_at DESC
   LIMIT 1
     FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'lead_no_encontrado';
  END IF;

  v_firmado := CASE WHEN p_signed THEN coalesce(v_lead.contrato_firmado_at, now())
                    ELSE v_lead.contrato_firmado_at END;

  UPDATE public.onboarding_leads l
     SET contrato_hash = coalesce(l.contrato_hash, md5(lower(btrim(coalesce(p_contract_url, 'inicia'))))),
         contrato_firmado_at = v_firmado,
         actualizado_at = now()
   WHERE l.id = v_lead.id;

  RETURN jsonb_build_object('ok', true, 'firmado_at', v_firmado);
END;
$$;

REVOKE ALL ON FUNCTION public.onboarding_marcar_contrato(text, text, boolean) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.onboarding_marcar_contrato(text, text, boolean) TO service_role;
