# Plan: Florimelda Sánchez Sanchez y Richard Rafael Andrade Pinto no aparecen "en racha"

## Goal
Que Florimelda Sánchez Sanchez y Richard Rafael Andrade Pinto aparezcan con racha semanal activa (semana verde, `enRacha === true`) en el podio de aitrainer, ya que según los screenshots de empowerlink ambas semanas cerradas superan las 25h producidas (domingo a domingo).

## Contexto / hallazgos
- Repo: `D:\crm byp solutions\aitrainer\podio` (Vite + React + Supabase).
- La racha se calcula en `src/utils/rachaDaily.ts` (`computeRachaDaily` → `construirRachaDailyMap`, llamado en `App.tsx:141`).
- `enRacha` = `semanasEnRacha >= 1` (rachaDaily.ts:469). `semanasEnRacha` cuenta semanas CERRADAS consecutivas (más reciente primero) que sean `evaluable && cumple` (rachaDaily.ts:463-467).
- `cumple` para una semana cerrada = `aprobadas >= 25` (rachaDaily.ts:425 `filaDesdeTabla` y ts:452 para la reconstrucción por daily_podio).
- **Regla actual: la meta de 25h de la racha se mide SOLO sobre horas APROBADAS** (`horasSemana = actual.aprobadas`, rachaDaily.ts:420). El pago también va sobre aprobadas (`utils/horas.ts`, `utils/tarifas.ts`) y eso NO se toca.

## Causa raíz (hipótesis principal, por confirmar)
Empowerlink muestra HORAS PRODUCIDAS. El podio mide la racha sobre HORAS APROBADAS. Si para la última semana cerrada un agente tiene:
- `producidas >= 25` (empowerlink: sí, ~35.1h Florimelda; Richard similar)
- `aprobadas < 25` (horas aún en QC / sin aprobar)

…entonces `cumple === false`, `semanasEnRacha === 0`, `enRacha === false`, y no aparece en racha aunque en empowerlink tenga la semana verde.

Esto coincide con el comentario de rachaDaily.ts:413-415: antes se medía sobre producción y eso EXCLUÍA a Florimelda (caso real: ≥25h aprobadas pero <25h producidas). El cambio a aprobadas resolvió ese caso, pero ahora ocurre el inverso (≥25h producidas, <25h aprobadas).

Nota: `agent-urls.txt` (generado 2026-08-25) NO incluye a Florimelda ni a Richard; están en el equipo pero el listado de URLs está desactualizado (asunto menor, aparte del fix).

## Decisión de producto pendiente (confirmar con el usuario antes de implementar)
Cambiar `cumple` de la racha a `Math.max(aprobadas, producidas) >= 25` para que una semana cuente como verde si el AGENTE PRODUJO ≥25h aunque parte esté pendiente de QC. Esto hace que la racha refleje lo que muestra empowerlink (producción) y no solo lo aprobado.

Compensación: la racha sigue sin tocar la tarifa (`tarifas.ts`: la racha es solo visual; el $2.50/h depende de las 100h del mes). El PAGO sigue yendo sobre `aprobadas` (`getHorasMes` / `calcPago` sin cambios). Solo cambia el estado visual "en racha"/semana verde.

No hay regresión del caso original de Florimelda: si aprobadas ≥ 25, `max(aprobadas, producidas) ≥ 25` sigue siendo true.

## Diagnóstico obligatorio (antes de tocar código)
No hay credenciales de Supabase ni se puede consultar la base en esta sesión. Confirmar con una lectura directa:
1. Ambos agentes existen en `equipo_empowerlink` (miembros).
2. Para la última semana cerrada (domingo a domingo):
   - `podio_semanal`: `horas_aprobadas` vs `horas_producidas`.
   - `daily_podio`: suma de `horas_del_dia` (producción) y `horas_aprobadas_dia` (aprobadas) por día.
   Esperado: `producidas >= 25` y `aprobadas < 25` para al menos la última semana cerrada.
3. Verificar que `fetchPodioSemanal` y `fetchDailyPodio` devuelven filas para ambos nombres (coincidencia de `normalizarNombre`).

## Cambios de código (implementation-ready)
Archivo principal: `src/utils/rachaDaily.ts`.

1. `filaDesdeTabla` (rachaDaily.ts:217-239): agregar `producidas: fila.producidas` al `SemanaRacha` devuelto (filas oficiales de `podio_semanal`).
2. Reconstrucción por `daily_podio` (rachaDaily.ts:448-461): agregar `producidas: m.horas` (suma de producción de la ventana).
3. Criterio `cumple` de semana cerrada:
   - Oficial (ts:425): `cumple: fila.evaluable && Math.max(fila.aprobadas, fila.producidas ?? 0) >= META_SEMANAL_HORAS`.
   - Reconstruida (ts:452): `cumple: m.evaluable && Math.max(m.aprobadas, m.producidas ?? 0) >= META_SEMANAL_HORAS`.
4. `SemanaRacha` en `types.ts`: agregar campo opcional `producidas?: number | null` (documentar que es la producción de la semana, solo para el cálculo de racha; el pago sigue en `horas`/`horasAprobadas`).

Sin cambios en: `App.tsx`, `AgentProgressHero.tsx`, `RachaResumen.tsx`, `utils/horas.ts`, `utils/tarifas.ts`, `supabase.ts`.

## Validación
- `tsc --noEmit` (typecheck): debe pasar sin errores nuevos.
- `npm run build` (vite build): debe compilar.
- Agregar una prueba unitaria pequeña de `computeRachaDaily` cubriendo: `aprobadas < 25`, `producidas >= 25` → `semanasEnRacha >= 1` / `enRacha === true`; y el caso de no-regresión `aprobadas >= 25`, `producidas < 25` → sigue `enRacha === true`. No hay tests existentes en el repo; se crearía `src/utils/rachaDaily.test.ts` (o similar) con vitest si se añade, o se valida por razonamiento contra `scripts/sim-racha.mjs` (puerto del motor con datos reales).
- Revisar visual: `?agente=Florimelda+Sánchez+Sanchez` y `?agente=Richard+Rafael+Andrade+Pinto` muestran badge "RACHA ACTIVA" y `RachaResumen` los cuenta en "En racha".

## Rollback
Revertir los 3 cambios en `rachaDaily.ts` y el campo en `types.ts`; la lógica vuelve a `aprobadas >= 25`.

## Fuera de scope
- Forzar aprobación de QC en la base (es operación de backoffice, no del frontend).
- Cambiar el PAGO a producción (se mantiene sobre aprobadas).
- Regenerar `agent-urls.txt` (pendiente como tarea menor separada).

## Siguiente paso
Confirmar el diagnóstico de Supabase y la decisión de producto (contar producción hacia la racha). Si se confirma, implementar los cambios de `rachaDaily.ts`/`types.ts`, validar con `tsc` + `build`, y desplegar.
