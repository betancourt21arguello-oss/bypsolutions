# CRM Reclutadores — Plan de Autenticación

## Contexto

`src/crm/` es una app React (Vite + Tailwind + Framer Motion) que actualmente muestra `CampaignPortal` como pantalla inicial. El "portal" pide un `full_name` y crea/busca un registro en `recruiters` (tabla vinculada a `auth.users(id)` via FK). No hay flujo de auth real: cualquier persona que escriba un nombre accede al CRM completo.

Supabase ya tiene tablas `recruiters`, `recruits`, `agents` y RLS. Existe una función edge `send-credentials` para el portal de candidatos. El proyecto ya consume `@supabase/supabase-js`.

## Objetivo

1. Pantalla inicial = login de reclutadores (email + password contra Supabase Auth).
2. Usuario demo hardcodeado (`demo@byp.com` / `demo`) para pruebas.
3. Portal de registro oculto accesible solo por `?register=byp_secret_2024`.
4. Tras login exitoso, auto-cargar el perfil `recruiters` por `auth.uid()` y entrar al CRM.
5. Opción alternativa: el admin crea usuarios directamente en Supabase Dashboard (Auth + tabla `recruiters`) y envía credenciales por email.

## Tareas

### 1. Crear hook de autenticación
**Archivo:** `src/crm/hooks/useAuth.tsx`

- Contexto `AuthContext` con estado: `user`, `recruiterId`, `campaignName`, `loading`, `error`.
- `signIn(email, password)`:
  - Si `email === 'demo@byp.com'` y `password === 'demo'`, generar sesión mock y retornar.
  - Si no, llamar `supabase.auth.signInWithPassword({ email, password })`.
  - En ambos casos, tras obtener sesión, buscar en `recruiters` donde `id = auth.uid()`.
  - Si existe, setear `recruiterId` y `campaignName = full_name`.
  - Si no existe (usuario auth sin perfil), retornar error "Perfil de reclutador no encontrado".
- `signUp(full_name, email, password)`:
  - Llamar `supabase.auth.signUp({ email, password })`.
  - Insertar en `recruiters` con `id = user.id`, `full_name`, `email`, `team_capacity = 20`.
- `signOut()`: limpiar estado y llamar `supabase.auth.signOut()`.
- Listener `onAuthStateChange` para persistir sesión al recargar.

### 2. Crear pantalla de login
**Archivo:** `src/crm/auth/LoginScreen.tsx`

- Formulario con email, password.
- Botón "Ingresar" que llama `signIn`.
- Link oculto o sutil que apunta a `?register=byp_secret_2024` (texto: "Registro").
- Mostrar error en caso de fallo.
- Loading state durante autenticación.
- Al éxito, el `App.tsx` detecta `user` y muestra el CRM.

### 3. Crear pantalla de registro oculto
**Archivo:** `src/crm/auth/RegisterScreen.tsx`

- Formulario: nombre completo, email, password, confirmar password.
- Solo se muestra si `window.location.search` contiene `register=byp_secret_2024`.
- Botón "Registrarme" llama `signUp(full_name, email, password)`.
- Al éxito, redirigir a login (quitar query param) o auto-login.
- Si se accede sin el query param correcto, redirigir a `/` (sin params).

### 4. Integrar auth en App.tsx
**Archivo:** `src/crm/App.tsx`

- Envolver con `<AuthProvider>` (el nuevo context).
- Nueva lógica de render:
  - Si `loading` (auth init): spinner.
  - Si no hay `user`: renderizar `<LoginScreen />`.
  - Si hay `user` pero no `recruiterId`: error / pantalla de soporte.
  - Si hay `user` y `recruiterId`: renderizar el layout actual (sidebar + tabs).
- Eliminar `CampaignProvider` y `CampaignPortal` del flujo principal. El `campaignName` ahora viene del perfil `recruiters.full_name` cargado en `useAuth`.

### 5. Actualizar hooks para usar recruiterId de auth
**Archivos:**
- `src/crm/hooks/useDashboard.ts`
- `src/crm/hooks/useKanban.ts`
- `src/crm/hooks/useTeamManager.ts`
- `src/crm/hooks/useGlobalPool.ts`

- Cambiar import: dejar de usar `useCampaign`, usar `useAuth` en su lugar.
- Obtener `recruiterId` desde `useAuth()`.
- Si `recruiterId` es null al montar, no ejecutar queries (esperar a que esté disponible).

### 6. Eliminar CampaignProvider y CampaignPortal
**Archivos a modificar:**
- `src/crm/hooks/useCampaign.tsx` → eliminar o dejar como wrapper legacy (no se usa más).
- `src/crm/components/CampaignPortal.tsx` → eliminar.
- `src/crm/main.tsx` → remover `<CampaignProvider>`, usar solo `<AuthProvider>`.

### 7. Manejo de sesión y logout
**En App.tsx:**
- Agregar botón de logout en el sidebar o header.
- Al hacer logout, limpiar `recruiterId` y redirigir a login.

### 8. Ajustes de build
- Verificar que `vite.crm.config.ts` siga funcionando con la nueva estructura.
- No se requieren cambios de ruta porque la app es SPA; el query param `?register=...` se maneja en el cliente.

## Decisiones resueltas

| Tema | Decisión |
|---|---|
| ¿Dónde se registra el reclutador? | En `recruiters` (id = auth.uid) + `auth.users`. |
| ¿Quién crea usuarios? | Opción 1: hidden registration. Opción 2: admin en Supabase Dashboard. |
| ¿Cómo se envía la contraseña inicial? | En hidden registration el usuario la elige. En admin, Supabase envía email de confirmación/reset. |
| Token del registro oculto | `byp_secret_2024` (hardcodeado, cambiar en producción). |
| Demo user | `demo@byp.com` / `demo`, mock session sin tocar Supabase. |
| ¿Se mantiene `CampaignPortal`? | No. Se reemplaza por login. El `campaignName` se auto-carga del perfil. |
| RLS | Ya existe en migración 20240101000004. No requiere cambios. |

## Riesgos

- Si Supabase no está configurado (`VITE_SUPABASE_URL` vacío), la app debe fallar temprano con mensaje claro.
- El demo user en mock no prueba RLS ni queries reales; solo sirve para probar UI.
- Si el admin crea un `auth.user` sin insertar en `recruiters`, el login falla con "Perfil no encontrado".

## Validación

1. `npm run build:crm` compila sin errores.
2. Abrir `/aitrainer/crm/index.html` → muestra login.
3. Login con `demo@byp.com` / `demo` → entra al CRM.
4. Abrir `?register=byp_secret_2024` → muestra formulario de registro.
5. Registro completado → crea auth user + perfil recruiters.
6. Logout → vuelve a login.
7. Hooks (`useDashboard`, `useKanban`, `useTeamManager`, `useGlobalPool`) cargan datos con `recruiterId` correcto.
