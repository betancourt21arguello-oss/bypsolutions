# Plan: Autocomplete y URL param para "Referido Por"

## Contexto
El formulario `aitrainer/apply` ya resuelve el reclutador via `?reclutador=<alias>` y guarda `referred_by` como texto. El usuario quiere:
1. Un nuevo query param `?referido=<id>` que auto-complete el campo "Referido Por" con el `full_name` de `recruits`.
2. Autocompletado interactivo en el campo "Referido Por" buscando en la tabla `recruits` por `full_name`.

## Decisiones tomadas
- **Parametro URL**: `referido` (UUID de `recruits.id`).
- **RPCs nuevas (Supabase, SECURITY DEFINER, grant a anon/authenticated)**:
  - `get_recruit_by_id(p_id uuid)` → `id, full_name`.
  - `search_recruits(p_query text)` → `id, full_name` donde `full_name ILIKE '%query%' LIMIT 10`.
- **Nombre de la funcion helper**: `getReferrerFromQuery` en `recruiters.ts`, paralela a `getRecruiterFromQuery`.
- **Auto-fill URL**: Solo pre-llena el campo con el nombre; no cambia el payload de submit (ya guarda `referred_by` como texto).
- **Autocomplete**: Se comporta como el dropdown de oficinas ZOOM; no reemplaza el input nativo para no romper estilos existentes.

## Archivos afectados
1. `supabase/migrations/20240101000032_referido_lookup.sql` (nuevo)
2. `aitrainer/apply/recruiters.ts`
3. `aitrainer/apply/App.tsx`

## Tareas de implementacion

### 1. Migracion Supabase
Crear `supabase/migrations/20240101000032_referido_lookup.sql`:
- `CREATE OR REPLACE FUNCTION public.get_recruit_by_id(p_id uuid) RETURNS TABLE (id uuid, full_name text) ... SECURITY DEFINER ... SELECT id, full_name FROM public.recruits WHERE id = p_id LIMIT 1;`
- `CREATE OR REPLACE FUNCTION public.search_recruits(p_query text) RETURNS TABLE (id uuid, full_name text) ... SECURITY DEFINER ... SELECT id, full_name FROM public.recruits WHERE full_name ILIKE '%' || p_query || '%' LIMIT 10;`
- `GRANT EXECUTE ON FUNCTION ... TO anon, authenticated;`

### 2. `recruiters.ts`
- Agregar interface `Recruit { id: string; full_name: string; }` (o reutilizar si existe).
- Exportar `getReferrerFromQuery(supabase)` que lee `?referido=` del URL y llama a `get_recruit_by_id`, retornando `Recruit | null`.

### 3. `App.tsx`
- Importar `getReferrerFromQuery`.
- Agregar estados:
  - `referrerSearch: string`
  - `showReferrerOptions: boolean`
  - `referrerRef: React.RefObject<HTMLDivElement>`
- En el `useEffect` de montaje, despues de `getRecruiterFromQuery`, tambien llamar `getReferrerFromQuery` y setear `step2_referred_by` si existe.
- En el step 1, cambiar el input de "Referido Por" para:
  - `value={form.step2_referred_by}`
  - `onChange` actualiza `step2_referred_by` y `referrerSearch` y abre opciones.
  - `onFocus` abre opciones.
  - Renderizar dropdown con `showReferrerOptions && referrerSearch` y resultados filtrados.
  - Al seleccionar una opcion, setear `step2_referred_by` y cerrar dropdown.
- Agregar `useEffect` para cerrar dropdown al hacer click fuera (similar a ZOOM offices).

## Riesgos / validacion
- Si `referido` no existe en `recruits`, el campo queda vacio (no rompe el flujo).
- El autocomplete limita a 10 resultados; para tablas muy grandes considerar paginacion (fuera de alcance inicial).
- RLS: las nuevas RPCs usan SECURITY DEFINER para exponer solo `id, full_name` al rol anon.

## Open questions
Ninguna pendiente. El alcance es claro y acotado.
