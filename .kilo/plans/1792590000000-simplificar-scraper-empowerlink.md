# Plan: Simplificar scraper de EmpowerLink (horas → Ranking de su gente)

## Contexto
- Scraper actual: `D:\sincronizador\unified_scraper.js` (862 líneas, Playwright). Navega cookies, tutorial, varias pestañas (equipo, ranking directo/empresa × producidas/aprobadas, calidad), parsea sparklines SVG y escribe 5 tablas (`equipo_empowerlink`, `daily_podio`, `podio_comercios`, `empowerlink_calidad`, `equipo_snapshot`) + actualiza `estado`.
- Frontend `@aitrainer/podio/` YA lee diariamente de `daily_podio` (RPC `get_podio_daily`) y master de `equipo_empowerlink` (RPC `get_podio_equipo`). Mensual via `get_podio_mes` (`src/supabase.ts`).
- Pago: `src/utils/tarifas.ts:41` — ≥100h → $2.50/h primeras 100h + $3.3344/h extra; <100h → $2.00/h. La racha NO sube tarifa.
- Horas del mes: `src/utils/horas.ts:41` `getHorasMes` — primario `horas_aprobadas_mes` de `get_podio_mes`; respaldo `horas_aprobadas − prev_month`.
- `.env` ya tiene `EMPOWER_EMAIL`, `EMPOWER_PASS`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.

## Decisión (recomendada)
**No hacer de la JSONB `historial_diario` la fuente principal.** El frontend NO la lee; sería dato muerto a menos que también se reescriba el frontend, lo que rompe "sin riesgo de errores".

**Mantener `daily_podio` como almacén canónico de horas diarias** (el frontend lo consume con un solo `SELECT`) y simplificar el scraper a sólo:
1. `Su gente directa` × `Producidas` → `daily_podio.horas_del_dia`
2. `Su gente directa` × `Aprobadas` → `daily_podio.horas_aprobadas_dia`
3. Pestaña equipo (`Su gente`) → `equipo_empowerlink` master (`horas_aprobadas`, `no_aprobadas`, `supervisor`, `prev_month`, `flag`)

Opción B (JSONB `historial_diario` en `equipo_empowerlink`) solo como caché denormalizada opcional, y únicamente si además se actualiza el frontend para leerla.

## Tareas
1. [ ] Verificar en Supabase que existen las RPC/tabla `get_podio_daily`, `get_podio_equipo`, `get_podio_mes` y las columnas que esperan (confirmar antes de escribir el scraper).
2. [ ] Crear/scrapers simplificado: login + cerrar cookies/tutorial mínimos → "Ranking de su gente" → "Su gente directa" → "Producidas" (leer filas de tabla + valores por día) → upsert `daily_podio` (fecha, nombre, horas_del_dia, conflict fecha,nombre) → "Aprobadas" → upsert `daily_podio` (fecha, nombre, horas_aprobadas_dia) → pestaña equipo → upsert `equipo_empowerlink` master.
3. [ ] Fuera de alcance de esta simplificación: `podio_comercios`, `empowerlink_calidad`, `equipo_snapshot`, `estado` activo/inactivo, parseo complejo de sparklines SVG (conservar en `unified_scraper.js` si aún se necesita).
4. [ ] Ejecutar scraper simplificado y verificar filas en `daily_podio` y `equipo_empowerlink`.
5. [ ] Abrir `https://bypsolutionsbpo.com/aitrainer/podio/?agente=<nombre>` y confirmar que las horas se reflejan sin errores de consola.
6. [ ] (Opcional, fuera de alcance) Si se elige JSONB: `ALTER TABLE equipo_empowerlink ADD COLUMN historial_diario jsonb DEFAULT '{}'::jsonb` + actualizar frontend para leerla.

## Riesgos
- Selectores de DOM de EmpowerLink (tabla, botones "Producidas"/"Aprobadas") pueden cambiar; el scraper usa `page.evaluate` con selectores frágiles.
- Login de EmpowerLink puede requerir 2FA/CAPTCHA; si falla, no se escribe nada y el frontend muestra datos viejos (degradación elegante ya contemplada en `supabase.ts`).
- `daily_podio` tiene RLS sin políticas de lectura para `anon`; se lee vía RPC SECURITY DEFINER. El scraper escribe con service role, sin problema.
- PK `fecha,nombre` en `daily_podio`: reejecuciones son idempotentes (upsert).

## Validación
- Conteo de filas `daily_podio` de hoy == número de agentes en "Su gente directa".
- `horas_del_dia` y `horas_aprobadas_dia` numéricos ≥ 0.
- Abrir página de un agente (p. ej. Wendy Samantha Lovera Hernandez) y confirmar que sus horas del mes coinciden con suma de `daily_podio` y el pago de `calcPago`.
- Sin errores de consola en el frontend al cargar el agente.

## Preguntas abiertas (resolver antes de implementar)
- ¿Se conserva `unified_scraper.js` completo para comercios/calidad, o se reemplaza por un scraper dedicado solo a horas?
- ¿Se agrega la columna JSONB `historial_diario` o se queda sólo `daily_podio`? (Recomendación: sólo `daily_podio`.)
- ¿Hay RPC `get_podio_daily` / `get_podio_mes` ya desplegadas, o hay que crearlas?
