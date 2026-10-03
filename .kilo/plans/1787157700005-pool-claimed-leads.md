# Plan: Mostrar leads reclamados en el Pool

## Contexto actual
- `PoolSection` en `src/App.tsx` ya lee de `formulario-aitrainer` los leads disponibles (`claimed_by IS NULL`) y permite reclamarlos.
- Existe `ActiveLeadsSection` (no renderizada) que lee de `aileads`, no de `formulario-aitrainer`.
- El usuario quiere que, dentro del Pool, aparezca un espacio con los leads que el reclutador ya reclamó (`claimed_by = user.id`), mostrando Nombre, dispositivo, celular (whatsapp), y botones de teléfono y WhatsApp.

## Cambios a realizar

### 1. Modificar `PoolSection` para mostrar leads reclamados
- Después del listado de leads disponibles, agregar una nueva sección **"Mis leads reclamados"**.
- Esta sección consulta `formulario-aitrainer` filtrando por `claimed_by = user.id`, ordenado por `claimed_at DESC`.
- Mostrar por cada lead: nombre, dispositivo, whatsapp (como celular), y dos botones de acción.

### 2. Acciones por lead reclamado
- **Botón teléfono**: `href={`tel:${lead.whatsapp}`}` (usa el campo `whatsapp` como número telefónico).
- **Botón WhatsApp**: `href={`https://wa.me/${lead.whatsapp}`}` con `target="_blank"`.

### 3. Estados y manejo de errores
- Mostrar skeleton de carga para la sección de reclamados.
- Mostrar empty state cuando no hay leads reclamados.
- Mostrar error en un banner si la consulta falla.

### 4. Iconos
- Importar `Phone` desde `lucide-react` para el botón de llamada.

## Archivos afectados
- `src/App.tsx` (modificar `PoolSection`)

## Notas
- Se reutiliza el tipo existente `FormularioAitrainerLead`.
- No requiere cambios en Supabase (la tabla ya tiene `claimed_by`, `claimed_at`, `whatsapp`, `dispositivo`, `nombre`).
- No requiere cambios de routing; la nueva sección vive dentro del `PoolSection` existente.
