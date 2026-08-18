# Plan: Integrar `aitrainer/entrena-la-ia-hoy` en el build general

## Contexto
`aitrainer/entrena-la-ia-hoy` es una app standalone (React + Vite + Tailwind v4 + vite-plugin-singlefile) con su propio `package.json` y `vite.config.ts`. Actualmente no participa del `npm run build` del repo. Ya usa `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`, por lo que "sincronizar con Supabase y secrets" solo requiere asegurar que se buildee desde el root (que lee el `.env` central).

## Tareas

1. **Editar `aitrainer/entrena-la-ia-hoy/index.html`**
   - Cambiar `<script type="module" src="/src/main.tsx">` por `<script type="module" src="./src/main.tsx">`
   - Razón: en el build desde root, `/src` se resuelve contra `D:\crm byp solutions\src\` (no contra `aitrainer/entrena-la-ia-hoy/src/`). Con `./src` se resuelve relativo al HTML de entrada.

2. **Eliminar archivos standalone del sub-app**
   - Borrar `aitrainer/entrena-la-ia-hoy/package.json`
   - Borrar `aitrainer/entrena-la-ia-hoy/package-lock.json`
   - Borrar `aitrainer/entrena-la-ia-hoy/vite.config.ts`
   - Razón: todas sus dependencias ya existen en el root `package.json`. El build se orquesta desde root.

3. **Crear `vite.entrena-la-ia-hoy.config.ts` en la raíz**
   - Seguir el patrón idéntico de `vite.recruitment-admin.config.ts`:
     - `plugins`: `react()`, `tailwindcss()`, `viteSingleFile()`, plugin `writeBundle` para mover el HTML anidado
     - `base: "./"`
     - `build.emptyOutDir: false`
     - `build.outDir: "dist/aitrainer/entrena-la-ia-hoy"`
     - `build.rollupOptions.input: path.resolve(__dirname, "aitrainer/entrena-la-ia-hoy/index.html")`
     - `resolve.alias: { "@": path.resolve(__dirname, "aitrainer/entrena-la-ia-hoy") }`
   - El plugin `writeBundle` mueve `dist/aitrainer/entrena-la-ia-hoy/aitrainer/entrena-la-ia-hoy/index.html` → `dist/aitrainer/entrena-la-ia-hoy/index.html` (mismo problema de nesting que `recruitment-admin`).

4. **Editar `package.json` raíz**
   - Agregar script: `"build:entrena-la-ia-hoy": "vite build --config vite.entrena-la-ia-hoy.config.ts"`
   - Insertar `vite build --config vite.entrena-la-ia-hoy.config.ts` en el script `build`, justo antes de `node scripts/copy-for-deploy.js`

5. **Crear migración Supabase para `formulario-aitrainer`**
   - Ruta: `supabase/migrations/20240101000025_create_formulario_aitrainer.sql`
   - La tabla **no** tiene migración en el repo. Crearla con `CREATE TABLE IF NOT EXISTS public."formulario-aitrainer"` y columnas que coincidan con `LeadPayload`:
     - `nombre text`
     - `whatsapp text`
     - `dispositivo text`
     - `disponibilidad_100h text`
     - `confirmo_venezuela boolean`
     - `confirmo_fibra boolean`
     - `confirmo_calidad boolean`
     - `confirmo_sin_caras boolean`
     - `confirmo_headmount boolean`
     - `fit_score integer`
     - `created_at timestamptz default now()`
   - Habilitar RLS y otorgar `INSERT` a `anon` y `authenticated` (patrón consistente con el resto de tablas públicas del proyecto).

6. **Verificar**
   - Correr `npm run build:entrena-la-ia-hoy` para confirmar que el output cae en `dist/aitrainer/entrena-la-ia-hoy/index.html`
   - Correr `npm run build` completo y verificar que `copy-for-deploy.js` no requiera cambios (no hay assets locales que copiar para este app)
   - Confirmar que `dist/aitrainer/entrena-la-ia-hoy/index.html` es un archivo único (single-file bundle)

## Decisiones tomadas
- **Enfoque fully integrated**: se elimina el `package.json`/`vite.config.ts` local y se construye desde root.
- **Ruta de deploy**: `/aitrainer/entrena-la-ia-hoy/` (coincide con la carpeta y patrón de `apply`, `recruitment-admin`, `reclutador`).
- **Supabase secrets**: ya se leen desde `import.meta.env` con las mismas claves que el resto del proyecto (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`). No hay cambios de código necesarios para secrets.
- **Assets locales**: ninguno. El app usa YouTube, Google Fonts y una imagen de Pexels por URL. No se agrega nada a `copy-for-deploy.js`.

## Riesgos
- Si el usuario ya tiene `formulario-aitrainer` creada manualmente en Supabase con columnas distintas, la migración `CREATE TABLE IF NOT EXISTS` no fallará pero no asegura el schema correcto. Se recomienda validar columnas en el dashboard si la app ya estaba guardando datos.
- `vite-plugin-singlefile` en root build mantiene el mismo comportamiento que en standalone, pero cualquier cambio futuro en el plugin puede afectar el `writeBundle` fix. Se sigue el patrón probado de `recruitment-admin`.
