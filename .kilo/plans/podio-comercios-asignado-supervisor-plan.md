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
- `public.podio_comercios`: fecha, nombre (sucio), vista, medida, horas_del_dia, horas_por_dia, ..., empresa
- Migración 0064 YA aplicada al proyecto: `podio_comercios` tiene empresa_id, total_horas, promedio_14d, mejor_dia_horas, mejor_dia_fecha, dias_con_produccion, periodo_dias, periodo_total_horas, índice empresa_id
- `96f596b5-27a1-4b36-ba45-1efb3c46da3b` (Daniela) existe en `recruiters` como supervisor
- `equipo_empowerlink.nombre` tiene nombres limpios que son prefijo de los nombres sucios de `podio_comercios` → poblamiento automático viable por prefijo normalizado

## Migraciones (ya creadas localmente, pendiente de aplicar en producción)
- A: `supabase/migrations/20260101000071_create_podio_comercios_asignado.sql` — tabla + RLS + índice.
- B: `supabase/migrations/20260101000072_poblar_podio_comercios_asignado.sql` — poblamiento por prefijo `podio_comercios.nombre ILIKE equipo_empowerlink.nombre || '%'` → `suppervisot_id`.
- C: `supabase/migrations/20260101000073_rpc_get_podio_comercios_asignados.sql` — `public.get_podio_comercios_asignados(p_supervisor_id uuid)` SECURITY DEFINER, GRANT EXECUTE a anon + authenticated.

## Código portal-app (ya implementado localmente en src/App.tsx)
- `useAsesoresComercialesAsignados(recruiterId)` (App.tsx:344): llama `supabase.rpc('get_podio_comercios_asignados', { p_supervisor_id: recruiterId.trim() })` donde `recruiterId = user.id` (supervisor autenticado).
- `DashboardSection` consume el hook (App.tsx:1170-1174) y renderiza la sección "Asesores Comerciales activos" (App.tsx:1872-1912) solo si `asesoresAsignados.length > 0`; `asesoresError` se muestra en alerta rosa (App.tsx:1914-1918).
- Firma del RPC vs llamada: coinciden (`p_supervisor_id uuid`).

## Problema reportado (producción)
- Al entrar al portal como supervisor: `POST .../rest/v1/rpc/get_podio_comercios_asignados 400 (Bad Request)` y la sección de asesores comerciales no aparece.
- Hipótesis principal: las migraciones 0071/0072/0073 **no fueron aplicadas al proyecto producción** `gqairkxdsezjodrlvsue`, por lo que la función `get_podio_comercios_asignados(uuid)` no existe (o su firma difiere) y Supabase devuelve 400.
- Nota: `apply_migrations.js` (raíz) solo lista las migraciones 67/68/69; no incluye 0071/0072/0073.

## Decisiones (confirmadas por el usuario)
1. Tabla `public.podio_comercios_asignado` — nueva migración (A).
2. Poblamiento automático por prefijo normalizado (B); sin match → `supervisor_id = NULL` (comercio no aparece para nadie; ajuste manual posterior).
3. RPC `get_podio_comercios_asignados(p_supervisor_id uuid)` — SECURITY DEFINER, grant a anon + authenticated (C).
4. portal-app: la sección "Asesores Comerciales activos" muestra solo comerciales con supervisor asignado en `podio_comercios_asignado` (NO placeholders "Asesor Comercial NNN"). Por cada uno: nombre sucio, horas hoy, promedio/día (`promedio_14d`), conexión hoy (`horas_del_dia > 0`).

## Tareas de implementación (en orden)

### 1. Diagnóstico del 400 (obligatorio antes de aplicar)
- [ ] Reproducir en navegador como supervisor y capturar el cuerpo completo del error de `supabase.rpc` en el `catch` de `useAsesoresComercialesAsignados` (`error.message`, `error.code`, `error.details`, `error.hint`, `error.body`). Actualmente solo se guarda `err.message` (App.tsx:370).
- [ ] Confirmar causa: ¿"function get_podio_comercios_asignados(uuid) does not exist" (migración no aplicada), ¿"invalid input syntax for type uuid" (user.id no es UUID válido), ¿otro error de Postgres dentro de la función SECURITY DEFINER?
- [ ] Verificar en Supabase Dashboard (SQL Editor) si existe la función `public.get_podio_comercios_asignados(uuid)` en el proyecto `gqairkxdsezjodrlvsue`.

### 2. Aplicar migraciones en producción (una vez confirmada la causa)
- [ ] Añadir `supabase/migrations/20260101000071_...sql`, `0072_...sql`, `0073_...sql` al array `files` de `apply_migrations.js` (o aplicar vía Supabase Dashboard SQL Editor en orden 0071 → 0072 → 0073).
- [ ] Ejecutar `apply_migrations.js` contra `gqairkxdsezjodrlvsue` (requiere `SUPABASE_ACCESS_TOKEN`/token embebido; revisar `apply_migrations.js:4`).
- [ ] Verificar que las 3 migraciones se aplicaron sin errores y que la función existe.

### 3. Verificar datos del supervisor
- [ ] `SELECT * FROM public.podio_comercios_asignado WHERE supervisor_id = '<id del supervisor>'` → debe devolver filas (ej. Daniela `96f596b5-27a1-4b36-ba45-1efb3c46da3b`).
- [ ] Confirmar que esas `nombre_comercio` tienen fila en `public.podio_comercios` (el JOIN LATERAL del RPC requiere coincidencia por `nombre`).
- [ ] Si no hay filas para el supervisor: poblar manualmente con `INSERT` (ajuste manual) o revisar poblamiento B.

### 4. Validación en portal-app
- [ ] `npm run build` en `portal-app/` exitoso.
- [ ] Typecheck: `npx tsc -p portal-app/tsconfig.json --noEmit` (o `tsc`) sin errores nuevos.
- [ ] Navegador: login de supervisor → sección "Asesores Comerciales activos" se renderiza con filas (nombre, horas hoy, promedio/día, conexión hoy) y **no** hay 400 en consola.
- [ ] Si `asesoresAsignados` está vacío (sin datos para ese supervisor): confirmar que es por falta de datos, no por error; no romper la UI.

## Validación
- SQL: `SELECT * FROM podio_comercios_asignado WHERE supervisor_id = '96f596b5-27a1-4b36-ba45-1efb3c46da3b'` → comercios de Daniela.
- portal-app: al loguear Daniela, su sección muestra los comercios asignados con horas, promedio/día, conexión hoy; sin 400 en consola.

## Riesgos
- Coincidencia por prefijo de nombres sucios es frágil; nombres sin match quedan con `supervisor_id = NULL` (ajuste manual posterior).
- `podio_comercios` no tiene PK única sobre `(nombre, fecha)`; el RPC toma la última fila por `nombre_comercio`.
- Si la migración ya está aplicada pero el 400 persiste, la causa es otra (firma del parámetro, UUID inválido, RLS/permiso); el diagnóstico del paso 1 la definirá.

## Abiertos / preguntas
- ¿Se confirma que `apply_migrations.js` (token embebido) tiene permiso para escribir en el proyecto producción `gqairkxdsezjodrlvsue`? Si no, usar Supabase Dashboard SQL Editor.
- ¿El supervisor que accede tiene filas en `podio_comercios_asignado`? Si no, el 400 podría ser solo síntoma y el problema real es falta de datos (asignación manual pendiente).
