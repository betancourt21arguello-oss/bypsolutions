# ByP Solutions BPO — Onboarding de operadores (`/aitrainer/onboarding`)

Experiencia guiada de 4 pasos **100 % frontend + API interna en Cloudflare Pages
Functions**, publicada en `https://bypsolutionsbpo.com/aitrainer/onboarding`.

Sin iframe, sin proxy, sin automatización y sin intermediación con la plataforma
oficial: el usuario completa la verificación, la ubicación y el consentimiento
directamente en la plataforma oficial en una pestaña nueva.

## Flujo

1. **Paso 1 — Pre-registro interno**: nombre completo, correo del operador,
   ciudad, país, teléfono de contacto y confirmación obligatoria de mayoría de
   edad (18+) y participación voluntaria. Se guarda en nuestra API interna con
   estado `pre_registrado` (`POST /aitrainer/onboarding/api/pre-registro`).
2. **Paso 2 — Checklist de preparación**: mismo correo, acceso al correo para el
   código de 6 dígitos en la plataforma oficial, GPS/ubicación real activo sin
   VPN/proxy y aceptación del consentimiento en la plataforma oficial.
3. **Paso 3 — Redirección directa**: botón **Ir a vincular mi cuenta** que abre
   en pestaña nueva (`target="_blank" rel="noopener noreferrer"`) el enlace
   configurado en `INVITE_LINK_URL`.
4. **Paso 4 — Confirmación manual**: botón **Ya completé mi registro y acepté
   los términos** en la misma pantalla. Actualiza el registro a
   `pendiente_verificacion` con timestamp y muestra el mensaje de que el equipo
   de ByP Solutions BPO validará la vinculación antes de activarlo.

## Estructura

| Archivo | Rol |
|---|---|
| `aitrainer/onboarding/views/onboarding.html` | Plantilla HTML del formulario |
| `aitrainer/onboarding/public/onboarding.css` | Estilos (sin recursos externos) |
| `aitrainer/onboarding/public/onboarding.js` | Lógica de los 4 pasos |
| `functions/aitrainer/onboarding/[[path]].js` | Pages Function con la API interna (stub CRM) |
| `scripts/build-onboarding-pages.mjs` | Genera `dist/aitrainer/onboarding/` |
| `dist/aitrainer/onboarding/` | Salida estática publicada por Cloudflare Pages |
| `dist/functions/aitrainer/onboarding/[[path]].js` | Copia de la Function para el deploy |

## API interna (stub)

Implementada en `functions/aitrainer/onboarding/[[path]].js`, lista para conectar
el CRM/base de datos de ByP Solutions BPO (marcada con `STUB INTERNO` en
`crearPreRegistro` / `confirmarRegistro`). No llama a ningún servicio externo.

| Ruta | Descripción |
|---|---|
| `GET /aitrainer/onboarding/api/config` | Devuelve `{ ok, inviteUrl }` desde `INVITE_LINK_URL` |
| `POST /aitrainer/onboarding/api/pre-registro` | Valida y crea el registro con estado `pre_registrado` |
| `POST /aitrainer/onboarding/api/confirmacion` | Marca el registro como `pendiente_verificacion` con timestamp |

Campos de `pre-registro`: `nombre`, `email`, `ciudad`, `pais`, `telefono`,
`acepta_condiciones: true`.

## Variables de entorno (Cloudflare Pages)

| Variable | Descripción |
|---|---|
| `INVITE_LINK_URL` | Enlace oficial de invitación que abre el botón **Ir a vincular mi cuenta**. Se lee en runtime en la Pages Function y se expone al frontend por `/api/config`; no se hardcodea en el repositorio. |

Configurarla en el proyecto Pages `byp-solutions`:

```bash
npx wrangler pages secret put INVITE_LINK_URL --project-name byp-solutions
# o como variable de entorno en Cloudflare Dashboard → Pages → byp-solutions → Settings
```

## Build y deploy a Cloudflare Pages

```bash
# Compilar el estático en dist/aitrainer/onboarding/
npm run build:onboarding     # también incluido en npm run build

# Desplegar (requiere CLOUDFLARE_API_TOKEN con permiso Cloudflare Pages: Edit)
npm run deploy:pages
```

URLs:

- Formulario: `https://bypsolutionsbpo.com/aitrainer/onboarding`
- API interna: `https://bypsolutionsbpo.com/aitrainer/onboarding/api/*`
- Config: `https://bypsolutionsbpo.com/aitrainer/onboarding/api/config`

## Privacidad

- Solo recursos del propio dominio (CSS/JS locales, tipografía del sistema).
- Sin cookies, sin píxeles, sin analytics ni recursos de terceros.
- Cabeceras en `public/_headers`: CSP estricta (`default-src 'self'`),
  `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, `Cache-Control: no-store`.
- No se guarda IP en los registros.
