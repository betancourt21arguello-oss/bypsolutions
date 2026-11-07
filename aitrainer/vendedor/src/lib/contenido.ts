/* Contenido del Manual del Vendedor — ByP Solutions / Empowerlink BPO */

export const TELEFONOS_OK = [
  "iPhone 12 o superior (algunos proyectos exigen 13+ — confirma la spec activa)",
  "Samsung Galaxy S22 o superior",
  "Google Pixel 6 o superior",
];

export const RECHAZO_AUTO = [
  "Otro celular (iPhone 11 o menor, Samsung A/J, Xiaomi de gama baja, etc.)",
  "Internet ADSL / 4G / satelital o compartido inestable",
  "Persona que vive fuera de Venezuela",
  "Entorno de grabación que no es una vivienda",
  "No firma documentos / no aprueba el test",
];

export const REGLAS_ORO = [
  "No vendes horas: vendes dólares por hora aprobada. Habla siempre de dinero.",
  "Un prospecto sin el teléfono correcto NO es un prospecto. Descártalo en 20 segundos.",
  "La comisión es residual: lo que cierras hoy te paga todos los meses mientras grabe.",
  "Registra TODO. Lo que no está en tu bitácora no existe.",
  "1 hora B2B vale 3.33 horas B2C. Ve primero a donde está el dinero.",
  "Nunca prometas horas garantizadas. Prometes tarifa, plataforma y soporte; las horas las pone el agente.",
  "Nunca prometas pago por horas rechazadas. Solo minutos aprobados por control de calidad.",
  "Nadie cobra 'por entrar': cobran por horas aprobadas. Dilo claro desde el minuto uno.",
];

export const RUTINA_DIARIA = [
  {
    bloque: "06:30 – 08:00 · Armamento",
    meta: "Preparar el día",
    detalle:
      "Revisa tu bitácora: 10 seguimientos pendientes, 5 fichas por enviar, mensajes de la noche. Prepara tu pitch de 30 segundos y tu link de preselección.",
  },
  {
    bloque: "08:00 – 11:00 · Cacería B2C",
    meta: "20 contactos",
    detalle:
      "Bares, barberías, mercados, paradas, colas de farmacia, grupos de WhatsApp de barrio, gimnasios, universidades técnicas. Filtro de teléfono primero, pitch después.",
  },
  {
    bloque: "11:00 – 13:00 · Cacería B2B",
    meta: "5 negocios visitados",
    detalle:
      "Talleres, restaurantes, hoteles, ferreterías con servicio, lavanderías industriales, bodegas, taller mecánico, panaderías con producción. Pide al dueño, no al empleado.",
  },
  {
    bloque: "14:00 – 16:00 · Cierre y fichas",
    meta: "3 fichas completadas",
    detalle:
      "Llama a los calificados del día, llena la ficha con ellos en vivo, manda link de preselección y agenda verificación por WhatsApp.",
  },
  {
    bloque: "16:00 – 17:30 · Seguimiento",
    meta: "10 mensajes",
    detalle:
      "El 70% de tus cierres salen del 4º contacto. Ningún prospecto queda sin respuesta en más de 24 horas.",
  },
  {
    bloque: "17:30 – 18:00 · Registro",
    meta: "Bitácora al día",
    detalle:
      "Carga todo en Prospección con etapa y nota. Sin registro no hay comisión defendible ni seguimiento posible.",
  },
];

export const METAS_SEMANA = [
  { kpi: "Contactos B2C", semanal: 100, diario: 20 },
  { kpi: "Contactos B2B (dueño)", semanal: 25, diario: 5 },
  { kpi: "Calificados con teléfono OK", semanal: 20, diario: 4 },
  { kpi: "Fichas / preselecciones enviadas", semanal: 15, diario: 3 },
  { kpi: "Altas B2C activas", semanal: 5, diario: 1 },
  { kpi: "Visitas a negocios con dueño presente", semanal: 3, diario: 1 },
];

/* ---------------------------------- B2C --------------------------------- */

export const DOLOR_B2C = [
  "Ingreso variable: hoy hay, mañana no.",
  "Trabajo que exige estar presente y no escala.",
  "Quieren generar dólares sin salir del país ni dejar su casa.",
  "Muchos ya hacen esas tareas todos los días gratis: cocinar, limpiar, doblar, ordenar.",
];

export const PROMESA_B2C = [
  "Te enviamos el headmount (soporte de cabeza) gratis a tu casa.",
  "Trabajo 100% remoto desde tu vivienda, tú gestionas tu tiempo.",
  "Tarifa escalonada: $2.00/h hasta 100h, $2.50/h al alcanzar 100h, $3.33/h por hora extra.",
  "Bonos por referidos ($20 por referido que cumpla sus primeras 100h), permanencia y KPIs de calidad.",
  "Capacitación inicial + acompañamiento de control de calidad.",
];

export const VERDAD_B2C = [
  "Se graban tareas del hogar (cocinar, limpiar, organizar) en primera persona POV.",
  "Nunca se ve un rostro: ni el tuyo, ni reflejos, ni fotos de personas.",
  "Solo se pagan los minutos aprobados por control de calidad / IA.",
  "Se exige disciplina: es trabajo continuo y mecánico, no un hobby.",
  "El teléfono debe ir montado en la cabeza, nunca en la mano ni apoyado.",
];

export const OBJECIONES_B2C = [
  {
    objecion: "«¿Me van a ver la cara?»",
    respuesta:
      "Nunca. El protocolo es sin rostro: cámara a 45° apuntando a tus manos, sin espejos con reflejo y sin fotos de personas en cuadro. Si se ve una cara, el clip se rechaza y no se paga.",
  },
  {
    objecion: "«¿Y si no llego a 100 horas?»",
    respuesta:
      "Se te paga por hora aprobada al nivel que alcances. 100h = $200 con $2.00/h. Si pasas de 100h, todo tu volumen entra a $2.50/h las primeras 100h y $3.33/h las extras. La meta la pones tú, nosotros ponemos el canal.",
  },
  {
    objecion: "«¿Tengo que comprar el soporte?»",
    respuesta:
      "No. El headmount lo enviamos a tu domicilio sin costo. Tú aportas el teléfono compatible y la fibra óptica.",
  },
  {
    objecion: "«Mi teléfono es un Redmi / iPhone 11»",
    respuesta:
      "Con ese equipo no puedo inscribirte: la cámara no tiene el ultra gran angular que exige el proyecto. Si conoces a alguien con iPhone 12+, S22+ o Pixel 6+, tráelo y ambos avanzan.",
  },
  {
    objecion: "«¿Esto es legal / para qué usan los videos?»",
    respuesta:
      "Entrenamos modelos de visión computacional y robótica doméstica. Los clips enseñan a un robot a verter café, doblar ropa o fregar. Es captura de datos con acuerdo firmado y reglas de privacidad por escrito.",
  },
  {
    objecion: "«Suena muy pesado, 6 horas al día»",
    respuesta:
      "No es jornada de oficina, es tu rutina grabada: desayuno, almuerzo, cena, ropa. Te damos el esquema de bloques por día para llegar a las horas sin agotarte.",
  },
  {
    objecion: "«¿Cuándo me pagan?»",
    respuesta:
      "Pago mensual, mes vencido, en dólares, por las horas aprobadas del mes cerrado. Nada de pagos por adelantado ni promesas raras.",
  },
  {
    objecion: "«Ya tengo trabajo»",
    respuesta:
      "Perfecto: es compatible. Son 3 bloques al día sobre tareas que ya haces. Muchos operadores lo manejan como segundo ingreso y escalan por volumen.",
  },
];

/* ---------------------------------- B2B --------------------------------- */

export const PROMESA_B2B = [
  "$2.50 por hora grabada y aprobada, por cada empleado. 100% para el dueño del negocio.",
  "No cambia su operación: se graba el trabajo que ya se hace.",
  "Reglas de cámara por escrito antes de la primera hora, y revisión en cada entrega.",
  "Dispositivos a modo de comodato: celulares facilitados sin inversión inicial.",
  "Pago mensual en dólares por horas aprobadas.",
];

export const VERDAD_B2B = [
  "Cobra por hora APROBADA, no por hora grabada: si la cámara está mal, esa hora no paga.",
  "Todo lo que requiera consentimiento de terceros queda fuera de cámara.",
  "Las tareas deben encajar con un proyecto activo: postula y evaluamos.",
  "La ganancia es para el dueño; si el empleado espera cobrar, dilo desde el inicio para evitar conflictos.",
];

export const OBJECIONES_B2B = [
  {
    objecion: "«¿Van a grabar a mis clientes?»",
    respuesta:
      "No. Se firma una lista de lo que entra y lo que nunca entra: nada de rostros de terceros, pantallas con datos, documentos confidenciales ni zonas privadas. Si algo se cuela, se elimina antes de pagar.",
  },
  {
    objecion: "«Me van a quitar secretos del negocio»",
    respuesta:
      "Usted marca las zonas y procesos restringidos en el acuerdo. Se graban manos, herramientas y secuencia de la tarea, no recetas, precios ni listas de clientes.",
  },
  {
    objecion: "«Mis empleados van a distraerse»",
    respuesta:
      "La cámara va en la cabeza del operario mientras hace su trabajo normal. No hay guion nuevo ni tiempo extra: la tarea es la misma de siempre.",
  },
  {
    objecion: "«¿Cuánto dinero real es?»",
    respuesta:
      "Con 10 empleados a 100 horas al mes: 1,000 horas aprobadas × $2.50 = $2,500 mensuales para su empresa. Es un ingreso adicional por operar como siempre.",
  },
  {
    objecion: "«¿Tengo que comprar celulares?»",
    respuesta:
      "No. Ponemos dispositivos a modo de comodato para sus empleados. Usted no invierte en hardware; solo garantiza las condiciones de grabación.",
  },
  {
    objecion: "«¿Y si mis empleados cobran mal las horas?»",
    respuesta:
      "Le entregamos criterios de aprobación claros (manos visibles 90% del clip, encuadre, luz, tarea completa, sin datos sensibles) y un reporte de horas aprobadas. Usted supervisa calidad, no tecnología.",
  },
  {
    objecion: "«No tengo tiempo para montar esto»",
    respuesta:
      "El montaje lo llevamos nosotros: especificación, dispositivos, capacitación de 20 minutos y primer lote piloto con 2 o 3 empleados. Si el piloto paga, escala.",
  },
  {
    objecion: "«¿Qué pasa con la seguridad de mis trabajadores?»",
    respuesta:
      "Se graban tareas seguras y autorizadas, nunca zonas restringidas. Usted define por escrito qué se graba y qué no, antes de la primera hora.",
  },
];

export const INDUSTRIAS = [
  {
    n: 1,
    nombre: "Agricultura, paisajismo y jardinería",
    pista: "Cuadrillas de jardinería, fincas, mantenimiento de áreas verdes.",
    tareas: [
      "Cortar césped con cortadora manual",
      "Recortar setos y arbustos",
      "Podar ramas de árboles",
      "Plantar plántulas",
      "Rastrillar y embolsar hojas",
      "Aplicar mulch en jardines",
      "Quitar maleza manualmente",
      "Operar un soplador de hojas",
      "Regar plantas con manguera o regadera",
      "Aplicar fertilizantes o acondicionadores de suelo",
    ],
  },
  {
    n: 2,
    nombre: "Hotelería y housekeeping",
    pista: "Hoteles, hostales, apartamentos por horas, clínicas con ama de llaves.",
    tareas: [
      "Hacer camas y cambiar sábanas",
      "Aspirar pisos alfombrados",
      "Barrer y trapear pisos",
      "Limpiar y desinfectar baños",
      "Limpiar y pulir superficies",
      "Limpiar espejos y vidrios",
      "Vaciar papeleras y cambiar bolsas",
      "Reponer toiletries, toallas y estaciones de café",
      "Quitar polvo de muebles, lámparas y zócalos",
      "Organizar y reabastecer el carro de housekeeping",
    ],
  },
  {
    n: 3,
    nombre: "Servicio y mantenimiento automotriz",
    pista: "Talleres mecánicos, lubricadores, lavaderos, casas de repuestos.",
    tareas: [
      "Cambiar aceite y filtro del motor",
      "Rotar y montar neumáticos",
      "Cambiar pastillas de freno",
      "Revisar y completar fluidos del vehículo",
      "Cambiar limpiaparabrisas",
      "Cambiar filtro de aire",
      "Arrancar un vehículo utilizando cables",
      "Lavar y secar manualmente el exterior",
      "Aspirar y limpiar el interior",
      "Revisar y ajustar la presión de los neumáticos",
    ],
  },
  {
    n: 4,
    nombre: "Cocina y servicio de alimentos",
    pista: "Restaurantes, panaderías, comedores industriales, catering.",
    tareas: [
      "Cortar vegetales",
      "Pelar vegetales",
      "Filetear o limpiar pescado",
      "Amasar, enrollar y porcionar masa",
      "Preparar pasta fresca",
      "Cocinar proteínas en parrilla o plancha",
      "Emplatar y decorar platos",
      "Decorar pasteles y productos horneados",
      "Lavar y fregar ollas, sartenes y platos",
      "Porcionar y pesar ingredientes, mise en place",
    ],
  },
  {
    n: 5,
    nombre: "Servicios de campo",
    pista: "Instaladores, técnicos de redes, HVAC, electricistas, mensajería pesada.",
    tareas: [
      "Instalar o reemplazar cableado y líneas de red",
      "Leer y registrar medidores de servicios públicos",
      "Inspeccionar y mantener sistemas HVAC",
      "Reparar o reemplazar tomacorrientes y accesorios eléctricos",
      "Realizar inspecciones del sitio y tomar notas",
      "Entregar y descargar equipos o materiales",
      "Instalar y desmontar señalización o barreras temporales",
      "Dar servicio y reabastecer máquinas vending",
      "Instalar cámaras de seguridad o control de acceso",
      "Calibrar y probar equipos de diagnóstico",
    ],
  },
  {
    n: 6,
    nombre: "Limpieza comercial y janitorial",
    pista: "Empresas de limpieza de oficinas, condominios, centros comerciales.",
    tareas: [
      "Trapear pisos",
      "Aspirar alfombras y tapetes",
      "Limpiar y desinfectar baños",
      "Vaciar y volver a colocar bolsas en papeleras y reciclaje",
      "Limpiar y desinfectar escritorios y estaciones de trabajo",
      "Limpiar puertas y ventanas interiores de vidrio",
      "Reabastecer papel, jabón y otros dispensadores",
      "Limpiar pisos con máquinas de limpieza",
      "Limpiar electrodomésticos de áreas de descanso",
      "Quitar polvo de superficies altas, rejillas y ventiladores",
    ],
  },
  {
    n: 7,
    nombre: "Retail, inventario y bodega de tienda",
    pista: "Tiendas, ferreterías, farmacias, supermercados con backroom.",
    tareas: [
      "Abrir y desempacar mercancía entrante",
      "Escanear y verificar inventario contra el manifiesto",
      "Colocar etiquetas de precios o tags",
      "Reabastecer estanterías",
      "Organizar y etiquetar las estanterías de la bodega",
      "Usar pallet jack o carretilla para mover inventario",
      "Desarmar y desechar cajas y empaques",
      "Rotar inventario utilizando FIFO",
      "Procesar y clasificar mercancía dañada o devuelta",
      "Realizar conteos físicos de inventario",
    ],
  },
  {
    n: 8,
    nombre: "Construcción y oficios especializados",
    pista: "Albañiles, drywall, plomería, electricidad, pintura, cerámica.",
    tareas: [
      "Medir y cortar madera con sierra circular o ingletadora",
      "Instalar paneles de drywall",
      "Aplicar compuesto y cinta en juntas de drywall",
      "Instalar baldosas y pisos",
      "Pintar paredes y molduras",
      "Instalar aislamiento",
      "Cablear tomacorrientes o interruptores",
      "Instalar accesorios y conexiones de plomería",
      "Utilizar taladros eléctricos",
      "Mezclar y aplicar concreto o mortero",
    ],
  },
  {
    n: 9,
    nombre: "Almacén y logística",
    pista: "Bodegas, courier, distribuidoras, centros de despacho.",
    tareas: [
      "Recoger productos de estanterías con pick list digital",
      "Empacar y sellar pedidos",
      "Etiquetar y escanear paquetes",
      "Envolver pallets con plástico stretch",
      "Cargar y descargar cajas de camiones o muelles",
      "Apilar y desapilar cajas",
      "Clasificar paquetes por destino o transportadora",
      "Mover mercancía con hand truck o dolly",
      "Recibir y verificar entregas",
      "Operar un pallet jack eléctrico",
    ],
  },
  {
    n: 10,
    nombre: "Fabricación y ensamblaje ligero",
    pista: "Talleres de confección, ensamble, empaque, control de calidad.",
    tareas: [
      "Ensamblar componentes pequeños de múltiples piezas",
      "Insertar y asegurar componentes dentro del packaging",
      "Aplicar etiquetas o stickers a productos terminados",
      "Realizar inspección visual de calidad",
      "Clasificar piezas y colocarlas en recipientes designados",
      "Alimentar máquinas de empaque o fabricación con materia prima",
      "Doblar, cerrar y sellar cajas",
      "Ajustar tornillos con destornillador manual o eléctrico",
      "Colocar productos terminados en cintas o contenedores",
      "Envolver artículos individualmente antes de empacarlos",
    ],
  },
];

/* -------------------------------- GUIONES ------------------------------- */

export type Guion = {
  id: string;
  titulo: string;
  canal: string;
  objetivo: string;
  texto: string;
};

export const GUIONES: Guion[] = [
  {
    id: "b2c-puerta",
    titulo: "B2C · Puerta a puerta / calle (30 segundos)",
    canal: "Presencial",
    objetivo: "Detectar el teléfono en 20 segundos y ganar el derecho a explicar.",
    texto: `Buenas, disculpe que lo moleste un segundo: trabajo con un proyecto remoto que paga en DÓLARES por hora a personas que graban sus tareas de la casa — cocinar, limpiar, doblar ropa.
Antes de explicarte necesito saber una cosa: ¿tu teléfono es iPhone 12 o más nuevo, Samsung S22 o más nuevo, o Pixel 6?
[SI] → Perfecto, ese equipo sirve. ¿Tienes internet de fibra óptica en tu casa?
[SÍ] → Entonces calificas. Te mando por WhatsApp una ficha de 60 segundos y si pasas te enviamos gratis el soporte de cabeza. Se paga $2.00 por hora aprobada hasta 100h; al llegar a 100h sube a $2.50/h las primeras 100h y $3.33/h las extras. ¿Te lo mando ahora?`,
  },
  {
    id: "b2c-wa1",
    titulo: "B2C · Primer WhatsApp (callejo)",
    canal: "WhatsApp",
    objetivo: "Abrir conversación sin parecer cadena.",
    texto: `Hola [NOMBRE], soy [TU NOMBRE] de ByP Solutions (trabajamos con Empowerlink BPO).
Te contacto porque vi que tienes un [MODELO DE TELÉFONO] y estás en [ZONA].

Tenemos un proyecto remoto en Venezuela: grabas con tu teléfono, en primera persona, tus tareas de la casa (cocinar, limpiar, organizar). Esos videos entrenan IA y robots domésticos.

• Pago mensual en dólares por horas aprobadas
• $2.00/h hasta 100 h · $2.50/h al alcanzar 100 h · $3.33/h por hora extra
• El soporte de cabeza lo enviamos gratis
• 100% remoto, desde tu casa
• Sin rostro en cámara

Si quieres, te paso la ficha de preselección (60 segundos) y te digo hoy mismo si calificas. ¿Te la envío?`,
  },
  {
    id: "b2c-seguimiento",
    titulo: "B2C · Seguimiento día 2 (el que cierra)",
    canal: "WhatsApp",
    objetivo: "Reactivar sin rogar.",
    texto: `[NOMBRE], te escribo por el proyecto de grabación POV.
Te cuento algo rápido: el cupo se asigna por orden de ficha aprobada y por disponibilidad de headmounts en tu ciudad.

Si me confirmas dos cosas te dejo tu ficha lista hoy:
1) ¿Tu teléfono es iPhone 12+, S22+ o Pixel 6+?
2) ¿Tienes fibra óptica en casa?

Con eso te agendo verificación y entras a la lista. ¿Sigo adelante?`,
  },
  {
    id: "b2c-referido",
    titulo: "B2C · Pedir referidos (tu multiplicador)",
    canal: "WhatsApp / presencial",
    objetivo: "Que el agente te traiga agentes.",
    texto: `[NOMBRE], una cosa más y te dejo trabajar: pagamos $20 por cada amigo que refieras y que cumpla sus primeras 100 horas.
Solo necesito que tenga iPhone 12+ / S22+ / Pixel 6+ y fibra óptica.
Mándame 2 o 3 nombres hoy y yo hago todo el proceso. Tú solo los presentas.`,
  },
  {
    id: "b2b-entrada",
    titulo: "B2B · Entrada al negocio (pide al dueño)",
    canal: "Presencial",
    objetivo: "Llegar al que firma y clavar el número.",
    texto: `Buenas, ¿el dueño o el encargado está? Soy [TU NOMBRE], de ByP Solutions.
Le pregunto una sola cosa: ¿ustedes aquí hacen [TAREA DEL SECTOR] todos los días?

[Dueño: sí] → Perfecto. Nosotros pagamos $2.50 por cada hora de ese trabajo grabada y aprobada. No cambiamos su operación: se graba lo que sus empleados ya hacen, con la cámara en la cabeza, sin rostros de clientes ni datos suyos.

Usted no compra nada: le facilitamos los teléfonos a modo de comodato y le damos las reglas por escrito.
Si tiene 10 personas haciendo eso a 100 horas al mes, hablamos de $2,500 mensuales para su empresa.

¿Le muestro el cálculo con su número real de empleados? Toma 3 minutos.`,
  },
  {
    id: "b2b-reunion",
    titulo: "B2B · Reunión de 10 minutos (estructura)",
    canal: "Presencial / llamada",
    objetivo: "Salir con un compromiso: conteo de tareas + piloto.",
    texto: `1. DETECTAR (2 min)
"¿Cuántas personas hacen trabajo manual aquí? ¿Qué hacen exactamente, paso a paso?"
Anota las tareas. Compáralas con el catálogo de industrias.

2. NÚMERO (3 min)
"Si cada uno graba 100 horas al mes, son [N] personas × 100 h × $2.50 = $[X] mensuales para usted."
Dilo con su número, no con el ejemplo.

3. QUITAR RIESGO (2 min)
"Se firma qué se graba y qué no. Nada de rostros de clientes, pantallas con datos ni documentos. Los teléfonos van en comodato, sin inversión."

4. PILOTO (2 min)
"Empecemos con 2 o 3 empleados durante 2 semanas. Si las horas aprobadas pagan, escalamos al resto."

5. CIERRE (1 min)
"¿Le parece si el martes estamos con los primeros 3? Solo necesito el conteo de tareas y un espacio con buena luz."`,
  },
  {
    id: "b2b-llamada",
    titulo: "B2B · Llamada fría (45 segundos)",
    canal: "Teléfono",
    objetivo: "Conseguir la visita, no vender por teléfono.",
    texto: `Buenas, ¿hablo con el dueño de [NEGOCIO]?
Soy [TU NOMBRE] de ByP Solutions. Te llamo por una cosa concreta: pagamos $2.50 por hora por el trabajo manual que tu equipo ya hace, grabado en primera persona para entrenar IA.

No es una venta: es un ingreso extra. Tú no compras nada.
¿Prefieres que te lo explique en 3 minutos por WhatsApp o que pase mañana por el negocio y te lo muestro con tus propios números?`,
  },
  {
    id: "b2b-seguimiento",
    titulo: "B2B · Seguimiento con número propio",
    canal: "WhatsApp",
    objetivo: "Volver con datos, no con saludos.",
    texto: `[NOMBRE], quedé de pasarte el cálculo con tus números.
Según lo que me dijiste: [N] personas haciendo [TAREAS].
A 100 horas aprobadas al mes por persona: [N] × 100 h × $2.50 = $[X] mensuales para tu negocio.

Eso es lo que deja de quedar sobre la mesa cada mes que no se graba.
Para arrancar solo necesito: (1) lista de tareas a grabar, (2) cuántas personas entran al piloto, (3) un espacio con buena luz.
¿Arrancamos la semana que viene?`,
  },
];

/* ------------------------------- EXAMEN -------------------------------- */

export type Pregunta = {
  id: string;
  pregunta: string;
  opciones: string[];
  correcta: number;
  porQue: string;
};

export const EXAMEN: Pregunta[] = [
  {
    id: "q1",
    pregunta: "¿Cuánto gana el vendedor por hora aprobada de un agente B2C?",
    opciones: ["$0.15", "$0.50", "$2.00", "$15.00"],
    correcta: 0,
    porQue: "B2C paga $0.15 por hora aprobada de cada agente de tu cartera, mes vencido.",
  },
  {
    id: "q2",
    pregunta: "¿Cuánto gana el vendedor por hora aprobada en B2B (clientes comerciales)?",
    opciones: ["$0.15", "$0.25", "$0.50", "$2.50"],
    correcta: 2,
    porQue: "B2B paga $0.50 por hora aprobada: más del triple que B2C.",
  },
  {
    id: "q3",
    pregunta: "Un negocio con 10 empleados a 100 horas al mes. ¿Cuánto cobra el DUEÑO al mes?",
    opciones: ["$250", "$1,000", "$2,500", "$5,000"],
    correcta: 2,
    porQue: "1,000 horas × $2.50 = $2,500 mensuales para el empresario.",
  },
  {
    id: "q4",
    pregunta: "¿Cuál de estos teléfonos NO califica para el proyecto B2C?",
    opciones: ["iPhone 12", "Samsung Galaxy S22", "Google Pixel 6", "Xiaomi Redmi Note 12"],
    correcta: 3,
    porQue:
      "Solo se aceptan iPhone 12+ (algunos proyectos exigen 13+), Galaxy S22+ y Pixel 6+. El resto es rechazo automático.",
  },
  {
    id: "q5",
    pregunta: "¿Qué se exige al candidato B2C además del teléfono?",
    opciones: [
      "Tener carro propio",
      "Fibra óptica con buena velocidad de subida",
      "Vivir en Caracas",
      "Tener experiencia en programación",
    ],
    correcta: 1,
    porQue: "Fibra óptica con buena subida es filtro duro; ADSL/4G/satelital descarta.",
  },
  {
    id: "q6",
    pregunta: "¿Qué hace que un video NO se pague?",
    opciones: [
      "Grabar en la cocina",
      "Mostrar solo las manos",
      "Aparecer un rostro o el video estar editado",
      "Usar headmount a 45°",
    ],
    correcta: 2,
    porQue:
      "Rostro visible, edición, cámara lenta, video vertical o sostenido con la mano = rechazo automático y sin pago.",
  },
  {
    id: "q7",
    pregunta: "¿Qué significa que tu comisión sea 'mes vencido'?",
    opciones: [
      "Que cobras por adelantado",
      "Que cobras el mes siguiente por las horas aprobadas del mes cerrado",
      "Que solo cobras una vez",
      "Que cobras por entrevista realizada",
    ],
    correcta: 1,
    porQue:
      "Mes vencido: el esfuerzo de este mes se cobra el próximo. Por eso el Mes 1 es de siembra y el Mes 2 es cosecha.",
  },
  {
    id: "q8",
    pregunta: "¿Cuánto cobras tú al mes por 20 agentes B2C con 100 horas aprobadas cada uno?",
    opciones: ["$150", "$300", "$500", "$2,000"],
    correcta: 1,
    porQue: "20 × 100 h = 2,000 horas × $0.15 = $300 mensuales residuales.",
  },
  {
    id: "q9",
    pregunta: "¿Quién recibe la ganancia de las horas grabadas en B2B?",
    opciones: [
      "El empleado que graba",
      "El dueño del negocio",
      "El vendedor se la queda",
      "Se reparte en partes iguales",
    ],
    correcta: 1,
    porQue:
      "El 100% de las horas aprobadas va al dueño. Sé claro con esto para evitar conflictos internos en la empresa.",
  },
  {
    id: "q10",
    pregunta: "¿Qué es un comodato de dispositivos en B2B?",
    opciones: [
      "Una venta de celulares al dueño",
      "Un préstamo de uso de los celulares sin compra",
      "Un alquiler mensual",
      "Un descuento en facturas",
    ],
    correcta: 1,
    porQue:
      "El negocio usa los equipos para grabar sin inversión inicial; la empresa se encarga de la parte técnica.",
  },
  {
    id: "q11",
    pregunta: "Al prospectar B2B, ¿a quién le hablas primero?",
    opciones: [
      "Al empleado nuevo",
      "Al dueño o encargado con poder de decisión",
      "Al vigilante",
      "Al contador",
    ],
    correcta: 1,
    porQue: "El dinero es del dueño. Si no está, agéndate: no pierdas 30 minutos con quien no decide.",
  },
  {
    id: "q12",
    pregunta: "¿Cuál es la mejor forma de abrir con un dueño de taller?",
    opciones: [
      "«¿Le interesa ganar dinero extra?»",
      "«¿Ustedes hacen cambio de aceite todos los días? Porque eso se paga $2.50 la hora grabada.»",
      "«Vendo teléfonos baratos»",
      "«¿Tiene 20 minutos para una encuesta?»",
    ],
    correcta: 1,
    porQue:
      "Ancla el pitch a una tarea visible de SU operación y al número. Específico = credibilidad.",
  },
];
