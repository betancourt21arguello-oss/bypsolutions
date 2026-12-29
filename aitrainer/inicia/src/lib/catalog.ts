export type SectorId =
  | "automotriz"
  | "eventos"
  | "manufactura"
  | "ceramica"
  | "limpieza"
  | "construccion"
  | "agricultura"
  | "hoteleria"
  | "alimentos"
  | "retail"
  | "cuidado-personal"
  | "textil"
  | "reparacion";

export type Activity = {
  id: string;
  name: string;
  description: string;
};

export type Sector = {
  id: SectorId;
  name: string;
  emoji: string;
  short: string;
  activities: Activity[];
};

export const SECTORS: Sector[] = [
  {
    id: "automotriz",
    name: "Automotriz",
    emoji: "🚗",
    short: "Lavado, fluidos y llantas",
    activities: [
      {
        id: "pre-remojo-lavado",
        name: "Pre-remojo y lavado de autos",
        description:
          "Aplicar pre-remojo y lavar el exterior del vehículo con jabón y una manopla o cepillo, luego enjuagar hasta dejarlo limpio.",
      },
      {
        id: "secado-abrillantado",
        name: "Secado y abrillantado manual",
        description:
          "Secar el vehículo lavado con toallas y abrillantar la pintura y el vidrio hasta obtener el brillo deseado.",
      },
      {
        id: "aspirado-interior",
        name: "Aspirado del interior del auto",
        description:
          "Aspirar los asientos, pisos, alfombras y maletero, eliminando la suciedad y residuos.",
      },
      {
        id: "cambio-aceite",
        name: "Cambio de aceite y fluidos",
        description:
          "Drenar el aceite del motor viejo, reemplazar el filtro, rellenar con aceite nuevo y completar otros fluidos.",
      },
      {
        id: "neumaticos",
        name: "Desmontaje y montaje de neumáticos",
        description:
          "Desmontaje de neumáticos usados de llantas y montaje de neumáticos nuevos con la máquina.",
      },
    ],
  },
  {
    id: "eventos",
    name: "Eventos y Producción",
    emoji: "🎪",
    short: "Montaje, cables y sanitización",
    activities: [
      {
        id: "cables-equipos",
        name: "Gestión de cables y equipos",
        description:
          "Tender, conectar y fijar con cinta los cables audiovisuales, luego enrollarlos y guardarlos.",
      },
      {
        id: "sanitizacion-banos-eventos",
        name: "Sanitización de baños en eventos",
        description:
          "Sanitizar los baños y reabastecer los suministros de manera continua durante y después del evento.",
      },
      {
        id: "mesas-sillas",
        name: "Acomodar mesas y sillas para eventos",
        description:
          "Colocar y alinear mesas y sillas según la distribución del evento, y luego apilarlas y guardarlas.",
      },
      {
        id: "escenarios",
        name: "Montaje y desmontaje de escenarios",
        description:
          "Montar y luego desmontar secciones del escenario, tarimas y equipos para un evento.",
      },
    ],
  },
  {
    id: "manufactura",
    name: "Manufactura y Producción",
    emoji: "🏭",
    short: "Línea, ensamble y calidad",
    activities: [
      {
        id: "empaque-paletizado",
        name: "Empaque y paletizado de mercancía",
        description:
          "Empacar productos terminados en cajas, sellarlas y etiquetarlas, y apilar las cajas en tarimas (palets).",
      },
      {
        id: "ensamblaje",
        name: "Ensamblaje de manufactura",
        description:
          "Trabajar en una línea de producción ensamblando productos o componentes finales.",
      },
      {
        id: "operacion-maquinas",
        name: "Operación de máquinas",
        description:
          "Cargar material, operar la máquina durante su ciclo y retirar las piezas terminadas.",
      },
      {
        id: "fabricacion-metal",
        name: "Fabricación de metal",
        description:
          "Cortar, conformar, soldar o ensamblar materiales metálicos para producir piezas específicas.",
      },
      {
        id: "linea-produccion",
        name: "Operación de línea de producción",
        description:
          "Operar una sección de la línea de producción, alimentando materiales y supervisando el proceso.",
      },
      {
        id: "control-calidad",
        name: "Inspección de control de calidad",
        description:
          "Inspeccionar el producto en busca de contaminantes u objetos extraños y retirar los artículos defectuosos.",
      },
      {
        id: "soldadura",
        name: "Soldadura",
        description:
          "Soldadura MIG, TIG o por electrodo de piezas ensambladas fabricadas según el plano.",
      },
      {
        id: "saneamiento-planta",
        name: "Limpieza y saneamiento en planta",
        description:
          "Lavar, enjuagar y desinfectar equipos y superficies al final de un turno, eliminando residuos.",
      },
    ],
  },
  {
    id: "ceramica",
    name: "Cerámica y Artesanía",
    emoji: "🏺",
    short: "Moldes, esmalte y acabado",
    activities: [
      {
        id: "vaciado-moldes",
        name: "Vaciado de moldes de cerámica",
        description:
          "Usar mangueras o baldes para verter la mezcla o pasta cerámica en los moldes; una vez lleno, se deja reposar y desmoldar.",
      },
      {
        id: "esmaltado",
        name: "Esmaltado de cerámica (Glazing)",
        description:
          "Proceso de esmaltado por inmersión donde los trabajadores sumergen piezas de cerámica en esmalte usando herramientas o las manos.",
      },
      {
        id: "acabado-ceramica",
        name: "Limpieza y acabado de piezas de cerámica",
        description:
          "Proceso de acabado con esponja donde se limpian y suavizan las imperfecciones de la superficie.",
      },
      {
        id: "pintura-ceramica",
        name: "Pintura de piezas de cerámica",
        description:
          "Pintura de detalle de distintos modelos de cerámica usando pinceles, aplicando diseños decorativos o funcionales.",
      },
      {
        id: "moldes-ceramica",
        name: "Creación y refinamiento de moldes",
        description:
          "Diseño, fabricación y mantenimiento de moldes usados en la producción cerámica, incluyendo el detallado.",
      },
      {
        id: "recorte-piezas",
        name: "Recorte de piezas",
        description:
          "Recortar el exceso de material de las piezas con herramientas manuales y alisar los bordes.",
      },
    ],
  },
  {
    id: "limpieza",
    name: "Limpieza y Mantenimiento",
    emoji: "🧹",
    short: "Baños, pisos y ventanas",
    activities: [
      {
        id: "banos-reabastecimiento",
        name: "Limpieza y reabastecimiento de baños",
        description:
          "Limpiar y desinfectar los accesorios y superficies del baño, luego reabastecer papel y jabón.",
      },
      {
        id: "alfombras",
        name: "Limpieza profunda de alfombras",
        description:
          "Pre-tratar y limpiar profundamente la alfombra con una máquina extractora, tratando las manchas.",
      },
      {
        id: "bano-profundo",
        name: "Limpieza profunda del baño",
        description:
          "Fregar la tina, el inodoro y el lavabo; reponer los artículos de tocador; pulir los grifos y espejos.",
      },
      {
        id: "vestibulo",
        name: "Limpieza de vestíbulo y áreas comunes",
        description:
          "Limpiar y ordenar el vestíbulo y las áreas comunes, incluyendo aspirar, quitar el polvo y fregar.",
      },
      {
        id: "encerado",
        name: "Encerado de pisos",
        description:
          "Retirar el acabado viejo de los pisos duros, limpiar la superficie y luego aplicar y pulir la cera.",
      },
      {
        id: "ventanas",
        name: "Limpieza de ventanas y vidrios",
        description:
          "Limpiar el vidrio interior y el exterior accesible con limpiador y un jalador, limpiando los bordes.",
      },
      {
        id: "lavanderia-comercial",
        name: "Operación de lavandería comercial",
        description:
          "Cargar, operar y descargar lavadoras y secadoras industriales, seleccionando los ciclos adecuados.",
      },
      {
        id: "drenajes",
        name: "Destape de drenajes y limpieza",
        description:
          "Desatascar drenajes con sonda o hidrojeteadora y limpiar el área de trabajo.",
      },
    ],
  },
  {
    id: "construccion",
    name: "Construcción y Oficios",
    emoji: "🔨",
    short: "Obra, instalaciones y carpintería",
    activities: [
      {
        id: "muebles",
        name: "Ensamblaje y carpintería de muebles",
        description:
          "Cortar y encajar uniones, y fijar los componentes para construir una pieza de mobiliario.",
      },
      {
        id: "oficios-construccion",
        name: "Oficios especializados en construcción",
        description:
          "Trabajo manual de construcción y remodelación en obras. Incluye enmarcado y tareas afines.",
      },
      {
        id: "drywall",
        name: "Instalación de drywall / tablaroca",
        description:
          "Levantar y fijar las placas de drywall, aplicar cinta de juntas y masilla, y lijar las uniones.",
      },
      {
        id: "herrajes",
        name: "Instalación de herrajes",
        description:
          "Instalar bisagras, manijas, correderas y otros herrajes en muebles o gabinetes, alineándolos correctamente.",
      },
      {
        id: "hvac",
        name: "Instalación de equipos HVAC",
        description:
          "Instalar o reemplazar manejadores de aire, condensadores, serpentines y secciones de ductos.",
      },
      {
        id: "grifos-inodoros",
        name: "Instalación de grifos e inodoros",
        description:
          "Instalación o reemplazo de grifos, inodoros, válvulas y calentadores de agua según los estándares.",
      },
      {
        id: "aislamiento",
        name: "Instalación de aislamiento",
        description:
          "Medir, cortar y colocar mantas o planchas de aislamiento en cavidades de paredes, techos o pisos.",
      },
      {
        id: "riego",
        name: "Instalación y reparación de riego",
        description:
          "Tender, conectar y ajustar líneas de riego y emisores, reparando fugas y obstrucciones.",
      },
      {
        id: "tuberias",
        name: "Corte y conexión de tuberías",
        description:
          "Corte y ajuste de tuberías de cobre, PVC o PEX según las dimensiones del plano.",
      },
      {
        id: "calentador",
        name: "Reemplazo del calentador de agua",
        description:
          "Vaciar y desconectar el calentador de agua antiguo y retirarlo, luego instalar y conectar el nuevo.",
      },
      {
        id: "cableado",
        name: "Cableado de enchufes y luminarias",
        description:
          "Conectar y montar tomacorrientes, interruptores o luminarias, realizando y asegurando las conexiones.",
      },
      {
        id: "pintura",
        name: "Pintura y aplicación de sellador",
        description:
          "Preparar las superficies, aplicar sellador, luego pasar el rodillo y el pincel en paredes y techos.",
      },
      {
        id: "lijado",
        name: "Lijado y preparación de superficies",
        description:
          "Lijar superficies de madera progresivamente hasta alisar y retirar el polvo.",
      },
      {
        id: "carpinteria",
        name: "Carpintería",
        description:
          "Construir, dar forma o reparar artículos de madera con las herramientas y técnicas adecuadas.",
      },
      {
        id: "limpieza-obra",
        name: "Limpieza del sitio de construcción",
        description:
          "Barrer y despejar el sitio de trabajo, clasificar escombros y cargar contenedores.",
      },
    ],
  },
  {
    id: "agricultura",
    name: "Agricultura, Ganadería y Exteriores",
    emoji: "🌾",
    short: "Cosecha, crianza y jardín",
    activities: [
      {
        id: "cosecha",
        name: "Cosecha de cultivos",
        description:
          "Recoger los productos maduros a mano, colocarlos con cuidado en cajas o contenedores.",
      },
      {
        id: "siembra",
        name: "Siembra de cultivos",
        description:
          "Sembrar semillas o trasplantar plántulas a mano o con herramientas manuales según las indicaciones.",
      },
      {
        id: "clasificacion-cultivos",
        name: "Clasificación de cultivos",
        description:
          "Clasificar los cultivos cosechados por tamaño, madurez y calidad, eliminando los defectuosos.",
      },
      {
        id: "invernadero",
        name: "Cuidado de invernadero / vivero",
        description:
          "Regar, podar, trasplantar y cuidar plantas en un invernadero o vivero, moviendo y espaciando las plantas.",
      },
      {
        id: "huevos",
        name: "Recolección de huevos",
        description:
          "Recoger los huevos de los nidos, pasarlos por ovoscopio para verificar la calidad, y colocarlos en cartones.",
      },
      {
        id: "alimentacion-animales",
        name: "Alimentación de animales",
        description:
          "Distribuir alimento y rellenar agua para el ganado o los animales en corrales y cercados.",
      },
      {
        id: "paisajismo",
        name: "Paisajismo y mantenimiento",
        description:
          "Trabajo exterior para mantener céspedes, jardines y áreas verdes. Incluye corte de césped y poda.",
      },
    ],
  },
  {
    id: "hoteleria",
    name: "Hotelería y Hospitalidad",
    emoji: "🏨",
    short: "Habitaciones, spa y equipaje",
    activities: [
      {
        id: "habitaciones",
        name: "Limpieza de habitaciones de hotel",
        description:
          "Limpieza y preparación de habitaciones en hoteles o alquileres a corto plazo. Incluye tender las camas.",
      },
      {
        id: "lavanderia-hotel",
        name: "Operaciones de lavandería",
        description:
          "Clasificación, lavado, secado y doblado de ropa de cama y toallas.",
      },
      {
        id: "piscina",
        name: "Mantenimiento del área de piscina",
        description:
          "Limpia la piscina y el área del spa con la red, acomoda el mobiliario y reabastece las toallas.",
      },
      {
        id: "equipaje",
        name: "Manejo de equipaje",
        description:
          "Trasladar y organizar el equipaje de los huéspedes entre la entrada, el depósito y las habitaciones.",
      },
    ],
  },
  {
    id: "alimentos",
    name: "Alimentos y Restaurantes",
    emoji: "🍽️",
    short: "Cocina, loza y empaque",
    activities: [
      {
        id: "empaque-alimentos",
        name: "Empaque y sellado de alimentos",
        description:
          "Llenar, sellar y etiquetar los envases de productos a medida que avanzan por la línea de producción.",
      },
      {
        id: "prep-alimentos",
        name: "Preparación de alimentos previos",
        description:
          "Lavar, pelar, cortar y porcionar ingredientes antes del servicio. Acomodar los ingredientes en la estación.",
      },
      {
        id: "cocina-linea",
        name: "Cocina de línea",
        description:
          "Cocinar los platos del menú a pedido en una línea comercial, trabajando en la estufa o plancha.",
      },
      {
        id: "loza",
        name: "Lavado de loza en restaurante",
        description:
          "Raspar, colocar en canastillas y operar el lavavajillas industrial; lavar a mano las ollas y sartenes.",
      },
      {
        id: "cocina-profunda",
        name: "Limpieza profunda de cocina",
        description:
          "Desengrasar las campanas de ventilación, freidoras y planchas; restregar pisos y desagües.",
      },
      {
        id: "basura-cocina",
        name: "Retiro de basura y reciclaje de cocina",
        description:
          "Recolectar las bolsas llenas de basura y reciclaje de la cocina y estaciones del comedor, y llevarlas al contenedor.",
      },
    ],
  },
  {
    id: "retail",
    name: "Retail, Almacén y Logística",
    emoji: "📦",
    short: "Inventario, picking y carga",
    activities: [
      {
        id: "carritos",
        name: "Recolección de carritos y cestas",
        description:
          "Recolectar y reunir carritos y cestas del estacionamiento y áreas del local, y devolverlos a su lugar.",
      },
      {
        id: "etiquetado-precios",
        name: "Etiquetado de precios",
        description:
          "Aplicar etiquetas de precio a la mercancía y colocar la señalización y las etiquetas de los estantes.",
      },
      {
        id: "reabastecimiento",
        name: "Reabastecimiento y orden de estantes",
        description:
          "Llevar el stock al piso de ventas, llenar los estantes y poner los productos al frente del estante.",
      },
      {
        id: "inventario",
        name: "Conteo cíclico e inventario",
        description:
          "Recorrer los pasillos asignados contando el stock disponible y escaneando artículos o cajas.",
      },
      {
        id: "pedidos",
        name: "Preparación de pedidos",
        description:
          "Recorrer rutas de recolección u operar un montacargas manual para extraer artículos del inventario.",
      },
      {
        id: "empaque-etiquetado",
        name: "Empaque y etiquetado",
        description:
          "Colocar los artículos seleccionados en cajas, aplicar etiquetas de envío y sellar las cajas.",
      },
      {
        id: "recepcion",
        name: "Recepción y descarga de mercancía",
        description:
          "Descargar envíos entrantes de camiones, verificar los manifiestos de entrega y acomodar los productos.",
      },
      {
        id: "carga-camiones",
        name: "Carga de camiones de salida",
        description:
          "Mover palés y cajas preparados hacia los camiones de salida, acomodando y asegurando la carga.",
      },
    ],
  },
  {
    id: "cuidado-personal",
    name: "Cuidado Personal",
    emoji: "💇",
    short: "Cabello, uñas y mascotas",
    activities: [
      {
        id: "manicura",
        name: "Cuidado de uñas y manicura",
        description:
          "Dar forma, limar y pulir las uñas, realizando una manicura o pedicura de principio a fin.",
      },
      {
        id: "mascotas",
        name: "Estética de mascotas",
        description:
          "Bañar, cepillar y acicalar una mascota, luego secarla y limpiar el área de aseo.",
      },
      {
        id: "cabello",
        name: "Corte y peinado de cabello",
        description:
          "Lavar, cortar, peinar o arreglar el cabello usando las herramientas y productos apropiados.",
      },
    ],
  },
  {
    id: "textil",
    name: "Textil y Calzado",
    emoji: "🧵",
    short: "Corte, horma y suela",
    activities: [
      {
        id: "corte-materiales",
        name: "Corte y preparación de materiales",
        description:
          "Extender el cuero o la tela, marcar patrones y cortar piezas a mano o a máquina.",
      },
      {
        id: "zapateria",
        name: "Zapatería",
        description:
          "Construir zapatos a partir de piezas cortadas: montar el corte en la horma, fijar la suela.",
      },
    ],
  },
  {
    id: "reparacion",
    name: "Reparación y Tecnología",
    emoji: "🔧",
    short: "Hardware y pantallas",
    activities: [
      {
        id: "dispositivos",
        name: "Reparación de dispositivos",
        description:
          "Reparar fallas de hardware en computadoras, teléfonos y tablets; incluye reemplazo de pantalla y batería.",
      },
    ],
  },
];

export const SECTOR_MAP = Object.fromEntries(
  SECTORS.map((sector) => [sector.id, sector]),
) as Record<SectorId, Sector>;

export function getSector(id: string | null | undefined) {
  if (!id) return undefined;
  return SECTOR_MAP[id as SectorId];
}

export const TOTAL_ACTIVITIES = SECTORS.reduce(
  (sum, sector) => sum + sector.activities.length,
  0,
);
