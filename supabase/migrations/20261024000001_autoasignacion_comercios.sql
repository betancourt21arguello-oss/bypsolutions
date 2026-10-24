-- ============================================================================
-- Auto-asignacion de comercios productivos a su supervisor/referente
--
-- REGLA DE NEGOCIO (2026-10-24):
--   Todo comercio que produce horas se asigna solo, resolviendo el `referrer`
--   del lead que lo origino, en este orden:
--     1) referrer == podio_comercios.agente_id   -> referido por un AGENTE
--        (se muestra en el podio de empresas; el bono va a ese agente)
--     2) referrer == recruiters.id               -> referido por un SUPERVISOR
--     3) referrer == recruiters.alias            -> idem (caso real: 'carian')
--     4) referrer == recruiters.id_number / email
--   Sin match -> 'sin_resolver' y el comercio queda encolado, NUNCA se inventa
--   un supervisor.
--
-- Por que hay una cola y no solo un trigger que asigna:
--   En el INSERT del scraper todavia no existe el lead ni el match de empresa.
--   Decidir dentro del INSERT acoplaria el scraper a leads/recruiters y tomaria
--   locks cruzados. El trigger solo ENCOLA; la asignacion la hace una funcion
--   idempotente que puede correr por cron, a mano o desde el panel.
--
-- Por que `supervisor_id` sigue siendo NOT NULL:
--   Es la semantica de la tabla (migracion 71). Un comercio sin supervisor no
--   debe aparecer en el dashboard de nadie; queda en la cola visible.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) Normalizador con acentos.
--    `_byp_norm()` (existente) solo hace lower+trim+colapsar espacios, asi que
--    "Gutierrez" != "Gutierrez" con tilde. No se reemplaza _byp_norm porque lo
--    usan RLS y _base_pagos (migracion 53); esta es una funcion nueva.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._byp_norm2(s text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT btrim(regexp_replace(
           translate(lower(coalesce(s, '')), 'áéíóúüñàèìòùâêîôûäëïöü', 'aeiouunaeiouaeiouaeiou'),
           '[^[:alnum:] ]+', ' ', 'g'))
$$;

COMMENT ON FUNCTION public._byp_norm2(text) IS
  'Normaliza para matching de nombres: minusculas, sin acentos, solo alfanumerico, espacios colapsados. Distinta de _byp_norm (que no quita acentos y esta congelada por RLS/_base_pagos).';

-- ----------------------------------------------------------------------------
-- 2) Cola de comercios sin asignar. Visible en el panel: un referrer roto es
--    un dato faltante, no un comercio inexistente.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.podio_comercios_pendientes (
  nombre              text PRIMARY KEY,
  empresa             text,
  empresa_scraper_id  text,
  motivo              text NOT NULL DEFAULT 'sin_asignacion',
  detalle             text,
  visto_at            timestamptz NOT NULL DEFAULT now(),
  resuelto_at         timestamptz
);

COMMENT ON TABLE public.podio_comercios_pendientes IS
  'Comercios productivos que todavia no tienen fila en podio_comercios_asignado. El trigger los encola; aplicar_auto_asignacion_comercios() los resuelve. motivo = sin_asignacion | referrer_no_resuelve | empresa_sin_lead.';

ALTER TABLE public.podio_comercios_pendientes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS podio_comercios_pendientes_read ON public.podio_comercios_pendientes;
CREATE POLICY podio_comercios_pendientes_read
  ON public.podio_comercios_pendientes
  FOR SELECT TO anon, authenticated
  USING (true);

GRANT SELECT ON TABLE public.podio_comercios_pendientes TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3) Trigger: solo encola. Barato (EXISTS sobre nombre_comercio UNIQUE).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._queue_comercio_pendiente()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
       SELECT 1
         FROM public.podio_comercios_asignado a
        WHERE a.nombre_comercio = NEW.nombre
     ) THEN
    INSERT INTO public.podio_comercios_pendientes
            (nombre, empresa, empresa_scraper_id, motivo, visto_at)
    VALUES (NEW.nombre, NEW.empresa, NEW.empresa_id, 'sin_asignacion', now())
    ON CONFLICT (nombre) DO UPDATE
      SET empresa             = EXCLUDED.empresa,
          empresa_scraper_id  = EXCLUDED.empresa_scraper_id,
          visto_at            = now(),
          -- Si vuelve a producir despues de haberse resuelto, se reabre.
          resuelto_at         = NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_queue_comercio_pendiente ON public.podio_comercios;
CREATE TRIGGER trg_queue_comercio_pendiente
  AFTER INSERT ON public.podio_comercios
  FOR EACH ROW
  EXECUTE FUNCTION public._queue_comercio_pendiente();

-- ----------------------------------------------------------------------------
-- 4) Resolucion del referrer.
--    Devuelve destino_tipo:
--      'agente_podio' -> referrer es un asesor del podio (agente_id)
--      'supervisor'   -> referrer es un recruiter (uuid/alias/id_number/email)
--      'sin_resolver' -> no matchea nada
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.resolver_referrer(p_referrer text)
RETURNS TABLE (
  destino_tipo    text,
  destino_id      uuid,
  destino_nombre  text,
  via             text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ref text := lower(btrim(coalesce(p_referrer, '')));
  v_row record;
BEGIN
  IF v_ref = '' THEN
    RETURN QUERY SELECT 'sin_resolver'::text, NULL::uuid, NULL::text, 'referrer_vacio'::text;
    RETURN;
  END IF;

  -- RAMA 1: el referrer es un asesor del scraper (podio_comercios.agente_id).
  SELECT p.nombre
    INTO v_row
    FROM public.podio_comercios p
   WHERE lower(btrim(p.agente_id)) = v_ref
     AND p.agente_id IS NOT NULL
   GROUP BY p.nombre
   ORDER BY p.nombre
   LIMIT 1;

  IF FOUND THEN
    RETURN QUERY SELECT 'agente_podio'::text, NULL::uuid, v_row.nombre::text, 'agente_id'::text;
    RETURN;
  END IF;

  -- RAMA 2a: uuid de recruiter.
  SELECT r.id, r.full_name INTO v_row
    FROM public.recruiters r
   WHERE r.id::text = v_ref
   LIMIT 1;
  IF FOUND THEN
    RETURN QUERY SELECT 'supervisor'::text, v_row.id, v_row.full_name::text, 'recruiter_uuid'::text;
    RETURN;
  END IF;

  -- RAMA 2b: alias (el caso vivo hoy: referrer = 'carian').
  SELECT r.id, r.full_name INTO v_row
    FROM public.recruiters r
   WHERE lower(btrim(r.alias)) = v_ref
   LIMIT 1;
  IF FOUND THEN
    RETURN QUERY SELECT 'supervisor'::text, v_row.id, v_row.full_name::text, 'recruiter_alias'::text;
    RETURN;
  END IF;

  -- RAMA 2c: cedula / id_number.
  SELECT r.id, r.full_name INTO v_row
    FROM public.recruiters r
   WHERE lower(btrim(coalesce(r.id_number, ''))) = v_ref
   LIMIT 1;
  IF FOUND THEN
    RETURN QUERY SELECT 'supervisor'::text, v_row.id, v_row.full_name::text, 'recruiter_id_number'::text;
    RETURN;
  END IF;

  -- RAMA 2d: email.
  SELECT r.id, r.full_name INTO v_row
    FROM public.recruiters r
   WHERE lower(btrim(r.email)) = v_ref
   LIMIT 1;
  IF FOUND THEN
    RETURN QUERY SELECT 'supervisor'::text, v_row.id, v_row.full_name::text, 'recruiter_email'::text;
    RETURN;
  END IF;

  RETURN QUERY SELECT 'sin_resolver'::text, NULL::uuid, btrim(p_referrer)::text, 'sin_match'::text;
END;
$$;

GRANT EXECUTE ON FUNCTION public.resolver_referrer(text) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 5) Candidatos: empresa productiva -> lead -> referrer -> destino.
--    `productiva` = alguna fila con horas_del_dia > 0.
--    Match lead<->empresa: business_name == empresa, o owner_name == nombre de
--    algun asesor de esa empresa (cubre "Barberia" / "Luis Felipe planas Diaz").
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.v_comercios_por_asignar AS
WITH prod AS (
  SELECT p.empresa_id,
         min(p.empresa)  FILTER (WHERE p.empresa IS NOT NULL)  AS empresa,
         array_agg(DISTINCT p.nombre)                          AS asesores,
         min(p.fecha) FILTER (WHERE COALESCE(p.horas_del_dia, 0) > 0) AS primer_dia
    FROM public.podio_comercios p
   WHERE p.empresa_id IS NOT NULL AND btrim(p.empresa_id) <> ''
   GROUP BY p.empresa_id
  HAVING bool_or(COALESCE(p.horas_del_dia, 0) > 0)
), lead_empresa AS (
  SELECT DISTINCT ON (pr.empresa_id)
         pr.empresa_id,
         l.id            AS lead_id,
         l.business_name,
         l.owner_name,
         l.referrer
    FROM prod pr
    LEFT JOIN LATERAL (
      SELECT l0.*
        FROM public.leads_empresas_ia l0
       WHERE public._byp_norm2(l0.business_name) = public._byp_norm2(pr.empresa)
          OR EXISTS (
               SELECT 1
                 FROM unnest(pr.asesores) AS a(nombre)
                WHERE public._byp_norm2(l0.owner_name) = public._byp_norm2(a.nombre)
             )
       ORDER BY (CASE WHEN public._byp_norm2(l0.business_name) = public._byp_norm2(pr.empresa)
                      THEN 0 ELSE 1 END),
                l0.created_at ASC
       LIMIT 1
    ) l ON true
   ORDER BY pr.empresa_id, l.created_at ASC NULLS LAST
)
SELECT pr.empresa_id,
       pr.empresa,
       pr.asesores,
       pr.primer_dia,
       le.lead_id,
       le.business_name,
       le.owner_name,
       le.referrer,
       rr.destino_tipo,
       rr.destino_id,
       rr.destino_nombre,
       rr.via,
       CASE
         WHEN le.referrer IS NULL OR btrim(le.referrer) = '' THEN 'empresa_sin_referrer'
         WHEN rr.destino_tipo = 'sin_resolver'             THEN 'referrer_no_resuelve'
         ELSE NULL
       END AS aviso
  FROM prod pr
  LEFT JOIN lead_empresa le ON le.empresa_id = pr.empresa_id
  LEFT JOIN LATERAL public.resolver_referrer(le.referrer) rr ON true;

COMMENT ON VIEW public.v_comercios_por_asignar IS
  'Empresas productivas con su lead de origen y el destino resuelto del referrer. destino_tipo = agente_podio | supervisor | sin_resolver.';

-- ----------------------------------------------------------------------------
-- 6) Aplicacion idempotente: crea una fila en podio_comercios_asignado por
--    CADA asesor de la empresa (la RPC del portal lee por nombre), todas con el
--    mismo supervisor. Solo escribe cuando destino_tipo = 'supervisor'.
--    Tambien siembra agente_linea='comercial' para que el pago caiga en la
--    linea Comercial ($0.70/h) sin trabajo manual.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.aplicar_auto_asignacion_comercios()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_asignadas  int := 0;
  v_lineas     int := 0;
  v_pendientes int := 0;
BEGIN
  -- 6a) Asignacion por asesor de cada empresa resuelta a supervisor.
  WITH objetivos AS (
    SELECT v.empresa_id, v.empresa, v.asesores, v.destino_id, v.destino_nombre,
           v.lead_id, v.referrer
      FROM public.v_comercios_por_asignar v
     WHERE v.destino_tipo = 'supervisor'
       AND v.destino_id IS NOT NULL
  ), nuevos AS (
    INSERT INTO public.podio_comercios_asignado
            (nombre_comercio, supervisor_id, supervisor_nombre)
    SELECT a.nombre, o.destino_id, o.destino_nombre
      FROM objetivos o
      CROSS JOIN LATERAL unnest(o.asesores) AS a(nombre)
    ON CONFLICT (nombre_comercio) DO UPDATE
      SET supervisor_id     = EXCLUDED.supervisor_id,
          supervisor_nombre = EXCLUDED.supervisor_nombre
      WHERE public.podio_comercios_asignado.supervisor_id IS DISTINCT FROM EXCLUDED.supervisor_id
         OR COALESCE(public.podio_comercios_asignado.supervisor_nombre, '')
            IS DISTINCT FROM EXCLUDED.supervisor_nombre
    RETURNING 1
  )
  SELECT count(*) INTO v_asignadas FROM nuevos;

  -- 6b) Linea comercial para los asesores recien asignados (idempotente).
  WITH objetivos AS (
    SELECT unnest(v.asesores) AS nombre
      FROM public.v_comercios_por_asignar v
     WHERE v.destino_tipo = 'supervisor'
  ), ins AS (
    INSERT INTO public.agente_linea (nombre, linea, nota)
    SELECT o.nombre, 'comercial', 'Auto: empresa referida (migracion 20261024)'
      FROM objetivos o
    ON CONFLICT (nombre) DO UPDATE
      SET linea = 'comercial',
          nota  = EXCLUDED.nota,
          actualizado = now()
      WHERE public.agente_linea.linea IS DISTINCT FROM 'comercial'
    RETURNING 1
  )
  SELECT count(*) INTO v_lineas FROM ins;

  -- 6c) Pendientes: todo comercio productivo sin asignacion queda visible.
  INSERT INTO public.podio_comercios_pendientes
         (nombre, empresa, empresa_scraper_id, motivo, detalle, visto_at)
  SELECT a.nombre, v.empresa, v.empresa_id,
         COALESCE(v.aviso, 'sin_asignacion'),
         CASE v.destino_tipo
           WHEN 'agente_podio' THEN 'Referido por agente: ' || COALESCE(v.destino_nombre, '?')
           WHEN 'sin_resolver' THEN 'referrer="' || COALESCE(v.referrer, '') || '" no matchea agente_id ni recruiters'
           ELSE NULL
         END,
         now()
    FROM public.v_comercios_por_asignar v
    CROSS JOIN LATERAL unnest(v.asesores) AS a(nombre)
   WHERE v.destino_tipo <> 'supervisor'
      OR v.destino_tipo IS NULL
  ON CONFLICT (nombre) DO UPDATE
    SET empresa            = EXCLUDED.empresa,
        empresa_scraper_id = EXCLUDED.empresa_scraper_id,
        motivo             = EXCLUDED.motivo,
        detalle            = EXCLUDED.detalle,
        visto_at           = now(),
        resuelto_at        = CASE WHEN public.podio_comercios_pendientes.motivo = EXCLUDED.motivo
                                  THEN public.podio_comercios_pendientes.resuelto_at
                                  ELSE NULL END;

  -- 6d) Cerrar pendientes que ya quedaron asignados.
  UPDATE public.podio_comercios_pendientes p
     SET resuelto_at = now()
   WHERE p.resuelto_at IS NULL
     AND EXISTS (SELECT 1 FROM public.podio_comercios_asignado a
                  WHERE a.nombre_comercio = p.nombre);

  SELECT count(*) INTO v_pendientes
    FROM public.podio_comercios_pendientes
   WHERE resuelto_at IS NULL;

  RETURN jsonb_build_object(
    'asignadas',  v_asignadas,
    'lineas_comercial', v_lineas,
    'pendientes', v_pendientes
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.aplicar_auto_asignacion_comercios() TO authenticated, anon;

COMMENT ON FUNCTION public.aplicar_auto_asignacion_comercios() IS
  'Idempotente. Asigna cada empresa productiva (una fila por asesor) al supervisor resuelto desde el referrer del lead, siembra agente_linea=comercial y mantiene la cola de pendientes. Devuelve {asignadas, lineas_comercial, pendientes}.';

-- ----------------------------------------------------------------------------
-- 7) Backfill inmediato: resuelve los 4 comercios huerfanos actuales
--    (Stop Food x3 y VISETECA x1, todos referrer='carian').
-- ----------------------------------------------------------------------------
SELECT public.aplicar_auto_asignacion_comercios() AS resultado_backfill;

-- Verificacion (queda como comentario para no ensuciar la salida):
-- SELECT count(*) FILTER (WHERE resuelto_at IS NULL) AS pendientes
--   FROM public.podio_comercios_pendientes;
