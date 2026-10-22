# Registro de cuenta EmpowerLink — como funciona ahora

> **Cambio de arquitectura (2026-09-25).** La cuenta de EmpowerLink **ya no
> se crea por script**. Antes un trigger de Postgres despertaba a GitHub
> Actions y un worker de Playwright automatizaba el portal con los datos del
> formulario. Todo eso se elimino. Este documento describe el flujo actual.

---

## 1. El flujo en una linea

```
El usuario llena /aitrainer/apply/ (4 pasos, en su celular)
        |
        v
submit_application() guarda la solicitud en public.recruits
   con empowerlink_registration_status = 'awaiting_user_form'
        |
        v
Paso 5: el asistente embebe el portal de EmpowerLink
   (proxy /empowerlink/*, mismo origen)
        |
        v
El usuario elige su contrasena, acepta la politica y envia
        |
        v
El bridge detecta que #msg quedo en 'ok'
        |
        v
mark_empowerlink_account_created() escribe
   empowerlink_account_created_at  <- nuestra fuente de verdad
```

## 2. Por que hace falta el proxy

`app.empowerlinkbpo.com` responde con:

```
X-Frame-Options: SAMEORIGIN
Content-Security-Policy: ... frame-ancestors 'self' ...
```

Un `<iframe>` directo desde `bypsolutionsbpo.com` lo bloquea el navegador.
Y si el alta ocurriera en otra pestana, no habria forma de saber que el
usuario la termino.

`functions/empowerlink/[[path]].js` sirve el portal bajo el prefijo
`/empowerlink/*`, que al ser el mismo origen desbloquea el iframe y ademas
permite que el bridge (inyectado por el proxy) nos avise via `postMessage`.

**No es un relay abierto:** solo `GET`/`HEAD` y solo rutas de una allowlist
explicita de paginas mas `/assets/**`. Cualquier otra cosa es 404.

## 3. Piezas del repositorio

| Archivo | Rol |
|---|---|
| `functions/empowerlink/[[path]].js` | Proxy inverso + inyeccion del bridge |
| `aitrainer/apply/assistant/bridge.ts` | Script que corre dentro del iframe |
| `aitrainer/apply/assistant/EmpowerAssistant.tsx` | UI del coach (checklist + iframe) |
| `aitrainer/apply/assistant/useEmpowerBridge.ts` | postMessage + validacion de origen |
| `aitrainer/apply/assistant/org.ts` | Resuelve el codigo `org` del recruiter |
| `aitrainer/apply/assistant/prefill.ts` | Datos de ByP -> campos del portal |
| `public/_routes.json` | Limita la Function a `/empowerlink/*` |
| `supabase/migrations/20240101000046_...sql` | Desconecta el flujo viejo, crea el RPC |

## 4. El `org` y por que importa

El portal atribuye la cuenta a un equipo segun `?org=CODIGO`. Si el `org` es
incorrecto, la solicitud queda mal atribuida en el CRM del otro lado. La
resolucion (`resolveEmpowerlinkOrg`) va, de mas fiable a menos:

1. `Sup_URL` del recruiter en Supabase (editable por el equipo, sin deploy)
2. `fallbackUrls.ts` por el alias de `?reclutador=`
3. La URL cacheada en `localStorage` (`byp_apply_recruiter_url`)
4. `DEFAULT_RECRUITER_URL`

Para cambiar la atribucion de un recruiter: edita su `Sup_URL` en Supabase
(o la tabla de `fallbackUrls.ts` si quieres un cambio sin deploy).

## 5. Despliegue

```powershell
# 1. Base de datos (desconecta el flujo viejo y crea el RPC nuevo)
supabase db push

# 2. Front + Function
npm run check:apply      # type-check de aitrainer/apply y functions/
npm run build:apply      # bundle single-file -> dist/aitrainer/apply/index.html
npm run deploy:pages     # sube dist/ + functions/
```

Ojo: el `functions/` debe subirse con `wrangler pages deploy`, no por drag &
drop. La Function es la que sirve el portal embebido.

## 6. Seguridad

- El RPC `mark_empowerlink_account_created` es `SECURITY DEFINER` y **no** se
  le concede `UPDATE` a `anon` sobre `recruits`. El unico camino para escribir
  esas columnas es ese RPC, que ademas solo toca una fila y solo si esta en
  `awaiting_user_form`. Es idempotente: recargar y reenviar no duplica nada.
- El bridge NUNCA pulsa `#btn`, NUNCA marca `#aceptaPolitica` y NUNCA escribe
  en `#password`. Esas son decisiones del usuario, por diseno.
- `useEmpowerBridge` valida origen **y** `event.source === iframe.contentWindow`.
  Sin la segunda comprobacion, otra pestana nuestra podria inyectar un `ok`
  falso y marcar una cuenta como creada.
- El proxy no reenvia cookies ni `Authorization` al upstream.

## 7. Service workers y el scope de la raiz

En los despliegues viejos, el service worker del portal-app se publico en la raiz del
dominio (`/sw.js`) en vez de `/portal-app/sw.js`. Con esa URL el **scope era `/`**, o sea
que interceptaba el dominio entero: se comia paginas de otras apps del mismo dominio
(el portal QA de `/qa/` devolvia `The FetchEvent for ".../qa/" resulted in a network
error response` y sus navegaciones servian el portal-app cacheado en vez de la pagina
pedida).

Estado actual:

| Path | Que es |
| --- | --- |
| `/sw.js` | **Stub** que se autodesregistra al activarse. Los navegadores que tengan el SW viejo con scope `/` lo detectan en la siguiente navegacion, descargan el stub y quedan limpios. |
| `/portal-app/sw.js` | El SW de verdad, con scope `/portal-app/` y con guarda de rutas (`if (!url.pathname.startsWith(SCOPE_PATH)) return`). Cache `portal-app-v6`. |
| `/aitrainer/podio/sw.js` | El SW del podio, con su propia guarda de scope. |

Reglas para no repetirlo:

- Un service worker se publica **siempre** bajo el path de su app, nunca en la raiz.
- El `fetch` handler tiene que filtrar por **ruta**, no solo por origen: un SW con
  scope `/` se come el dominio completo.
- Si hay que limpiar un SW viejo, se deja un stub que se desregistra en `activate`
  (no basta con borrarlo: el navegador lo sigue teniendo instalado y lo intercepta).

## 8. Si algo falla

| Sintoma | Causa probable |
|---|---|
| El iframe sale en blanco | La Function no se desplego, o `_routes.json` no llego a `dist/` |
| "Revisa este dato: ..." en rojo | Es el mensaje real del portal; el usuario corrige el campo |
| El checklist no avanza | El bridge no corrio: revisar consola del iframe |
| `mark_...` devuelve error | La fila no esta en `awaiting_user_form` (migracion 0046 aplicada?) |

Para depurar el proxy en local:

```powershell
npx wrangler pages dev dist --port 8799
# Ojo: si tu workerd local es mas viejo que la fecha de hoy, anade
# --compatibility-date 2026-08-18
```
