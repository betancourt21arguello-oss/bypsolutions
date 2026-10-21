# Plan: Optimizar scraper unificado de EmpowerLink (horas → podio, empresas, informediario)

## Contexto
- Scraper actual: `D:\sincronizador\unified_scraper.js` (862 líneas, Playwright). Navega cookies/tutorial, lee `Su gente directa` × `Producidas/Aprobadas` → `daily_podio`; `Su gente` → `equipo_empowerlink`; `Gente de sus empresas` → `podio_comercios`; `Calidad` → `empowerlink_calidad`; snapshot → `equipo_snapshot`; estado → `equipo_empowerlink.estado`. Upsert por lotes con conflictos (`fecha,nombre`). Ya es idempotente.
- `@aitrainer/podio/` lee: `equipo_empowerlink` (RPC `get_podio_equipo`), `daily_podio` (RPC `get_podio_daily`), `get_podio_mes`, `get_podio_semanal`, `get_podio_ajustes_manuales`. Pago: `src/utils/tarifas.ts:41` (≥100h → $2.50/h primeras 100h + $3.3344/h extra; <100h → $2.00/h; racha NO sube tarifa). Horas del mes: `src/utils/horas.ts:41`.
- `@aitrainer/empresas/` lee tabla `asesores_comerciales` (migración `20260101000065`, política SELECT pública para `anon`) con columnas `horas, horas_aprobadas, horas_rechazadas, horas_en_espera, ajuste_manual_minutos, scraped_at, ...`. `src/lib/periodo.ts` ya usa `ajuste_manual_minutos`.
- `@aitrainer/informediario/` lee: `equipo_empowerlink` (RPC `get_informe_roster`), `podio_hoy` (vista pública), `v_daily_podio` (RPC `get_podio_daily`, 30 días), `informe_diario` (RPC `get_informe_rango`), `minute_scrapper` (RPC `get_minute_dia`). Hace 6 fetches en `Promise.all` + 2 llamadas `fetchInformeRango` (hoy + últimos 7 días).
- `.env` ya tiene `EMPOWER_EMAIL`, `EMPOWER_PASS`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_*`.

## Decisiones (resueltas)
1. **Mantener `unified_scraper.js` como scraper único.** No crear scraper nuevo ni simplificado. Evita duplicar login/navegación y mantiene integridad de todas las tablas.
2. **Almacén canónico de horas:** `daily_podio` (fecha, nombre, horas_del_dia, horas_aprobadas_dia) + `equipo_empowerlink` (master) + `asesores_comerciales` (app `empresas`) + `podio_comercios` (comercios). **No** usar JSONB `historial_diario` como fuente principal (el frontend actual no la lee).
3. **Historial:** ya queda cubierto por `daily_podio` (fecha,nombre) y `equipo_snapshot` (snapshot diario). Permite ver series de 14/30 días en podio e informediario.
4. **Ajustes manuales en minutos:** usar lo que ya existe — `get_podio_ajustes_manuales` (podio) y columna `asesores_comerciales.ajuste_manual_minutos` (empresas). El scraper **no debe sobrescribir** `ajuste_manual_minutos` con NULL al hacer upsert en `asesores_comerciales`. El admin edita los minutos directamente en Supabase (SQL Editor o tabla).
5. **Frontend `informediario`:** unir las 2 llamadas `fetchInformeRango(fecha,fecha)` + `fetchInformeRango(-7,fecha)` en una sola de 8 días y partir en cliente. Reducir `fetchPodioDaily(30)` → `fetchPodioDaily(14)` (suficiente para la semana de racha de 8 días + margen). `podio` y `empresas` ya usan `Promise.all`; no requieren cambios estructurales.

## Tareas
1. [ ] Verificar en Supabase que existen las RPC y tablas: `get_podio_daily`, `get_podio_equipo`, `get_podio_mes`, `get_podio_ajustes_manuales`, `get_informe_roster`, `get_informe_rango`, `get_minute_dia`, `get_podio_semanal`; tablas `daily_podio`, `equipo_empowerlink`, `asesores_comerciales`, `podio_comercios`, `empowerlink_calidad`, `equipo_snapshot`, `minute_scrapper`.
2. [ ] Optimizar `unified_scraper.js`:
   - a. Login + cerrar cookies/tutorial (mínimo, ya existe).
   - b. `extraerRanking` robusto para "Su gente directa" × `Producidas` → `daily_podio.horas_del_dia` y × `Aprobadas` → `daily_podio.horas_aprobadas_dia`, conflict `fecha,nombre`, upsert por lotes (200).
   - c. `extraerEquipo` → `equipo_empowerlink` (nombre, horas_aprobadas, no_aprobadas, supervisor, prev_month, flag, fuente), **preservando** `ajuste_manual_minutos` de filas existentes (upsert parcial o SELECT antes del upsert).
   - d. `procesarComercios` → `podio_comercios` (fecha, nombre, vista, medida, horas_del_dia, empresa_id).
   - e. `procesarCalidad` → `empowerlink_calidad` (conflict `data_id`).
   - f. `tomarSnapshot` → `equipo_snapshot` (conflict `fecha,nombre`).
   - g. `actualizarEstadoProduccion` → `equipo_empowerlink.estado` (activo/inactivo).
   - h. NUEVO: escribir en `asesores_comerciales` (asesor, fecha, horas, horas_aprobadas, horas_rechazadas, horas_en_espera, ajuste_manual_minutos, scraped_at, …) para app `empresas`, conflict por `asesor,fecha` (o PK de la tabla).
3. [ ] Ajustes manuales en minutos: confirmar que `asesores_comerciales.ajuste_manual_minutos` y `get_podio_ajustes_manuales` están desplegadas; documentar cómo el admin edita minutos en Supabase (no requiere código).
4. [ ] Optimizar carga frontend `informediario`:
   - a. Unir `fetchInformeRango(fecha,fecha)` + `fetchInformeRango(-7,fecha)` en `fetchInformeRango(sumarDias(fecha,-7),fecha)` (una llamada) y particionar en cliente (hoy vs últimos 7).
   - b. Reducir `fetchPodioDaily(30)` → `fetchPodioDaily(14)`.
   - c. Revisar que `podio_hoy` siga con `.limit(2000)` y `get_podio_daily` con `p_dias=14`.
5. [ ] Ejecutar scraper y validar:
   - Conteo de filas `daily_podio` de hoy == número de agentes en "Su gente directa".
   - `horas_del_dia` / `horas_aprobadas_dia` numéricos ≥ 0.
   - `asesores_comerciales` tiene filas de hoy con `scraped_at`.
   - Abrir `https://bypsolutionsbpo.com/aitrainer/podio/?agente=<nombre>`, `/empresas/?asesor=<nombre>`, `/informediario/` y confirmar datos correctos, sin errores de consola.
   - Confirmar que `ajuste_manual_minutos` existente no se borra tras reejecución del scraper.

## Riesgos
- Selectores DOM de EmpowerLink (`table tbody tr`, botones "Producidas"/"Aprobadas", SVG sparklines) pueden cambiar sin aviso; el scraper usa `page.evaluate` con selectores frágiles.
- Login de EmpowerLink puede requerir 2FA/CAPTCHA; si falla, no se escribe nada y los frontends muestran datos viejos (degradación elegante ya contemplada en `supabase.ts`).
- Lecturas con clave `anon` de `equipo_empowerlink`/`minute_scrapper` requieren RPC SECURITY DEFINER; escrituras del scraper usan service role (sin problema).
- Idempotencia: upsert por `fecha,nombre` (o PK) evita duplicados en reejecuciones.

## Validación de éxito
- Scraper termina sin errores fatales y escribe filas en `daily_podio`, `equipo_empowerlink`, `asesores_comerciales`.
- Las 3 apps cargan instantáneamente y muestran horas consistentes con Supabase.
- Un ajuste manual de minutos en `asesores_comerciales` se refleja en `/empresas/` sin que el scraper lo borre.

## Fuera de alcance
- Crear tabla JSONB `historial_diario` nueva.
- Reescribir los frontends (salvo el ajuste puntual de `informediario` para unir llamadas y reducir días).
- Agregar autenticación de supervisor a los portales (ya se documenta como posible pero no se pide).

## Pregunta abierta (una)
¿Se valida que el login de EmpowerLink no requiere 2FA/CAPTCHA antes de automatizar el scraper en servidor, o se asume que la sesión con `EMPOWER_EMAIL`/`EMPOWER_PASS` de `.env` entra directo? (Recomendado: probar login manual una vez; si pide 2FA, se necesita token/cookie pre-autenticada.)