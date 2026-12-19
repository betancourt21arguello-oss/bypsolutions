-- Comisiones de reclutadores: $0.20/h residencial y $0.50/h comercial sobre las
-- horas aprobadas del mes de sus referidos (recruits.refer_id = recruiter.id).
-- Las horas residenciales salen de TTAI (equipo_ttai) para contribuyentes
-- activos en ttai_collector_alias; para el resto, de daily_podio + Tier 2.
-- Las comerciales salen de podio_comercios (medida 'apr'), deduplicadas igual
-- que get_podio_comercios_asignados.
CREATE OR REPLACE FUNCTION public.get_reclutadores_comisiones(
  p_mes date DEFAULT NULL,
  p_recruiter_id uuid DEFAULT NULL
)
RETURNS TABLE(
  recruiter_id uuid,
  recruiter_nombre text,
  recruiter_alias text,
  referido_id uuid,
  referido_nombre text,
  horas_residencial numeric,
  horas_comercial numeric,
  pago_residencial numeric,
  pago_comercial numeric,
  pago_total numeric
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = 'public'
AS $fn$
WITH rango AS (
  SELECT COALESCE(
           date_trunc('month', p_mes)::date,
           date_trunc('month', (now() AT TIME ZONE 'America/Caracas')::timestamp)::date
         ) AS ini
),
mes AS (
  SELECT ini, (ini + interval '1 month')::date AS fin FROM rango
),
referidos AS (
  SELECT rc.id AS recruiter_id,
         rc.full_name AS recruiter_nombre,
         rc.alias AS recruiter_alias,
         r.id AS referido_id,
         btrim(coalesce(r.full_name, '')) AS referido_nombre,
         public._byp_norm(unaccent(coalesce(r.full_name, ''))) AS nombre_norm,
         lower(btrim(coalesce(r.email, ''))) AS email_norm
    FROM public.recruiters rc
    JOIN public.recruits r ON r.refer_id = rc.id::text
   WHERE rc.role = 'reclutador'
     AND (p_recruiter_id IS NULL OR rc.id = p_recruiter_id)
),
res_ttai AS (
  SELECT ref.referido_id,
         coalesce(sum(t.approved_hours::numeric), 0) AS horas
    FROM referidos ref
    CROSS JOIN mes m
    JOIN public.equipo_ttai t
      ON public._byp_norm(unaccent(coalesce(t.nombre, ''))) = ref.nombre_norm
     AND lower(coalesce(t.organization, 'residential')) = 'residential'
     AND t.fecha >= m.ini
     AND t.fecha < m.fin
   GROUP BY ref.referido_id
),
res_podio AS (
  SELECT ref.referido_id,
         coalesce(sum(coalesce(d.horas_aprobadas_dia, 0)), 0) AS horas
    FROM referidos ref
    CROSS JOIN mes m
    JOIN public.daily_podio d
      ON public._byp_norm(unaccent(coalesce(d.nombre, ''))) = ref.nombre_norm
     AND d.fecha >= m.ini
     AND d.fecha < m.fin
   GROUP BY ref.referido_id
),
res_tier2 AS (
  SELECT ref.referido_id,
         coalesce(sum(coalesce(td.approved_hours, 0)), 0) AS horas
    FROM referidos ref
    CROSS JOIN mes m
    JOIN public.equipo_tier2 t
      ON t.status = 'complete'
     AND t.aprobacion_status = 'aprobado'
     AND (
       (ref.email_norm <> '' AND lower(btrim(coalesce(t.email, ''))) = ref.email_norm)
       OR public._byp_norm(unaccent(coalesce(t.full_name, t.email, ''))) = ref.nombre_norm
     )
    JOIN public.equipo_tier2_daily td
      ON td.email = t.email
     AND td.fecha >= m.ini
     AND td.fecha < m.fin
   GROUP BY ref.referido_id
),
es_ttai AS (
  SELECT ref.referido_id,
         EXISTS (
           SELECT 1
             FROM public.ttai_collector_alias a
            WHERE a.activo
              AND a.nombre_norm = ref.nombre_norm
         ) AS activo
    FROM referidos ref
),
com_diario AS (
  SELECT p.empresa_id, p.nombre, p.fecha, p.medida, max(p.horas_del_dia) AS horas_del_dia
    FROM public.podio_comercios p
    CROSS JOIN mes m
   WHERE p.fecha >= m.ini
     AND p.fecha < m.fin
     AND p.medida = 'apr'
   GROUP BY p.empresa_id, p.nombre, p.fecha, p.medida
),
com_horas AS (
  SELECT ref.referido_id,
         coalesce(sum(cd.horas_del_dia), 0) AS horas
    FROM referidos ref
    JOIN com_diario cd
      ON public._byp_norm(unaccent(coalesce(cd.nombre, ''))) = ref.nombre_norm
   GROUP BY ref.referido_id
),
base AS (
  SELECT ref.recruiter_id,
         ref.recruiter_nombre,
         ref.recruiter_alias,
         ref.referido_id,
         ref.referido_nombre,
         CASE WHEN coalesce(e.activo, false)
              THEN coalesce(tt.horas, 0)
              ELSE coalesce(rp.horas, 0) + coalesce(rt.horas, 0)
         END AS horas_residencial_raw,
         coalesce(ch.horas, 0) AS horas_comercial_raw
    FROM referidos ref
    LEFT JOIN es_ttai e ON e.referido_id = ref.referido_id
    LEFT JOIN res_ttai tt ON tt.referido_id = ref.referido_id
    LEFT JOIN res_podio rp ON rp.referido_id = ref.referido_id
    LEFT JOIN res_tier2 rt ON rt.referido_id = ref.referido_id
    LEFT JOIN com_horas ch ON ch.referido_id = ref.referido_id
)
SELECT b.recruiter_id,
       b.recruiter_nombre,
       b.recruiter_alias,
       b.referido_id,
       b.referido_nombre,
       round(b.horas_residencial_raw, 2) AS horas_residencial,
       round(b.horas_comercial_raw, 2) AS horas_comercial,
       round(b.horas_residencial_raw * 0.20, 2) AS pago_residencial,
       round(b.horas_comercial_raw * 0.50, 2) AS pago_comercial,
       round(b.horas_residencial_raw * 0.20 + b.horas_comercial_raw * 0.50, 2) AS pago_total
  FROM base b
 ORDER BY b.recruiter_nombre, b.referido_nombre;
$fn$;

REVOKE ALL ON FUNCTION public.get_reclutadores_comisiones(date, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_reclutadores_comisiones(date, uuid) TO authenticated, service_role;

COMMENT ON FUNCTION public.get_reclutadores_comisiones(date, uuid) IS
  'Comisiones de reclutadores: $0.20/h residencial y $0.50/h comercial por las horas del mes de sus referidos (recruits.refer_id).';
