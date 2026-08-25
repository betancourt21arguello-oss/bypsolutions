# Plan: Autocomplete y URL param para "Referido Por" + guardar refer_id

## Contexto
El formulario `aitrainer/apply` ya resuelve el reclutador via `?reclutador=<alias>` y guarda `referred_by` como texto en `recruits`. Ahora se requiere:
1. Un nuevo query param `?referido=<id>` que auto-complete el campo "Referido Por" con el `full_name` de `recruits` y guarde también su ID en `refer_id`.
2. Autocompletado interactivo en el campo "Referido Por" buscando en la tabla `recruits` por `full_name`.
3. Al enviar el formulario, insertar tanto `referred_by` (nombre) como `refer_id` (UUID del recruit).

## Decisiones tomadas
- **Parametro URL**: `referido` (UUID de `recruits.id`).
- **RPCs nuevas (Supabase, SECURITY DEFINER, grant a anon/authenticated)**:
  - `get_recruit_by_id(p_id uuid)` → `id, full_name`.
  - `search_recruits(p_query text)` → `id, full_name` donde `full_name ILIKE '%query%' LIMIT 10`.
- **Nombre de la funcion helper**: `getReferrerFromQuery` en `recruiters.ts`, paralela a `getRecruiterFromQuery`.
- **Auto-fill URL**: Pre-llena `step2_referred_by` con el nombre y `step2_refer_id` con el UUID.
- **Autocomplete**: Al seleccionar un resultado, setea `step2_referred_by` al `full_name` y `step2_refer_id` al `id`.
- **Payload de submit**: Ahora incluye `refer_id` además de `referred_by`.
- **RPC `submit_application`**: Se modifica para aceptar e insertar `refer_id` en la columna `refer_id` de `recruits`.

## Archivos afectados
1. `supabase/migrations/20240101000032_referido_lookup.sql` (nuevo)
2. `supabase/migrations/20240101000021_submit_application_rpc.sql` (modificar)
3. `aitrainer/apply/recruiters.ts`
4. `aitrainer/apply/types.ts`
5. `aitrainer/apply/App.tsx`

## Tareas de implementacion

### 1. Migracion Supabase: lookup RPCs
Crear `supabase/migrations/20240101000032_referido_lookup.sql`:
- `CREATE OR REPLACE FUNCTION public.get_recruit_by_id(p_id uuid) RETURNS TABLE (id uuid, full_name text) ... SECURITY DEFINER ... SELECT id, full_name FROM public.recruits WHERE id = p_id LIMIT 1;`
- `CREATE OR REPLACE FUNCTION public.search_recruits(p_query text) RETURNS TABLE (id uuid, full_name text) ... SECURITY DEFINER ... SELECT id, full_name FROM public.recruits WHERE full_name ILIKE '%' || p_query || '%' LIMIT 10;`
- `GRANT EXECUTE ON FUNCTION ... TO anon, authenticated;`

### 2. Modificar `submit_application` RPC
En `supabase/migrations/20240101000021_submit_application_rpc.sql`:
- Agregar `refer_id` al INSERT de `recruits`.
- Leer `refer_id` desde `p_data->>'refer_id'` en el RPC.
- El campo `refer_id` ya existe en la tabla `recruits` (text).

### 3. `recruiters.ts`
- Agregar interface `Recruit { id: string; full_name: string; }`.
- Exportar `getReferrerFromQuery(supabase)` que lee `?referido=` del URL y llama a `get_recruit_by_id`, retornando `Recruit | null`.
- Exportar `searchRecruits(supabase, query)` que llama a `search_recruits` y retorna `Recruit[]`.

### 4. `types.ts`
- Agregar `step2_refer_id: string | null` a `FormState`.

### 5. `App.tsx`
- Importar `getReferrerFromQuery` y `searchRecruits`.
- Agregar estados:
  - `referrerSearch: string`
  - `showReferrerOptions: boolean`
  - `referrerRef: React.RefObject<HTMLDivElement>`
  - `referrerResults: Recruit[]` (para filtrar resultados locales si es necesario)
- En el `useEffect` de montaje, después de `getRecruiterFromQuery`, también llamar `getReferrerFromQuery` y setear `step2_referred_by` y `step2_refer_id` si existe.
- En el step 1, cambiar el input de "Referido Por" para:
  - `value={form.step2_referred_by}`
  - `onChange` actualiza `step2_referred_by`, `referrerSearch`, y abre opciones (también limpia `step2_refer_id` si el usuario escribe manualmente).
  - `onFocus` abre opciones.
  - Renderizar dropdown con `showReferrerOptions && referrerSearch` y `referrerResults`.
  - Al seleccionar una opción, setear `step2_referred_by` al `full_name`, `step2_refer_id` al `id`, limpiar `referrerSearch`, y cerrar dropdown.
- Agregar `useEffect` para cerrar dropdown al hacer click fuera (similar a ZOOM offices).
- En `submitForm`, incluir `refer_id: form.step2_refer_id` en el payload.

## Riesgos / validacion
- Si `referido` no existe en `recruits`, el campo queda vacío (no rompe el flujo).
- Si el usuario escribe manualmente en el input, `step2_refer_id` se limpia (no hay match confirmado).
- El autocomplete limita a 10 resultados; para tablas muy grandes considerar paginación (fuera de alcance inicial).
- RLS: las nuevas RPCs usan SECURITY DEFINER para exponer solo `id, full_name` al rol anon.

## Open questions
Ninguna pendiente. El alcance es claro y acotado.
