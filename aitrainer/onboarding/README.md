# BYP Solutions BPO — Registro de Contributors (`/aitrainer/onboarding`)

Formulario público de incorporación a Contributors de BYP Solutions BPO. Recoge
solo **nombre y correo**, crea una invitación individual en Field Motion y permite
consultar si la persona ya aparece en el roster.

El flujo está descrito en detalle en [`docs/fieldmotion-onboarding.md`](../docs/fieldmotion-onboarding.md).
Resumen:

1. La persona escribe nombre y correo en `/aitrainer/onboarding/`.
2. La Edge Function `fieldmotion-onboarding-start` valida la entrada, aplica un
   límite por IP (hash de IP) y crea la invitación con el MCP de Field Motion
   (`POST /invitations`, `role=worker`, sin envío de correo y sin equipo/programa).
3. La página muestra el enlace oficial de invitación. Field Motion sigue siendo
   responsable del registro, verificación y consentimientos.
4. La Edge Function `fieldmotion-onboarding-status` consulta `GET /members` y solo
   marca la persona como incorporada cuando Field Motion la reporta como miembro
   activa. No basta con haber recibido la invitación.

No se guardan datos de pago ni de envío en este paso. El portal no suplanta la
firma del owner ni recoge consentimiento en nombre del usuario.

## Estructura

| Archivo | Rol |
|---|---|
| `aitrainer/onboarding/index.html` | Entrada de la SPA |
| `aitrainer/onboarding/src/App.tsx` | Formulario y estado de invitación/verificación |
| `aitrainer/onboarding/src/main.tsx` | Montaje de React |
| `aitrainer/onboarding/src/style.css` | Estilos |
| `vite.onboarding.config.ts` | Build de la SPA a `dist/aitrainer/onboarding/` |
| `supabase/functions/fieldmotion-onboarding-start/index.ts` | Creación de invitación |
| `supabase/functions/fieldmotion-onboarding-status/index.ts` | Consulta de roster |
| `supabase/functions/contributor-fieldmotion-lookup/index.ts` | Autollenado por `?id` |
| `supabase/migrations/20261219000000_fieldmotion_onboarding.sql` | Tablas, límite de rate y permisos |
| `supabase/migrations/20261219000200_contributor_fieldmotion.sql` | Tabla `contributor_fieldmotion` para autollenado |
| `docs/fieldmotion-onboarding.md` | Configuración, cumplimiento y go-live |

Los archivos heredados de la versión anterior de 4 pasos (`views/onboarding.html`,
`public/onboarding.css`, `public/onboarding.js`,
`scripts/build-onboarding-pages.mjs` y la Function stub en
`functions/aitrainer/onboarding/`) quedan sin usar por este flujo. No se
eliminan para no romper referencias históricas, pero `npm run build` ya no los
genera en `dist/aitrainer/onboarding/`.

## Variables de entorno (build del frontend)

La SPA lee `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`. Si no se definen, usa
los valores por defecto de producción. Para otro entorno, define las variables
en el build de Cloudflare Pages antes de compilar.

Las Edge Functions usan secretos de Supabase (nunca en Git): `SUPABASE_URL`,
`SUPABASE_SERVICE_ROLE_KEY`, `FIELD_MOTION_MCP_CLIENT_ID`,
`FIELD_MOTION_MCP_REFRESH_TOKEN`, `FIELD_MOTION_VENDOR_ID`,
`ONBOARDING_ALLOWED_ORIGIN` y `ONBOARDING_RATE_LIMIT_SALT`.

## Build y deploy

```bash
# Compilar la SPA en dist/aitrainer/onboarding/
npm run build:onboarding     # también incluido en npm run build

# Desplegar el sitio completo (no el dist de una app individual como raíz)
npm run deploy:pages
```

Aplicar primero la migración:

```bash
node scripts/apply-migration.mjs supabase/migrations/20261219000000_fieldmotion_onboarding.sql
node scripts/apply-migration.mjs supabase/migrations/20261219000200_contributor_fieldmotion.sql
```

Desplegar las Edge Functions:

```bash
supabase functions deploy fieldmotion-onboarding-start --no-verify-jwt
supabase functions deploy fieldmotion-onboarding-status --no-verify-jwt
supabase functions deploy contributor-fieldmotion-lookup --no-verify-jwt
```

## Autollenado por enlace (`?id`)

La tabla `contributor_fieldmotion` guarda `id` (uuid), `nombre` y `email`.
Al abrir `/aitrainer/onboarding/?id=<uuid>`, la SPA consulta la Edge Function
`contributor-fieldmotion-lookup` y rellena nombre y correo en el formulario. La
persona puede seguir editando los campos antes de enviar. La tabla solo se lee
con `service_role`; el enlace funciona como credencial de acceso a ese registro.

Antes del go-live, seguir la lista de `docs/fieldmotion-onboarding.md`,
especialmente la rotación del refresh token de OAuth y la forma real de las
respuestas del MCP con una cuenta de prueba autorizada.

## Privacidad

- Sin analytics, píxeles ni scripts de terceros en la página.
- La tabla `onboarding_fieldmotion` y `contributor_fieldmotion` no se exponen a
  `anon`/`authenticated`; solo las Edge Functions con `service_role` las leen y escriben.
- El límite de llamadas guarda un hash salado de IP, no la IP directa.
- Al abrir el enlace oficial, la sesión y las cookies pertenecen a Field Motion.