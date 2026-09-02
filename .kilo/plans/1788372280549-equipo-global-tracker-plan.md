# Plan: Dashboard Global de Seguimiento (Tracker de Equipo)

## Objetivo

Construir un nuevo dashboard **"Global"** dentro de `portal-app/` que permita a los **supervisores** ver el tracker de su equipo a partir de `public.equipo_empowerlink`:

- Agentes agrupados por supervisor asignado.
- Agentes sin supervisor se muestran aparte como **Inactivos**.
- Dentro de cada grupo, los agentes se ordenan por `horas_aprobadas` desc.
- Alerta visual (icono amarillo) si `horas_aprobadas = 0`, **salvo** cuando el toggle **"tiene headmount" = true** (en ese caso el agente no necesita alerta).
- Nueva columna **"tiene headmount"** (toggle Sí/No) editable inline.
- Cuando un agente tiene alerta amarilla, se habilita la acción **"Agregar justificación"**, que guarda el texto en Supabase.
- **Navegación**: se reemplaza la entrada de sidebar **"Ranking"** por **"Global"** (mismo icono/posición). "Ranking" pasa a ser un item clickable dentro de **"Panel"**, que al hacer click abre la vista de Ranking existente.

## Decisiones confirmadas con el usuario

| # | Decisión | Elección |
|---|----------|----------|
| 1 | "Global" en sidebar | Reemplaza a "Ranking" (mismo icono y orden) |
| 2 | Visibilidad de Global | Solo supervisores |
| 3 | Storage de "tiene headmount" | Nueva columna en `equipo_empowerlink` |
| 4 | Storage de justificación | Nueva columna en `equipo_empowerlink` |

## Archivos relevantes

- `portal-app/src/App.tsx` — UI principal, sidebar/nav, secciones `DashboardSection`, `LeaderboardSection`, tipos `NAV_ITEMS`.
- `portal-app/src/hooks/useSupabaseAuth.ts` — sesión y rol (`supervisor` vs `reclutador`).
- `portal-app/src/styles.css` — estilos (`panel`, `lead`, `chip`, `kpi`, `toggle` si existe).
- `supabase/migrations/20240101000033_create_equipo_empowerlink.sql` — referencia para las próximas migrations (tipos, RLS, trigger de `suppervisot_id`).

## Cambios — Supabase (nueva migration)

**Archivo**: `supabase/migrations/20240101000037_equipo_empowerlink_tracker_fields.sql`

```sql
-- 1) Tiene headmount: booleano, default false
ALTER TABLE public.equipo_empowerlink
  ADD COLUMN IF NOT EXISTS tiene_headmount boolean NOT NULL DEFAULT false;

-- 2) Justificación (cuando se dispara la alerta amarilla)
ALTER TABLE public.equipo_empowerlink
  ADD COLUMN IF NOT EXISTS justificacion text;

ALTER TABLE public.equipo_empowerlink
  ADD COLUMN IF NOT EXISTS justificacion_at timestamptz;

ALTER TABLE public.equipo_empowerlink
  ADD COLUMN IF NOT EXISTS justificacion_by uuid;

-- 3) RLS: supervisor puede escribir solo en su propio equipo
DROP POLICY IF EXISTS "supervisor_update_own_team" ON public.equipo_empowerlink;
CREATE POLICY "supervisor_update_own_team"
  ON public.equipo_empowerlink
  FOR UPDATE TO authenticated
  USING (suppervisot_id::text = auth.uid()::text)
  WITH CHECK (suppervisot_id::text = auth.uid()::text);

-- 4) RPC: get_equipo_global — devuelve TODO equipo_empowerlink agrupable
--    (los supervisores ya pueden leer su propio equipo con get_equipo;
--     este RPC es para Global y debe devolver TODOS los miembros
--     sin filtrar por supervisor, porque Global los muestra todos).
DROP FUNCTION IF EXISTS public.get_equipo_global();
CREATE OR REPLACE FUNCTION public.get_equipo_global()
RETURNS TABLE (
  nombre text,
  horas_aprobadas text,
  no_aprobadas text,
  supervisor text,
  flag text,
  suppervisot_id uuid,
  fuente text,
  created_at timestamptz,
  updated_at timestamptz,
  tiene_headmount boolean,
  justificacion text,
  justificacion_at timestamptz,
  justificacion_by uuid
)
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT nombre, horas_aprobadas, no_aprobadas, supervisor, flag,
         suppervisot_id, fuente, created_at, updated_at,
         tiene_headmount, justificacion, justificacion_at, justificacion_by
  FROM public.equipo_empowerlink;
$$;

GRANT EXECUTE ON FUNCTION public.get_equipo_global() TO authenticated;
```

> Nota: si Global debe restringir qué supervisores ven qué, más adelante podemos añadir un filtro por `suppervisot_id IN (...)`. Por ahora dejamos SECDEF+SELECT * para alinear con `get_equipo` (migration 00023).

## Cambios — Frontend (`portal-app/src/App.tsx`)

### 1) Sidebar / NAV_ITEMS (líneas ~45–50)

```ts
type Section = 'dashboard' | 'pool' | 'global' | 'materials';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Panel',    icon: LayoutDashboard },
  { id: 'pool',      label: 'Pool',     icon: Users },
  { id: 'global',    label: 'Global',   icon: Globe },     // reemplaza a Ranking
  { id: 'materials', label: 'Materiales', icon: FileText },
] as const;
```

Agregar `Globe` al import de `lucide-react`. El render del sidebar (líneas ~397–412) no necesita más cambios — el `NAV_ITEMS.map` ya itera sobre todos.

`LeaderboardSection` ya existe en el archivo; solo cambia cómo se invoca.

### 2) Sección "Ranking" movida dentro de Panel

En `DashboardSection` añadir un sub-header con tabs internas (o un botón "Ver ranking →" al final del dashboard existente). Propuesta mínima:

- Botón clickable `"Ver ranking completo →"` al final del `DashboardSection` (antes del bloque de errores).
- Click → `setSection('leaderboard')` (necesita que `DashboardSection` reciba un callback `onOpenLeaderboard: () => void` o un `setSection` desde `App`).
- Si se prefiere tabs internas: añadir `view: 'team' | 'ranking'` local y un toggle pill arriba del `<div className="dash-cols">`.

**Decisión de implementación**: pasar `setSection` por prop a `DashboardSection` (mismo patrón que usan las otras secciones) y agregar el botón clickable al final. Es el cambio más quirúrgico y respeta el patrón actual.

### 3) Nueva sección `GlobalSection`

Hook:

```ts
interface EquipoMemberGlobal extends EquipoMember {
  suppervisot_id: string | null;
  fuente: string | null;
  created_at: string | null;
  updated_at: string | null;
  tiene_headmount: boolean;
  justificacion: string | null;
  justificacion_at: string | null;
  justificacion_by: string | null;
}

function useEquipoGlobal() {
  const [team, setTeam] = useState<EquipoMemberGlobal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    try {
      const { data, error } = await supabase.rpc('get_equipo_global');
      if (error) throw error;
      setTeam(data || []);
    } catch (e: any) {
      setError(e.message || 'Error al cargar equipo global');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);
  return { team, loading, error, reload };
}
```

Render (`GlobalSection`):

1. Encabezado: `Global · {N} agentes`.
2. **Activos (con supervisor)**: agrupar por `supervisor` (texto) → ordenar grupos por tamaño desc → dentro de cada grupo, ordenar por `parseFloat(horas_aprobadas) desc`. Cada agente es una fila:
   - Nombre (link a `podioUrl(nombre)`, como ya hace `EquipoPreview`).
   - `formatHours(horas_aprobadas)` h aprobadas.
   - `flag` (chip ámbar si bloqueante, verde si no — usar `isBlockingFlag` existente).
   - **Toggle "tiene headmount"** (Sí/Verde / No/Gris) — botón tipo pill que hace `await supabase.from('equipo_empowerlink').update({ tiene_headmount: !current }).eq('nombre', nombre)` y refresca `reload()`.
   - **Alerta** (⚠️): visible solo si `parseFloat(horas_aprobadas||'0') === 0 && !tiene_headmount`.
   - Botón **"Agregar justificación"**: habilitado solo si la alerta es visible. Abre un overlay (`createPortal`, mismo patrón que `renderDisqualifyOverlay`) con `<textarea>` y guarda `{ justificacion, justificacion_at: now(), justificacion_by: user.id }`. Tras guardar, oculta el botón y muestra el texto guardado como bloque debajo de la fila con timestamp relativo (`getTimeAgo`).
3. **Inactivos (sin supervisor)**: `supervisor is null OR supervisor = ''` → listado aparte "Sin supervisor asignado" con la misma estructura de fila pero sin agrupar (orden = horas_aprobadas desc).
4. Empty states para 0 activos / 0 inactivos.

Estilo: reutilizar `panel glass`, `lead`, `chip amber|green`. Para el toggle, agregar:

```css
/* en styles.css */
.toggle { display:inline-flex; align-items:center; gap:6px; padding:6px 12px;
  border-radius:9999px; font-size:12px; font-weight:600; cursor:pointer;
  border:1px solid var(--border); transition: all .15s ease; }
.toggle.on  { background:rgba(16,185,129,.12); color:#059669; border-color:rgba(16,185,129,.4); }
.toggle.off { background:var(--surface-2);       color:var(--text-3); border-color:var(--border); }
.toggle .dot { width:8px; height:8px; border-radius:9999px; }
.toggle.on  .dot { background:#10b981; box-shadow:0 0 0 3px rgba(16,185,129,.25); }
.toggle.off .dot { background:#94a3b8; }
```

Routing del toggle: `onClick={async () => { await toggleHeadmount(m); reload(); }}` con `setSaving(true)` por fila (estado local `Record<string, boolean>`).

### 4) Cableado en `App`

```ts
{section === 'dashboard'  && <DashboardSection user={user} onOpenLeaderboard={() => setSection('leaderboard')} />}
{section === 'pool'       && <PoolSection />}
{section === 'leaderboard'&& <LeaderboardSection />}
{section === 'global'     && role === 'supervisor' && <GlobalSection user={user} />}
{section === 'materials'  && <MaterialsSection />}
```

`GlobalSection` solo se monta si `role === 'supervisor'`. Para reclutadores, la pestaña `global` no debería mostrarse: en el sidebar, filtrar `NAV_ITEMS` por rol:

```ts
const VISIBLE_NAV = role === 'supervisor'
  ? NAV_ITEMS
  : NAV_ITEMS.filter(n => n.id !== 'global');
```

(Mínimo — la pestaña sigue oculta porque `NAV_ITEMS.map` la salta.)

## Validación

1. `npm run typecheck` (o `tsc --noEmit`) — debe pasar tras los cambios en `App.tsx`.
2. `npm run build` — build limpio.
3. Smoke test manual:
   - Login como supervisor → sidebar muestra Panel/Pool/Global/Materiales (sin Ranking).
   - Click "Panel" → ver el botón "Ver ranking completo →" → click → abre `LeaderboardSection` con período "Global" seleccionado.
   - Click "Global" → ver agentes agrupados por supervisor, ordenados por horas desc; agentes sin supervisor listados aparte.
   - Toggle "tiene headmount" de `false` a `true` → refresca, el icono se pone verde, la alerta desaparece si tenía 0 horas.
   - Agente con 0 horas y `tiene_headmount=false` → alerta visible + botón "Agregar justificación" habilitado.
   - Click "Agregar justificación" → escribir texto → guardar → texto aparece debajo con timestamp; botón se oculta.
   - Refrescar navegador → los cambios persisten.
4. SQL en `supabase/migrations/...0037...sql` debe aplicarse limpio sobre la BD actual (idempotente con `IF NOT EXISTS`).

## Riesgos y consideraciones

- **RLS UPDATE**: la nueva política `supervisor_update_own_team` permite UPDATE a supervisores solo sobre filas donde `suppervisot_id = auth.uid()`. Esto es seguro para "tiene headmount" y "justificación". **Verificar** que `get_equipo_global` (SECURITY DEFINER) sigue siendo necesario: si las policies actuales solo permiten SELECT del propio equipo, el supervisor no podría ver otros equipos en Global — habría que crear `supervisor_read_all_teams` para SELECT. **Acción al implementar**: revisar migration 00033 y, si Global requiere lectura cruzada, agregar política `FOR SELECT USING (true) TO authenticated` para Global, **o** mantener el RPC SECDEF como proxy de lectura.
- **Concurrencia del toggle**: dos supervisores editando la misma fila → el último `update` gana (Postgres sin `xmin` check). Aceptable para este caso (UI muestra estado actual tras `reload()`).
- **Performance**: `get_equipo_global` devuelve todo `equipo_empowerlink`. Aceptable mientras la tabla tenga < 10k filas; si crece, agregar `ORDER BY` + `LIMIT` server-side y paginación.
- **Tipo `horas_aprobadas`**: es `text`. Mantener la conversión con `parseFloat` + `formatHours` (ya usado en todo el código).

## Tareas (orden de implementación)

1. Crear `supabase/migrations/20240101000037_equipo_empowerlink_tracker_fields.sql` con columnas + RPC + RLS UPDATE.
2. Aplicar la migration en Supabase (manual / `supabase db push`).
3. En `portal-app/src/App.tsx`:
   - Cambiar `Section` y `NAV_ITEMS` (Ranking → Global, icono `Globe`).
   - Filtrar NAV por rol.
   - Añadir prop `onOpenLeaderboard` a `DashboardSection` y botón "Ver ranking completo →".
   - Renderizar `<GlobalSection>` en `role === 'supervisor'`.
4. Crear `useEquipoGlobal` y `GlobalSection` con agrupación + orden + alerta + toggle + justificación.
5. Añadir estilos `.toggle` en `portal-app/src/styles.css`.
6. `npm run typecheck && npm run build`.
7. Smoke test manual con todos los flujos de validación.