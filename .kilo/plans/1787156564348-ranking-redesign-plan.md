# Plan: Rediseño del Sistema de Ranking — Portal App

## Contexto actual
- Todo el ranking vive en `portal-app/src/App.tsx` (`LeaderboardSection` lines 1319–1435, `useLeaderboard` 151–183, `tierOf` 735–741).
- Podio actual: flex row con 3 cards (`p1/p2/p3`), alturas de barra distintas, no hay zigzag real.
- Sin filtro de tiempo ni indicadores de movimiento.
- Tiers: Leyenda (≥60), Élite (≥30), Pro (≥12), Ascenso (>0), Novato (0).
- RPC `get_ranking()` en Supabase no recibe parámetros; `equipo_empowerlink` no tiene `created_at`.

---

## Cambios a realizar

### 1. Rediseño del podio — formato clásico
**Archivo:** `src/App.tsx` + `src/styles.css`

- Reemplazar el flex-row actual por un layout de **podio clásico**:
  - 1er lugar: centrado, ligeramente más alto y ancho.
  - 2do lugar: izquierda del 1ro, un escalón más bajo.
  - 3er lugar: derecha del 1ro, escalón intermedio.
- En móvil (`max-width: 1023px`): apilar verticalmente manteniendo el orden 2-1-3 visual, o usar el layout de tarjetas destacadas con gradientes oro/plata/bronce.
- Mantener los avatares con gradientes actuales.

### 2. Nombres truncados
**Archivo:** `src/App.tsx`

- Cambiar la visualización del nombre de `<b>{leader.name}</b>` a una versión truncada inteligente:
  - Extraer solo **primer nombre + primer apellido**.
  - Si el nombre completo es muy largo, mostrar `PrimerNombre PrimerApellido` y ocultar el resto.
  - En el podio: permitir `max-width` con ellipsis pero aumentar el límite.
  - En rank-rows: permitir `white-space: normal` con hasta 2 líneas (`line-clamp-2`).

### 3. Simplificar reglas de puntuación
**Archivo:** `src/App.tsx` + `src/styles.css`

- Reemplazar el párrafo de reglas (`Puntos por equipo y horas...`) por un **ícono de información** (círculo con "i") junto al título.
- Al tocarlo, abrir un **bottom sheet** con la explicación clara de cómo se calculan los puntos.
- Usar un componente bottom sheet simple con estado local (`useState`) — no requiere librería externa.

### 4. Eliminar etiqueta "ASCENSO"
**Archivo:** `src/App.tsx` (función `tierOf`)

- Eliminar la etiqueta "Ascenso" del tier system.
- Nuevos tiers: **Novato** (0), **Pro** (1–11), **Élite** (12–29), **Leyenda** (≥30).
- O bien: mostrar solo tier para score ≥ 12; para scores bajos, no mostrar etiqueta.

### 5. Limpiar filas de ranking (4º en adelante)
**Archivo:** `src/App.tsx` + `src/styles.css`

- Mostrar solo: **Posición + Avatar + Nombre + Puntos Totales**.
- Ocultar el desglose `teamSize · over100 · over150` de la vista principal.
- Hacer la fila **clicable** para expandir el desglose (accordion) o navegar a detalle.
- Reducir altura de la fila y limpiar el sub-texto.

### 6. Indicadores de movimiento
**Archivo:** `src/App.tsx` + **nueva migración Supabase**

- Añadir flechas pequeñas junto al número de posición:
  - ▲ verde + número si subió puestos.
  - ▼ rojo + número si bajó.
  - — gris si se mantuvo igual.
- **Backend:** Necesita comparar con el ranking del período anterior.
  - Opción A: Nuevo RPC `get_ranking_with_movement(p_period text)` que devuelva también `position_change`.
  - Opción B: Guardar snapshot del ranking en una tabla `ranking_snapshots` (periocidad diaria/semanal).
  - **Recomendado:** Opción A — modificar `get_ranking()` para aceptar `p_period` y devolver `position_change` calculado contra el snapshot anterior.
- Migración Supabase: crear tabla `ranking_snapshots` con `(period, recruiter_id, position, score, created_at)` y poblar con un trigger o job.

### 7. Filtro de tiempo (Semanal / Mensual / Global)
**Archivo:** `src/App.tsx` + **nueva migración Supabase**

- Añadir un selector tipo **pills** o **segmented control** cerca del título: `Semanal | Mensual | Global`.
- Al cambiar el filtro, recargar el ranking con el período seleccionado.
- **Backend:**
  - Modificar `get_ranking()` para aceptar `p_period text` (`'weekly' | 'monthly' | 'global'`).
  - Para filtrar por tiempo, se necesita saber cuándo se agregó cada miembro al equipo.
  - Como `equipo_empowerlink` no tiene `created_at`, **agregar columna `created_at TIMESTAMPTZ DEFAULT now()`** en una nueva migración.
  - El RPC filtrará `e.created_at >= now() - interval '7 days'` para semanal, `>= now() - interval '1 month'` para mensual.
  - Default (`global`): sin filtro de fecha.
- **Migración:** `202401010000XX_add_created_at_equipo_empowerlink.sql`

### 8. Mejorar contraste de texto gris
**Archivo:** `src/styles.css`

- Aumentar `font-weight` de `.dim` de `500` a `600`.
- Oscurecer el color de `--text-3` en textos pequeños (o usar un gris más oscuro específico para `.dim`).
- Asegurar que en modo claro el contraste cumpla WCAG AA (≥ 4.5:1 para texto pequeño).

---

## Estructura de cambios

| # | Cambio | Archivos | Backend |
|---|--------|----------|---------|
| 1 | Podio clásico | App.tsx, styles.css | No |
| 2 | Nombres inteligentes | App.tsx | No |
| 3 | Info icon + bottom sheet | App.tsx, styles.css | No |
| 4 | Eliminar "Ascenso" | App.tsx | No |
| 5 | Filas limpias + expandible | App.tsx, styles.css | No |
| 6 | Indicadores de movimiento | App.tsx | Sí (snapshot table) |
| 7 | Filtro Sem/Mens/Global | App.tsx, styles.css | Sí (RPC param + created_at) |
| 8 | Contraste texto gris | styles.css | No |

---

## Riesgos y consideraciones

- **Migraciones manuales:** Las migraciones Supabase deben aplicarse manualmente en el SQL editor (no hay CI). Ejecutar en orden.
- **`get_ranking()` es SECURITY DEFINER:** Cualquier cambio en su firma debe preservar `GRANT EXECUTE` a `anon, authenticated`.
- **Datos históricos:** Al agregar `created_at` a `equipo_empowerlink`, los registros existentes tendrán `NULL`. Considerar backfill con `updated_at` de recruits o `now()` como fallback.
- **Performance:** El filtro por fecha en `equipo_empowerlink` puede ser lento sin índice. Agregar `CREATE INDEX ON equipo_empowerlink(created_at)` en la misma migración.
- **Responsive:** El podio clásico debe probarse en ≤1023px (mobile) y ≥1024px (desktop). Recordar que el shell usa `lg:` (1024px) como breakpoint principal.

---

## Orden de implementación sugerido

1. Migración Supabase: agregar `created_at` a `equipo_empowerlink` + índice.
2. Modificar RPC `get_ranking()` para aceptar `p_period` y devolver `position_change`.
3. Actualizar `useLeaderboard()` para recibir el período como parámetro.
4. Rediseñar podio en CSS (clásico).
5. Implementar selector de período (pills) en el header.
6. Simplificar `tierOf()` eliminando "Ascenso".
7. Limpiar rank-rows (quitar desglose, hacer expandible).
8. Añadir info icon + bottom sheet de reglas.
9. Implementar indicadores de movimiento.
10. Mejorar contraste de `.dim`.
11. Probar build (`npm run build:portal-app`) y deploy.
