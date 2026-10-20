# Plan: Export planilla de pago (CSV) desde Supabase

## Objetivo
Generar archivos CSV con los datos de pago de agentes residenciales, comerciales y supervisores, extrayendo los datos de Supabase y aplicando las reglas de tarifa definidas por el usuario.

## Contexto del códigobase
- Proyecto: `D:\crm byp solutions` (monorepo Vite + scripts Node/TS).
- Acceso a Supabase: `@supabase/supabase-js` ya es dependencia (`^2.109.0` en root).
- Tiempo de ejecución de scripts: `tsx` (devDependency) y `node`.
- Variables de entorno: `.env` (root) con `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY`.
- Tablas relevantes (ya creadas en Supabase):
  - `public.equipo_empowerlink(nombre, supervisor, horas_aprobadas text, no_aprobadas text)` — agente, supervisor, horas aprobadas/rechazadas.
  - `public.daily_podio(fecha, nombre, horas_del_dia)` — horas producidas por día.
  - `public.ajustes_manuales(nombre, ajuste_manual_monto numeric [horas], ajuste_manual_fecha)` — ajuste manual en HORAS del mes.
  - `public.agente_linea(nombre, linea 'residencial'|'comercial')` — línea de campaña por agente.
  - `public.profiles(full_name, whatsapp, email, ...)` — contacto de agente/supervisor.
  - `public.recruit_payment_methods(full_name, email, binance_id, ...)` — Binance ID.
- RPCs existentes de referencia: `get_podio_mes`, `get_pagos_supervisores`, `_base_pagos` (usan `date_trunc('month', now() AT TIME ZONE 'America/Caracas')` para el mes en zona Caracas).
- RLS: varias tablas restringen al rol anon; el script usará `SUPABASE_SERVICE_ROLE_KEY` (misma estrategia que `scripts/_verificar_pagos.mjs`).

## Decisiones (confirmadas con el usuario)
1. **Formato de salida:** `.csv` (una tabla por archivo, sin dependencias nuevas).
2. **Mes de exportación:** parámetro opcional; por defecto mes actual en zona `America/Caracas`.
3. **Fuentes de verdad por columna:**
   - horas producidas = `SUM(daily_podio.horas_del_dia)` del mes.
   - horas aprobadas = `equipo_empowerlink.horas_aprobadas` (texto, parsear).
   - horas rechazadas = `equipo_empowerlink.no_aprobadas` (texto, parsear).
   - nombre agente = `equipo_empowerlink.nombre`.
   - whatsapp/email = `profiles` (join por nombre normalizado).
   - binanceID = `recruit_payment_methods.binance_id` (join por nombre/email normalizado).
   - línea = `agente_linea.linea`; fallback regla nombre `ILIKE 'asesor comercial%'` → comercial, sino residencial.
   - contacto supervisor = mismas tablas (`profiles`/`recruit_payment_methods`) por nombre del supervisor.
4. **Regla de tarifa (residencial):** base de horas = horas producidas + ajuste manual (horas).
   - base < 100 → $2 × base.
   - base == 100 → $2.5 × 100.
   - base > 100 → ($2.5 × 100) + ($3.33 × (base − 100)).
5. **Regla de tarifa (comercial):** $3 × base de horas.
6. **Ajuste manual:** columna separada (horas) y se suma a horas producidas antes de aplicar la tarifa (misma lógica que `get_podio_mes`/`ajustes_manuales`).
7. **Supervisores:** agrupar agentes por `equipo_empowerlink.supervisor`; horas residenciales/comerciales = suma de horas base del equipo; total a pagar = suma de montos del equipo; contacto del supervisor desde `profiles`/`recruit_payment_methods`.

## Tareas de implementación
1. Crear script `scripts/export_planilla_pago.mjs` (ESM).
   - Leer `.env` (root) para `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY`.
   - Crear cliente Supabase con service role key.
   - Función helper de normalización de nombre (lowercase + trim + quitar tildes equivalente a `_byp_norm`/`unaccent`) para hacer joins en JS.
   - Argumento CLI opcional `--mes YYYY-MM` (default: mes actual Caracas).
2. Consultar datos (una query por tabla, filtrando por mes cuando aplique):
   - `daily_podio` agregado por `nombre` en el mes (`SUM(horas_del_dia)`).
   - `equipo_empowerlink` (todos los agentes del mes/actuales).
   - `ajustes_manuales` agregado por `nombre` en el mes (`SUM(ajuste_manual_monto)`).
   - `agente_linea` (nombre, linea).
   - `profiles` (full_name, whatsapp, email).
   - `recruit_payment_methods` (full_name, email, binance_id).
3. Construir fila por agente:
   - línea, horas producidas, aprobadas, rechazadas, ajuste manual (horas), base de horas, tarifa aplicada, monto total a pagar, whatsapp, email, binance_id, supervisor.
   - Separar en dos listas: residenciales y comerciales.
4. Construir tabla de supervisores:
   - agrupar agentes por supervisor; sumar horas base residenciales/comerciales y montos; buscar contacto del supervisor en `profiles`/`recruit_payment_methods`.
   - Filas sin supervisor van a grupo "Sin supervisor".
5. Escribir 3 archivos CSV en la raíz (o `exports/`):
   - `planilla_residencial_<mes>.csv`
   - `planilla_comercial_<mes>.csv`
   - `planilla_supervisores_<mes>.csv`
   - Cabeceras exactamente como pidió el usuario (acento/tildes según especificación).
6. Prueba manual: ejecutar `npx tsx scripts/export_planilla_pago.mjs` y `npx tsx scripts/export_planilla_pago.mjs 2026-09`; verificar que los CSV se generan y que los montos cuadran contra `get_pagos_supervisores` / `get_podio_mes` para el mismo mes.

## Columnas de salida

Residencial (`planilla_residencial_<mes>.csv`):
Agente, horas_producidas, horas_aprobadas, horas_rechazadas, ajuste_manual_horas, tarifa_usd_hora, monto_total_a_pagar, telefono_whatsapp, binance_id, correo

Comercial (`planilla_comercial_<mes>.csv`): misma estructura, tarifa fija $3.

Supervisores (`planilla_supervisores_<mes>.csv`):
supervisor, horas_residenciales_equipo, horas_comerciales_equipo, total_a_pagar, binance_id, correo, telefono_whatsapp

## Riesgos
- Nombres no coinciden exactamente entre tablas (tildes, mayúsculas, apodos); mitigación: normalización en JS (lowercase, trim, remover tildes).
- `horas_aprobadas`/`no_aprobadas` son texto en `equipo_empowerlink`; parsear con `Number()` y fallback `0`.
- Agente sin fila en `profiles`/`recruit_payment_methods`: dejar whatsapp/email/binance vacío.
- RLS: usar service role key; no exponer la clave en el repositorio (leer solo de `.env`, que no se sube).

## Validación
- Ejecutar script sin `--mes` y con `--mes 2026-09`; confirmar 3 CSV generados con filas y cabeceras correctas.
- Comparar `total_a_pagar` de supervisores contra suma de montos de sus agentes y contra `get_pagos_supervisores` del mismo mes (orden/approx).
- Confirmar que no hay credenciales impresas en consola ni en los CSV.

## Fuera de alcance
- Crear/new migration o RPC en Supabase (todo se resuelve en JS sobre tablas existentes).
- Enviar por email o subir a Google Sheets.
- Generar `.xlsx` (usuario eligió `.csv`).
