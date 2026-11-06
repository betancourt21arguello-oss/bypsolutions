-- ============================================================================
-- Agregacion por EMPRESA ($3/hora) + bono por referido ($0.70/h sobre 51h)
--
-- DECISIONES FIJADAS CON EL USUARIO (2026-10-24):
--   * Varios asesores de una misma empresa SUMAN a un total de empresa.
--   * El total se paga a $3.00 la hora (VALOR_HORA de @aitrainer/empresas).
--   * El desglose por asesor sigue disponible (jsonb `detalle`).
--   * El referrer cobra $0.70 por hora cuando el REFERIDO (la empresa) supera
--     51 h en el mes. El bono es por EMPRESA, no por asesor: Stop Food paga un
--     solo bono aunque tenga 3 asesores.
--
-- HORAS DEL MES: SUM(horas_del_dia) con deduplicacion por (nombre,fecha,medida).
--   `total_horas` de podio_comercios es una ventana de 14 dias
--   (periodo_dias=14 y promedio_14d = total_horas/14), NO el acumulado del mes.
--   Sumar la tabla cruda sin deduplicar produce fan-out: medido, 42 filas x 9 h
--   daban 378 h para Telotengo (real: 9.0 h). Ver CTE `diarias`.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) Configuracion del bono (sin numeros magicos en el codigo).
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.bono_config (
  clave   text PRIMARY KEY,
  valor   numeric NOT NULL,
  nota    text
);

INSERT INTO public.bono_config (clave, valor, nota) VALUES
  ('umbral_referido_horas',  51,   'Horas del mes que debe superar la empresa referida'),
  ('usd_por_hora_referido',  0.70, 'USD por hora de la empresa referida (regla privada 2026-10-24)'),
  ('usd_por_hora_empresa',   3.00, 'USD por hora que percibe la empresa/asesor (panel empresas)'),
  -- 0 = al superar el umbral se pagan TODAS las horas (lectura literal de
  --     "0.70 por cada hora realizada una vez superado el umbral").
  -- 1 = se paga SOLO el excedente sobre el umbral.
  ('modo_umbral_excedente',   0,   '0=todas las horas | 1=solo el excedente')
ON CONFLICT (clave) DO UPDATE
  SET nota = EXCLUDED.nota;   -- el valor se respeta si ya fue ajustado a mano

ALTER TABLE public.bono_config ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS bono_config_read ON public.bono_config;
CREATE POLICY bono_config_read ON public.bono_config
  FOR SELECT TO anon, authenticated USING (true);
GRANT SELECT ON TABLE public.bono_config TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 2) Horas del mes deduplicadas, por empresa y asesor.
--    Reutilizable por las dos RPC y por futuros reportes.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.v_podio_horas_mes AS
WITH diarias AS (
  SELECT p.empresa_id,
         p.empresa,
         p.nombre,
         p.fecha,
         p.medida,
         max(p.agente_id)        AS agente_id,
         max(p.horas_del_dia)    AS horas_del_dia   -- 2 lecturas del mismo dia,
                                                    -- no 2 producciones
    FROM public.podio_comercios p
   WHERE p.fecha >= date_trunc('month', (now() AT TIME ZONE 'America/Caracas')::timestamp)::date
     AND p.fecha <  (date_trunc('month', (now() AT TIME ZONE 'America/Caracas')::timestamp)
                     + interval '1 month')::date
   GROUP BY p.empresa_id, p.empresa, p.nombre, p.fecha, p.medida
)
SELECT empresa_id,
       max(empresa)                                   AS empresa,
       nombre,
       max(agente_id)                                 AS agente_id,
       coalesce(sum(horas_del_dia) FILTER (WHERE medida = 'apr'), 0)::numeric AS horas_mes_apr,
       coalesce(sum(horas_del_dia) FILTER (WHERE medida = 'prod'), 0)::numeric AS horas_mes_prod,
       count(*) FILTER (WHERE medida = 'apr' AND horas_del_dia > 0)::int      AS dias_con_produccion,
       max(horas_del_dia) FILTER (WHERE medida = 'apr')                        AS mejor_dia_horas,
       (array_agg(fecha ORDER BY horas_del_dia DESC NULLS LAST)
          FILTER (WHERE medida = 'apr' AND horas_del_dia > 0))[1]             AS mejor_dia_fecha
  FROM diarias
 GROUP BY empresa_id, nombre;

COMMENT ON VIEW public.v_podio_horas_mes IS
  'Horas del MES en curso por empresa/asesor, deduplicadas por (empresa,asesor,fecha,medida). horas_mes_apr = lo que se paga.';

-- ----------------------------------------------------------------------------
-- 3) RPC del panel de empresas: una fila por EMPRESA, con desglose por asesor.
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_empresas_podio(uuid, date);

CREATE OR REPLACE FUNCTION public.get_empresas_podio(
  p_supervisor_id uuid DEFAULT NULL,
  p_mes           date DEFAULT NULL
)
RETURNS TABLE (
  empresa_id          text,
  empresa             text,
  agentes             integer,
  horas_mes           numeric,
  usd_horas           numeric,
  horas_14d           numeric,
  lead_id             bigint,
  business_name       text,
  owner_name          text,
  referrer            text,
  destino_tipo        text,
  via                 text,
  supervisor_id       uuid,
  supervisor_alias    text,
  supervisor_nombre   text,
  umbral_horas        numeric,
  tarifa_bono         numeric,
  bono_califica       boolean,
  faltan_umbral       numeric,
  bono_usd            numeric,
  detalle             jsonb
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH cfg AS (
    SELECT max(valor) FILTER (WHERE clave = 'umbral_referido_horas')  AS umbral,
           max(valor) FILTER (WHERE clave = 'usd_por_hora_referido')  AS tarifa,
           max(valor) FILTER (WHERE clave = 'usd_por_hora_empresa')   AS tarifa_empresa,
           coalesce(max(valor) FILTER (WHERE clave = 'modo_umbral_excedente'), 0) AS modo_exc
      FROM public.bono_config
  ),
  mes AS (
    SELECT coalesce(p_mes,
             date_trunc('month', (now() AT TIME ZONE 'America/Caracas')::timestamp)::date) AS ini
  ),
  diarias AS (
    SELECT p.empresa_id, p.empresa, p.nombre, p.fecha, p.medida,
           max(p.agente_id)     AS agente_id,
           max(p.horas_del_dia) AS horas_del_dia
      FROM public.podio_comercios p, mes m
     WHERE p.fecha >= m.ini
       AND p.fecha <  (m.ini + interval '1 month')::date
     GROUP BY p.empresa_id, p.empresa, p.nombre, p.fecha, p.medida
  ),
  por_asesor AS (
    SELECT d.empresa_id,
           max(d.empresa) AS empresa,
           d.nombre,
           max(d.agente_id) AS agente_id,
           coalesce(sum(d.horas_del_dia) FILTER (WHERE d.medida = 'apr'), 0)::numeric AS horas
      FROM diarias d
     GROUP BY d.empresa_id, d.nombre
  ),
  -- Ventana de 14 dias: se toma la ultima foto por asesor y se suma.
  ultima_14d AS (
    SELECT empresa_id, sum(total_horas)::numeric AS horas_14d
      FROM (
        SELECT DISTINCT ON (p.nombre, p.empresa_id)
               p.empresa_id, p.nombre, p.total_horas
          FROM public.podio_comercios p, mes m
         WHERE p.fecha >= m.ini
           AND p.medida = 'apr'
         ORDER BY p.nombre, p.empresa_id, p.fecha DESC, p.created_at DESC
      ) u
     GROUP BY empresa_id
  ),
  empresa AS (
    SELECT a.empresa_id,
           max(a.empresa)        AS empresa,
           count(*)::int         AS agentes,
           round(sum(a.horas), 2) AS horas_mes,
           jsonb_agg(jsonb_build_object(
             'nombre', a.nombre,
             'agente_id', a.agente_id,
             'horas_mes', round(a.horas, 2),
             'usd', round(a.horas * (SELECT tarifa_empresa FROM cfg), 2)
           ) ORDER BY a.horas DESC, a.nombre) AS detalle
      FROM por_asesor a
     GROUP BY a.empresa_id
  ),
  lead_empresa AS (
    SELECT DISTINCT ON (e.empresa_id)
           e.empresa_id,
           l.id AS lead_id, l.business_name, l.owner_name, l.referrer
      FROM empresa e
      LEFT JOIN LATERAL (
        SELECT l0.*
          FROM public.leads_empresas_ia l0
         WHERE public._byp_norm2(l0.business_name) = public._byp_norm2(e.empresa)
            OR EXISTS (
                 SELECT 1
                   FROM jsonb_array_elements(e.detalle) AS d
                  WHERE public._byp_norm2(l0.owner_name)
                      = public._byp_norm2(d ->> 'nombre')
               )
         ORDER BY (CASE WHEN public._byp_norm2(l0.business_name) = public._byp_norm2(e.empresa)
                        THEN 0 ELSE 1 END),
                  l0.created_at ASC
         LIMIT 1
      ) l ON true
     ORDER BY e.empresa_id, l.created_at ASC NULLS LAST
  )
  SELECT e.empresa_id,
         e.empresa,
         e.agentes,
         e.horas_mes,
         round(e.horas_mes * c.tarifa_empresa, 2)          AS usd_horas,
         coalesce(u.horas_14d, 0)                          AS horas_14d,
         le.lead_id,
         le.business_name,
         le.owner_name,
         le.referrer,
         rr.destino_tipo,
         rr.via,
         CASE WHEN rr.destino_tipo = 'supervisor' THEN rr.destino_id END AS supervisor_id,
         CASE WHEN rr.destino_tipo = 'supervisor'
              THEN (SELECT lower(btrim(r.alias)) FROM public.recruiters r
                     WHERE r.id = rr.destino_id) END            AS supervisor_alias,
         rr.destino_nombre                                  AS supervisor_nombre,
         c.umbral,
         c.tarifa,
         (e.horas_mes > c.umbral)                           AS bono_califica,
         greatest(0, c.umbral - e.horas_mes)::numeric       AS faltan_umbral,
         CASE
           WHEN e.horas_mes <= c.umbral THEN 0
           WHEN c.modo_exc = 1 THEN round((e.horas_mes - c.umbral) * c.tarifa, 2)
           ELSE round(e.horas_mes * c.tarifa, 2)
         END                                                AS bono_usd,
         e.detalle
    FROM empresa e
    CROSS JOIN cfg c
    LEFT JOIN ultima_14d u  ON u.empresa_id = e.empresa_id
    LEFT JOIN lead_empresa le ON le.empresa_id = e.empresa_id
    LEFT JOIN LATERAL public.resolver_referrer(le.referrer) rr ON true
   WHERE p_supervisor_id IS NULL
      OR (rr.destino_tipo = 'supervisor' AND rr.destino_id = p_supervisor_id)
   ORDER BY bono_usd DESC, e.horas_mes DESC, e.empresa;
$$;

GRANT EXECUTE ON FUNCTION public.get_empresas_podio(uuid, date) TO anon, authenticated;

COMMENT ON FUNCTION public.get_empresas_podio(uuid, date) IS
  'Una fila por empresa productiva: horas del mes (deducidas), USD a $3/h, desglose por asesor en jsonb, y bono del referrer a $0.70/h si la empresa supera 51h. p_supervisor_id filtra las empresas referidas por ese supervisor.';

-- ----------------------------------------------------------------------------
-- 4) RPC del portal: la MISMA firma que ya consume portal-app, mas columnas.
--    Se DROP porque Postgres no permite cambiar el RETURNS TABLE con
--    CREATE OR REPLACE. Las columnas viejas se conservan: el frontend actual
--    sigue funcionando sin cambios.
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_podio_comercios_asignados(uuid);

CREATE OR REPLACE FUNCTION public.get_podio_comercios_asignados(p_supervisor_id uuid)
RETURNS TABLE (
  nombre_comercio       text,
  supervisor_nombre     text,
  horas_del_dia         numeric,
  total_horas           numeric,
  promedio_14d          numeric,
  mejor_dia_horas       numeric,
  mejor_dia_fecha       date,
  dias_con_produccion   integer,
  empresa_id            text,
  fecha                 date,
  ajuste_manual_minutos numeric,
  -- nuevas
  empresa               text,
  business_name         text,
  owner_name            text,
  referrer              text,
  agente_id             text,
  horas_mes             numeric,
  empresa_total_horas   numeric,
  empresa_agentes       integer,
  umbral_horas          numeric,
  tarifa_bono           numeric,
  bono_califica         boolean,
  bono_usd              numeric,
  detalle_empresa       jsonb
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH cfg AS (
    SELECT max(valor) FILTER (WHERE clave = 'umbral_referido_horas') AS umbral,
           max(valor) FILTER (WHERE clave = 'usd_por_hora_referido') AS tarifa,
           coalesce(max(valor) FILTER (WHERE clave = 'modo_umbral_excedente'), 0) AS modo_exc
      FROM public.bono_config
  ),
  v_mes AS (
    SELECT date_trunc('month', (now() AT TIME ZONE 'America/Caracas')::timestamp)::date AS ini
  ),
  asignados AS (
    SELECT a.nombre_comercio, a.supervisor_nombre,
           pc.fecha, pc.created_at, pc.horas_del_dia, pc.total_horas, pc.promedio_14d,
           pc.mejor_dia_horas, pc.mejor_dia_fecha, pc.dias_con_produccion,
           pc.empresa_id, pc.empresa, pc.agente_id
      FROM public.podio_comercios_asignado a
      JOIN LATERAL (
        SELECT p.*
          FROM public.podio_comercios p
         WHERE p.nombre = a.nombre_comercio
         ORDER BY p.fecha DESC NULLS LAST, p.created_at DESC NULLS LAST
         LIMIT 1
      ) pc ON true
     WHERE a.supervisor_id = p_supervisor_id
  ),
  horas_asesor AS (
    SELECT d.empresa_id, d.nombre,
           round(coalesce(sum(d.horas_del_dia) FILTER (WHERE d.medida = 'apr'), 0), 2) AS horas_mes
      FROM (
        SELECT p.empresa_id, p.nombre, p.fecha, p.medida,
               max(p.horas_del_dia) AS horas_del_dia
          FROM public.podio_comercios p, v_mes m
         WHERE p.fecha >= m.ini
           AND p.fecha <  (m.ini + interval '1 month')::date
         GROUP BY p.empresa_id, p.nombre, p.fecha, p.medida
      ) d
     GROUP BY d.empresa_id, d.nombre
  ),
  horas_empresa AS (
    SELECT h.empresa_id,
           round(sum(h.horas_mes), 2) AS total,
           count(*)::int AS agentes,
           jsonb_agg(jsonb_build_object('nombre', h.nombre, 'horas_mes', h.horas_mes)
                     ORDER BY h.horas_mes DESC, h.nombre) AS detalle
      FROM horas_asesor h
     GROUP BY h.empresa_id
  ),
  lead_empresa AS (
    SELECT DISTINCT ON (he.empresa_id)
           he.empresa_id, l.id AS lead_id, l.business_name, l.owner_name, l.referrer
      FROM horas_empresa he
      LEFT JOIN LATERAL (
        SELECT l0.*
          FROM public.leads_empresas_ia l0
         WHERE public._byp_norm2(l0.business_name) = public._byp_norm2(
                 (SELECT max(s.empresa) FROM public.podio_comercios s
                   WHERE s.empresa_id = he.empresa_id))
            OR EXISTS (
                 SELECT 1 FROM jsonb_array_elements(he.detalle) AS d
                  WHERE public._byp_norm2(l0.owner_name)
                      = public._byp_norm2(d ->> 'nombre')
               )
         ORDER BY l0.created_at ASC
         LIMIT 1
      ) l ON true
     ORDER BY he.empresa_id, l.created_at ASC NULLS LAST
  )
  SELECT s.nombre_comercio,
         s.supervisor_nombre,
         s.horas_del_dia,
         s.total_horas,
         s.promedio_14d,
         s.mejor_dia_horas,
         s.mejor_dia_fecha,
         s.dias_con_produccion,
         s.empresa_id,
         s.fecha,
         coalesce(am.ajuste_manual_minutos, 0) AS ajuste_manual_minutos,
         s.empresa,
         le.business_name,
         le.owner_name,
         le.referrer,
         s.agente_id,
         coalesce(ha.horas_mes, 0)             AS horas_mes,
         coalesce(he.total, 0)                 AS empresa_total_horas,
         coalesce(he.agentes, 0)               AS empresa_agentes,
         c.umbral                              AS umbral_horas,
         c.tarifa                              AS tarifa_bono,
         (coalesce(he.total, 0) > c.umbral)    AS bono_califica,
         CASE
           WHEN coalesce(he.total, 0) <= c.umbral THEN 0
           WHEN c.modo_exc = 1 THEN round((he.total - c.umbral) * c.tarifa, 2)
           ELSE round(he.total * c.tarifa, 2)
         END                                   AS bono_usd,
         he.detalle                            AS detalle_empresa
    FROM asignados s
    CROSS JOIN cfg c
    LEFT JOIN horas_asesor ha
           ON ha.empresa_id = s.empresa_id AND ha.nombre = s.nombre_comercio
    LEFT JOIN horas_empresa he ON he.empresa_id = s.empresa_id
    LEFT JOIN lead_empresa le  ON le.empresa_id = s.empresa_id
    LEFT JOIN LATERAL (
      SELECT am.ajuste_manual_minutos
        FROM public.ajustes_manuales am
       WHERE am.nombre = s.nombre_comercio
         AND am.ajuste_manual_fecha >= (SELECT ini FROM v_mes)
         AND am.ajuste_manual_fecha <  ((SELECT ini FROM v_mes) + interval '1 month')::date
       ORDER BY am.ajuste_manual_fecha DESC NULLS LAST, am.created_at DESC NULLS LAST
       LIMIT 1
    ) am ON true
   ORDER BY s.nombre_comercio;
$$;

GRANT EXECUTE ON FUNCTION public.get_podio_comercios_asignados(uuid) TO anon, authenticated;

COMMENT ON FUNCTION public.get_podio_comercios_asignados(uuid) IS
  'Comercios asignados a un supervisor: ultima foto del scraper + horas del mes deducidas + totales de su empresa + bono del referrer. Mantiene las columnas de la version anterior.';

-- ----------------------------------------------------------------------------
-- 5) Insumo del micro-dashboard de referidos del supervisor.
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_bonus_referidos(uuid, date);

CREATE OR REPLACE FUNCTION public.get_bonus_referidos(
  p_supervisor_id uuid DEFAULT NULL,
  p_mes           date DEFAULT NULL
)
RETURNS TABLE (
  supervisor_id     uuid,
  supervisor_alias  text,
  supervisor_nombre text,
  lead_id           bigint,
  business_name     text,
  owner_name        text,
  referrer          text,
  empresa           text,
  empresa_id        text,
  agentes           integer,
  horas_mes         numeric,
  umbral_horas      numeric,
  tarifa_bono       numeric,
  califica          boolean,
  faltan_umbral     numeric,
  bono_usd          numeric,
  via               text,
  aviso             text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT e.supervisor_id,
         e.supervisor_alias,
         e.supervisor_nombre,
         e.lead_id,
         e.business_name,
         e.owner_name,
         e.referrer,
         e.empresa,
         e.empresa_id,
         e.agentes,
         e.horas_mes,
         e.umbral_horas,
         e.tarifa_bono,
         e.bono_califica,
         e.faltan_umbral,
         e.bono_usd,
         e.via,
         CASE
           WHEN e.destino_tipo = 'sin_resolver' THEN 'referrer_no_resuelve'
           WHEN e.destino_tipo = 'agente_podio' THEN 'referido_por_agente'
           WHEN e.lead_id IS NULL            THEN 'empresa_sin_lead'
           WHEN e.horas_mes <= e.umbral_horas THEN 'bajo_umbral'
         END AS aviso
    FROM public.get_empresas_podio(p_supervisor_id, p_mes) e
   WHERE e.referrer IS NOT NULL AND btrim(e.referrer) <> ''
   ORDER BY e.bono_usd DESC, e.business_name;
$$;

GRANT EXECUTE ON FUNCTION public.get_bonus_referidos(uuid, date) TO authenticated;

COMMENT ON FUNCTION public.get_bonus_referidos(uuid, date) IS
  'Micro-dashboard de referidos: por cada empresa referida, horas del mes, umbral, bono en USD y motivo cuando no califica.';

-- ----------------------------------------------------------------------------
-- 6) Verificacion (comentada: solo lectura).
-- ----------------------------------------------------------------------------
-- SELECT empresa, agentes, horas_mes, usd_horas, bono_califica, bono_usd, via
--   FROM public.get_empresas_podio(NULL, NULL);
