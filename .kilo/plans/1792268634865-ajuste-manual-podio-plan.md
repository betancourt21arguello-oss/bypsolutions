# Plan: Ajuste manual en podio (horas → dinero por tarifa)

## Objetivo
Agregar un ajuste manual en HORAS (`ajuste_manual_monto`, `ajuste_manual_concepto`, `ajuste_manual_fecha`) por agente en Supabase. Las horas se suman al mes del agente y se pagan a la tarifa vigente. Se muestra en el podio individual (racha + pago del mes). Sin ajuste, no se renderiza nada.

## Alcance
- Migración SQL: tabla `public.ajustes_manuales` + RPC `get_podio_ajustes_manuales`
- Tipo TS `AjusteManual` + campo `ajusteManual` en `EquipoMember`
- Función de fetch en `src/supabase.ts`
- Carga y adjunte en `src/App.tsx`
- Suma de horas del ajuste al pago en `src/utils/neon.ts:getPago()`
- Visualización en `src/components/AgentProgressHero.tsx` (racha + desglose de pago)
- Regla: si no hay ajuste para el agente, no se renderiza ningún texto ni bloque

## Decisiones de diseño

1. **`ajuste_manual_monto` es en HORAS** (numeric), no dinero. Ej: 24.
2. **El dinero se calcula por tarifa × horas:** las horas del ajuste se suman a `horas del mes` ANTES de `calcPago()`, de modo que la tarifa ($2.00 hasta 100h, $2.50 tras meta, $3.3344 excedente) se aplique sobre el total.
3. **Filtro por mes calendario actual:** la RPC devuelve solo ajustes cuya `ajuste_manual_fecha` caiga en el mes actual (zona Caracas), para que "aparezca en su pago de este mes".
4. **Vinculación por `nombre`:** cruza con `equipo_empowerlink.nombre` (misma clave que `?agente=`).
5. **Solo vista individual:** se carga para todos en `loadData()` pero solo se muestra en `AgentProgressHero` (vista `?agente=`).
6. **Si no hay ajuste:** ningún bloque, ningún texto, ningún indicativo.

## Archivos afectados

### 1. `supabase/migrations/20260101000070_ajustes_manuales_podio.sql` (nuevo)
- `CREATE TABLE IF NOT EXISTS public.ajustes_manuales`:
  - `id uuid PK DEFAULT gen_random_uuid()`
  - `nombre text NOT NULL`
  - `ajuste_manual_monto numeric(6,2) NOT NULL DEFAULT 0`  -- HORAS
  - `ajuste_manual_concepto text NOT NULL`
  - `ajuste_manual_fecha date NOT NULL`
  - `created_at timestamptz DEFAULT now()`
  - `updated_at timestamptz DEFAULT now()`
- `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`; política SELECT para `authenticated`
- `CREATE OR REPLACE FUNCTION public.get_podio_ajustes_manuales(p_nombre text DEFAULT NULL)`
  - `RETURNS TABLE (...)` SECURITY DEFINER
  - Filtra por `p_nombre` si se pasa, y por `fecha` en el mes actual (Caracas)
- `GRANT EXECUTE ... TO anon, authenticated`

### 2. `aitrainer/podio/src/types.ts`
- Añadir interfaz `AjusteManual`:
  ```ts
  export interface AjusteManual {
    id: string;
    nombre: string;
    ajuste_manual_monto: number; // horas
    ajuste_manual_concepto: string;
    ajuste_manual_fecha: string; // 'YYYY-MM-DD'
    created_at?: string;
  }
  ```
- Añadir a `EquipoMember`: `ajusteManual?: AjusteManual | null;`

### 3. `aitrainer/podio/src/supabase.ts`
- Añadir `fetchAjustesManualesFromSupabase(): Promise<AjusteManual[]>` llamando a `get_podio_ajustes_manuales`, con try/catch que devuelve `[]` si la RPC no existe.

### 4. `aitrainer/podio/src/App.tsx`
- Importar `fetchAjustesManualesFromSupabase`, `AjusteManual`
- En `loadData()`: incluir la llamada en `Promise.all`
- Construir `Map<string, AjusteManual>` indexado por `nombre` (ajuste del mes actual; si varios, el más reciente por fecha)
- Adjuntar a cada miembro: `...m, ajusteManual: ajustesMap.get(m.normalizarNombre ?? m.nombre) ?? null`

### 5. `aitrainer/podio/src/utils/neon.ts`
- Modificar `getPago()` para sumar horas del ajuste antes de `calcPago()`:
  ```ts
  export function getPago(member): PagoInfo {
    if (!member) return calcPago(0, false);
    const horasBase = getHorasMes(member);
    const ajusteHoras = member.ajusteManual?.ajuste_manual_monto ?? 0;
    return calcPago(horasBase + ajusteHoras, member.racha?.enRacha ?? false);
  }
  ```
  Esto afecta `getIngresoTotal`, `PodiumSpotlight`, `AgentProgressHero`, `NextUnlockModule`, `AgentRankCard` — el ajuste es parte del pago del mes.

### 6. `aitrainer/podio/src/components/AgentProgressHero.tsx`
- Destructurar `member.ajusteManual`
- Bloque de racha: si `ajusteManual` existe, renderizar un bloque pequeño con horas y concepto (ej. "+24h · Bono por desempeño"). Si no existe, nada.
- Desglose de pago: si existe, mostrar el monto en horas y el dinero calculado (diferencia de pago, o integrar en "Total del mes"). Solo si existe.

## Validación
- Typecheck: `npx tsc -p aitrainer/podio/tsconfig.json --noEmit` (desde raíz) sin errores nuevos
- Build: `npm run build:podio` (desde raíz) exitoso
- Agente sin ajuste → ningún texto/bloque de ajuste en su podio
- Agente con ajuste de 24h fecha hoy → aparece en racha y en pago del mes (horas + dinero por tarifa)
- Ajuste de mes pasado → no aparece (filtrado por mes en la RPC)

## Riesgos / abiertos
- `aitrainer/podio/` no tiene `package.json` propio; verificar cómo se typecheckea/build
- No hay `.env` en `aitrainer/podio/`: `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` deben estar en el entorno de build/serve
- La migración debe aplicarse en Supabase antes de que el frontend funcione (la RPC debe existir)
