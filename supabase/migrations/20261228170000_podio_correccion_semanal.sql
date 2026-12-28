-- ============================================================================
-- Correccion semanal canonica + reparacion de huecos de captura (dic-2026)
-- ============================================================================
-- Contexto: la racha semanal sumaba 8 filas DOM->DOM desde daily_podio. Cada
-- fila diaria YA es una jornada completa (etiqueta D = D-1 20:01 -> D 20:00
-- Caracas), asi que la ventana dom->dom contaba dos veces la jornada del
-- sabado 20:01 -> domingo 20:00 (cierre de una semana y fila inicial de la
-- siguiente) y la suma de "Rachas pasadas" no cuadraba con el total del mes
-- (caso Karegly, dic-2026: se mostraban 85.2h aprobadas contra 79.2h reales).
--
-- Semana canonica: 7 filas LUN->DOM; `semana` = domingo de cierre,
-- fecha_inicio = lunes, fecha_fin = domingo. Verde = >=25h APROBADAS (igual
-- que el pago). horas_en_espera_qc = producidas - aprobadas (residual sin
-- aprobar: en revision de QC + rechazadas).
--
-- Reparaciones de datos (04-05/12): capturas a media jornada que nunca se
-- corrigieron dejaron filas en 0.00 pese a produccion aprobada real.
-- Verificado contra podio_minute_monthly (dic-2026) y el detalle por video
-- del portal. En Monica Lopez el faltante (prod 4.05 / aprob 3.54) se asigna
-- al 04/12 — la captura defectuosa comprobada a nivel de equipo —; todos los
-- dias sospechosos (04, 05 y 06/12) caen en la misma semana lun->dom, por lo
-- que semana y mes quedan exactos y el reparto por dia puede reasignarse si
-- aparece el detalle por video, sin mover totales. Los UPDATE van guardados
-- por los valores actuales: reejecutar la migracion es inocuo.
--
-- podio_recalcular_semanal() recalcula podio_semanal desde daily_podio (la
-- misma fuente que usa get_podio_mes) replicando la derivacion aprobada del
-- frontend (horas_aprobadas_dia si existe; si no, produccion - qc_efectivo
-- de v_daily_podio). Idempotente: borra el rango y lo reinserta.
--
-- OJO: el escritor externo podio_semanal.js puede volver a escribir filas
-- dom->dom en semanas futuras. El frontend las ignora (exige fecha_inicio
-- en lunes y >=7 dias registrados) y calcula la racha desde las filas
-- diarias, que son la fuente de verdad unica.
-- ============================================================================

-- --- 1) Reparacion de huecos: Karegly (detalle por video, todo aprobado) --
update public.daily_podio
set horas_del_dia = 1.51,
    horas_aprobadas_dia = 1.51
where nombre = 'Karegly Nitokris Navarro Castillo'
  and fecha = '2026-12-04'
  and horas_del_dia = 0
  and horas_aprobadas_dia = 0;

update public.daily_podio
set horas_del_dia = 1.41,
    horas_aprobadas_dia = 1.41
where nombre = 'Karegly Nitokris Navarro Castillo'
  and fecha = '2026-12-05'
  and horas_del_dia = 0
  and horas_aprobadas_dia = 0;

-- --- 2) Reparacion de hueco: Monica Lopez (faltante vs Minute, dic) -------
update public.daily_podio
set horas_del_dia = 4.15,
    horas_aprobadas_dia = 3.64
where lower(nombre) = lower('Mónica López')
  and fecha = '2026-12-04'
  and horas_del_dia = 0.10
  and horas_aprobadas_dia = 0.10;

-- --- 3) Recalculo canonico de podio_semanal --------------------------------
create or replace function public.podio_recalcular_semanal(
  p_desde date default '2026-08-23',  -- domingo de cierre (inclusive)
  p_hasta date default '2026-12-27'   -- domingo de cierre (inclusive)
)
returns integer
language plpgsql
as $$
declare
  v_desde date := p_desde;
  v_hasta date := p_hasta;
  v_max date;
  v_n integer;
begin
  select max(fecha) into v_max from public.daily_podio;
  if v_max is null then
    return 0;
  end if;

  -- Ambos limites son domingos de cierre: se ajustan al domingo <= limite
  -- ((dow+7)%7 = dias desde el ultimo domingo; domingo=0). El hasta jamas
  -- supera la ultima fecha que daily_podio realmente cubre.
  v_desde := v_desde - (((extract(dow from v_desde))::int + 7) % 7);
  v_hasta := least(
    v_hasta - (((extract(dow from v_hasta))::int + 7) % 7),
    v_max   - (((extract(dow from v_max))::int + 7) % 7)
  );
  if v_hasta < v_desde then
    return 0;
  end if;

  delete from public.podio_semanal
  where semana >= v_desde and semana <= v_hasta;

  with semanas as (
    select generate_series(v_desde, v_hasta, interval '7 days')::date as cierre
  ),
  qc_snapshot as (
    select q.fecha,
           public._byp_norm(unaccent(q.nombre)) as nombre_norm,
           sum(public._byp_num(q.en_espera_qc)) as qc_dia
    from public.equipo_snapshot q
    where nullif(btrim(coalesce(q.en_espera_qc, '')), '') is not null
    group by q.fecha, public._byp_norm(unaccent(q.nombre))
  ),
  dias as (
    select d.nombre,
           s.cierre,
           d.fecha,
           d.horas_del_dia as prod,
           coalesce(
             d.horas_aprobadas_dia,
             greatest(0, d.horas_del_dia
               - coalesce(nullif(d.en_espera_qc, 0), q.qc_dia, 0))
           ) as aprob,
           (d.horas_aprobadas_dia is not null) as con_dato_qc
    from public.daily_podio d
    join semanas s
      on d.fecha > s.cierre - 7
     and d.fecha <= s.cierre
    left join qc_snapshot q
      on q.fecha = d.fecha
     and q.nombre_norm = public._byp_norm(unaccent(d.nombre))
  ),
  agg as (
    select nombre, cierre,
           sum(prod) as prod,
           sum(aprob) as aprob,
           count(*)::integer as registrados,
           count(*) filter (where prod > 0)::integer as con_prod,
           count(*) filter (where aprob > 0)::integer as con_aprob,
           count(*) filter (where con_dato_qc)::integer as con_dato,
           max(aprob) as mejor
    from dias
    group by nombre, cierre
  ),
  mejor_fecha as (
    select distinct on (nombre, cierre) nombre, cierre, fecha
    from dias
    order by nombre, cierre, aprob desc, fecha
  )
  insert into public.podio_semanal (
    semana, fecha_inicio, fecha_fin, nombre,
    horas_producidas, horas_aprobadas, horas_en_espera_qc,
    dias_registrados, dias_con_produccion, dias_con_aprobacion,
    mejor_dia, mejor_fecha, calculado_at, nota_limites,
    dias_con_dato_qc, cobertura_qc
  )
  select
    a.cierre,
    a.cierre - 6,
    a.cierre,
    a.nombre,
    round(a.prod, 2),
    round(a.aprob, 2),
    round(a.prod - a.aprob, 2),
    a.registrados,
    a.con_prod,
    a.con_aprob,
    round(a.mejor, 2),
    m.fecha,
    now(),
    'Semana canonica lun-dom: 7 filas diarias (cada fila ya es una jornada dom 20:01 -> dom 20:00), sin solape. Verde >=25h aprobadas. horas_en_espera_qc = producidas - aprobadas (residual sin aprobar).',
    a.con_dato,
    case when a.registrados > 0
         then round(a.con_dato::numeric / a.registrados, 2)
         else 0 end
  from agg a
  join mejor_fecha m
    on m.nombre = a.nombre and m.cierre = a.cierre;

  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

comment on function public.podio_recalcular_semanal(date, date) is
  'Recalcula podio_semanal en ventana canonica lun->dom (7 filas) desde daily_podio. Idempotente. Ver migracion 20261228170000_podio_correccion_semanal.';

-- Recalcular el historico cubierto por daily_podio (filas desde 2026-08-15;
-- primera semana completa lun->dom: cierre 2026-08-23).
select public.podio_recalcular_semanal();
