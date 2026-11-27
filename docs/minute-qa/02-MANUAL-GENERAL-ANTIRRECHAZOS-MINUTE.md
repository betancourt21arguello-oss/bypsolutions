# Manual General Antirrechazos de Minute Data (Guía Operativa Definitiva — Residencial y Comercial)

**Versión:** 1.0 — 18 de noviembre de 2026  
**Aplicación objetivo:** Minute Data (`com.bakerdata.minute` / App Store `id6760918280`) — Ecosistema `Index` de Figure AI Inc.  
**Fuentes consolidadas:** Documentación oficial de Minute (`useminute.app/terms`, `useminute.app/privacy`, `useminutefaqs.app`), pipeline oficial `Index` de Figure AI, contrato técnico de backend (`openapi.json` + motor QA `catbear` + workers Qwen VLM), estándares oficiales de partners globales (Perle, Datoric, Awign, Humyn Labs/KGeN, Hub Data, Flambra, MIMIX AI, Claru AI, SoftAge Project ROBO 2, Amelia, EmpowerLink), Manual de Entrenadores de BYP Solutions, experiencia documentada por miles de colaboradores en América Latina, Brasil y EE. UU., y auditoría forense de 1.296 videos reales.

---

## 1. Propósito: Por Qué Minute Rechaza un Video

Cada video que grabas en Minute Data se utiliza para entrenar **`Helix`**, el modelo de inteligencia artificial visión-lenguaje-acción (VLA) que controla los **robots humanoides de Figure AI**. El robot aprende mirando exactamente lo que ve tu cámara en la frente, cómo se mueven tus dos manos, tus muñecas y tus dedos, y cómo cambia un objeto o espacio desde el inicio hasta el final de una tarea.

Si un video no le sirve a un robot para aprender una habilidad real, el sistema automatizado (**Qwen VLM + QDT**) o un auditor humano del portal **`catbear`** lo marca con **bandera naranja (rechazado = $0 pagados + posible strike)**. Un robot NO puede aprender si:
- Le dices que estás *"preparando una bebida"* pero en el video estás fregando ollas o revolviendo una sopa.
- Tus manos salen del cuadro más del 10% del tiempo, o las sostienes rígidas en el aire de forma antinatural (*"Zombie hands"*).
- Entras a un cuarto con la luz apagada, tapas el lente con tu cabello o apuntas al techo, la pared o tus propios pies.
- Repites el mismo movimiento sobre un piso o plato ya limpio solo para sumar minutos.
- Aparecen datos privados, pantallas encendidas, menores de edad, rostros sin permiso o ropa íntima.

---

## 2. Las 10 Reglas de Oro Innegociables

1. **1 Clip = 1 Tarea 100% Pura, de Principio a Fin:** Graba únicamente la actividad exacta del título y descripción elegidos. Si vas a pasar a otra actividad (ej. de cocinar a lavar platos, o de guardar loza a limpiar la mesa), **detén la grabación, guarda y selecciona la nueva tarea**.
2. **Soporte de Cabeza (*Head Mount*) en la Frente, Horizontal (*Landscape*) a ~45°:** Prohibido grabar con la mano, soporte de pecho, cuello, trípode, teléfono apoyado, lentes inteligentes o cascos VR.
3. **Ambas Manos Visibles ≥90% del Tiempo — de Forma Natural:** Deben verse palmas, muñecas, dedos y el objeto manipulado. **Jamás** levantes las manos vacías o rígidas frente al lente solo para "mantenerlas en cuadro" (*Zombie hands*).
4. **Siempre de Pie y en Acción Real:** Prohibido grabar sentado, acostado, descansando, comiendo, viendo TV, conduciendo o usando otro celular.
5. **Trabajo 100% Genuino con Cambio Real (Antes → Después):** Cero actuaciones, cero desordenar para volver a ordenar, cero limpiar lo ya limpio, cero dividir una tarea corta en dos clips y cero pausas muertas (>5–8 segundos).
6. **Luz Clara y Uniforme en TODAS las Habitaciones:** Graba preferiblemente de día y enciende previamente las luces de todo cuarto, pasillo, clóset o despensa donde vayas a entrar. Ni un solo tramo negro ni contraluz quemado.
7. **Cero Contenido Íntimo, Pantallas o Datos Sensibles:** Ropa completa siempre (nunca toallas ni pijama reveladora), cabello recogido, cero ropa interior en lavandería/doblado, cero menores de edad, cero rostros en primer plano, cero pantallas encendidas, cero documentos, tarjetas, etiquetas con dirección o placas de vehículos.
8. **Solo Tú en Escena (Salvo Tareas `2+ people required`):** En tareas individuales trabajas solo(a). En tareas `2+ people required`, participan 2 o más **adultos (18+)** con consentimiento previo, ambos colaborando activamente.
9. **Organización Correcta (Residencial ≠ Comercial):** Tareas del hogar solo bajo tu organización Residencial; tareas de empresa/oficio solo bajo tu organización Comercial y en un lugar de trabajo real. Mezclarlas causa **baneo inmediato**.
10. **Variedad Real Todos los Días + 1 Teléfono = 1 Cuenta:** Rota tareas, habitaciones, objetos y enfoques a lo largo de la semana; usa siempre un único dispositivo compatible sin VPN y nunca compartas celular entre dos cuentas de Minute.

---

## 3. Catálogo Oficial de Causales de Rechazo (`catbear`) y Cómo Evitarlas al 100%

| Causal oficial en Minute (`catbear`) | Texto literal que exige el cliente | Qué la dispara exactamente (IA + Humano) | Cómo evitarla al 100% |
|---|---|---|---|
| **1. `No sigue la tarea elegida` / `No siguiendo la tarea seleccionada`** *(~64% de todos los rechazos)* | *«El usuario no está realizando actividades relacionadas con el nombre de la tarea seleccionada o claramente se encuentra en el entorno incorrecto especificado por la descripción de la tarea. / Select the task that matches what you are doing, and record that task from start to finish.»* | • Elegir una tarea y hacer otra (ej. doblar ropa en `Picking Up & Putting Away Items`, o limpiar la mesa en `Setting the Table`).<br>• Mezclar 2–3 tareas en un clip (ej. fregar platos o tocar ollas en la estufa durante `Beverage Prep` o `Kitchen Clean & Tidy`).<br>• Grabar en el lugar equivocado (ej. tarea exterior dentro de la casa, o tarea comercial en una casa).<br>• Grabar solo en una tarea `2+ people required`.<br>• No usar herramientas reales en tareas de mantenimiento/montaje. | Leer completa la descripción antes de pulsar *Play*. Preparar herramientas antes. Ejecutar solo esa tarea de principio a fin y pulsar *Stop* apenas concluya. Si no existe en la lista la tarea que vas a hacer, **no la fuerces** bajo otra parecida. |
| **2. `Tarea hecha de forma no genuina`** *(~19% de los rechazos)* | *«Graba tareas reales, como las haces normalmente. No actúes para la cámara, no grabes una pantalla y no alargues los videos con tiempo muerto o acciones repetidas.»* | • Barrer, trapear, frotar o limpiar repetidamente una superficie u objeto ya limpio.<br>• Hacer 3 viajes por 3 objetos pequeños que caben en una mano.<br>• Colgar un cuadro/repisa en un clavo ya puesto sin instalar nada.<br>• Ensuciar o desordenar a propósito para volver a limpiar.<br>• Partir una tarea de 4 min en dos clips de 2–3 min.<br>• Movimientos exageradamente lentos, robóticos o pausas largas.<br>• Grabar una pantalla de TV/PC/celular (fraude grave). | Trabajar a tu ritmo normal real. Si una tarea dura naturalmente 3 o 6 minutos, córtala a los 3 o 6 minutos. Asegúrate de que haya una diferencia clara entre el estado inicial (sucio/desordenado/sin armar) y el final (limpio/ordenado/instalado). |
| **3. `Cámara mal puesta`** *(~11% de los rechazos)* | *«Ponte la cámara en la cabeza, graba en primera persona y revisa que se vean tus manos y la tarea. No uses trípode ni soporte de pecho, y no grabes a otra persona.»* | • Usar soporte de pecho, cuello, trípode, mano o apoyar el celular.<br>• Grabar en vertical o con el teléfono invertido (`upsideDownDetected`).<br>• Ángulo muy alto (techo/paredes, manos fuera >10% del clip) o muy bajo (40% de pecho, barriga o pies).<br>• Correa floja con sacudidas constantes.<br>• Quedarte mirando trabajar a otra persona como camarógrafo. | Fijar el *head mount* firme en la **frente**, teléfono en **horizontal**, inclinado **~45° hacia abajo**. Hacer siempre la prueba de espejo o un clip de prueba de 30 s (de pie y agachado) antes del primer video del día. |
| **4. `Imagen oscura, quemada o tapada`** *(~3% de los rechazos, frecuente como agravante)* | *«Destapa el lente y ajusta la luz para que la actividad se vea clara. Antes de grabar, revisa en la vista previa que la imagen no salga tapada, muy oscura ni quemada.»* | • Entrar aunque sea 5–15 segundos a un cuarto, baño, clóset o pasillo con la luz apagada.<br>• Grabar de noche con un bombillo débil o sombras duras sobre las manos.<br>• Apuntar directo a una ventana o sol fuerte (imagen blanca quemada).<br>• Cabello suelto, gorra, funda del teléfono, dedo, vapor de olla o grasa tapando el lente. | Limpiar el lente con paño seco antes de cada bloque, recoger todo el cabello, verificar que la pinza del soporte no tape el gran angular, encender **todas** las luces de la ruta antes de iniciar y trabajar de espaldas o de lado a las ventanas. |
| **5. `Zombie hands` (Manos de zombi)** *(causal específica de `catbear`)* | *«Use your hands naturally to perform the task instead of holding them in front of the camera.»* | • Mantener las manos levantadas a la altura del pecho/cara cuando caminas o esperas.<br>• Limpiar, doblar o manipular objetos pequeños sosteniéndolos suspendidos en el aire frente al lente en lugar de apoyarlos en una mesa.<br>• Mover los dedos sin propósito para que la cámara "vea manos". | El problema nunca se arregla subiendo los brazos: **se arregla ajustando los 45° del soporte**. Trabaja siempre sobre mesones/superficies a altura natural y deja caer los brazos con normalidad durante los 2–3 segundos de caminar entre dos puntos. |
| **6. Privacidad, contenido íntimo o terceros sin permiso** | *«Antes de grabar, revisa que en el cuadro no salga nada íntimo ni personas que no quieren salir: solo tus manos y la tarea.»* | • Ropa interior (panties, sostenes, bóxers, lencería) visible al lavar, tender, doblar o guardar.<br>• Grabar en toalla, sin camisa o con ropa íntima/reveladora; reflejarse así en espejos; arreglarse el cabello/higiene personal.<br>• Niños/menores (<18) en cuadro o en fotos familiares cercanas.<br>• Rostros de terceros, pantallas encendidas (TV, laptop, celular, POS), cédulas, tarjetas, facturas, direcciones, llaves, contraseñas o placas de autos. | Vestir ropa cotidiana completa + calzado, sacar ropa interior del área antes de grabar, apagar TV/monitores, guardar celulares/documentos, no enfocar espejos ni rostros y grabar solo cuando no haya menores en el área. |
| **7. Repetición / Falta de variedad (Deduplicación)** | Penalización en medidor `Variety`, ocultamiento de tareas o descarte por similitud de embeddings. | • Grabar la misma tarea 3–5 veces el mismo día o repetir idéntica rutina (ej. lavar platos en el mismo fregadero de lunes a viernes). | En residencial: no repetir la misma tarea el mismo día salvo excepción real; rotar al menos 4–6 categorías distintas al día (cocina, limpieza, lavandería, organización, exterior, mantenimiento, mascotas, auto, compras). En comercial: variar objetos, técnicas, productos y estaciones. |

---

## 4. Tabla de Fronteras entre Tareas (Las Confusiones que Más Rechazos Causan)

El modelo Qwen VLM conoce la frontera exacta entre tareas parecidas. Usa esta tabla antes de cada grabación:

| Si seleccionaste esta tarea... | SÍ debes grabar (100% del clip) | PROHIBIDO mezclar dentro del mismo clip (cambia de tarea) |
|---|---|---|
| **`Beverage Prep`** *(Preparar bebidas / café / jugos)* | Sacar ingredientes, lavar/picar fruta para el jugo, preparar café/té/batido/infusión, agregar agua/leche/hielo/azúcar, licuar/colar, servir en jarra o vaso y guardar ingredientes. | ❌ Lavar platos, tapas, ollas o sartenes (`Hand Washing Dishes`).<br>❌ Destapar o revolver ollas de comida en la estufa (`Cooking`).<br>❌ Dividir un jugo en 2 clips.<br>❌ Limpiar toda la cocina (`Kitchen Clean & Tidy`). |
| **`Cooking`** *(Cocinar)* | Lavar, pelar, picar, marinar, amasar, sazonar, hervir, freír, hornear, saltear, revolver y emplatar alimentos reales de principio a fin. | ❌ Poner toda la mesa y sentarte a comer.<br>❌ Pasar 10 min fregando toda la loza acumulada (`Hand Washing Dishes`).<br>❌ Cocinar acompañado si querías usar `Cooking with someone (2+)`. |
| **`Hand Washing Dishes`** *(Lavar platos a mano)* | Enjabonar, restregar, enjuagar y colocar en el escurridor platos, vasos, cubiertos, envases, ollas y sartenes, y enjuagar el fregadero al final. | ❌ Cocinar o atender hornillas encendidas (`Cooking`).<br>❌ Limpiar la mesa del comedor o barrer la casa.<br>❌ Usar lavavajillas eléctrico (`Dishwasher Loading & Unloading`). |
| **`Put Away Kitchen Items`** *(Guardar artículos de cocina — suele tener bono)* | Tomar platos, vasos, tazas, cubiertos, envases y ollas **YA LIMPIOS** (secarlos con paño si están húmedos) y guardarlos ordenadamente en gabinetes, gavetas y estantes; despejar objetos limpios del mesón. | ❌ Abrir el grifo para enjabonar/fregar loza sucia (`Hand Washing Dishes`).<br>❌ Pasar trapo con desinfectante a mesones, barra y mesa del comedor (`Kitchen Clean & Tidy`).<br>❌ Salir al patio o entrar a dormitorios. |
| **`Kitchen Clean & Tidy`** *(Limpiar y ordenar la cocina)* | Despejar y limpiar mesones, desengrasar estufa **apagada**, limpiar salpicadero, microondas/nevera por fuera, fregadero, gabinetes y barrer/trapear el piso de la cocina hasta dejarla visiblemente limpia. | ❌ Cocinar, freír, hervir o servir comida (`Cooking`).<br>❌ Salir a limpiar la sala, el comedor, el baño o el porche.<br>❌ Dejar que se corte a 30:00 con el fregadero lleno y la cocina sucia. |
| **`Setting the Table and Serve food`** *(Poner la mesa y servir comida)* | Colocar mantel/individuales (ya limpios), platos, cubiertos, vasos, servilletas, jarras y fuentes/platos de comida en la mesa, y servir las porciones y bebidas (o recoger la vajilla al terminar). | ❌ Restregar sillas, lavar individuales o desinfectar muebles durante todo el clip sin poner vajilla ni comida.<br>❌ Sentarse a comer frente a la cámara.<br>❌ Cocinar desde cero en la estufa. |
| **`Picking Up & Putting Away Items`** *(Recoger y guardar objetos)* | Recoger juguetes, libros, cojines, zapatos, bolsos, herramientas o prendas **dispersas por la habitación** y devolverlas a sus cestas, repisas, cajones o lugares asignados. | ❌ Descolgar ropa del tendedero y pasar 15 min doblando la colada limpia (`Folding & Hanging Laundry`).<br>❌ Mostrar ropa interior.<br>❌ Entrar a cuartos con la luz apagada. |
| **`Folding & Hanging Laundry`** *(Doblar y colgar ropa)* | Tender ropa limpia en cuerdas/tendedero, descolgar ropa seca, clasificar, doblar prendas exteriores/toallas/sábanas, colgar en ganchos y guardarlas en clóset o gavetas iluminadas. | ❌ Incluir ropa interior (panties, sostenes, bóxers, lencería).<br>❌ Lavar a mano (`Hand Washing Clothes`) o cargar lavadora (`Machine Laundry`). |
| **`Hand Washing Clothes`** *(Lavar ropa a mano)* | Llenar batea/ponchera, remojar prendas exteriores, aplicar jabón/detergente, restregar a mano, enjuagar y exprimir en lavadero bien iluminado (de día). | ❌ Usar lavadora o secadora (`Machine Laundry`).<br>❌ Lavar zapatos (`Shoe Cleaning & Care`) o ropa interior.<br>❌ Lavar platos o limpiar el piso. |
| **`Sweep the Porch`** *(Barrer el porche)* | Barrer en seco hojas, tierra, polvo y residuos de un porche, entrada, terraza o patio claramente exterior, recogerlos con pala/recogedor y botarlos. | ❌ Conectar/enrollar mangueras largo rato (`Connect a Hose or Sprinkler`).<br>❌ Baldear con detergente o usar hidrolavadora (`Pressure Washing`).<br>❌ Repetir pasadas 10 min sobre 4 m² ya limpios o entrar a la casa a oscuras. |
| **`Wall Mounting & Window Treatments`** *(Montaje en pared y cortinas — prioridad 95 / bono)* | Medir con cinta, marcar con lápiz, nivelar, taladrar o martillar, poner chazos/soportes, atornillar y colgar cuadros, espejos, repisas, barras de cortina, cortinas o persianas reales. | ❌ Desempolvar una repisa o macetas y colgarla en 5 segundos en un clavo que ya estaba puesto (simulación en tarea de bono = alto riesgo de strike/fraude). |
| **`Bathroom Clean & Tidy`** *(Limpiar el baño — solo residencial y en solitario)* | Ordenar repisa, aplicar limpiador y lavar lavamanos, grifería, inodoro por dentro y fuera, ducha/bañera, azulejos y piso del baño hasta dejarlo limpio. | ❌ Grabarte en el espejo, entrar en toalla o grabar cualquier acto de higiene personal.<br>❌ Grabar baños en entornos comerciales sin tarea explícita autorizada.<br>❌ Que haya otra persona usando el baño. |
| **Tareas `with someone (2+ people required)`** | Dos o más **adultos (18+)** con consentimiento previo ejecutando juntos y de forma coordinada la tarea indicada durante toda la sesión, con tus dos manos siempre activas. | ❌ Grabar solo(a) o que la otra persona solo mire/use el celular.<br>❌ Incluir niños o adolescentes (<18).<br>❌ Quedarte quieto filmando a la otra persona. |
| **Tareas `Teach me first, then repeat (2+)`** | Fase 1: Persona A demuestra claramente cómo ejecutar la tarea mientras observas/asistes. Fase 2: Persona B repite exactamente el mismo procedimiento completo en primera persona. | ❌ Saltarse la fase de demostración o la de repetición.<br>❌ Hacer una tarea distinta a la del título. |

---

## 5. Configuración Técnica Perfecta (Dispositivo, Cámara, Luz, Audio y Duración)

### 5.1 Dispositivos compatibles y reglas de hardware
- **iPhone:** iPhone 12 al iPhone 18 con **iOS 17.4+** *(excluidos los modelos iPhone 16e, 17e y 18e)*.
- **Google Pixel:** Pixel 6 al Pixel 10.
- **Samsung Galaxy:** Serie S21 a S26 *(modelos estándar, Plus y Ultra; los modelos **FE** suelen estar excluidos por los partners y la serie Galaxy A/M/J está bloqueada)*.
- **Permisos obligatorios:** Cámara + Micrófono + Movimiento/Sensores IMU + Ubicación (requerida para pasar la validación geográfica `X-Device-Location`).
- **Configuración antes de grabar:** Batería ≥80% (o *power bank* con cable seguro por la espalda si haces jornada larga), **Modo Ahorro de Energía DESACTIVADO**, **Modo No Molestar / Avión con Wi-Fi según protocolo** (las llamadas entrantes cortan o arruinan el clip), mínimo **8–15 GB libres** en el teléfono, brillo medio para evitar sobrecalentamiento y lente limpio con paño de microfibra.

### 5.2 Colocación exacta del *Head Mount* (Método de los 45°)
1. Recógete todo el cabello hacia atrás (cola, moño o malla); retira gorras con visera que tapen la vista inferior.
2. Ajusta las correas horizontal y superior del arnés firmemente sobre la **frente** (justo encima de las cejas), de modo que el teléfono no rebote al caminar ni al agacharte.
3. Coloca el teléfono en **orientación horizontal (*landscape*)**, verificando que el botón de volumen no quede presionado por la pinza, que la cámara trasera quede 100% libre y que el teléfono **no esté al revés** (la app registra `upsideDownDetected` en los metadatos).
4. Inclina el soporte **~45° hacia abajo**:
   - **Prueba rápida de pie:** Al mirar naturalmente hacia un mesón frente a ti, el centro de la imagen muestra tus dos manos completas (dedos, palmas y muñecas) y el objeto que manipulas; **no** se ve el techo ni tu pecho/barriga. Si miras hacia abajo en posición neutra, apenas se asoma la punta de tus zapatos, sin que tus piernas dominen el cuadro.
   - **Clip de calibración de 30 segundos (fuera de Minute, con la cámara normal):** Antes de tu primera sesión del día, graba 20–30 segundos de pie y agachándote, revísalo y corrige el ángulo.
5. **Cuenta regresiva de 7 segundos:** Al pulsar el botón rojo en Minute, aprovecha los 7 segundos de conteo para colocar ambas manos sobre las herramientas/materiales y arrancar en acción real desde el segundo `00:00`.
6. **Movimientos de cabeza suaves:** Gira cabeza y torso juntos de forma fluida; evita latigazos bruscos al mirar a los lados (causan *motion blur* y rechazo).

### 5.3 Iluminación y exposición
- **Horario ideal:** Entre `07:00` y `16:30` con luz natural abundante, apoyada por luces de techo encendidas.
- **Regla anti-apagón:** Si una tarea implica ir de la sala al dormitorio, de la cocina a la despensa o del patio al lavadero, **enciende todas esas luces ANTES de pulsar Grabar**. Un solo tramo de 7–30 segundos en un cuarto oscuro (como en `R1`, `R6` y `R8`) basta para rechazar un video de 20 minutos.
- **Evita contraluz directo:** No te pares frente a una ventana soleada o puerta abierta brillante con el objeto en sombra; colócate de lado o con la ventana detrás de ti.
- **Atención usuarios de iPhone:** Si notas en la vista previa de sesiones que un video grabado con buena luz quedó anormalmente oscuro al procesarse, cierra y reinicia la app, desactiva bloqueo de exposición baja y verifica buena iluminación interior antes del siguiente clip.

### 5.4 Audio limpio y natural
- El micrófono debe captar el **sonido real de la actividad** (agua corriendo, corte en tabla, escoba, herramientas).
- **Apaga música, radio y televisión:** Además de derechos de autor y ruido, el audio de TV/radio expone conversaciones o programas.
- **Cero llamadas telefónicas o notas de voz** durante la grabación, y cero conversaciones privadas (nombres completos, direcciones, cuentas bancarias, temas médicos o laborales confidenciales).
- En tareas individuales no hace falta narrar; trabaja en silencio natural. En tareas sociales o `2+ people required`, habla con naturalidad sobre la tarea sin compartir datos personales.

### 5.5 Duración óptima y cierre limpio del clip
- **Límite técnico del sistema:** Mínimo `60 segundos` (`minDurationMs = 60.000`), máximo `30 minutos` (`maxDurationMs = 1.800.000`, con corte automático y alerta sonora).
- **Mínimo operativo recomendado:** **≥ 2 minutos** (varios partners descartan clips entre 1:00 y 1:59 salvo que la tarea haya quedado impecablemente completa).
- **Rango ideal por tipo de tarea:**
  - *Tareas cortas* (`Trash & Recycling`, `Beverage Prep`, `Pet Feeding`, `Connect a Hose`, `Receive a delivery`): **2 a 8 minutos** reales y completos.
  - *Tareas medianas* (`Put Away Kitchen Items`, `Setting the Table`, `Shoe Cleaning`, `Changing Sheets`, `Desk Tidying`, `Pack a Cooler`): **6 a 18 minutos** reales.
  - *Tareas largas* (`Cooking`, `Kitchen Clean & Tidy`, `Bathroom Clean & Tidy`, `Hand Washing Clothes`, `Folding & Hanging Laundry`, `Wall Mounting`, `Furniture Assembly`, `Car Cleaning`, `Garden Care`, `Shopping` y tareas comerciales): **15 a 28 minutos**, cerrando manualmente al completar la tarea (o una fase lógica limpia en el minuto `27–29` antes de que el auto-corte de `30:00` trunque la acción a la mitad).
- **Nunca rellenes minutos:** Un video puro de **4 minutos aprobado** vale infinitamente más que un video inflado de **15 minutos rechazado con strike**.

---

## 6. Protocolo de Privacidad, Seguridad y Entornos Comerciales (Sección 19)

### 6.1 Lista roja de prohibiciones absolutas (un solo segundo puede invalidar el clip)
1. **Menores de edad (<18 años):** Ni en persona, ni de fondo, ni en fotografías/portarretratos visibles.
2. **Terceros sin consentimiento o rostros en primer plano:** Incluso con adultos que dieron permiso, el encuadre debe mantenerse en manos y objetos, nunca en caras.
3. **Pantallas encendidas:** Celulares, computadoras, laptops, tablets, televisores, monitores de seguridad, cajas registradoras y sistemas POS.
4. **Información personal identificable (PII) y financiera:** Cédulas, pasaportes, licencias, tarjetas de crédito/débito, efectivo/cajas fuertes, facturas, recibos, sobres o cajas de envío con nombre/dirección/teléfono legible (tapa o retira la etiqueta antes de grabar `Pack and Ship a Box`), placas de vehículos (cúbrelas con un paño/papel antes de lavar o reparar el auto), gafetes corporativos, contraseñas anotadas, planos o documentos médicos/legales.
5. **Contenido íntimo, desnudez parcial e higiene:** Grabar en toalla, ropa interior, traje de baño o sin camisa; lavar, tender o doblar ropa interior; ducharse, cambiarse, cepillarse o arreglarse frente al espejo; medicamentos personales con nombre.
6. **Actividades peligrosas o prohibidas:** Conducir cualquier vehículo o motocicleta, operar maquinaria pesada sin autorización, trabajos en altura (techos/andamios), espacios confinados, manipulación de pesticidas tóxicos o áreas restringidas/militares/médicas.

### 6.2 Reglas adicionales para grabaciones Comerciales (Empresas / B2B)
- Verificar en **Menú (☰) → Organización** que esté activa la organización **Comercial** antes de empezar (y cambiar a **Residencial** al volver a casa).
- Contar siempre con autorización expresa del encargado/propietario del negocio y aviso a los compañeros del turno; grabar preferiblemente en horarios de baja afluencia o en áreas de trastienda/bodega/taller sin clientes.
- Usar todo el EPP del sector (casco con arnés certificado en construcción, guantes/gafas en taller automotriz, calzado antideslizante en cocina/supermercado, hidratación y pausas de 5 minutos cada 30 minutos para descanso cervical y enfriamiento del teléfono).
- En peluquerías/barberías (`Hair Salon Work` — 34,5% de rechazo en BD): evitar enfocar el rostro del cliente en el espejo, contar con consentimiento explícito, mantener ambas manos trabajando continuamente en el cabello y no grabar cobros, celulares ni tiempos de espera.

---

## 7. Cómo Leer la App, Proteger tu Cuenta de Strikes/Baneos y Resolver Fallas

### 7.1 Estados de sesión y medidores de calidad en Minute
- **Íconos en el historial de sesiones:**
  - **Reloj (En revisión):** El video ya subió y está pasando por Qwen VLM / `catbear` (suele tardar **24 a 72 horas**, pudiendo extenderse si hay cola alta).
  - **Check azul (Aprobado):** Superó los controles y suma para pago.
  - **Bandera naranja (Marcado durante la revisión / Rechazado):** Infracción detectada; **no se paga** y muestra el motivo exacto al abrir el detalle. **Léelo siempre antes de volver a grabar.**
- **Los 3 indicadores de la pantalla de Calidad (`Needs work` / `Good` / `Great`):**
  - **`Clarity` (Claridad):** Evalúa buena iluminación, nitidez y manos dentro del cuadro.
  - **`Variety` (Variedad):** Evalúa diversidad de tareas, entornos y objetos entre tus sesiones.
  - **`Task` (Tarea):** Evalúa qué tan bien coincide lo grabado con la tarea elegida.
  - *Importante:* Aunque tus 3 indicadores estén en **`Great`**, una infracción puntual de `catbear` (ropa íntima, pantalla, tarea incorrecta o simulación) igual rechaza el video y suma strike.

### 7.2 Sistema de Strikes, Pausas (`on_hold`) y Baneos Permanentes
- **Ruta de Strikes (`source: "feedback"`):** Las infracciones de calidad/reglas acumulan avisos del **`1 de 5` hasta `5 de 5`**. Cada strike individual **expira automáticamente a los 90 días** de su fecha de decisión (`strikeExpiresAt`). Al llegar al límite (`5/5`), `catbear` deshabilita permanentemente la cuenta.
- **Pausa preventiva (`userState: "on_hold"`):** Cuenta temporalmente congelada mientras un analista de `catbear` audita una muestra de tus videos. No crees otra cuenta ni cambies de teléfono mientras dure la revisión.
- **Ruta de Baneo Inmediato sin previo aviso (`source: "fraud"`):** Se dispara sin necesitar 5 strikes cuando se detecta:
  1. Grabar una pantalla de TV/monitor/celular o subir video pregrabado/manipulado.
  2. Grabar tareas comerciales dentro de una casa (o fingir un negocio).
  3. **Iniciar sesión con 2 cuentas distintas en el mismo teléfono** (o compartir tu cuenta con otra persona).
  4. **Usar VPN, proxy, GPS falso o emulador** (dispara bloqueo geográfico y señal de fraude).
  5. Simulación reiterada y deliberada (especialmente en tareas con bono) o evasión de un baneo previo.
- **Derecho de apelación:** Según los Términos oficiales de Minute, ante una decisión de fraude existe un plazo de **30 días calendario** para presentar apelación formal desde la app o a través del soporte de tu organización/partner.

### 7.3 Prevención de fallas técnicas de grabación y subida
| Problema frecuente | Causa técnica | Solución inmediata |
|---|---|---|
| **Subida congelada en 0% o pendiente** | App en segundo plano, pantalla bloqueada, Modo Ahorro de Energía activo, Wi-Fi inestable o falta de espacio. | Conectar al cargador, desactivar Ahorro de Energía, conectarse a Wi-Fi estable, **dejar la app Minute abierta en primer plano con la pantalla encendida** hasta ver todo sincronizado. **Nunca desinstales la app ni borres caché** con videos pendientes (se pierden para siempre). |
| **No deja iniciar nueva grabación por cola llena** | Se alcanzó el tope de acumulación offline (`backlogCapMs = 4 horas` / `14.400.000 ms`) o la cuota de organización (`quota_exceeded`). | Subir primero los videos pendientes por Wi-Fi hasta vaciar la cola antes de seguir grabando. |
| **La grabación se corta sola antes de terminar** | Sobrecalentamiento del teléfono, almacenamiento lleno, llamada entrante o límite de 30 min. | Quitar fundas gruesas en calor, pausar 5 min cada 30 min, activar No Molestar, mantener ≥10 GB libres y revisar el teléfono entre bloques. |
| **Una tarea que usabas ayer desapareció** | Minute oculta o restringe dinámicamente tareas cuya cuota global/local ya se llenó o que ya repetiste demasiado (`isUserRestricted` / `disabledAt`). | **Nunca** grabes esa actividad escondida bajo el nombre de otra tarea: elige una tarea distinta que sí esté activa en tu lista y que puedas hacer de verdad. |

---

## 8. Checklists Operativos Rápidos (Uso Diario)

### A. Antes de pulsar GRABAR (60 segundos)
- [ ] Organización correcta seleccionada (`Residencial` en casa / `Comercial` en empresa).
- [ ] Leí el **nombre y la descripción completa** de la tarea elegida; es 100% lo que voy a hacer ahora y existe suciedad/desorden/material real (antes → después).
- [ ] Todas las herramientas y materiales están listos a la mano (para no caminar a buscarlos ni hacer otra cosa).
- [ ] **Todas las luces encendidas** en la habitación principal y en cualquier cuarto/pasillo/clóset al que vaya a entrar; buena luz sin contraluz.
- [ ] Ropa completa y cómoda (nunca toalla), calzado puesto, **cabello totalmente recogido**, cero ropa interior en el área.
- [ ] Sin menores de edad, sin rostros sin permiso, **TV/música/pantallas apagadas**, sin celulares, documentos, tarjetas, etiquetas con dirección ni placas visibles.
- [ ] Batería suficiente, Ahorro de Energía apagado, No Molestar activo, ≥10 GB libres, **lente limpio**, *head mount* firme en la frente en **horizontal a ~45°** (manos y área de trabajo centradas).

### B. Durante la grabación
- [ ] De pie todo el tiempo, ritmo natural continuo, cero pausas largas.
- [ ] Ambas manos (palmas, muñecas y dedos) trabajando naturalmente dentro del cuadro ≥90% del tiempo (**cero *Zombie hands***).
- [ ] Movimientos de cabeza suaves; no apunto a espejos, pantallas, techos ni paredes vacías.
- [ ] **No toco ninguna otra tarea** (ni la estufa si no es `Cooking`, ni el fregadero si no es `Hand Washing Dishes`, ni el trapo de limpiar mesas si es `Put Away Kitchen Items` o `Setting the Table`).
- [ ] Si surge una interrupción (llamada, entra un niño, se va la luz, necesito ir a un cuarto oscuro o cambiar de actividad), **pulso DETENER de inmediato**.

### C. Al finalizar la sesión y la jornada
- [ ] Detuve el clip apenas terminó la tarea real (antes del auto-corte de `30:00`, idealmente ≥2 min, sin rellenar con otra actividad).
- [ ] Conecté a Wi-Fi estable + cargador con la app abierta hasta confirmar **0 pendientes (100% sincronizado)**.
- [ ] Revisé el historial de sesiones (banderas naranjas) y la pestaña de **Calidad** (`Clarity`, `Variety`, `Task`); si apareció cualquier marca, corregí la causa de inmediato antes del siguiente turno.
