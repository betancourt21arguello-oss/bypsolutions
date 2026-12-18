# BYP → Field Motion: onboarding mínimo

## Decisiones acordadas

- Formulario BYP público en `/aitrainer/onboarding/`; recoge únicamente nombre y correo.
- Una invitación individual al workspace, sin equipo/programa asignados y con `sendEmail: false`.
- La página muestra el enlace oficial de invitación que devuelve el MCP.
- No se usa un link reutilizable de workspace como fallback, no se reescriben alias Gmail y no se envían correos desde Field Motion en este flujo.
- Field Motion realiza su propio registro, OTP y captura de consentimiento/release. El portal BYP no marca como Contributor activo a alguien solo por recibir una invitación.
- Tras volver a BYP, el usuario puede consultar estado. La Edge Function lee `/members` mediante MCP y solo confirma el roster si el MCP devuelve `on_roster` o un estado de miembro reconocido.
- Cuando el Contributor queda confirmado, se intenta insertar el alias del correo y nombre en `eod_agent_aliases`; una asignación ya existente no se sobrescribe.

## Cumplimiento y límites

La carpeta de Field Motion compartida contiene los Vendor NDA y Vendor Terms firmados por BYP (versiones 1.2). El portal no suplanta la firma del owner ni recoge consentimiento en nombre del usuario. Según los términos compartidos, cada Operator debe tener al menos 18 años, participar voluntariamente, pasar la verificación de identidad/edad por BYP y firmar el Release Form de Field Motion antes de grabar; los registros de verificación deben conservarse 3 años. Los términos también requieren aprobación escrita para subcontratar grabación o reclutar Operators a través de otra compañía. El owner confirmó en la conversación que BYP cuenta con esa aprobación.

Este formulario solo inicia la invitación; no es una declaración de que la persona ya completó la incorporación, ni habilita para grabar. El NDA y los términos advierten además contra scraping/automatización no autorizada del Dashboard. La integración aquí usa las herramientas oficiales del MCP para `POST /invitations` y `GET /members`; no automatiza el sitio web ni el navegador.

## Migración y configuración

Aplicar primero:

```sh
node scripts/apply-migration.mjs supabase/migrations/20261219000000_fieldmotion_onboarding.sql
```

Configurar los siguientes secretos en Supabase (valores en el gestor de secretos, nunca en Git):

- `FIELD_MOTION_MCP_CLIENT_ID`
- `FIELD_MOTION_MCP_REFRESH_TOKEN`
- `FIELD_MOTION_VENDOR_ID`
- `ONBOARDING_ALLOWED_ORIGIN=https://bypsolutionsbpo.com`
- `ONBOARDING_RATE_LIMIT_SALT` (valor aleatorio largo, independiente de las credenciales OAuth)

Desplegar:

```sh
supabase functions deploy fieldmotion-onboarding-start --no-verify-jwt
supabase functions deploy fieldmotion-onboarding-status --no-verify-jwt
npm run build:onboarding
```

Para producción del sitio completo, incorporar el resultado `dist/aitrainer/onboarding/index.html` al build completo y desplegar el `dist` de la raíz siguiendo el procedimiento normal de Pages. No desplegar el dist de una app individual como raíz.

## Comprobaciones antes del go-live

1. Confirmar que el OAuth refresh token sigue vigente y si Field Motion lo rota al renovarlo. Si lo rota, la función debe persistir el token nuevo en almacenamiento secreto duradero; no basta con dejar el valor inicial en Supabase secrets.
2. Hacer una prueba controlada con una dirección de correo de prueba autorizada. Confirmar forma real del resultado MCP y que contiene el URL de invitación esperado. Si no lo contiene, la función falla cerrada y no usa un link de workspace compartido.
3. Verificar que `GET /members` devuelve el miembro aceptado con `email` y `on_roster`/`status` como se espera. Si no, ajustar el mapeo según respuesta real antes de confirmar alta al usuario.
4. Asegurar que el flujo de consentimiento/release que Field Motion exige se completa en su plataforma antes de que la persona empiece a grabar.

La página BYP no incluye analytics, pixels ni scripts de tracking de terceros. Al abrir el enlace oficial, la sesión y cookies del sitio de Field Motion quedan bajo control de Field Motion; BYP no puede quitarlas ni controlarlas desde su dominio.
