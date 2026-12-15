# Registro de cuenta EmpowerLink — como funciona ahora

> **Cambio de arquitectura (2026-12-11).** La cuenta de EmpowerLink **ya no se
> crea en el navegador** ni mediante el iframe del portal. El postulante escribe
> su contraseña en el formulario de ByP y la **Edge Function `empowerlink-register`**
> (Supabase) crea la cuenta hablando directo con el `auth/v1/signUp` del proyecto
> Supabase de EmpowerLink. El portal embebido (proxy `/empowerlink/*`) queda
> disponible solo como referencia histórica; el formulario ya no lo usa.

---

## 1. El flujo en una linea

```
El usuario llena /aitrainer/apply/ (incluye contrasena en el paso 3)
        |
        v
submit_application() guarda la solicitud en public.recruits
        |
        v
El usuario firma el contrato y deja su metodo de pago (pasos 6 y 7)
        |
        v
submitForm() llama a la Edge Function `empowerlink-register`
        |
        v
La funcion:
  1. Lee la postulacion (recruits o recruits_sinaprobar)
  2. POST https://hslkvkczkmewxzipyxdc.supabase.co/auth/v1/signup
     (la misma API que usa registro.html del portal)
  3. Guarda la contrasena CIFRADA (AES-256-GCM, clave CREDENTIALS_ENC_KEY)
     en public.recruit_credentials (solo service_role)
  4. Marca empowerlink_account_created_at y status='created'
        |
        v
Pantalla "done" con el enlace al portal de EmpowerLink.
```

Si el correo ya tiene cuenta en EmpowerLink, la funcion lo detecta
(signUp responde `identities: []`), envia un correo de restablecimiento
(`/auth/v1/recover`) y el formulario muestra el aviso con opcion de
reintentar o corregir el correo (paso 1).

## 2. La contrasena

- Se captura en el paso 3 ("Datos personales") y **nunca** se persiste en el
  navegador: no se guarda en el borrador (localStorage), no viaja por el
  iframe y no se guarda en texto plano en ninguna tabla.
- Se manda una sola vez a `/functions/v1/empowerlink-register` por HTTPS.
- La funcion la cifra con AES-256-GCM (`CREDENTIALS_ENC_KEY`, 32 bytes hex) y
  la guarda en `recruit_credentials` (RLS sin politicas; solo service_role).
- El supabase de EmpowerLink solo almacena su hash; ByP nunca puede
  recuperarla en texto plano (solo descifrar con la clave del servidor).

## 3. Piezas del repositorio

| Archivo | Rol |
|---|---|
| `supabase/functions/empowerlink-register/index.ts` | Alta de la cuenta (signUp + cifrado + marcado) |
| `supabase/migrations/20261211000001_empowerlink_backend_registration.sql` | `recruit_credentials` + RPCs con ambas tablas + revocacion de grants anon |
| `aitrainer/apply/supabaseClient.ts` | `registerEmpowerlinkAccount()` — llama a la funcion |
| `aitrainer/apply/App.tsx` | Campo de contrasena, borrador persistido, pantalla "submitting" con reintento |
| `functions/empowerlink/[[path]].js` | Proxy historico del portal (ya no se usa en el flujo) |

## 4. El `org` y por que importa

Igual que antes: `org` viaja en el metadata del alta (`org_codigo`). La
resolucion sigue siendo `Sup_URL` del recruiter → `fallbackUrls.ts` →
localStorage → `DEFAULT_RECRUITER_URL`. La Edge Function lo acepta tal cual
(max 24 chars) con el mismo valor que calcula el frontend.

## 5. Despliegue

```powershell
# 1. Base de datos
node scripts/apply-migration.mjs supabase/migrations/20261211000001_empowerlink_backend_registration.sql

# 2. La funcion (una sola vez y tras cada cambio en ella)
npx supabase secrets set CREDENTIALS_ENC_KEY=<64 hex>
npx supabase functions deploy empowerlink-register --no-verify-jwt

# 3. Front + Function
npm run build:apply
npm run deploy:apply
```

## 6. Seguridad

- `recruit_credentials`: sin politicas RLS, solo `service_role`.
- `recruits.recruits_update_empowerlink_tracking_anon` (la politica rota) fue
  eliminada. `anon` ya no tiene SELECT/UPDATE/DELETE sobre `recruits` ni
  `recruits_sinaprobar`; el formulario solo llama RPCs `SECURITY DEFINER`.
- `get_recruit_by_cedula` ya no devuelve `minute_password` ni el resto de
  columnas que el formulario no usa; ademas busca en `recruits` y
  `recruits_sinaprobar` (antes los referidos no reanudaban).
- La contrasena viaja solo HTTPS navegador → Edge Function; se almacena cifrada.

## 7. Service workers y el scope de la raiz

(Sin cambios respecto a la version anterior: los stubs en `/sw.js`,
`/portal-app/sw.js` y `/aitrainer/podio/sw.js` siguen vigentes.)

## 8. Si algo falla

| Sintoma | Causa probable |
|---|---|
| "No pudimos crear tu cuenta" con boton Reintentar | Fallo de red o de EmpowerLink. Reintentar es idempotente. |
| "Este correo ya tiene una cuenta..." | El correo ya esta en EmpowerLink; la funcion envio correo de restablecer. |
| El formulario recarga y pierde datos | Antes pasaba; ahora el borrador se guarda en localStorage (`byp_apply_draft`) y el paso en `byp_apply_step`. Para empezar de cero, el boton discreto **Restablecer formulario** (abajo del wizard) pide confirmacion y borra esas claves y el estado. |
| `mark_...` devuelve error | Obsoleto: la marcacion la hace la Edge Function con service_role. |

Para depurar la funcion:

```powershell
npx supabase functions deploy empowerlink-register --no-verify-jwt
npx supabase logs empowerlink-register --tail
```