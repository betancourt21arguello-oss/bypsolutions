# Transcripción de las notas de voz — 22 de noviembre de 2026

**Cuenta:** `diosamary761+saraiva@gmail.com` · organización `Perle - Residential LATAM`
**Origen:** carpeta de Google Drive `1MUYDEuCXKZmf4GQ90IFOA1jEz0dseYZw`
**Método:** descarga del `.ogg` original (Opus 48 kHz mono) vía conector de Drive → decodificación con FFmpeg (libav) → Whisper `small` (CTranslate2 int8, local, sin salida a internet) con `language=es`, `beam_size=8`, sin filtro VAD.
**Nota de fidelidad:** se conserva el contenido literal; solo se corrigen errores evidentes de reconocimiento automático en palabras aisladas («aspesor» → «aspersor», «Estadori» se deja tal cual porque es un nombre propio, «me estaba reforzando» se mantiene aunque el audio admite «esforzando»).

---

## Nota 1 — `WhatsApp Ptt 2026-11-22 at 11.48.52 AM.ogg` · 31,1 s

> «Hola, Raúl. Tenía esto que fue lo que le enviaba a Estadori, para que vean que he hecho la
> misma tarea en los mismos espacios y en algunos videos me los acepta y en otros videos no me
> los acepta. ¿Qué es lo que yo no entiendo? Y de hecho el video en la organización de garajes
> que me rechazaron estaba más desordenado. ¿Qué es lo que no entiendo? ¿Por qué no me lo
> aceptó?»

**Queja central:** la misma tarea, en el mismo espacio, a veces se acepta y a veces no. El clip
del garaje marcado estaba *más* desordenado que el aceptado, y aun así no pasó.

---

## Nota 2 — `WhatsApp Ptt 2026-11-22 at 11.50.53 AM.ogg` · 59,7 s

> «Hay uno que me rechazó, que es el de doblar y colgar ropa. Yo había grabado ayer dos videos
> de esa tarea: uno me lo aceptó y otro me lo rechazó. Y eran dos espacios distintos, porque uno
> lo grabé en el cuarto del niño, que era la ropa de él, y el otro lo grabé en mi cuarto. En el
> que hice en mi cuarto yo saqué la cuenta y no duré más del 25 % planchando ropa, porque fui
> muy precavida por esa parte. Entonces no creo que sea por eso tampoco, porque en la
> descripción no me dice que fue por eso, sino porque tengo un ritmo lento y cosas así. Y yo lo
> hice en ambos videos en un ritmo normal. Y no entiendo por qué uno me lo aceptó y el otro me
> lo rechazó.»

**Queja central:** dos clips de `Folding & Hanging Laundry`, en habitaciones distintas; uno
aprobado y otro marcado. Sostiene que respetó el límite de 25 % de plancha y que el ritmo fue
el mismo en ambos.

---

## Nota 3 — `WhatsApp Ptt 2026-11-22 at 11.51.41 AM.ogg` · 37,9 s

> «Y hoy me dio cosita, porque yo me estaba reforzando estos últimos tres días para grabar
> bastante. Oye, de cinco horas, bueno, de casi cinco horas, que te rechacen tres horas es
> demasiado. Es demasiado, por eso es que no entiendo. Y hay una tarea que yo hago, que es la de
> conectar un aspersor de una manguera, y la hice como siempre, y ayer me la rechazó también.
> Que yo no entiendo, pues, qué es lo que pasa allí.»

**Queja central:** de una jornada de casi cinco horas, le marcaron tres. Y `Connect a Hose or
Sprinkler`, que hace «como siempre» y antes pasaba, también cayó.

---

## Verificación contra el registro (`minute_qa_videos`, 86 videos, 15–23 nov 2026)

| Afirmación de la agente | Dato en el registro | Resultado |
|---|---|---|
| «De casi cinco horas, me rechazaron tres» | 21 nov: 16 videos, 4 h 41 min grabadas; 8 marcados = **2 h 49 min** (60 % de la jornada) | **Correcto en orden de magnitud**; 2 h 49 min, no 3 h. Los otros 8 clips siguen sin revisar. |
| «No duré más del 25 % planchando ropa» | Clip `e5f02695` (21 nov 12:00, 20:00): plancha en cuadro **247 s de 1 199 s = 20,6 %** | **Correcto**: está por debajo del límite de la tarea. |
| «El garaje que me rechazaron estaba más desordenado» | Clip `f5a26ff7` (21 nov 11:19, 12:27): 00:00–07:30 en la estantería del garaje, 07:30–11:20 patio/pasillo, 11:20–12:27 repisa de otra habitación | **La causa no es el desorden**: el clip sale del entorno de la tarea en el último tercio. |
| «Dos clips de doblar ropa, uno sí y otro no, mismo ritmo» | `Folding & Hanging Laundry` en la cuenta: 8 clips, 3 aprobados, 1 marcado (`e5f02695`), 4 pendientes | **Parcialmente correcto**: el marcado cierra exacto en 20:00 con una camisa en el aire; el aprobado cierra antes del tope. Los demás no son comparables porque siguen sin veredicto. |
| «La manguera la hice como siempre y me la rechazó» | `Connect a Hose or Sprinkler`: 7 clips; 4 aprobados (3,9 / 3,1 / 3,3 / 2,8 min), 1 marcado (`ef87afdd`, 3,4 min), 2 pendientes | **Correcto que antes pasaba** (4 de 7 aprobados, ninguno de más de 4 min). En el marcado no aparecen ni el aspersor ni el agua corriendo; los aprobados son igual de cortos, así que la diferencia no es la duración sino el cierre del ciclo. |
| «Tengo un ritmo lento» | El motivo oficial más frecuente de la operación es *no seguir la tarea* (63,9 %); ninguno de los 11 registros marcados trae «ritmo» como motivo | **No es el criterio que se está aplicando.** |
