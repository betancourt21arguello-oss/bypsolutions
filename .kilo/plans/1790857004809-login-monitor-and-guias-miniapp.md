# Monitoreo de logins del equipo + mini programa "Guías de envío"

Dos features en `portal-app`:

1. **Panel / "Mi equipo"** — alerta y tarjeta de contadores de login de hoy y meta de 5 h.
2. **Materiales / mini programa** — lista de las 68 guías de envío con búsqueda, link de Zoom y marcado de recibido.

`informedediario` no se toca: es un bundle autocontenido con sus propias copias de las
reglas de fecha. Se **porta la lógica**, no el archivo.

---

## Decisiones tomadas

| Tema | Decisión | Por qué |
|---|---|---|
| Login hoy | `tieneCheckin \|\| tieneHoras` (idéntico a `informediario/src/lib/metricas.ts:139`) | Pintar de rojo a quien produjo sin avisar es una incidencia falsa |
| Denominador | `regularTeam` menos los que no tienen headmount | Los placeholders `Asesor Comercial 001..015` no son personas y `get_equipo` sí los trae |
| Headmount | Cruce con `get_equipo_global()` por `normalizarNombre` | `get_equipo` no trae `tiene_headmount`; `get_equipo_global` sí |
| Escritura Sheets | Apps Script web app (`doGet` + `doPost`) con token | Compartir como editor **no** habilita escritura desde el navegador; `gviz` es solo lectura siempre |
| Valor en columna I | Texto `SI`; el mismo botón lo desmarca con cadena vacía | Se lee sin ambigüedad en la hoja y permite volver atrás |
| Vista inicial del mini programa | Pendientes arriba + buscador + interruptor para ver recibidos | En el teléfono recorrer 68 filas para llegar al pendiente 30 no funciona |

---

## Hallazgos verificados (no asumir)

- **La hoja tiene 9 columnas y 68 filas de datos.** Encabezados exactos, leídos del gviz:
  `A Nombre · B Cedula · C Celular · D Guia · E Oficina de zoom · F link de zoom · G Reclutador · H comentarios · I Recibido?`
  El tab se llama `#de guias`, `gid=1968138153`, ID canónico `1ezbA9CHXicd8oBzYzsFjy8FV7slckxuv-tGvEa2Hux8`.
- **La lectura por `fetch` funciona sin proxy.** Probado con `fetch` desde `example.com`:
  `gviz?tqx=out:json` y `export?format=csv` sobre el ID canónico devuelven **200 con CORS**.
  El `pub?…` publicado también, pero preferimos el ID canónico porque es el que puede escribir el GAS.
- **La columna F no devuelve la URL.** `gviz` y `export?format=csv` entregan el *texto* de la celda
  (`Rastrear Envío` / `No encontrado en DB`), nunca el destino del `HYPERLINK`. Por eso hace falta
  el GAS con `getRichTextValues()`, no solo por escribir sino por **leer el link de Zoom**.
- `portal-app` **ya tiene** `claveCaracas`, `normalizarNombre`, `META_DIARIA_HORAS = 5`
  (`src/lib/racha.ts:133,190,35`). No copiar `fechas.ts` de `informediario` — sería una cuarta copia.
- `podio_hoy` es una vista y se lee directo con la anon key (verificado en vivo por `informedediario`).

---

## Parte 1 — Monitoreo de login en "Mi equipo"

### 1.1 `src/lib/loginHoy.ts` (nuevo)

Módulo puro, sin red, testeable. Reusa `normalizarNombre` y `META_DIARIA_HORAS` de `./racha`.

```ts
export interface LoginHoyMiembro {
  nombre: string;
  tieneHeadmount: boolean;
  horasHoy: number;
  tieneCheckin: boolean;
}

export interface ResumenLoginHoy {
  evaluados: number;      // con headmount — el denominador de los 4 contadores
  sinHeadmount: number;   // fuera del denominador, se declara aparte
  conLogin: number;
  sinLogin: number;
  conMeta: number;        // horasHoy >= META_DIARIA_HORAS
  sinMeta: number;
}
```

Exportar además `construirLoginHoy(miembros): ResumenLoginHoy` y
`cruzarHeadmount(nombres, global): Map<string, boolean>` (el `Map` va por
`normalizarNombre(nombre)`; sobre colisión de dos nombres iguales gana el primer `true`).

Criterio, copiando el comentario de `metricas.ts:135-139`:

```
tieneLogin = tieneCheckin || horasHoy > 0
```

`horaInicio`, `es_provisional` y la semana **no** se portan: en un panel de supervisor
no hay una ventana de check-in que pegar, y la ventana de semana ya la calcula `racha.ts`.

### 1.2 `src/hooks/useLoginHoy.ts` (nuevo)

Hook con el mismo contrato que `useEquipoGlobal` (`{ data, loading, error, reload }`).
Tres lecturas, degrading en vez de romper (patrón `fetchPodioHoy` de `informediario/src/supabase.ts:60-84`):

1. `.from('podio_hoy').select('nombre,horas_del_dia')` → si falla, `console.warn` y `[]`.
   Los `horas_del_dia` llegan como `number | string`: usar `parseHoras` de `racha.ts`.
2. `supabase.rpc('get_informe_rango', { p_desde: fecha, p_hasta: fecha })` → si falla, `[]`.
   Sale de ahí el `checkin_at`. **Desempacarlo**: la RPC devuelve `jsonb`, puede venir como
   array plano o envuelto; copiar `desempaquetarRpc` de `informedediario/src/supabase.ts:23-30`.
3. El roster y el global los consume quien los ya tiene (`regularTeam` y `useEquipoGlobal`);
   el hook solo hace las 2 lecturas de datos de hoy y expone los `Map` indexados por nombre.

`fecha` se calcula con `claveCaracas(new Date())` en cada `reload`, **no** en `useState` al
montar: `informediario/src/App.tsx:33` congela la fecha y deja la pantalla obsoleta al día
siguiente, que es exactamente el fallo a no copiar en un panel que se consulta durante el turno.

### 1.3 UI en `App.tsx`

- **Tarjeta nueva de 4 contadores**, insertada en la fila `.kpis` (`App.tsx:1136`) como un
  `<button className="kpi glass">` más, para que sea clicable y abra el detalle — igual que
  los 4 KPIs existentes (`App.tsx:1155-1213`). `.kpi` ya es responsive; en móvil cae a su
  propia fila, no hay que añadir grid.
  - `Con login hoy` (verde) · `Sin login hoy` (rose, con `role="alert"` si es > 0) ·
    `Meta 5 h cumplida` (verde) · `Sin cumplir la meta` (amber).
- **Alerta**, usando el lenguaje visual que ya existe: replicar `.urgent-alert` /
  `.urgent-dot` / `.urgent-list` / `.urgent-item` (`App.tsx:1116-1131`), que ya trae
  `role="alert" aria-live="assertive"`. Solo cuando `sinLogin > 0`, y listando los nombres.
  Si no hay datos (`loading` o el roster volvió vacío), **no** mostrar la alerta: un `0`
  en rojo a las 8 de la mañana genera una incidencia que no existe. Mostrar `—`.
- **Clic en cualquier tarjeta** → un `.glass.panel` con las filas de los que faltan,
  usando `showDetail` (`App.tsx:990`) con dos valores nuevos: `'sinLogin' | 'sinMeta'`.
- **Pie de la tarjeta**, siempre visible: `"{evaluados} evaluados · {sinHeadmount} sin
  headmount (fuera del conteo)"`. El denominador tiene que poder defenderse en una reunión.
- **En cada `.lead` de `EquipoPreview`** (`App.tsx:886-903`), un chip `.chip green|rose`
  con `Con login` / `Sin login`, y el texto de la meta (`4.5 / 5 h`). Pasar el `Map` de
  login como prop; `EquipoPreview` hoy solo recibe `team`.

### 1.4 Estilos

Reusar `.kpi`, `.ic green|rose|amber`, `.chip`, `.urgent-*` y los `var(--...)` de
`styles.css`. **Añadir solo** lo que falte. Todo nuevo necesita su bloque
`html[data-theme="light"]` — hay ~45 de esos en `styles.css` y sin ellos el texto
desaparece en tema claro (ver el aviso WCAG en `styles.css:2343-2348`).
No hay `prefers-color-scheme`: el tema se alterna con `data-theme` (`App.tsx:390-392`).

---

## Parte 2 — Mini programa "Guías de envío"

### 2.1 `scripts/google-apps-script/Code.gs` (nuevo, junto al existente)

Bound a la hoja `1ezbA9CHXicd8oBzYzsFJy8FV7slckxuv-tGvEa2Hux8` (script nuevo, **no**
tocar el `Code.gs` de `syncRecruits`, que es otro dominio). Tab `#de guias`.
Constantes `SHEET_ID`, `SHEET_NAME`, `TOKEN` (Script Property).

- **`doGet(e)`** — `e.parameter.action`:
  - `filas` (default): `getRange(2, 1, getLastRow()-1, 9).getValues()` para A–G e I, y
    **`getRichTextValues()` sobre F** para extraer el `linkUrl` real del `HYPERLINK`.
    Devolver `{ok:true, filas:[{fila, nombre, cedula, celular, guia, oficina, linkZoom, reclutador, comentario, recibido}]}`.
    `linkUrl` es `''` si la celda no tiene link. Si la celda trae texto plano
    (`No encontrado en DB`), `linkZoom` queda vacío y el front no muestra botón.
  - `salud`: `{ok:true, filas:N}` para un smoke test.
  - **Token obligatorio también en lectura.** La hoja no tiene nada sensible pero el script
    va desplegado como "cualquiera, anónimo"; sin token es un endpoint abierto para siempre.
  - Cross-origin: `doGet` con `ContentService` no permite fijar cabeceras propias; envolver el
    JSON en `JSON.parse(...)` es innecesario porque GAS SÍ manda `Access-Control-Allow-Origin: *`
    en `ContentService.createTextOutput`. Verificar en el smoke test; si no llegara,
    el fallback es JSONP envuelto en un callback (`?callback=`), que es la salida estándar.
- **`doPost(e)`** — valida `TOKEN`; cuerpo `{fila, recibido?: 'SI'|'' , comentario?: string}`.
  Escribe con `getRange(fila, 9)` (columna I) y `getRange(fila, 8)` (columna H).
  - **Guardas obligatorias**: `fila` entero `>= 2` y `<= getLastRow()` (si no, alguien
    inyecta `A1:D5` y sobrescribe la fila de encabezados); `comentario` recortado a 1000
    caracteres; `recibido` solo `'SI'` o `''` (lista blanca, no paso directo del input).
  - Responde la fila ya escrita, para que el front actualice sin recargar.
- **`LockService.getScriptLock()`** alrededor de la escritura: dos personas marcando a la vez
  no deben pisarse.
- **No** usar `Logger.log` con datos de la hoja.

### 2.2 Despliegue del GAS

`Deploy → New deployment → Web app → Execute as: Me · Who has access: Anyone`.
Anotar el `exec` URL. Es un paso manual que hay que documentar en el README.

### 2.3 `src/lib/guiasEnvio.ts` (nuevo)

Cliente del GAS, con el mismo patrón token-URL que ya usa `src/track/track.ts:4-5`.

```ts
const GAS_URL  = import.meta.env.VITE_GUIAS_GAS_URL;
const GAS_TOKEN = import.meta.env.VITE_GUIAS_GAS_TOKEN;
```

`export function hayGasConfigurado(): boolean`
`export async function cargarGuias(): Promise<GuiaEnvio[]>`
`export async function marcarRecibido(fila: number, recibido: boolean): Promise<GuiaEnvio>`
`export async function guardarComentario(fila: number, texto: string): Promise<GuiaEnvio>`

- `GuiaEnvio = { fila: number; nombre: string; cedula: string; celular: string; guia: string;
  oficina: string; linkZoom: string; reclutador: string; comentario: string; recibido: boolean }`.
- **Optimista con reversión**: se aplica el cambio en estado y se revierte si el GAS falla,
  con mensaje visible. Al marcar en el mostrador la app no puede quedarse esperando red.
- Si `hayGasConfigurado()` es `false`: la lista **no** se renderiza y se muestra una tarjeta
  con el enlace directo a la hoja en `edit?gid=1968138153`. Degradar a inútil es peor que
  degradar a "mira la hoja".
- Añadir las dos variables a `.env.example` (root) con valores vacíos.

### 2.4 `src/components/MaterialesGuias.tsx` (nuevo)

- Buscador `input type="search"` grande (16px, para que iOS no haga zoom — ver la nota en
  `styles.css:2279`) que matchea **nombre, guía y cédula**, normalizado con
  `normalizarNombre` de `../lib/racha`. Sin tildes, minúsculas.
- Orden: pendientes primero, luego alfabético `localeCompare(…, 'es')`.
- Interruptor `.toggle` (existe en `styles.css:1584-1617`) "Mostrar también los recibidos".
- **Cada fila es una tarjeta** con:
  - nombre en `text-sm font-bold truncate`, guía en `font-mono` (copiable con un toque),
  - botón a la URL de `linkZoom` solo si existe — **enlace externo**, `target="_blank"`
    `rel="noopener noreferrer"`, nunca `javascript:`;
  - dirección como texto colapsable, no obligatoria para la acción principal;
  - botón **"Marcar recibido" / "Quitar"** en fila propia, `min-height: 44px`
    (objetivo táctil), ancho completo. Verde = recibido, con un borde distinto para que el
    estado no dependa solo del color.
  - botón "Comentario" que abre un `textarea` inline (no un modal: en el mostrador un
    modal estorba) y guarda en H.
- Estados de carga/error/vacío explícitos; `aria-pressed` en los botones de estado.

### 2.5 Montaje en `MaterialsSection`

Insertar un bloque `<GuiasPanel />` **antes** de `.mat-stack` (`App.tsx:3320`), para que
herede el sub-tema azul `--m-*` de `.matsec` (`styles.css:1074-1098`) gratis.
No crear un `Section` nuevo ni tocar `data/materials.ts`: el `type` de `MaterialItem` es una
unión cerrada que se consume en tres sitios (`materials.ts:7`, `App.tsx:3201-3205`, `App.tsx:3362`)
y no hace falta ensuciarla.

### 2.6 PWA

**No hace falta tocar `public/sw.js` ni `vite.portal-app.config.ts`**: todo el código nuevo
entra en el bundle de Vite (`assets/*.js`, hash en el nombre), que el SW ya sirve
network-first, y `publicDir: false` solo afecta a ficheros sueltos en `public/`.
Solo subir `CACHE_NAME` (`public/sw.js:13`) si en algún momento se toca `public/`.

---

## Orden de ejecución

1. `src/lib/loginHoy.ts` + test de la función pura.
2. `src/hooks/useLoginHoy.ts`.
3. Tarjeta, alerta, chips y pie en `App.tsx`; estilos mínimos con sus overrides de tema claro.
4. `Code.gs` del GAS + despliegue manual + `curl` de humo (filas, marcar, comentario, token inválido).
5. `src/lib/guiasEnvio.ts`.
6. `MaterialesGuias.tsx` + montaje en `MaterialsSection`.
7. `.env.example` + README.

## Validación

- `npx tsc -p portal-app/tsconfig.json --noEmit` — el tsconfig tiene `noUnusedLocals` y
  `noUnusedParameters`, así que un import sin usar **rompe el build**.
- `npm run build:portal-app` desde la raíz (usa `vite.portal-app.config.ts`, que es la de
  producción; `cd portal-app && npm run build` usa otro `base` y no reproduce nada real).
- **Smoke del GAS**: `filas` con token válido y con token inválido; `marcarRecibido` en una
  fila real y verificar en la hoja que I quedó en `SI`; `guardarComentario` y verificar H;
  `fila: 1` y `fila: 99999` deben rechazarse; `recibido: "SI'; DROP"` debe rechazarse.
- **Coherencia de números**: con el mismo roster, el `conLogin` de la tarjeta y el `verdes`
  de `informedediario` deben coincidir. Si difieren, hay un desajuste de nombres o un
  criterio distinto: pararse ahí, no "arreglarlo" ajustando el número.
- Móvil real: comprobar los botones de 44px, que el buscador no hace zoom al enfocarse, y
  que el `bottom-nav` fijo (`styles.css:1415`) no tapa la última tarjeta — añadir
  `padding-bottom` si hace falta.
- Sin credenciales de GAS: la tarjeta con enlace a la hoja, no una lista vacía ni un error rojo.

## Riesgos

- **Nombres que no cruzan.** `podio_hoy` y `equipo_empowerlink` no escriben igual.
  Todo cruce va por `normalizarNombre`; **nunca** por `===`. Loguear los que no cruzaron
  (a `console.warn`) para poder diagnosticar, pero **no** contarlos como "sin login":
  no encontrada ≠ sin login.
- **`get_informe_rango` puede no estar permitida** para el rol autenticado. Si falla, la
  tarjeta cuenta solo producción y dice "sin check-in" en vez de mentir. Se decide en
  el paso 2 mirando qué devuelve la RPC.
- **El GAS queda como endpoint público.** Mitigado por el token en las tres operaciones.
  Si algún día hay que rotarlo, se cambia la Script Property y las dos variables de entorno.
- **La hoja la edita gente a mano.** Un `getValues` desactualizado puede pisar H/I.
  Por eso H e I se escriben celda a celda por fila, nunca por rango, y el front relectura
  la fila devuelta.
- **El GAS escribe con la cuenta del dueño.** Si esa persona deja la organización, el mini
  programa deja de poder escribir. Anotarlo en el README.
