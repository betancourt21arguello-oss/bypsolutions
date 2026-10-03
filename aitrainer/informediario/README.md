# Informe Diario de Rendimiento — `aitrainer/informediario`

Portal de una página para el **cierre diario** del equipo EmpowerLink: quién se
conectó, cuánto dijo que iba a trabajar, cuánto trabajó y por qué los que no lo
hicieron no lo hicieron.

Build: `npm run build:informediario` → `dist/aitrainer/informediario/index.html`
(bundle autocontenido, mismo patrón que `aitrainer/podio`).

---

## 1. De dónde sale cada dato

| Qué | Fuente | Cómo se lee |
|---|---|---|
| Quién entra al informe | `equipo_empowerlink` | RPC `get_informe_roster()` |
| Qué hizo **hoy** | `podio_hoy` (vista) | `.from()` directo, ya es pública para `anon` |
| Horas de la **semana** | `v_daily_podio` | RPC `get_podio_daily(30)` (ya existía) |
| Check-in + justificación del día | `informe_diario` (nueva) | RPC `get_informe_rango()` / `upsert_informe_checkins()` / `set_informe_justificacion()` |
| Producción de video en **Minute** | `minute_scrapper` | RPC `get_minute_dia(fecha)` |

Todo en las migraciones `supabase/migrations/20240101000057_informe_diario_portal.sql`,
`20240101000060_informe_diario_fuente_entrada_manda.sql` y
`20240101000062_informe_diario_minute.sql`
(aditivas e idempotentes; ver la cabecera de cada archivo para el porqué de cada cosa).

### Por qué el padrón va por RPC y las horas no

`equipo_empowerlink` tiene RLS y su única política `SELECT` es `TO authenticated`.
Con la clave `anon` un `.from()` devuelve **0 filas sin error** — el mismo bug que
dejó la página del podio vacía (migración `20240101000031`). Por eso el padrón va
por una RPC `SECURITY DEFINER`.

`podio_hoy` es una **vista** y sí se lee directo con `anon` (verificado en vivo:
HTTP 206, 154 filas). Envolverla en otra RPC no añadiría seguridad, solo una capa
de indirección.

---

## 2. La regla del filtro (la pidió el negocio)

Entra al informe todo agente con:

```
head_mount = 'entregado'
AND estado NOT IN ('inactivo', 'debe entregar headmount')
```

Medido el 2026-09-29 sobre 156 filas:

| head_mount | estado | filas | ¿entra? |
|---|---|---|---|
| entregado | activo | 57 | ✅ |
| entregado | en proceso | 14 | ✅ |
| entregado | inactivo | 6 | ❌ |
| entregado | debe entregar headmount | 5 | ❌ |
| por_enviar | cualquiera | 74 | ❌ |

→ **71 agentes en el informe, 85 fuera.** La pantalla lo dice, con el desglose
del motivo, para que el denominador no parezca un error.

### Los marcadores `Asesor Comercial 001..015`

15 de esas 71 filas son **marcadores de posición, no agentes**. Se dejan
visibles por defecto (la regla es del negocio y no se cambia por cuenta propia)
pero hay un interruptor **“Solo agentes reales”** en la barra de filtros, porque
15 rojos permanentes tapan a los reales.

---

## 3. El semáforo

### Las horas: SOLO las del día que se está reportando

**Esta es la regla que evita que el informe acuse al equipo con datos de otro
día.** Es el error más grave que puede tener este portal, así que va primero.

#### El problema que corrigió

`podio_hoy` no es "lo que pasó hoy". En SQL es:

```sql
SELECT ... FROM daily_podio d WHERE fecha = (SELECT max(fecha) FROM daily_podio)
```

O sea: **la última captura que exista**, y `daily_podio` la etiqueta el
exportador externo por **fecha de calendario**. El día del informe, en cambio,
corre de `D-1 20:01` a `D 20:00`. Las dos cosas juntas rompían de dos maneras:

| Momento | Qué pasaba | Cómo se veía |
|---|---|---|
| **10:11 am del 2-oct** | El exportador todavía no había subido el 2-oct, así que `max(fecha)` = **1-oct** | El portal pintaba **25 verdes y 42,75 h del 1 de octubre** como si hubieran trabajado hoy |
| **Después de las 8:01 pm** | `max(fecha)` es hoy de calendario, cuyas horas de 20:01 en adelante ya son del día **nuevo** | Se sumaban al día que estaba cerrando |

Medido en vivo el 2026-10-02, no es hipótesis: el parte del 2 de octubre salía
con las horas del 1. Y se comprobó el otro lado: a las 18:34, ya subido el
2-oct, el mismo portal pasó a mostrar las 50,8 h correctas sin tocar nada.

#### El corte

```
solo entran las filas con p.fecha === (clave del día del informe)
```

El día D abarca `D-1 20:01 → D 20:00`. El **único** día de calendario cuyas
horas caen *enteras* dentro de esa ventana es **D** (00:00 → 20:00 de D). La cola
de D-1 (20:01 → 23:59) también está dentro, pero va soldada a las horas de
00:00 → 20:00 de ese mismo día de calendario, que **sí son del día anterior**:

> **No hay granularidad horaria en ninguna fuente.** Se comprobó: `daily_podio`,
> `v_daily_podio`, `podio_hoy`, `podio_evolucion_diaria`, `podio_semanal` y
> `podio_resumen_personas` solo tienen `fecha` de calendario. Y no hay ninguna
> RPC con datos más finos (`get_podio_*` leen todas de `daily_podio`).
>
> Por eso la cola de la noche no se puede recuperar. Se prefiere **no contarla**
> a contarla con el día vecino: un dato incompleto que se dice incompleto
> sirve; uno inflado con el día anterior se lee como verdad.

Como solo se mira el día en curso, nunca se muestran horas de un día ya cerrado:
un día D deja de ser visible a las 20:01, justo cuando su parte de las 20:00 en
adelante pasa a pertenecer al siguiente.

#### Cuando todavía no hay captura: silencio, no ceros

Si el exportador aún no subió el día, `podio_hoy` no tiene filas de `D` y el
tablero queda entero en cero. **Un tablero en cero se lee como "el equipo no
trabajó"**, que es justo lo que el portal no sabe. Por eso:

- `CapturaHoy` (`lib/metricas.ts`) expone `hay`, `fecha`, `ultimaDisponible` y
  `provisional`.
- La pantalla muestra un aviso ámbar con **la ventana exacta** y dice cuál es el
  último día disponible — **sin usar esas horas**.
- Cada rojo sin captura queda marcado `sinConfirmar`, y el KPI los cuenta
  aparte en `rojosSinConfirmar`.
- El reporte de WhatsApp cambia el encabezado de *INCIDENCIAS — SIN LOGIN HOY* a
  *QUEDARON SIN REGISTRO (sin dato de producción)*, y **omite** la brecha, la
  meta diaria y las horas por supervisor: darían "faltan 415 h" contra un dato
  inexistente.

La ventana en palabras la da `ventanaDiaInforme()` en `lib/fechas.ts`, y va en
la cabecera, en la primera línea del reporte y en el resumen de 5 líneas:
*"del 1/10 8:01 pm al 2/10 8:00 pm"*. La clave sola (`2026-10-02`) no dice que el
día empieza la noche del 1.

### Las dos señales

**Verde = hizo login hoy.** Cuentan **dos** señales, y cualquiera de las dos:

- el agente mandó **check-in** en el grupo, o
- `podio_hoy` le registró **horas > 0**.

Un agente que produjo pero no avisó **sí entró a trabajar**: pintarlo de rojo
generaría una incidencia falsa, que en un informe de incidencias es el peor
error posible. El color nunca es la única señal: cada tarjeta dice “Con login” /
“Sin login” y “✓ Check-in” / “✕ Sin horas”.

**Rojo = no hay ningún registro.** Ahí aparece el botón de justificación.

> `sinConfirmar` es una tercera capa sobre este mismo semáforo: no cambia el
> color (no hay nada mejor que pintar), cambia lo que el informe **afirma**.

---

## 4. Pegar los mensajes de WhatsApp

El botón **📋 Pegar check-ins** abre un cuadro donde se pega el bloque del grupo.
El lector (`src/lib/checkin.ts`) se encarga de los dos formatos que conviven en
ese mismo chat:

```
A) Con emojis y etiquetas            B) Sin emojis y con puntos
   🟢 CHECK-IN | LOTE POV               Check in lote pov
   👤 Recolector: Daymir Rojas           Recolector florimelda
   ⏱️ Tiempo proyectado: 4 horas         Tareas proyectadas. 6
```

También acepta cabecera de WhatsApp Web (`29/9/2026, 8:08 a. m. - Nombre:`),
formato 24 h, CRLF de Windows y un mensaje suelto sin cabecera.

### Cómo empareja los nombres con el equipo

Cinco niveles, **el mismo orden que `public._informe_agente_canonico()` en SQL**,
con el mismo candado: *un nivel solo vale si identifica a una sola persona*.

| Nivel | Regla | Ejemplo real |
|---|---|---|
| 0 | Texto exacto | `Maite Lorena Chacon Macias` |
| 1 | Sin tildes / mayúsculas | `Florimelda Sanchez Sanchez` |
| 2 | Subconjunto de palabras, mismo nombre de pila | `Daymir Rojas` → `Daymir Gabriela Rojas Ceballos` |
| 3 | Una palabra que aparece en el nombre | `vanessa` → `Liliana Vanessa Castro Pereira` |
| 4 | Subconjunto sin exigir el nombre de pila | `valentina rojas` → `Alejandra Valentina Rojas Cumana` |

### Cómo corta el pegado (por qué antes sólo reconocía 1)

El primer lector cortaba los mensajes **sólo por la cabecera de WhatsApp**
(`[5:30 a. m., 2/10/2026] Carian:`). Ese separador no siempre viene: se copia
desde el móvil sin la línea de fecha/hora, se reenvía un bloque copiado a mano, o
la cabecera está **sólo en el primer mensaje** porque el supervisor selecciona
desde ahí hasta el final.

En esos casos los N mensajes caían dentro de **un solo bloque**, el parser leía
**un único `Recolector`** y los otros N−1 desaparecían **sin avisar**. Pegado un
bloque de 6, la pantalla decía *"Detectado: 1"*. En un informe de incidencias
ese es el peor error posible: parece que esas personas no trabajaron.

Ahora el corte es por **cuatro fronteras**, y cada una se acepta sólo si el
bloque en curso ya tiene con qué cortarse:

| # | Frontera | Por qué |
|---|---|---|
| 1 | Cabecera de WhatsApp | Corte seguro, siempre |
| 2 | Banner repetido (`🟢 CHECK-IN \| LOTE POV`) | El grupo lo repite en cada mensaje |
| 3 | Segundo `Recolector` | Es como arranca el formato sin emojis |
| 4 | Línea en blanco | **Sólo** si además viene otro check-in detrás (mira la línea siguiente con contenido) |

La #4 es la peligrosa y por eso mira hacia adelante: un blanco **dentro** de un
check-in (`Recolector` arriba, `Hora de inicio` dos líneas más abajo) no lo
parte, porque lo que sigue no es un check-in nuevo.

El banner está **anclado al principio de la línea** a propósito. Si fuera una
búsqueda laxa, un mensaje de cualquiera de los 71 —*"no olviden el check-in"*—
abriría un bloque vacío en medio del pegado. Hay un caso exacto en el banco de
pruebas: `charla con 'check-in': el check-in de al lado sigue completo`.

### El CHECK-OUT no es un CHECK-IN

El grupo también manda **salidas**, y son otro formato:

```
🔴 CHECK-OUT | LOTE POV
👤 Recolector: Fihama
🕐 Hora de finalización: 11:00 pm
⏱️ Tiempo total invertido: 2 horas
✅ Tareas realizadas: hacer la cama y recoger juguetes o ropa
```

Una salida dice *"salí a las 11 y llevaba 2 horas"*, **no** *"iba a trabajar 4"*.
Si se tratara como check-in:

- el `upsert` guardaría `horas_proyectadas = NULL` para alguien que **sí**
  declaró, y el % de cumplimiento del día caería por un dato que existe;
- y al revés: sumarla al grupo *"proyectó N horas"* metería a alguien al
  **numerador** del % sin sumar al **denominador**, que es justo como un
  porcentaje de cumplimiento se infla solo.

Por eso la salida se marca (`esCheckOut`), se guarda con su propia fuente
(`whatsapp_salida`) y **`tieneCheckin` no la cuenta** (`esFilaSalida()` en
`lib/metricas.ts`). La tarjeta de esa persona se sigue mostrando igual:|reportó
en el grupo, y eso es una señal válida.

Cuando la misma persona manda entrada y salida, **gana la entrada**, en cualquier
orden. La regla vive en los dos lados:

- `parsearYResolver()` — dentro de un mismo pegado
- `upsert_informe_checkins()` (migración `…060`) — entre pegados distintos

> La migración `20240101000060` cierra el caso *across pegados*: hasta entonces un
> re-pegado con la salida sola flipeaba `fuente` y dejaba una fila
> incoherente (4 horas proyectadas a la vista, pero `tieneCheckin = false`).

### Nunca adivina un nombre ambiguo

**Nunca adivina un nombre ambiguo.** Con tres “Valentina” en el equipo devuelve
`ambiguo` con las tres candidatas y el supervisor elige. Inventar el match
significaría atribuirle horas y una justificación a la persona equivocada.

> Si esa lista cambia, hay que mover **los dos lados** (el parser y el RPC): el
> portal diría “vinculé 6” y la base rechazaría una fila al guardar.

### Antes de guardar

El pegado se parsea en vivo y se muestra: cuántos se detectaron, cuántos se
vincularon, cuántos quedaron ambiguos, cuántos incompletos, cuántos reenvíos,
cuántos check-out y cuántos mensajes de charla se ignoraron. Cada fila lleva su
etiqueta 🟢 entrada / 🔴 salida. Las horas proyectadas se pueden corregir a mano en
la fila. Nada se guarda hasta que se pulsa el botón.

El texto pegado se guarda en `localStorage` **por día** mientras se escribe (si
se recarga a mitad, no se pierden 40 líneas) y se borra al confirmar el guardado.

---

## 5. El informe

El botón **📊 Generar informe** abre dos vistas:

- **Resumen** — KPI, metas del día, incidencias con su justificación, tabla por
  supervisor y top del día. Preparado para imprimir/PDF.
- **Texto WhatsApp** — el reporte listo para pegar en el grupo, con la sintaxis de
  WhatsApp (`*negrita*`, `_cursiva_`), sin tablas y sin columnas alineadas: en un
  teléfono las columnas se rompen.

Dos botones de copiado: el informe completo y un **resumen de 5 líneas** para
cuando alguien pide “mándame el número”.

La lista de incidencias se corta en 15 y **siempre dice cuántos quedaron fuera**,
para que el número no parezca más chico de lo que es.

### Dos números que se confunden

- **Cumplimiento (%)** = horas hechas *por los que reportaron* ÷ horas que
  declararon. Comparar lo hecho por todos contra lo proyectado por 16 inflaría el
  porcentaje y taparía justo a quien hay que mirar.
- **Horas hechas** = producción real de `podio_hoy` de los 71, estén o no
  hayan reportado.

Cuando no se ha pegado ningún check-in todavía, el reporte lo dice explícitamente
(“_Todavía no se han pegado los check-ins de hoy_”) en vez de mostrar un `0%` que
a las 9 de la mañana se lee como si el equipo hubiera fallado.

---

## 6. Las metas

| Meta | Valor | Dónde sale |
|---|---|---|
| Diaria | **5 h** por agente | `META_DIARIA_HORAS` en `lib/fechas.ts` |
| Semanal | **25 h** por agente | `META_SEMANAL_HORAS` (ventana domingo 20:01 → domingo 20:00) |

Son las **mismas reglas** que usa `aitrainer/podio` (copiadas, no importadas:
cada portal se empaqueta como bundle autocontenido). Si cambia la regla de la
semana, hay que mover las dos copias.

### “En riesgo” vs. “déficit”

`enRiesgoSemanal` = quién **no llega** a 25 h ni trabajando 5 h todos los días
que quedan. Está en 0 casi toda la semana (con 6 días por delante, empezar hoy a
5 h/día **sí** alcanza), así que solo se activa hacia el final.

Por eso existe `deficitSemanal` = horas que le faltan **sumadas** al equipo para
que todos cierren en 25 h. El martes ya vale ~1700 h, y ese es el número que
dispara la conversación con el equipo.

---

### Las tarjetas de métrica son pulsables

La franja de arriba mostraba seis **números sin nombre**. Al ver “Meta 5 h hoy:
31” lo que falta no es volver a contar 31, es **la lista de esas 31 personas**:
es lo que va al grupo y lo que decide a quién presionar hoy. Así que cada
tarjeta abre ese listado (`components/DetalleCorteModal.tsx`).

| Tarjeta | Abre |
|---|---|
| En el informe | Los elegibles, ordenados por horas de hoy |
| Con login / Sin login | Los verdes / los rojos |
| Proyectado / hecho | Los que mandaron check-in (los que sostienen el %) |
| **Meta 5 h hoy** | **Los que llegaron, y un salto a los que no** |
| Meta 25 h semana | Los que están en riesgo de no cerrarla |

Cada listado dice **la regla por la que está ahí** (qué 5 h significan, desde
qué ventana), porque un listado sin explicar por qué alguien aparece se vuelve
una acusación sin respuesta. Ordena al peor primero cuando hay que corregir
(sin login) y al mejor primero cuando hay que perseguir (meta cumplida), y
desempata por las horas de semana.

El modal ofrece tres salidas: **Filtrar el tablero** (deja la cuadrícula
recortada a ese grupo, con un chip en la barra de filtros que lo quita),
**Copiar nombres** —con las horas de hoy, listo para pegar en el grupo— y el
**salto a la contraparte** (“ver los que no llegan a 5 h”), que es la pregunta
que sigue a la anterior.

> **El número y la lista salen del mismo predicado.** `describirCorte()` /
> `aplicarCorte()` en `lib/metricas.ts` son el único lugar que decide quién
> entra en cada grupo, y la regla de “en riesgo” se factorizó a
> `enRiesgoSemanal()` para que el KPI y el listado no puedan contar cosas
> distintas. Si divergieran, “31” y una lista de 29 serían dos verdades
> distintas y solo se notaría cuando el nombre no estuviera en el reporte.
> Eso es exactamente lo que verifica `scripts/_verify_cortes_informe.mjs`
> (43 casos, incluido el invariante número = largo de la lista).

---

## 6bis. El día rota a las 8:01 pm

**El día del informe no es el día del calendario.** Termina a las **8:00 pm** y
el siguiente arranca a las **8:01 pm**:

| Hora (Caracas) | Día del informe | Por qué |
|---|---|---|
| 7:59 pm | hoy | el día sigue vivo |
| **8:00 pm** | **hoy** | ese minuto es del día que se cierra |
| **8:01 pm** | **mañana** | ya arrancó el día siguiente |
| 11:59 pm | mañana | sigue siendo el nuevo día |
| 00:01 am | mañana | el reloj ya cambió, el día no |

`claveDiaInforme()` en `lib/fechas.ts` es la única que decide esto.
`claveCaracas()` sigue existiendo y sigue significando “qué fecha dice el
reloj” — **no son la misma cosa**, y confundirlas es el error fácil.

### Por qué 8:01 pm y no medianoche

Porque **los check-ins se pegan a mano al final del turno**. El supervisor
recoge el bloque del grupo *después* de cerrar el día, entre las 8 y las 9 de la
noche. Si la clave saltara a medianoche, a las 8:30 pm el portal seguiría
escribiendo sobre el día que ya se cerró y el parte caería en la fecha
equivocada. Con el corte en 20:01, ese check-in entra directo en el día nuevo.

Es la **misma** convención que ya usa la semana de racha (domingo 20:01 →
domingo 20:00), y a propósito: si el día cerrara a medianoche y la semana a las
8:01 pm, el lunes a las 9 pm el informe contaría un día que la semana todavía no
ha contabilizado. `_verify_corte_dia.mjs` verifica que ambas rotan en el mismo
minuto.

### Se renueva sola

La página se queda abierta en una tablet durante el turno entero, así que a las
8:01 pm **rota sola**: un `setTimeout` programado al instante exacto del corte
(`msParaRotarDia()`), más un chequeo en `visibilitychange`/`focus` por si la
pestaña estuvo dormida y el temporizador se quedó congelado. Al rotar se
limpian los filtros (un corte de “meta 5 h” del día anterior sobre el día nuevo
daría una cuadrícula vacía sin explicación) y se avisa con
“Comenzó el día del …”.

En la cabecera, cuando faltan menos de 45 minutos, aparece la cuenta atrás: sin
eso, un parte caería en la fecha equivocada sin que nadie entienda por qué.

### Una trampa: las horas NO se rotan

`daily_podio.fecha` lo etiqueta un **exportador externo por fecha de calendario**,
no por día operativo. Por eso `construirInforme()` recorta las horas con un tope
explícito (`topeHoras`), no con `fecha`: después de las 8:01 pm, comparar
`d.fecha > fecha` dejaría el informe del día nuevo **sin las horas que se
produjeron hasta las 8 pm del día que acaba de cerrar**.

> Si algún día el exportador pasa a etiquetar por día operativo, `topeHoras`
> sobra y hay que quitarlo. Está aislado por eso.

---

## 6ter. Minute: producción de video por posición

Es la **única fuente que no sale del portal**. Todo lo demás viene de
`equipo_empowerlink` / `daily_podio`; Minute es otra plataforma, leída por scrape
(`minute_scrapper` vía la RPC `get_minute_dia(p_fecha)`, migración
`20240101000062`). Sirve sobre todo para los marcadores `Asesor Comercial NNN`,
que no tienen login propio en el portal y por eso siempre salen en rojo.

### Por qué el cruce es por NÚMERO y no por nombre

El mismo puesto se escribe de varias formas según de dónde venga:

```
roster  (get_equipo)     "Asesor Comercial 001"  |  "Asesor Comercial 14"
Minute  (user_label)     "Asesor Comercial"      |  "Asesor Comercial 14"
```

Comparar textos haría que `"Asesor Comercial"` (que es el 001) nunca encontrara a
`"Asesor Comercial 001"`, y el error **no se vería como fallo**: se vería como una
fila sin datos. Por eso las dos partes se reducen a un número y se cruzan por
número:

- **Lado Minute**: `posicion` ya viene calculada en el SQL y el cliente **no la
  recalcula**. Si el cliente lo hiciera, la regla estaría en dos sitios y
  divergirían — que es como una persona acabaría con los minutos de otra.
- **Lado roster**: `posicionDeNombre()` reduce `"Asesor Comercial 001"` → `1`,
  `"… 014"` → `14`. Sin dígitos solo puede ser el puesto 1. Los ceros a la
  izquierda se admiten a propósito: es la misma posición con padding.
- **Todo lo que no sea marcador devuelve `null`, no `1`.** Un `1` silencioso le
  daría a un agente real los minutos del puesto 1. Por eso
  `"Alejandro Davila Comercial"` (rol pegado al nombre) y
  `"Comercialización Norte"` no entran al cruce, aunque `esPlaceholder()` sí los
  considere marcadores: el filtro de la pantalla es una regla más ancha que la
  del cruce, y no son la misma regla a propósito.

### `null` y `0` son cosas distintas

Es la distinción que el informe no puede confundir:

| Estado | Significa | Se pinta |
|---|---|---|
| `null` | No hay fila de Minute para esa posición | “Sin dato” / el corte no lo incluye |
| `0` | Hay fila y no registra producción | “Sin producción registrada” |

Un `0` **no** es “no trabajó”. El scrape corre de 06:00 a 21:00 y escribe un
resumen por día, así que un `0` puede ser una jornada sin scrapear o el corte de
las 06:05, donde todavía no había nada que registrar. Lo único que el dato
permite afirmar es que **no hay producción registrada**. Por eso
`lineaMinute()` tiene tres cadenas distintas y ninguna de las dos dice “no
trabajó”.

### Por qué `fetchMinuteDia()` devuelve `{ ok, filas }`

Porque el vacío es un dato, no una ausencia:

| | `filas` | `ok` | Qué se pinta |
|---|---|---|---|
| Nadie produjo hoy | `[]` | `true` | Bloque **sí**, en cero |
| La RPC no respondió | `[]` | `false` | Bloque **no** |
| La RPC no existe | `[]` | `false` | Bloque **no** |

Con un `[]` pelado los tres se ven igual y la pantalla mentiría: pintaría
“0 de 0 cuentas con actividad”, que se lee como “hoy no movió nadie”, sobre una
RPC caída. `minuteOk` viaja aparte del arreglo por eso, y con él también se
decide si la línea de fuentes cita `minute_scrapper`: no se cita una fuente que
no se pudo leer.

### Los minutos NO son horas

No se suman a ninguna hora del portal ni entran en el cumplimiento de las metas:
son **minutos de video producido**, no horas de jornada, y van en su propia
tarjeta y su propio badge para que no se comparen con “Meta 5h hoy”. En la
tarjeta de cada agente el badge es explícito sobre su naturaleza
(“video producido en Minute (06:00–21:00). No son horas de jornada”).

### Dos advertencias, siempre

Van en el reporte de WhatsApp y en el resumen corto, **también cuando los números
son buenos**, porque son la condición para poder leer el bloque y no una nota al
pie:

1. **El corte es por día de CALENDARIO**, no por la ventana del informe (que va
   de D-1 20:01 a D 20:00, §6bis). Son las horas de Minute del mismo día del
   título, sin la cola de la noche anterior.
2. **El scrape corre de 06:00 a 21:00**, así que los minutos son un **mínimo**
   del día, no el total.

### El módulo está duplicado a propósito

`src/lib/minute.ts` existe también en `portal-app/src/lib/minute.ts`. Cada portal
se empaqueta como bundle autocontenido y comparte código solo por copia (igual
que `META_DIARIA_HORAS` en `racha.ts` / `fechas.ts`). **Si cambia la regla, hay
que mover las dos copias.**

`npm run test:informediario` verifica el par por **comportamiento** (mismas
entradas → mismas salidas en las dos copias), no por bytes: las dos copias usan
comillas distintas y un diff textual daría ruido. Ese mismo script extrae el
regexp del SQL de la migración y lo compara con el del cliente, que es la única
forma de verificar un par SQL/JS sin base de datos.

```powershell
node scripts/_verify_minute_mapa.mjs   # 79 pruebas, todas offline
```

---

## 7. Seguridad

`informe_diario` es la **única** tabla que este portal escribe, y solo a través
de dos RPC acotadas:

- `upsert_informe_checkins` → escribe 6 columnas de check-in. Nunca la justificación.
- `set_informe_justificacion` → escribe 3 columnas de justificación.

Ambas revalidan que el agente exista en `equipo_empowerlink` y que la fecha caiga
en una ventana de ±15 días, así que el máximo escribible es 15 × 71 = **1065
filas**: no hay vector de llenado de disco. Ninguna toca `equipo_empowerlink`,
`podio_hoy`, `daily_podio` ni `recruits`.

Además, el RPC del padrón **devuelve el WhatsApp y el correo solo de los agentes
elegibles**: de un inactivo o sin headmount no hay razón para publicar su
contacto en una página sin sesión.

**Para exigir sesión de supervisor** (el portal sigue funcionando, pero solo
autenticado) hay que cambiar los `GRANT ... TO anon, authenticated` del final de
la migración por `TO authenticated` y añadir la verificación de rol que ya usan
las RPC de `20240101000039_equipo_empowerlink_global_rpcs.sql`.

---

## 8. Comandos

```powershell
npm run build:informediario    # build -> dist/aitrainer/informediario/
npm run check:informediario    # tsc --noEmit
npm run test:informediario     # 99 del parser + 43 del drill-down + 72 del corte de día + 79 del mapa de Minute (offline)
npm run verify:informediario   # humo contra el proyecto real (online)
```

`verify:informediario` es la que sirve: corre el **mismo código** que la app
contra la base real con la misma clave `anon`, comprueba que el cruce por nombre
no deja a nadie fuera, que los KPI cuadran y que el reporte se genera. Imprime
además el reporte que saldría hoy.

Verifica también los dos invariantes que cuestan caro si se rompen:

- **las horas del reporte son solo las del día del informe** — si la fuente aún
  no tiene ese día, `horasHechas` tiene que ser 0, no las del último día
  disponible;
- **sin captura, el reporte no da por ausentes a quien no hay dato** —
  `rojosSinConfirmar` tiene que ser igual a `rojos`, y el texto decirlo.

