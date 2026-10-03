# Plan: Recruitment Admin Portal (`aitrainer/recruitment-admin`)

## Objetivo
Crear un portal de administración específico para el flujo de reclutamiento AI Trainer, separado del portal de billing existente (`crm/admin/index.html`). Este portal permitirá a un admin gestionar plazas globales, pool de leads, asignación a reclutadores y métricas.

## Alcance
- Nuevo portal React en `aitrainer/recruitment-admin/`
- Build independiente con Vite
- Auth por rol (`admin` / `recruiter`) en tabla existente `recruiters`
- CRUD completo sobre `global_settings`, `recruits`, `agents`, `recruiters`
- Sin modificar el flujo de candidatos (`aitrainer/apply/`) ni el CRM de reclutadores (`src/crm/`)

## Estructura de archivos propuesta
```
aitrainer/
  recruitment-admin/
    index.html
    main.tsx
    App.tsx
    admin.css
    lib/
      supabase.ts
    hooks/
      useAdminAuth.ts
      useGlobalSettings.ts
      usePoolManager.ts
      useRecruiterManager.ts
      useRecruitViewer.ts
    components/
      LoginScreen.tsx
      Dashboard.tsx
      GlobalSettingsPanel.tsx
      PoolManager.tsx
      RecruiterManager.tsx
      RecruitViewer.tsx
```

## 1. Migración de base de datos
**Archivo**: `supabase/migrations/YYYYMMDDHHMMSS_add_admin_role_to_recruiters.sql`

```sql
-- Agregar columna role a recruiters
ALTER TABLE recruiters ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'recruiter';
CREATE INDEX IF NOT EXISTS idx_recruiters_role ON recruiters(role);

-- RLS: admin ve/edita todo; recruiter ve su propio perfil
DROP POLICY IF EXISTS "recruiters_read_own" ON recruiters;
CREATE POLICY "recruiters_read_own_or_admin"
  ON recruiters FOR SELECT TO authenticated
  USING (id = auth.uid() OR role = 'admin');

DROP POLICY IF EXISTS "recruiters_write_own" ON recruiters;
CREATE POLICY "recruiters_write_admin"
  ON recruiters FOR ALL TO authenticated
  USING (id = auth.uid() OR role = 'admin')
  WITH CHECK (id = auth.uid() OR role = 'admin');

-- RLS para global_settings: admin edita, authenticated lee
DROP POLICY IF EXISTS "authenticated_read_global_settings" ON global_settings;
CREATE POLICY "global_settings_read_authenticated"
  ON global_settings FOR SELECT TO authenticated USING (true);

CREATE POLICY "global_settings_write_admin"
  ON global_settings FOR ALL TO authenticated
  USING (role = 'admin' OR EXISTS (SELECT 1 FROM recruiters WHERE id = auth.uid() AND role = 'admin'));

-- RLS para recruits: admin ve todos, recruiter ve los suyos + pool
DROP POLICY IF EXISTS "recruits_read_own_or_pool" ON recruits;
CREATE POLICY "recruits_read_admin_or_own"
  ON recruits FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM recruiters WHERE id = auth.uid() AND role = 'admin')
    OR recruiter_id = auth.uid()
    OR recruiter_id IS NULL
  );

-- RLS para agents: admin ve todos, recruiter ve los suyos
DROP POLICY IF EXISTS "agents_read_own" ON agents;
CREATE POLICY "agents_read_admin_or_own"
  ON agents FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM recruiters WHERE id = auth.uid() AND role = 'admin')
    OR recruiter_id = auth.uid()
  );

-- RLS para agents write: admin puede escribir todo
DROP POLICY IF EXISTS "agents_write_own" ON agents;
CREATE POLICY "agents_write_admin_or_own"
  ON agents FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM recruiters WHERE id = auth.uid() AND role = 'admin')
    OR recruiter_id = auth.uid()
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM recruiters WHERE id = auth.uid() AND role = 'admin')
    OR recruiter_id = auth.uid()
  );
```

**Nota**: La migración reemplaza políticas existentes. Se debe ejecutar una sola vez.

## 2. Vite config
**Archivo**: `vite.recruitment-admin.config.ts`

```ts
import path from "path";
import { fileURLToPath } from "url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile()],
  base: './',
  build: {
    emptyOutDir: false,
    outDir: "dist/aitrainer/recruitment-admin",
    rollupOptions: {
      input: path.resolve(__dirname, "aitrainer/recruitment-admin/index.html"),
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "aitrainer/recruitment-admin"),
    },
  },
});
```

## 3. Punto de entrada HTML
**Archivo**: `aitrainer/recruitment-admin/index.html`

```html
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Recruitment Admin | ByP Solutions</title>
</head>
<body class="bg-pastel-bg">
  <div id="root"></div>
  <script type="module" src="/main.tsx"></script>
</body>
</html>
```

## 4. Auth hook (`useAdminAuth.ts`)
- Login con Supabase Auth
- Después de login, consultar `recruiters` para obtener `role`
- Si `role !== 'admin'`, denegar acceso y mostrar error
- Proveer: `adminId`, `loading`, `login`, `logout`, `isAdmin`

## 5. Hooks de datos

### `useGlobalSettings.ts`
- Leer `global_settings` (una sola fila con `id=1`)
- Actualizar `total_spots`
- Exponer: `settings`, `loading`, `updateTotalSpots`, `refetch`

### `usePoolManager.ts`
- Leer todos los `recruits` con `recruiter_id IS NULL`
- Asignar recruiter a un recruit (cambiar `recruiter_id`)
- Cambiar status de recruits
- Exponer: `pool`, `loading`, `assignToRecruiter`, `updateStatus`, `refetch`

### `useRecruiterManager.ts`
- Leer todos los `recruiters`
- CRUD: crear, editar (`full_name`, `email`, `team_capacity`, `role`), eliminar
- Exponer: `recruiters`, `loading`, `createRecruiter`, `updateRecruiter`, `deleteRecruiter`, `refetch`

### `useRecruitViewer.ts`
- Leer todos los `recruits` (sin filtrar por recruiter)
- Filtrar por status, recruiter, búsqueda de texto
- Aprobar (crear agent) / Rechazar (cambiar status a `rejected`)
- Exponer: `recruits`, `loading`, `approveRecruit`, `rejectRecruit`, `filters`, `setFilters`, `refetch`

## 6. Componentes UI

### `LoginScreen.tsx`
- Email + password
- Si login exitoso pero `role !== 'admin'` → mostrar "Acceso denegado"
- Si error de credenciales → mostrar mensaje

### `Dashboard.tsx`
- Métricas globales desde `get_public_metrics()`
- Cards: total recruits, active agents, spots remaining, recruits por status
- Link a secciones

### `GlobalSettingsPanel.tsx`
- Input numérico para `total_spots`
- Guardar cambios
- Validar que `total_spots >= agentes activos + en riesgo`

### `PoolManager.tsx`
- Tabla de leads sin asignar (`recruiter_id IS NULL`)
- Por cada lead: ver datos básicos, asignar a reclutador (dropdown), cambiar status
- Filtros: búsqueda por nombre, score, device

### `RecruiterManager.tsx`
- Tabla de reclutadores
- Crear nuevo reclutador (abre modal)
- Editar: nombre, email, capacidad equipo, rol
- Ver sus agentes y recruits asignados
- Eliminar (solo si no tiene agents/recruits activos)

### `RecruitViewer.tsx`
- Tabla de TODOS los recruits del sistema
- Filtros: status, recruiter, búsqueda nombre/email
- Acciones: Aprobar (crea agent), Rechazar, Reasignar recruiter, Ver detalle
- Modal de detalle con todos los campos del recruit

## 7. Estilos
- Usar `@tailwindcss/vite` (mismo que `apply` y `crm`)
- Tema pastel consistente con el resto de la app
- Layout responsive con sidebar o tabs para navegación

## 8. Datos y seeding
- No hay seeding automático
- El primer admin debe ser asignado manualmente vía SQL:
  ```sql
  UPDATE recruiters SET role = 'admin' WHERE email = 'admin@byp.com';
  ```

## 9. Orden de implementación sugerido
1. Migración SQL (agregar `role` y políticas RLS)
2. Config Vite + punto de entrada HTML
3. `useAdminAuth.ts` + `LoginScreen.tsx`
4. `useGlobalSettings.ts` + `GlobalSettingsPanel.tsx`
5. `usePoolManager.ts` + `PoolManager.tsx`
6. `useRecruitViewer.ts` + `RecruitViewer.tsx`
7. `useRecruiterManager.ts` + `RecruiterManager.tsx`
8. `Dashboard.tsx` y navegación
9. Estilos finales y polish

## Riesgos y consideraciones
- **RLS compleja**: La migración reemplaza políticas existentes. Verificar que el CRM de reclutadores (`src/crm/`) siga funcionando con las políticas nuevas.
- **Performance**: Si hay miles de recruits, agregar paginación en `RecruitViewer` y `PoolManager`.
- **Seguridad**: El admin puede modificar `total_spots`. Validar que no se establezca un valor menor que los agents activos.
- **Demo mode**: El CRM tiene demo mode hardcodeado. Considerar si el admin portal necesita uno similar.

## Validación
1. Ejecutar migración en Supabase
2. Asignar `role='admin'` a un recruiter de prueba
3. Build: `npx vite build --config vite.recruitment-admin.config.ts`
4. Probar login como admin y como recruiter (debe fallar)
5. Verificar que el CRM de reclutadores sigue funcionando
6. Probar CRUD de global_settings, recruits y recruiters
7. Verificar RLS: un recruiter normal NO puede acceder al portal

## Pregunta pendiente
¿El admin portal debe tener modo demo hardcodeado como el CRM (`demo@byp.com` / `demo`)? Si sí, ¿qué datos debe mostrar?
