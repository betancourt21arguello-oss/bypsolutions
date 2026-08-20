# Plan: Disqualificar / Eliminar leads del Pool

## Contexto
- La sección **Pool** está en `portal-app/src/App.tsx` dentro de `PoolSection()` (línea ~1077).
- Tabla Supabase: `formulario-aitrainer`.
- Leads del pool: filas con `claimed_by IS NULL`.
- Usuario actual: `useSupabaseAuth().user` (auth UUID + email).
- Tipo de lead: `FormularioAitrainerLead` (definido en `App.tsx` línea 64).

## Cambios recomendados

### 1. Schema Supabase
Agregar columnas a `formulario-aitrainer`:
- `disqualified` (boolean, default `false`)
- `disqualified_at` (timestamptz, nullable)
- `disqualified_by` (uuid, nullable, references `auth.users`)
- `disqualification_reason` (text, nullable)

Esto permite filtrar leads descalificados del pool sin joins y guardar la auditoría en la misma tabla.

### 2. Hook / lógica en PoolSection
- Nueva función `disqualifyLead(leadId, reason)`:
  - Actualiza la fila con `disqualified: true`, `disqualified_at: now()`, `disqualified_by: user.id`, `disqualification_reason: reason`.
  - Refresca `fetchLeads()` para que desaparezca del pool.
- El pool ahora filtra también por `.eq('disqualified', false)` (o equivalente).

### 3. UI en PoolSection
- Por cada lead del pool, agregar botón con ícono de trash rojo (`Trash2` de lucide-react, color `text-rose-600`).
- Al hacer click:
  1. Confirmación nativa o custom: *"¿Estás seguro que quieres descalificar y eliminar este lead permanentemente? Esta acción no se puede deshacer."*
  2. Si confirma, abrir modal inline con textarea para la razón.
  3. Al enviar, llamar `disqualifyLead(leadId, reason)`.

### 4. Mostrar info de descalificación
- Agregar una sección **"Descalificados"** debajo del pool (o una tab), mostrando:
  - Nombre del lead
  - Razón
  - Quién lo descalificó (`user.email` del momento de la descalificación)
  - Fecha/hora
- Datos: consultar `formulario-aitrainer` con `.not('disqualified', 'is', null)` o similar.

## Supuestos abiertos
- **Schema**: Se requiere migración manual en Supabase SQL Editor para agregar las 4 columnas. Si no quieres tocar el schema, alternativa: crear tabla `lead_disqualifications` y filtrar con `not in` / `left join` en la query del pool.
- **Identidad del supervisor**: Se usará `user.email` como identificador visible. Si necesitás el nombre completo del recruiter, hay que hacer un join contra `recruiters` (disponible en `src/crm/hooks/useAuth.tsx` pero no en `useSupabaseAuth`).
- **Visibilidad**: Los leads descalificados se ocultan del pool general y no aparecen en "Mis leads reclamados". No se muestra una sección de descalificados a menos que lo pidas explícitamente.

## Validación
1. Descalificar un lead del pool → desaparece de la lista inmediatamente.
2. Ese lead no aparece en el pool de otros usuarios.
3. El lead no aparece en "Mis leads reclamados" de nadie.
4. La sección de descalificados muestra la razón y el email del supervisor.
5. La columna `disqualified` permanece `false` para leads no descalificados.
