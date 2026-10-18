# Plan: Asignar supervisor a asesores comerciales y mostrar su producción

## Objetivo
Que cada asesor comercial (datos del scraper en `public.podio_comercios`) tenga un supervisor asignado (de `public.recruiters`) y que ese supervisor lo vea con sus horas al entrar en:
- `@portal-app/` (usuario `96f596b5-27a1-4b36-ba45-1efb3c46da3b` = Daniela)
- `@aitrainer/podio/`
- `@aitrainer/informediario/` (sección aparte: producción hoy, últimos 7 días, semana en curso, semana pasada)

## Contexto verificado (código leído)
- Supabase proyecto: `gqairkxdsezjodrlvsue` (portal-app/.env)
- `public.recruiters`: id (uuid, FK auth.users), full_name, email, role ('supervisor'|'reclutador'), sup_name, alias, Sup_URL
- `public.equipo_empowerlink`: nombre, horas_aprobadas, no_aprobadas, supervisor (text), suppervisot_id (uuid, trigger-synced desde supervisor::uuid), estado, flag
- `public.get_equipo(p_supervisor_id text)` RPC SECURITY DEFINER: devuelve equipo donde `suppervisot_id = p_supervisor_id`
- `public.podio_comercios`: fecha, nombre (sucio, ej. "Alejandro Eduardo Davila Gutiérrezcon el celular desde el 15 octalejandro barber"), vista, medida, horas_del_dia, horas_por_dia, ..., empresa
- Migración 0064 YA aplicada al proyecto: `podio_comercios` tiene empresa_id, total_horas, promedio_14d, mejor_dia_horas, mejor_dia_fecha, dias_con_produccion, periodo_dias, periodo_total_horas, índice empresa_id
- `96f596b5-27a1-4b36-ba45-1efb3c46da3b` (Daniela) existe en `recruiters` como supervisor
- `equipo_empowerlink.nombre` tiene nombres limpios que son prefijo de los nombres sucios de `podio_comercios` → poblamiento automático viable por prefijo normalizado
- No existe tabla `public.podio_comercios_asignado`

## Decisiones (confirmadas por el usuario)
1. **Tabla `public.podio_comercios_asignado`** — nueva migración.
2. **Poblamiento automático** por prefijo normalizado `podio_comercios.nombre` ↔ `equipo_empowerlink.nombre` → `suppervisot_id`; sin match, `supervisor_id = NULL`.
3. **RPC `get_podio_comercios_asignados(p_supervisor_id uuid)`** — SECURITY DEFINER, grant a anon + authenticated.
4. **portal-app**: la sección "Asesores Comerciales activos" **SUSTITUYE** la actual de `get_equipo`. Muestra solo los comerciales que tienen supervisor asignado en `podio_comercios_asignado` (por tanto NO se muestran los placeholders "Asesor Comercial 008/009/..."). Por cada uno: nombre sucio, horas hoy, promedio/día (`promedio_14d`), conexión hoy (`horas_del_dia > 0`).
5. **aitrainer/podio**: incluir comerciales con columna `supervisor` desde `podio_comercios_asignado.supervisor_nombre`.
6. **aitrainer/informediario**: sección APARTE de asesores comerciales con producción hoy / últimos 7 días / semana en curso / semana pasada (desde `podio_comercios`).

## SQL (migraciones)

### Migración A: tabla + RLS + índice
```sql
CREATE TABLE IF NOT EXISTS public.podio_comercios_asignado (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre_comercio text NOT NULL UNIQUE,
  supervisor_id uuid NOT NULL REFERENCES public.recruiters(id) ON DELETE CASCADE,
  supervisor_nombre text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_podio_comercios_asignado_supervisor
  ON public.podio_comercios_asignado(supervisor_id);
ALTER TABLE public.podio_comercios_asignado ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public_read_podio_comercios_asignado"
  ON public.podio_comercios_asignado FOR SELECT TO anon, authenticated USING (true);
```

### Migración B: poblamiento automático (una sola vez)
```sql
INSERT INTO public.podio_comercios_asignado (nombre_comercio, supervisor_id, supervisor_nombre)
SELECT DISTINCT
  pc.nombre,
  e.suppervisot_id,
  r.full_name
FROM (
  SELECT DISTINCT nombre FROM public.podio_comercios
  WHERE nombre ~ '^[0-9]+$' IS FALSE
) pc
JOIN public.equipo_empowerlink e
  ON pc.nombre ILIKE e.nombre || '%'
JOIN public.recruiters r ON r.id = e.suppervisot_id
ON CONFLICT (nombre_comercio) DO UPDATE
SET supervisor_id = EXCLUDED.supervisor_id,
    supervisor_nombre = EXCLUDED.supervisor_nombre;
```

### Migración C: RPC
```sql
CREATE OR REPLACE FUNCTION public.get_podio_comercios_asignados(p_supervisor_id uuid)
RETURNS TABLE (
  nombre_comercio text,
  supervisor_nombre text,
  horas_del_dia numeric,
  total_horas numeric,
  promedio_14d numeric,
  mejor_dia_horas numeric,
  mejor_dia_fecha date,
  dias_con_produccion integer,
  empresa_id uuid,
  fecha date
)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT
    a.nombre_comercio,
    a.supervisor_nombre,
    pc.horas_del_dia,
    pc.total_horas,
    pc.promedio_14d,
    pc.mejor_dia_horas,
    pc.mejor_dia_fecha,
    pc.dias_con_produccion,
    pc.empresa_id,
    pc.fecha
  FROM public.podio_comercios_asignado a
  JOIN LATERAL (
    SELECT * FROM public.podio_comercios pc2
    WHERE pc2.nombre = a.nombre_comercio
    ORDER BY pc2.fecha DESC NULLS LAST, pc2.created_at DESC NULLS LAST
    LIMIT 1
  ) pc ON true
  WHERE a.supervisor_id = p_supervisor_id;
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_podio_comercios_asignados(uuid) TO anon, authenticated;
```

## Tareas de implementación (en orden)
1. [ ] Migración A: crear `podio_comercios_asignado` + RLS + índice.
2. [ ] Migración B: poblar `podio_comercios_asignado` por prefijo.
3. [ ] Migración C: crear RPC `get_podio_comercios_asignados`.
4. [ ] portal-app `DashboardSection`: consumir RPC con `user.id`; render sección asesores comerciales activos (nombre sucio, horas hoy, promedio/día, conexión hoy); sustituir la sección actual de `get_equipo`.
5. [ ] aitrainer/podio: incluir comerciales con columna supervisor.
6. [ ] aitrainer/informediario: sección aparte de comerciales con las 4 ventanas de producción (hoy, 7d, semana en curso, semana pasada) desde `podio_comercios`.

## Validación
- `SELECT * FROM podio_comercios_asignado WHERE supervisor_id = '96f596b5-27a1-4b36-ba45-1efb3c46da3b'` → comercios de Daniela.
- portal-app: al loguear Daniela, su sección muestra Alejandro Eduardo Davila Gutiérrez... con horas, promedio/día, conexión hoy.
- informediario: sección aparte muestra comerciales con producción hoy / 7d / semana en curso / semana pasada.

## Riesgos
- Coincidencia por prefijo de nombres sucios es frágil; nombres sin match quedan con `supervisor_id = NULL` (ajuste manual posterior).
- `podio_comercios` no tiene PK única sobre `(nombre, fecha)`; el RPC toma la última fila por `nombre_comercio`.
