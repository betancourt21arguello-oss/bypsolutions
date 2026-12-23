# Reglas del repositorio

## 🔒 Cierre automático del popup de Field Motion — NO TOCAR (`popup-perfecto-v1`)

Versión validada en producción el 2026-12-23. Referencia git: tag **`popup-perfecto-v1`**.

El popup de verificación de Field Motion se cierra **solo y en el momento exacto**
en que `fieldmotion-onboarding-status` devuelve `invited === 0` (o `"0"`).
Funciona igual en:

- `/aitrainer/vincular/` y `/aitrainer/colaboradores/vincular/` → `aitrainer/vincular/App.tsx`, `aitrainer/vincular/api.ts`
- `/aitrainer/onboarding/` → `aitrainer/onboarding/src/steps/PopupStep.tsx`, `aitrainer/onboarding/src/flow/api.ts`
- Servidor → `supabase/functions/fieldmotion-onboarding-status/index.ts`

### Reglas obligatorias (cualquier cambio futuro debe respetarlas)

1. El cierre depende **únicamente** de `invited === 0 || invited === "0"`.
   Nunca de `en_roster`, `onRoster`, `invite_complete` ni de otro campo.
2. Secuencia del cliente (idéntica en vincular y onboarding):
   1. `window.open("about:blank", "byp_verificacion", …)` síncrono dentro del clic.
   2. `fieldmotion-onboarding-start` → navegar el popup a `invite_url`.
   3. Polling de `fieldmotion-onboarding-status` cada **1400 ms**.
   4. Con `invitationComplete` → `stopPolling()` + cerrar el popup **de inmediato**;
      lo demás (Minute, lead, navegación) va después.
3. En onboarding, `onboarding-start` (crear el lead) corre en paralelo y **nunca**
   se espera (`await`) antes de abrir/navegar el popup.
4. En el servidor, `readFieldMotion` consulta `/members` **dos veces**: lista
   completa y `search: email`. Sin la búsqueda por email, `invited` queda `null`
   para muchas cuentas y el popup no se cierra (regresión del commit `67aeb1fc4`).
5. Tras tocar el edge function: `npx supabase functions deploy fieldmotion-onboarding-status --project-ref gqairkxdsezjodrlvsue --no-verify-jwt`.

### Protección automática

`scripts/check-popup-lock.mjs` verifica todo lo anterior y **falla el build**:

- Se ejecuta en `npm run build`, `npm run build:vincular` y `npm run build:onboarding`.
- `npm run deploy:pages` lo ejecuta con `--dist` (también revisa los bundles) y aborta el despliegue si falla.
- Manual: `npm run check:popup`.

Si el check falla, **arregla el cambio** (o restaura con
`git show popup-perfecto-v1:<archivo>`). No relajes ni borres el check.
