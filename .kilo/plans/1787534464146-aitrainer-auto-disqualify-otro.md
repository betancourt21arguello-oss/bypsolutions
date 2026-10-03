# Plan: Descalificación automática al elegir "Otro modelo / no tengo estos equipos"

## Contexto / problema
En `entrena-la-ia-hoy` (formulario de preselección), la opción de dispositivo **"Otro modelo o no tengo estos equipos"** (`id: "otro"`, `LeadForm.tsx:23`) pasa toda la validación y se guarda como un lead normal/calificado. Eso genera muchos registros de personas sin el hardware requerido que luego saturan el Pool de reclutadores en `@portal-app`.

El portal (`portal-app/src/App.tsx`) ya tiene las columnas de descalificación en la tabla `formulario-aitrainer` y su Pool solo carga leads con `disqualified = false` (línea 1107). Por tanto **no se necesita migración de BD**: basta con que el formulario inserte el lead con esos campos ya seteados.

## Decisiones acordadas
- **Solo la opción `otro`** dispara la descalificación automática. Las otras 3 (iPhone 12+, S22+, Pixel 6+) siguen el flujo normal.
- **Al elegir `otro`:** el formulario se muestra completo, pero **Disponibilidad (03) y las 5 Confirmaciones (04) pasan a ser opcionales**. Solo siguen obligatorios: Nombre completo y WhatsApp.
- El lead se guarda igual (con los datos del formulario), pero marcado como descalificado con motivo **"No tiene dispositivo compatible"**.
- Tras enviar, se muestra una pantalla distinta a la de éxito: mensaje de "base de datos de talento" + link `https://bypsolutionsbpo.com/form/`.

## Mapeo de campos (tabla `formulario-aitrainer`, ya existentes)
La descalificación manual en el portal (`disqualifyLead`, `App.tsx:1243`) usa:
- `disqualified = true`
- `disqualified_at = <ISO now>`
- `disqualified_by = null` (no hay usuario logueado en el formulario → automático)
- `disqualified_by_email = null`
- `disqualification_reason = "No tiene dispositivo compatible"`

La fila quedará fuera del Pool (`.eq('disqualified', false)`) y entrará en la pestaña "Descalificados" con su motivo.

## Archivos a modificar

### 1. `entrena-la-ia-hoy/src/lib/supabase.ts`
- Extender `LeadPayload` (línea 26) con campos opcionales:
  ```ts
  disqualified?: boolean;
  disqualified_at?: string | null;
  disqualified_by?: string | null;
  disqualified_by_email?: string | null;
  disqualification_reason?: string | null;
  ```
- `insertLead` (línea 52) ya hace `.insert(lead)`; no requiere cambios salvo aceptar el payload extendido. Para el flujo normal NO se envían estos campos (el default de la tabla ya es `disqualified = false`, comportamiento actual que funciona).

### 2. `entrena-la-ia-hoy/src/components/LeadForm.tsx`
- **Validación** (`validate`, línea 140): hacer `e.dispo` y `e.conf` condicionales:
  ```ts
  if (!dispo && dispositivo !== "otro") e.dispo = "Selecciona una opción.";
  if (!Object.values(conf).every(Boolean) && dispositivo !== "otro")
    e.conf = "Para continuar, confirma cada uno de los 5 puntos.";
  ```
- **Nuevo estado** de UI: añadir `const [disqualified, setDisqualified] = useState<{ ref: string; at: Date } | null>(null);` junto a `sent` (línea 130).
- **`onSubmit`** (línea 154): tras validación OK, calcular `const isDisq = dispositivo === "otro";`. Construir el payload base y, si `isDisq`, agregar:
  ```ts
  disqualified: true,
  disqualified_at: new Date().toISOString(),
  disqualified_by: null,
  disqualified_by_email: null,
  disqualification_reason: "No tiene dispositivo compatible",
  ```
  `fit_score` puede quedar en 0 (no compatible). Al tener éxito:
  ```ts
  if (isDisq) { setDisqualified({ ref: refId, at: new Date() }); }
  else { setSent({ ref: refId, at: new Date() }); }
  onSubmitted();
  ```
- **Render del estado enviado** (bloque ternario `sent ? (...) : (...)`, línea 235): convertir a `sent || disqualified ? (...)` y dentro distinguir:
  - Si `disqualified`: pantalla "base de datos de talento" (ver copy abajo).
  - Si `sent`: pantalla de éxito actual (sin cambios).

### Copy de la pantalla de descalificado (español, literal del solicitante)
Título: "Gracias por tu interés"
Cuerpo: "Por el momento necesitamos que tengas el hardware específico para aplicar, pero por favor regístrate a nuestra base de datos de talento y te avisaremos cuando haya una vacante disponible para ti."
CTA/link: botón/enlace clicable a `https://bypsolutionsbpo.com/form/` con texto "Registrate acá".
(Reutilizar estilos existentes: `CornerTicks`, Tarjeta, botón `bg-signal`/`bg-ink`, `Reveal`, etc. Mostrar `REF {disqualified.ref}` y timestamp como en la pantalla de éxito.)

## Casos borde
- Usuario selecciona `otro` y envía sin marcar Disponibilidad ni Confirmaciones → guarda descalificado (válido).
- Usuario selecciona `otro` y luego cambia a dispositivo compatible antes de enviar → vuelve a flujo normal y exige Disponibilidad + Confirmaciones (validación dinámica).
- Usuario con `otro` pero nombre/WhatsApp inválidos → bloquea con errores actuales.
- El lead descalificado NO aparece en el Pool de reclutadores (filtro `disqualified = false`), resolviendo el problema de ruido.

## Validación
1. `npm run build` / `tsc --noEmit` en `entrena-la-ia-hoy` para confirmar tipos (campos opcionales no rompen `insertLead`).
2. Prueba manual: elegir "Otro modelo…", llenar solo nombre+WhatsApp, enviar → debe verse la pantalla de talento y el lead aparecer en la pestaña "Descalificados" del portal con motivo "No tiene dispositivo compatible".
3. Prueba manual: elegir iPhone 12+, flujo normal intacto.
4. Verificar que el lead descalificado ya no sale en el Pool del portal.

## Riesgos / notas
- Confirmar que la política RLS de INSERT anon en `formulario-aitrainer` permite escribir las columnas `disqualified`/`disqualification_reason` (el insert actual con anon key ya funciona; las columnas existen; la política de INSERT suele ser permisiva por columna). Si estuviera restringida, ajustar la policy en Supabase.
- No tocar el flujo de la opción "ocasional" de Disponibilidad (sigue guardando como calificado, fuera de alcance).
