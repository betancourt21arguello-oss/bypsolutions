export type Category = {
  key: string;
  label: string;
  icon: string;
  color: string; // tailwind gradient classes
};

export type Activity = {
  title: string;
  description: string;
  category: string; // Category key
};

export const categories: Category[] = [
  {
    key: "automotriz",
    label: "Automotriz",
    icon: "🚗",
    color: "from-sky-500 to-blue-600",
  },
  {
    key: "eventos",
    label: "Eventos y Producción",
    icon: "🎪",
    color: "from-fuchsia-500 to-purple-600",
  },
  {
    key: "manufactura",
    label: "Manufactura y Producción",
    icon: "🏭",
    color: "from-orange-500 to-amber-600",
  },
  {
    key: "ceramica",
    label: "Cerámica y Artesanía",
    icon: "🏺",
    color: "from-rose-500 to-red-600",
  },
  {
    key: "limpieza",
    label: "Limpieza y Mantenimiento",
    icon: "🧹",
    color: "from-teal-500 to-emerald-600",
  },
  {
    key: "construccion",
    label: "Construcción y Oficios",
    icon: "🔨",
    color: "from-yellow-600 to-amber-700",
  },
  {
    key: "agricultura",
    label: "Agricultura, Ganadería y Exteriores",
    icon: "🌾",
    color: "from-lime-600 to-green-700",
  },
  {
    key: "hoteleria",
    label: "Hotelería y Hospitalidad",
    icon: "🏨",
    color: "from-indigo-500 to-violet-600",
  },
  {
    key: "alimentos",
    label: "Alimentos y Restaurantes",
    icon: "🍽️",
    color: "from-red-500 to-rose-600",
  },
  {
    key: "retail",
    label: "Retail, Almacén y Logística",
    icon: "📦",
    color: "from-cyan-500 to-sky-600",
  },
  {
    key: "cuidado-personal",
    label: "Cuidado Personal",
    icon: "💇",
    color: "from-pink-500 to-fuchsia-600",
  },
  {
    key: "textil",
    label: "Textil y Calzado",
    icon: "🧵",
    color: "from-stone-500 to-neutral-600",
  },
  {
    key: "reparacion",
    label: "Reparación y Tecnología",
    icon: "🔧",
    color: "from-slate-500 to-gray-700",
  },
];

export const activities: Activity[] = [
  {
    title: "Pre-remojo y lavado de autos",
    description:
      "Aplicar pre-remojo y lavar el exterior del vehículo con jabón y una manopla o cepillo, luego enjuagar hasta dejarlo limpio.",
    category: "automotriz",
  },
  {
    title: "Secado y abrillantado manual",
    description:
      "Secar el vehículo lavado con toallas y abrillantar la pintura y el vidrio hasta obtener el brillo deseado.",
    category: "automotriz",
  },
  {
    title: "Aspirado del interior del auto",
    description:
      "Aspirar los asientos, pisos, alfombras y maletero, eliminando la suciedad y residuos.",
    category: "automotriz",
  },
  {
    title: "Cambio de aceite y fluidos",
    description:
      "Drenar el aceite del motor viejo, reemplazar el filtro, rellenar con aceite nuevo y completar otros fluidos.",
    category: "automotriz",
  },
  {
    title: "Desmontaje y montaje de neumáticos",
    description:
      "Desmontaje de neumáticos usados de llantas y montaje de neumáticos nuevos con la máquina.",
    category: "automotriz",
  },
  {
    title: "Gestión de cables y equipos",
    description:
      "Tender, conectar y fijar con cinta los cables audiovisuales, luego enrollarlos y guardarlos.",
    category: "eventos",
  },
  {
    title: "Sanitización de baños en eventos",
    description:
      "Sanitizar los baños y reabastecer los suministros de manera continua durante y después del evento.",
    category: "eventos",
  },
  {
    title: "Acomodar mesas y sillas para eventos",
    description:
      "Colocar y alinear mesas y sillas según la distribución del evento, y luego apilarlas y guardarlas.",
    category: "eventos",
  },
  {
    title: "Montaje y desmontaje de escenarios",
    description:
      "Montar y luego desmontar secciones del escenario, tarimas y equipos para un evento.",
    category: "eventos",
  },
  {
    title: "Empaque y paletizado de mercancía",
    description:
      "Empacar productos terminados en cajas, sellarlas y etiquetarlas, y apilar las cajas en tarimas (palets).",
    category: "manufactura",
  },
  {
    title: "Ensamblaje de manufactura",
    description:
      "Trabajar en una línea de producción ensamblando productos o componentes finales.",
    category: "manufactura",
  },
  {
    title: "Operación de máquinas",
    description:
      "Cargar material, operar la máquina durante su ciclo y retirar las piezas terminadas.",
    category: "manufactura",
  },
  {
    title: "Fabricación de metal",
    description:
      "Cortar, conformar, soldar o ensamblar materiales metálicos para producir piezas específicas.",
    category: "manufactura",
  },
  {
    title: "Operación de línea de producción",
    description:
      "Operar una sección de la línea de producción, alimentando materiales y supervisando el proceso.",
    category: "manufactura",
  },
  {
    title: "Inspección de control de calidad",
    description:
      "Inspeccionar el producto en busca de contaminantes u objetos extraños y retirar los artículos defectuosos.",
    category: "manufactura",
  },
  {
    title: "Soldadura",
    description:
      "Soldadura MIG, TIG o por electrodo de piezas ensambladas fabricadas según el plano.",
    category: "manufactura",
  },
  {
    title: "Limpieza y saneamiento en planta",
    description:
      "Lavar, enjuagar y desinfectar equipos y superficies al final de un turno, eliminando residuos.",
    category: "manufactura",
  },
  {
    title: "Vaciado de moldes de cerámica",
    description:
      "Usar mangueras o baldes para verter la mezcla o pasta cerámica en los moldes; una vez lleno, se deja reposar y desmoldar.",
    category: "ceramica",
  },
  {
    title: "Esmaltado de cerámica (Glazing)",
    description:
      "Proceso de esmaltado por inmersión donde los trabajadores sumergen piezas de cerámica en esmalte usando herramientas o las manos.",
    category: "ceramica",
  },
  {
    title: "Limpieza y acabado de piezas de cerámica",
    description:
      "Proceso de acabado con esponja donde se limpian y suavizan las imperfecciones de la superficie.",
    category: "ceramica",
  },
  {
    title: "Pintura de piezas de cerámica",
    description:
      "Pintura de detalle de distintos modelos de cerámica usando pinceles, aplicando diseños decorativos o funcionales.",
    category: "ceramica",
  },
  {
    title: "Creación y refinamiento de moldes",
    description:
      "Diseño, fabricación y mantenimiento de moldes usados en la producción cerámica, incluyendo el detallado.",
    category: "ceramica",
  },
  {
    title: "Recorte de piezas",
    description:
      "Recortar el exceso de material de las piezas con herramientas manuales y alisar los bordes.",
    category: "ceramica",
  },
  {
    title: "Limpieza y reabastecimiento de baños",
    description:
      "Limpiar y desinfectar los accesorios y superficies del baño, luego reabastecer papel y jabón.",
    category: "limpieza",
  },
  {
    title: "Limpieza profunda de alfombras",
    description:
      "Pre-tratar y limpiar profundamente la alfombra con una máquina extractora, tratando las manchas.",
    category: "limpieza",
  },
  {
    title: "Limpieza profunda del baño",
    description:
      "Fregar la tina, el inodoro y el lavabo; reponer los artículos de tocador; pulir los grifos y espejos.",
    category: "limpieza",
  },
  {
    title: "Limpieza de vestíbulo y áreas comunes",
    description:
      "Limpiar y ordenar el vestíbulo y las áreas comunes, incluyendo aspirar, quitar el polvo y fregar.",
    category: "limpieza",
  },
  {
    title: "Encerado de pisos",
    description:
      "Retirar el acabado viejo de los pisos duros, limpiar la superficie y luego aplicar y pulir la cera.",
    category: "limpieza",
  },
  {
    title: "Limpieza de ventanas y vidrios",
    description:
      "Limpiar el vidrio interior y el exterior accesible con limpiador y un jalador, limpiando los bordes.",
    category: "limpieza",
  },
  {
    title: "Operación de lavandería comercial",
    description:
      "Cargar, operar y descargar lavadoras y secadoras industriales, seleccionando los ciclos adecuados.",
    category: "limpieza",
  },
  {
    title: "Destape de drenajes y limpieza",
    description:
      "Desatascar drenajes con sonda o hidrojeteadora y limpiar el área de trabajo.",
    category: "limpieza",
  },
  {
    title: "Ensamblaje y carpintería de muebles",
    description:
      "Cortar y encajar uniones, y fijar los componentes para construir una pieza de mobiliario.",
    category: "construccion",
  },
  {
    title: "Oficios especializados en construcción",
    description:
      "Trabajo manual de construcción y remodelación en obras. Incluye enmarcado y tareas afines.",
    category: "construccion",
  },
  {
    title: "Instalación de drywall / tablaroca",
    description:
      "Levantar y fijar las placas de drywall, aplicar cinta de juntas y masilla, y lijar las uniones.",
    category: "construccion",
  },
  {
    title: "Instalación de herrajes",
    description:
      "Instalar bisagras, manijas, correderas y otros herrajes en muebles o gabinetes, alineándolos correctamente.",
    category: "construccion",
  },
  {
    title: "Instalación de equipos HVAC",
    description:
      "Instalar o reemplazar manejadores de aire, condensadores, serpentines y secciones de ductos.",
    category: "construccion",
  },
  {
    title: "Instalación de grifos e inodoros",
    description:
      "Instalación o reemplazo de grifos, inodoros, válvulas y calentadores de agua según los estándares.",
    category: "construccion",
  },
  {
    title: "Instalación de aislamiento",
    description:
      "Medir, cortar y colocar mantas o planchas de aislamiento en cavidades de paredes, techos o pisos.",
    category: "construccion",
  },
  {
    title: "Instalación y reparación de riego",
    description:
      "Tender, conectar y ajustar líneas de riego y emisores, reparando fugas y obstrucciones.",
    category: "construccion",
  },
  {
    title: "Corte y conexión de tuberías",
    description:
      "Corte y ajuste de tuberías de cobre, PVC o PEX según las dimensiones del plano.",
    category: "construccion",
  },
  {
    title: "Reemplazo del calentador de agua",
    description:
      "Vaciar y desconectar el calentador de agua antiguo y retirarlo, luego instalar y conectar el nuevo.",
    category: "construccion",
  },
  {
    title: "Cableado de enchufes y luminarias",
    description:
      "Conectar y montar tomacorrientes, interruptores o luminarias, realizando y asegurando las conexiones.",
    category: "construccion",
  },
  {
    title: "Pintura y aplicación de sellador",
    description:
      "Preparar las superficies, aplicar sellador, luego pasar el rodillo y el pincel en paredes y techos.",
    category: "construccion",
  },
  {
    title: "Lijado y preparación de superficies",
    description:
      "Lijar superficies de madera progresivamente hasta alisar y retirar el polvo.",
    category: "construccion",
  },
  {
    title: "Carpintería",
    description:
      "Construir, dar forma o reparar artículos de madera con las herramientas y técnicas adecuadas.",
    category: "construccion",
  },
  {
    title: "Limpieza del sitio de construcción",
    description:
      "Barrer y despejar el sitio de trabajo, clasificar escombros y cargar contenedores.",
    category: "construccion",
  },
  {
    title: "Cosecha de cultivos",
    description:
      "Recoger los productos maduros a mano, colocarlos con cuidado en cajas o contenedores.",
    category: "agricultura",
  },
  {
    title: "Siembra de cultivos",
    description:
      "Sembrar semillas o trasplantar plántulas a mano o con herramientas manuales según las indicaciones.",
    category: "agricultura",
  },
  {
    title: "Clasificación de cultivos",
    description:
      "Clasificar los cultivos cosechados por tamaño, madurez y calidad, eliminando los defectuosos.",
    category: "agricultura",
  },
  {
    title: "Cuidado de invernadero / vivero",
    description:
      "Regar, podar, trasplantar y cuidar plantas en un invernadero o vivero, moviendo y espaciando las plantas.",
    category: "agricultura",
  },
  {
    title: "Recolección de huevos",
    description:
      "Recoger los huevos de los nidos, pasarlos por ovoscopio para verificar la calidad, y colocarlos en cartones.",
    category: "agricultura",
  },
  {
    title: "Alimentación de animales",
    description:
      "Distribuir alimento y rellenar agua para el ganado o los animales en corrales y cercados.",
    category: "agricultura",
  },
  {
    title: "Paisajismo y mantenimiento",
    description:
      "Trabajo exterior para mantener céspedes, jardines y áreas verdes. Incluye corte de césped y poda.",
    category: "agricultura",
  },
  {
    title: "Limpieza de habitaciones de hotel",
    description:
      "Limpieza y preparación de habitaciones en hoteles o alquileres a corto plazo. Incluye tender las camas.",
    category: "hoteleria",
  },
  {
    title: "Operaciones de lavandería",
    description:
      "Clasificación, lavado, secado y doblado de ropa de cama y toallas.",
    category: "hoteleria",
  },
  {
    title: "Mantenimiento del área de piscina",
    description:
      "Limpia la piscina y el área del spa con la red, acomoda el mobiliario y reabastece las toallas.",
    category: "hoteleria",
  },
  {
    title: "Manejo de equipaje",
    description:
      "Trasladar y organizar el equipaje de los huéspedes entre la entrada, el depósito y las habitaciones.",
    category: "hoteleria",
  },
  {
    title: "Empaque y sellado de alimentos",
    description:
      "Llenar, sellar y etiquetar los envases de productos a medida que avanzan por la línea de producción.",
    category: "alimentos",
  },
  {
    title: "Preparación de alimentos previos",
    description:
      "Lavar, pelar, cortar y porcionar ingredientes antes del servicio. Acomodar los ingredientes en la estación.",
    category: "alimentos",
  },
  {
    title: "Cocina de línea",
    description:
      "Cocinar los platos del menú a pedido en una línea comercial, trabajando en la estufa o plancha.",
    category: "alimentos",
  },
  {
    title: "Lavado de loza en restaurante",
    description:
      "Raspar, colocar en canastillas y operar el lavavajillas industrial; lavar a mano las ollas y sartenes.",
    category: "alimentos",
  },
  {
    title: "Limpieza profunda de cocina",
    description:
      "Desengrasar las campanas de ventilación, freidoras y planchas; restregar pisos y desagües.",
    category: "alimentos",
  },
  {
    title: "Retiro de basura y reciclaje de cocina",
    description:
      "Recolectar las bolsas llenas de basura y reciclaje de la cocina y estaciones del comedor, y llevarlas al contenedor.",
    category: "alimentos",
  },
  {
    title: "Recolección de carritos y cestas",
    description:
      "Recolectar y reunir carritos y cestas del estacionamiento y áreas del local, y devolverlos a su lugar.",
    category: "retail",
  },
  {
    title: "Etiquetado de precios",
    description:
      "Aplicar etiquetas de precio a la mercancía y colocar la señalización y las etiquetas de los estantes.",
    category: "retail",
  },
  {
    title: "Reabastecimiento y orden de estantes",
    description:
      "Llevar el stock al piso de ventas, llenar los estantes y poner los productos al frente del estante.",
    category: "retail",
  },
  {
    title: "Conteo cíclico e inventario",
    description:
      "Recorrer los pasillos asignados contando el stock disponible y escaneando artículos o cajas.",
    category: "retail",
  },
  {
    title: "Preparación de pedidos",
    description:
      "Recorrer rutas de recolección u operar un montacargas manual para extraer artículos del inventario.",
    category: "retail",
  },
  {
    title: "Empaque y etiquetado",
    description:
      "Colocar los artículos seleccionados en cajas, aplicar etiquetas de envío y sellar las cajas.",
    category: "retail",
  },
  {
    title: "Recepción y descarga de mercancía",
    description:
      "Descargar envíos entrantes de camiones, verificar los manifiestos de entrega y acomodar los productos.",
    category: "retail",
  },
  {
    title: "Carga de camiones de salida",
    description:
      "Mover palés y cajas preparados hacia los camiones de salida, acomodando y asegurando la carga.",
    category: "retail",
  },
  {
    title: "Cuidado de uñas y manicura",
    description:
      "Dar forma, limar y pulir las uñas, realizando una manicura o pedicura de principio a fin.",
    category: "cuidado-personal",
  },
  {
    title: "Estética de mascotas",
    description:
      "Bañar, cepillar y acicalar una mascota, luego secarla y limpiar el área de aseo.",
    category: "cuidado-personal",
  },
  {
    title: "Corte y peinado de cabello",
    description:
      "Lavar, cortar, peinar o arreglar el cabello usando las herramientas y productos apropiados.",
    category: "cuidado-personal",
  },
  {
    title: "Corte y preparación de materiales",
    description:
      "Extender el cuero o la tela, marcar patrones y cortar piezas a mano o a máquina.",
    category: "textil",
  },
  {
    title: "Zapatería",
    description:
      "Construir zapatos a partir de piezas cortadas: montar el corte en la horma, fijar la suela.",
    category: "textil",
  },
  {
    title: "Reparación de dispositivos",
    description:
      "Reparar fallas de hardware en computadoras, teléfonos y tablets; incluye reemplazo de pantalla y batería.",
    category: "reparacion",
  },
];
