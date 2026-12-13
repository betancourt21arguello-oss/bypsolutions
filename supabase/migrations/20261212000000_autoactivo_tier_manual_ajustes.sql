-- ============================================================================
-- Migration: auto-activo por Minute + tier manual del admin + bono en dinero
-- ----------------------------------------------------------------------------
-- 1) AUTO-ACTIVO: si un agente guardado como 'inactivo' produce >= 1 minuto
--    confiable en Minute (hoy o el día operativo inmediato anterior), su
--    estado en equipo_empowerlink pasa a 'activo' sin intervención manual.
--    Trigger AFTER INSERT OR UPDATE sobre minute_login_dia.
--
-- 2) TIER MANUAL + FORZADOS NUNCA DEGRADAN:
--    · podio_tier_mes.manual: fila fijada por el admin; el cálculo automático
--      (cron día 1 / backfill) no la pisa (WHERE manual = false).
--    · podio_calcular_tier_mes reemplazada: además del WHERE anterior, las
--    personas forzadas Tier 2 (_podio_es_tier2_forzado, espejo de
--      esTier2Forzado() en aitrainer/podio/src/utils/tiers.ts) nunca caen a
--      Tier 1 por horas; su rango vuelve a 'base'.
--    · una actualización de las filas existentes de los forzados que hoy
--      están en Tier 1 (p. ej. Luis Díaz, diciembre 2026).
--    · RPC podio_set_tier_manual para fijar el tier desde el portal /admin.
--
-- 3) BONO EN DINERO: RPC guardar_ajuste_manual_podio_dolares para agregar el
--    'ajuste manual' de un bono que el agente se ganó (misma semántica de
--    upsert-mes que guardar_ajuste_manual_podio_horas). El podio lo paga tal
--    cual vía neon.aplicarAjusteDolares().
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) AUTO-ACTIVO POR MINUTE
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._byp_activar_por_minute()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_norm text;
  v_id   uuid;
BEGIN
  IF NEW.agente_nombre IS NULL OR btrim(NEW.agente_nombre) = '' THEN
    RETURN NULL;
  END IF;
  -- Solo producción real (>= 1 minuto) y lectura confiable.
  IF COALESCE(NEW.minutos, 0) < 1 OR COALESCE(NEW.confiable, false) = false THEN
    RETURN NULL;
  END IF;
  -- Día operativo actual (Caracas) o el inmediato anterior (corte 20:01).
  IF NEW.fecha < ((now() AT TIME ZONE 'America/Caracas')::date - 1) THEN
    RETURN NULL;
  END IF;

  v_norm := public._byp_norm(public.unaccent(NEW.agente_nombre));

  -- Cruce exacto primero; si no, el cruce por subconjunto de tokens que ya
  -- usa el cálculo del podio (_podio_tokens_subset), en ambas direcciones
  -- (forma corta del roster ⊆ forma larga del credencial y viceversa).
  SELECT e.id INTO v_id
  FROM public.equipo_empowerlink e
  WHERE e.estado = 'inactivo'
    AND (
      public._byp_norm(public.unaccent(e.nombre)) = v_norm
      OR public._podio_tokens_subset(v_norm, public._byp_norm(public.unaccent(e.nombre)))
      OR public._podio_tokens_subset(public._byp_norm(public.unaccent(e.nombre)), v_norm)
    )
  ORDER BY (public._byp_norm(public.unaccent(e.nombre)) = v_norm) DESC
  LIMIT 1;

  IF v_id IS NOT NULL THEN
    UPDATE public.equipo_empowerlink
    SET estado = 'activo', updated_at = now()
    WHERE id = v_id AND estado = 'inactivo';
  END IF;
  RETURN NULL;
END;
$fn$;

DROP TRIGGER IF EXISTS trg_equipo_activar_por_minute ON public.minute_login_dia;
CREATE TRIGGER trg_equipo_activar_por_minute
  AFTER INSERT OR UPDATE ON public.minute_login_dia
  FOR EACH ROW
  EXECUTE FUNCTION public._byp_activar_por_minute();

-- ---------------------------------------------------------------------------
-- 2a) columna manual
-- ---------------------------------------------------------------------------
ALTER TABLE public.podio_tier_mes
  ADD COLUMN IF NOT EXISTS manual boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.podio_tier_mes.manual IS
  'true = fila fijada por el admin desde /portal-app/admin (podio_set_tier_manual); el cálculo automático la respeta.';

-- ---------------------------------------------------------------------------
-- 2b) podio_calcular_tier_mes: copia de 20261211000000 con los dos parches.
--     (Generada desde el archivo original; SYNC con tierEstado.ts si cambian
--     las reglas allá.)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.podio_calcular_tier_mes(p_mes text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_mes_prev text;
  v_reg record;
  v_cierre record;
  v_tier_prev smallint;
  v_rango_prev text;
  v_tier_new smallint;
  v_rango_new text;
  v_emails text[];
  v_n integer := 0;
BEGIN
  IF p_mes IS NULL OR p_mes !~ '^\d{4}-\d{2}$' THEN
    RAISE EXCEPTION 'podio_calcular_tier_mes: p_mes inválido (%)', p_mes;
  END IF;

  -- Mes anterior al que entra el estado (la transición usa su cierre).
  v_mes_prev := CASE
    WHEN split_part(p_mes, '-', 2) = '01'
      THEN lpad((substr(p_mes, 1, 4)::int - 1)::text, 4, '0') || '-12'
    ELSE substr(p_mes, 1, 4) || '-' || lpad((split_part(p_mes, '-', 2)::int - 1)::text, 2, '0')
  END;

  FOR v_reg IN
    WITH equipo AS (
      -- Fichas ya fusionadas por podio_roster_links (get_podio_equipo).
      SELECT e.nombre,
             public._byp_norm(unaccent(e.nombre)) AS nombre_norm,
             e.tier::smallint AS tier_rpc,
             lower(btrim(COALESCE(e.email, ''))) AS email,
             COALESCE(
               (SELECT array_agg(DISTINCT lower(btrim(x)))
                  FROM unnest(COALESCE(e.emails, ARRAY[]::text[])) AS x
                 WHERE btrim(COALESCE(x, '')) <> ''),
               ARRAY[]::text[]
             ) AS emails
      FROM public.get_podio_equipo() e
      WHERE btrim(COALESCE(e.nombre, '')) <> ''
    ),
    -- Pareo adicional t2→t1 que la RPC no resolvió (espejo mergeTierMembers:
    -- email exacto, nombre normalizado igual o pareja parTier2).
    pareos AS (
      SELECT t.nombre_norm AS t2_norm, m.nombre_norm AS t1_norm
      FROM equipo t
      JOIN equipo m ON m.tier_rpc = 1
      WHERE t.tier_rpc = 2
        AND (
          (t.email <> '' AND t.email = m.email)
          OR t.nombre_norm = m.nombre_norm
          OR (public._podio_par_tier2(t.nombre_norm) IS NOT NULL
              AND public._podio_par_tier2(t.nombre_norm) = public._podio_par_tier2(m.nombre_norm))
        )
    ),
    personas AS (
      SELECT eq.nombre,
             eq.nombre_norm,
             eq.email,
             eq.emails,
             (CASE
               WHEN eq.tier_rpc = 2 THEN 2
               WHEN EXISTS (SELECT 1 FROM pareos p WHERE p.t1_norm = eq.nombre_norm) THEN 2
               WHEN public._podio_es_tier2_forzado(eq.nombre_norm) THEN 2
               ELSE 1
             END)::smallint AS tier_base,
             eq.tier_rpc
      FROM equipo eq
    ),
    -- Set de emails TTAI de la ficha. Incondicionales: el principal y los
    -- correos de las filas t2 fusionadas (en el frontend el merge pone
    -- t2.email como principal de la ficha única). Con anti-reclamo: los
    -- emails[] del roster y las semillas de getEmailsAdicionales, que el
    -- frontend descarta si el correo ya es el PRINCIPAL de otra ficha
    -- distinta (correoPrincipalDe en App.tsx); la fila t2 fusionada en esta
    -- ficha no cuenta como "otra".
    emails_p AS (
      SELECT p.nombre_norm,
             ARRAY(
               SELECT DISTINCT lower(btrim(z.x))
               FROM unnest(
                 ARRAY(
                   SELECT lower(btrim(u))
                   FROM unnest(
                     p.email
                     || COALESCE((
                          SELECT array_agg(DISTINCT t2.email)
                          FROM pareos pr
                          JOIN equipo t2 ON t2.nombre_norm = pr.t2_norm
                          WHERE pr.t1_norm = p.nombre_norm AND t2.email <> ''
                        ), ARRAY[]::text[])
                     || CASE
                          WHEN public._podio_es_tier2_forzado(p.nombre_norm) THEN
                            COALESCE((
                              SELECT array_agg(DISTINCT t2.email)
                              FROM equipo t2
                              WHERE t2.tier_rpc = 2
                                AND t2.email <> ''
                                AND t2.nombre_norm <> p.nombre_norm
                                AND public._podio_tokens_subset(t2.nombre_norm, p.nombre_norm)
                            ), ARRAY[]::text[])
                          ELSE ARRAY[]::text[]
                        END
                   ) AS u
                   WHERE btrim(COALESCE(u, '')) <> ''
                 )
                 ||
                 ARRAY(
                   SELECT lower(btrim(v))
                   FROM unnest(p.emails || public._podio_emails_alias(p.nombre_norm)) AS v
                   WHERE btrim(COALESCE(v, '')) <> ''
                     AND NOT EXISTS (
                       SELECT 1 FROM equipo o
                       WHERE o.nombre_norm <> p.nombre_norm
                         AND o.email = lower(btrim(v))
                         AND o.nombre_norm NOT IN (
                           SELECT pr.t2_norm FROM pareos pr WHERE pr.t1_norm = p.nombre_norm
                         )
                     )
                 )
               ) AS z(x)
               WHERE btrim(COALESCE(z.x, '')) <> ''
             ) AS emails
      FROM personas p
    )
    SELECT pe.nombre, pe.nombre_norm, pe.tier_base, ep.emails
    FROM personas pe
    JOIN emails_p ep ON ep.nombre_norm = pe.nombre_norm
  LOOP
    -- Emails en minúsculas/trim ya normalizados arriba; garantizar no-nulos.
    v_emails := COALESCE(v_reg.emails, ARRAY[]::text[]);

    -- Cierre del mes ANTERIOR (insumo de la transición).
    SELECT * INTO v_cierre
    FROM public.podio_cierre_mes(v_reg.nombre_norm, v_emails, v_mes_prev);

    -- Estado previo: fila del mes anterior; sin fila → semilla = roster
    -- (sin aplicar cierre, igual que el fallback del frontend).
    SELECT t.tier, t.rango INTO v_tier_prev, v_rango_prev
    FROM public.podio_tier_mes t
    WHERE t.mes = v_mes_prev AND t.nombre_norm = v_reg.nombre_norm;

    IF FOUND THEN
      SELECT tt.tier, tt.rango INTO v_tier_new, v_rango_new
      FROM public.podio_transicion_tier(
        v_tier_prev, v_rango_prev, v_cierre.con_datos, v_cierre.horas
      ) tt;
    ELSE
      v_tier_new := v_reg.tier_base;
      v_rango_new := 'base';
    END IF;

    -- Personas forzadas Tier 2 (esTier2Forzado() en el frontend / parTier2 +
    -- cuentas T2 pareadas en la BD): su asignación manda y NUNCA degradan a
    -- Tier 1 por horas. Espejo de la regla del frontend.
    IF public._podio_es_tier2_forzado(v_reg.nombre_norm) AND v_tier_new = 1 THEN
      v_tier_new := 2;
      v_rango_new := 'base';
    END IF;

    INSERT INTO public.podio_tier_mes
      (mes, nombre, nombre_norm, tier_base, tier, rango, horas_cierre, con_datos, calculado_en)
    VALUES
      (p_mes, v_reg.nombre, v_reg.nombre_norm, v_reg.tier_base,
       v_tier_new, v_rango_new,
       CASE WHEN v_cierre.con_datos THEN v_cierre.horas ELSE NULL END,
       v_cierre.con_datos, now())
    ON CONFLICT (mes, nombre_norm) DO UPDATE
      SET tier_base    = EXCLUDED.tier_base,
          tier         = EXCLUDED.tier,
          rango        = EXCLUDED.rango,
          horas_cierre = EXCLUDED.horas_cierre,
          con_datos    = EXCLUDED.con_datos,
          calculado_en = now()
    -- Las filas fijadas manualmente desde /admin no se recalculan.
    WHERE public.podio_tier_mes.manual = false;

    v_n := v_n + 1;
  END LOOP;

  RETURN v_n;
END;
$fn$;

COMMENT ON FUNCTION public.podio_calcular_tier_mes(text) IS
  'ESPEJO de resolverEstadoMes() en aitrainer/podio/src/utils/tierEstado.ts. SYNC si cambian las reglas allá. Parches 20261212: (a) forzados Tier 2 no degradan, (b) respeta filas manual.';

-- ---------------------------------------------------------------------------
-- 2c) una actualización de las filas existentes: forzados en Tier 1 → Tier 2
-- ---------------------------------------------------------------------------
UPDATE public.podio_tier_mes t
SET tier = 2,
    rango = 'base'
WHERE t.tier = 1
  AND public._podio_es_tier2_forzado(t.nombre_norm);

-- ---------------------------------------------------------------------------
-- 2d) RPC: fijar el tier de una persona desde el portal /admin
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.podio_set_tier_manual(text, integer, text);

CREATE OR REPLACE FUNCTION public.podio_set_tier_manual(
  p_nombre text,
  -- integer (no smallint) para que acepte literales SQL y los enteros que
  -- manda PostgREST/JSON; se trunca a smallint (CHECK tier IN (0,1,2)).
  p_tier   integer,
  p_rango  text DEFAULT 'base'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_norm   text;
  v_mes    text;
  v_tier   smallint;
  v_rango  text;
  v_base   smallint;
  v_nombre text;
BEGIN
  IF p_nombre IS NULL OR btrim(p_nombre) = '' THEN
    RAISE EXCEPTION 'podio_set_tier_manual: p_nombre vacío';
  END IF;

  v_tier := CASE WHEN COALESCE(p_tier, 1) IN (0, 1, 2) THEN p_tier::smallint ELSE 1::smallint END;
  v_rango := CASE WHEN p_rango IN ('base', 'pro', 'elite') THEN p_rango ELSE 'base' END;
  IF v_tier <> 2 THEN
    v_rango := 'base';  -- pro/elite solo existen en Tier 2
  END IF;

  v_norm := public._byp_norm(public.unaccent(p_nombre));
  v_mes  := to_char((now() AT TIME ZONE 'America/Caracas')::date, 'YYYY-MM');

  -- Fila más reciente de la persona (cualquier mes): conserva tier_base
  -- (fuente de horas/contactos) y el nombre crudo ya usado en el podio.
  SELECT t.nombre, t.tier_base INTO v_nombre, v_base
  FROM public.podio_tier_mes t
  WHERE t.nombre_norm = v_norm
  ORDER BY t.mes DESC
  LIMIT 1;

  IF v_nombre IS NULL THEN
    -- Sin historial: nombre del equipo (mismo cruce que el cálculo).
    SELECT e.nombre INTO v_nombre
    FROM public.equipo_empowerlink e
    WHERE public._byp_norm(public.unaccent(e.nombre)) = v_norm
    LIMIT 1;
  END IF;

  IF v_nombre IS NULL THEN
    -- Último recurso: fila por subconjunto de tokens (forma distinta del nombre).
    SELECT t.nombre INTO v_nombre
    FROM public.podio_tier_mes t
    WHERE public._podio_tokens_subset(v_norm, t.nombre_norm)
       OR public._podio_tokens_subset(t.nombre_norm, v_norm)
    ORDER BY t.mes DESC
    LIMIT 1;
  END IF;

  v_nombre := COALESCE(v_nombre, p_nombre);

  IF v_base IS NULL THEN
    -- Sin historial: forzados Tier 2; el resto deriva del tier pedido
    -- (tier_base solo admite 1 o 2 y define la fuente de horas).
    v_base := CASE
      WHEN public._podio_es_tier2_forzado(v_norm) THEN 2
      WHEN v_tier = 2 THEN 2
      ELSE 1
    END;
  END IF;
  IF v_base NOT IN (1, 2) THEN
    v_base := 1;
  END IF;

  INSERT INTO public.podio_tier_mes
    (mes, nombre, nombre_norm, tier_base, tier, rango, horas_cierre, con_datos, calculado_en, manual)
  VALUES
    (v_mes, v_nombre, v_norm, v_base, v_tier, v_rango, NULL, false, now(), true)
  ON CONFLICT (mes, nombre_norm) DO UPDATE
    SET tier        = EXCLUDED.tier,
        rango       = EXCLUDED.rango,
        manual      = true,
        calculado_en = now();
END;
$fn$;

GRANT EXECUTE ON FUNCTION public.podio_set_tier_manual(text, integer, text) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) RPC: ajuste manual en DÓLARES (bono en dinero) — portal /admin
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.guardar_ajuste_manual_podio_dolares(text, numeric, text, date);

CREATE OR REPLACE FUNCTION public.guardar_ajuste_manual_podio_dolares(
  p_nombre   text,
  p_dolares  numeric DEFAULT 0,
  p_concepto text DEFAULT 'Ajuste manual (bono en dinero)',
  p_fecha    date DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_fecha      date := COALESCE(p_fecha, (now() AT TIME ZONE 'America/Caracas')::date);
  v_mes_inicio date := date_trunc('month', v_fecha)::date;
  v_mes_fin    date := (date_trunc('month', v_fecha) + interval '1 month')::date;
  v_existing   uuid;
BEGIN
  IF p_nombre IS NULL OR btrim(p_nombre) = '' THEN
    RAISE EXCEPTION 'guardar_ajuste_manual_podio_dolares: p_nombre vacío';
  END IF;
  IF p_dolares IS NULL OR p_dolares < 0 THEN
    RAISE EXCEPTION 'guardar_ajuste_manual_podio_dolares: p_dolares debe ser >= 0';
  END IF;

  -- Un ajuste por persona por mes (misma semántica que las RPCs de horas y
  -- minutos): la fila más reciente del mes se actualiza.
  SELECT id INTO v_existing
  FROM public.ajustes_manuales
  WHERE nombre = p_nombre
    AND ajuste_manual_fecha >= v_mes_inicio
    AND ajuste_manual_fecha < v_mes_fin
  ORDER BY ajuste_manual_fecha DESC, created_at DESC
  LIMIT 1;

  IF v_existing IS NOT NULL THEN
    UPDATE public.ajustes_manuales
    SET ajuste_manual_dolares = p_dolares,
        ajuste_manual_concepto = p_concepto,
        ajuste_manual_fecha = v_fecha,
        updated_at = now()
    WHERE id = v_existing;
  ELSE
    INSERT INTO public.ajustes_manuales (
      nombre, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha,
      created_at, updated_at
    ) VALUES (
      p_nombre, p_dolares, p_concepto, v_fecha, now(), now()
    );
  END IF;
END;
$fn$;

GRANT EXECUTE ON FUNCTION public.guardar_ajuste_manual_podio_dolares(text, numeric, text, date) TO anon, authenticated;
