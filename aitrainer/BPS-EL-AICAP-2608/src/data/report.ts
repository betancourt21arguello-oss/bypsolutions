export const meta = {
  docTitle: "Informe Final de Planificación y Línea Base del Proyecto",
  standard: "PMBOK® Guide – 7ª Edición",
  project: "Escalamiento Controlado – Operación Venezuela",
  projectSub: "Canal Dual: B2C Individual + B2B Comercial",
  id: "BPS-EL-AICAP-2608",
  sponsor: "EmpowerLink BPO",
  executor: "ByP Solutions",
  date: "22 de agosto de 2026",
  version: "3.0 FINAL CONSOLIDADA",
  classification: "Confidencial / Restringido",
  status: "Emitido para revisión y aprobación del Sponsor",
};

export const docControl = [
  { label: "Documento", value: "Informe Final de Planificación y Línea Base" },
  { label: "Código de proyecto", value: "BPS-EL-AICAP-2608" },
  { label: "Versión", value: "3.0 FINAL CONSOLIDADA" },
  { label: "Fecha de emisión", value: "22 de agosto de 2026" },
  { label: "Elaborado por", value: "PMO – ByP Solutions" },
  { label: "Dirigido a", value: "EmpowerLink BPO (Sponsor)" },
  { label: "Marco metodológico", value: "PMBOK® Guide – 7ª Edición" },
  { label: "Clasificación", value: "Confidencial / Restringido" },
];

export type TocItem = { id: string; num: string; title: string; short: string };

export const toc: TocItem[] = [
  { id: "portada", num: "—", title: "Portada e Índice", short: "Portada" },
  { id: "charter", num: "1", title: "Project Charter (Acta de Constitución)", short: "Project Charter" },
  { id: "procurement", num: "2", title: "Plan de Adquisiciones y Estructura Legal de Pagos", short: "Adquisiciones y Pagos" },
  { id: "risks", num: "3", title: "Registro Integrado de Riesgos", short: "Registro de Riesgos" },
  { id: "raci", num: "4", title: "Matriz RACI de Responsabilidades", short: "Matriz RACI" },
  { id: "incentives", num: "5", title: "Plan de Incentivos Voluntarios (B2C)", short: "Incentivos B2C" },
  { id: "status", num: "6", title: "Reporte de Estado Mensual (Plantilla)", short: "Reporte Mensual" },
];

export const objectives = [
  {
    n: "01",
    title: "Validación Operativa (Gate 0)",
    text: "Validar el flujo técnico, operativo y financiero end-to-end con 20 agentes B2C en un plazo de 30 días calendario.",
    tag: "Día 30",
  },
  {
    n: "02",
    title: "Escalamiento B2C",
    text: "Incrementar la fuerza operativa individual en fases controladas: 20 → 50 → 80 → 100 agentes activos al día 120.",
    tag: "100 agentes",
  },
  {
    n: "03",
    title: "Desarrollo del Canal B2B",
    text: "Documentar 2 casos de éxito liderados por supervisores (Día 60) antes de desplegar hasta 10 vendedores comerciales, alcanzando entre 60 y 100 sitios comerciales activos al día 120.",
    tag: "60–100 sitios",
  },
  {
    n: "04",
    title: "Volumen y Productividad",
    text: "Entregar volumen mensual de horas aprobadas basado en un rendimiento orientativo de 100 h/agente/mes, impulsado por incentivos voluntarios hacia tramos de 120 h–160 h/mes.",
    tag: "100 h/mes",
  },
  {
    n: "05",
    title: "Conformidad Legal Dual",
    text: "Implementar la estructura legal de Mandato de Gestión de Compensación por Datos aceptada por Colombia (Hábeas Data) y Venezuela (practicidad mercantil/laboral) previa al inicio de producción en Gate 1.",
    tag: "CO + VE",
  },
];

export const scopeIn = [
  "Reclutamiento, onboarding y validación técnica local (B2C y B2B).",
  "Estructura de pago consolidado/triangulado B2B (Modelo de Mandato).",
  "Administración del esquema de Comodato de Hardware (celulares + headmounts).",
  "Capacitación técnica bajo la metodología «Minute Data Baker Data».",
  "Custodia de autorizaciones de datos personales (Consent Forms).",
  "Trazabilidad por unidad de hora aprobada / agente / sitio / equipo.",
  "Ejecución del Plan de Incentivos Voluntarios financiado por ByP Solutions.",
];

export const scopeOut = [
  "Definición y modificación de especificaciones técnicas del dato (EmpowerLink).",
  "Revisión final, auditoría técnica y aprobación/rechazo del dato (EmpowerLink).",
  "Adquisición de propiedad de hardware (EmpowerLink mantiene la propiedad legal).",
  "Relación laboral directa con agentes B2C o trabajadores B2B (inexistente).",
];

export const gates = [
  {
    code: "Gate 0",
    day: "Día 30",
    title: "Piloto de Validación",
    items: ["20 agentes B2C activos", "Flujo hardware + pago validado", "Calidad ≥ umbral definido"],
  },
  {
    code: "Gate 1",
    day: "Día 60",
    title: "Blindaje y Pilotos B2B",
    items: ["50 agentes B2C activos", "2 pilotos B2B documentados", "Blindaje legal CO / VE"],
  },
  {
    code: "Gate 2",
    day: "Día 90",
    title: "Despliegue Comercial",
    items: ["60–80 agentes B2C", "2–5 vendedores B2B", "30–50 sitios B2B activos"],
  },
  {
    code: "Gate 3",
    day: "Día 120",
    title: "Línea Base de Operación",
    items: ["80–100 agentes B2C", "Hasta 10 vendedores B2B", "60–100 sitios B2B activos"],
  },
];

export const mandateSteps = [
  {
    n: "1",
    title: "Consentimiento Informado Directo",
    text: "Cada empleado suscribe una autorización individual explícita a favor de EmpowerLink para el procesamiento de sus datos personales.",
  },
  {
    n: "2",
    title: "Subcontrato B2B ByP ↔ Propietario",
    text: "El propietario actúa como responsable de la infraestructura del sitio. El contrato desglosa el pago recibido de ByP en dos rubros diferenciados y auditables.",
    sub: [
      "Rubro A · Fee Empresarial: compensación al propietario por uso de espacio, electricidad, supervisión y custodia del hardware.",
      "Rubro B · Compensación de Datos: monto recibido bajo mandato para su entrega inmediata a los empleados capturadores.",
    ],
  },
  {
    n: "3",
    title: "Exención de Responsabilidad Laboral",
    text: "ByP y EmpowerLink no establecen vínculo de dependencia laboral. La relación entre el propietario y sus empleados se rige por los usos y acuerdos locales de Venezuela.",
  },
];

export type ProcurementOption = {
  code: string;
  name: string;
  mechanism: string;
  viability: string;
  risk: string;
  riskLevel: "high" | "mid" | "low" | "none";
  decision: string;
  state: "rejected" | "unviable" | "approved" | "reserve";
};

export const procurementOptions: ProcurementOption[] = [
  {
    code: "Opción A",
    name: "Pago Consolidado Directo a Dueño",
    mechanism: "ByP paga el 100 % al propietario sin mandato explícito.",
    viability: "Alta",
    risk: "Muy Alto — falta de trazabilidad Hábeas Data (CO)",
    riskLevel: "high",
    decision: "Rechazado",
    state: "rejected",
  },
  {
    code: "Opción B",
    name: "Pago Individual Directo a Empleados",
    mechanism: "EmpowerLink o ByP pagan individualmente a cada empleado.",
    viability: "Nula en VE",
    risk: "Alto — rechazo absoluto de los propietarios",
    riskLevel: "high",
    decision: "Inviable",
    state: "unviable",
  },
  {
    code: "Opción C",
    name: "Mandato de Gestión y Triangulación",
    mechanism: "Contrato de mandato con desglose explícito (infraestructura vs. datos).",
    viability: "Alta",
    risk: "Bajo — mitigado con auditorías y consent forms",
    riskLevel: "low",
    decision: "Aprobado",
    state: "approved",
  },
  {
    code: "Opción D",
    name: "Data as a Service (DaaS)",
    mechanism: "Compra del dato como servicio mercantil B2B al comercio.",
    viability: "Media",
    risk: "Alto — reclasificación del consentimiento",
    riskLevel: "mid",
    decision: "Reserva",
    state: "reserve",
  },
];

export const hardwareRows = [
  {
    element: "Smartphones",
    owner: "EmpowerLink BPO",
    custodian: "Propietario del Comercio (B2B) / Agente (B2C)",
    instrument: "Acta de Comodato + Inventario de Seriales",
    penalty: "Restitución del equipo o descuento sobre facturación consolidada por pérdida o daño malicioso.",
  },
  {
    element: "Headmounts",
    owner: "EmpowerLink BPO",
    custodian: "Propietario del Comercio (B2B) / Agente (B2C)",
    instrument: "Acta de Comodato e Inspección Física",
    penalty: "Reposición obligatoria previa a nueva entrega de insumos.",
  },
];

export const trainingModules = [
  { n: "01", title: "Legal y Privacidad", items: ["Consent Forms", "Términos de comodato"] },
  { n: "02", title: "Montaje de Hardware", items: ["Configuración de teléfono", "Ajuste de headmount"] },
  { n: "03", title: "Captura Minute Data", items: ["Técnica de grabación", "Especificaciones de calidad"] },
  { n: "04", title: "Control de Rechazos", items: ["Criterios de aprobación", "Corrección de errores"] },
  { n: "05", title: "Carga y Reportes", items: ["Sincronización de datos", "Reporte de lotes"] },
  { n: "06", title: "Activación del Sitio", items: ["Emisión de acta aprobada", "Puesta en producción"] },
];

export type Risk = {
  id: string;
  risk: string;
  category: string;
  p: number;
  i: number;
  strategy: string;
  response: string;
  owner: string;
  trigger: string;
};

export const risks: Risk[] = [
  {
    id: "R1",
    risk: "Reclasificación laboral en Venezuela por microgestión",
    category: "Legal-Laboral",
    p: 3,
    i: 3,
    strategy: "Evitar",
    response:
      "Operación 100 % a resultados. Cero cuotas diarias, turnos o sanciones. Contrato mercantil de servicios independientes.",
    owner: "PM (ByP)",
    trigger: "Imposición de horarios o cuotas por parte de supervisores.",
  },
  {
    id: "R2",
    risk: "Retraso o fallo en el suministro de hardware por el Sponsor",
    category: "Operacional",
    p: 3,
    i: 3,
    strategy: "Mitigar",
    response:
      "SLA contractual de entrega con EmpowerLink. Activar capacidad operativa únicamente tras recepción y prueba de equipos.",
    owner: "EmpowerLink",
    trigger: "Desviación > 15 días en cronograma de envíos.",
  },
  {
    id: "R5",
    risk: "Baja calidad de datos derivada de escalamiento acelerado",
    category: "Calidad",
    p: 3,
    i: 3,
    strategy: "Mitigar",
    response:
      "Aplicación estricta de Stage-Gates. Pausa obligatoria del escalamiento si la tasa de rechazo supera el umbral tolerable.",
    owner: "PM (ByP)",
    trigger: "Tasa de rechazo de datos > 12 % en una cohorte.",
  },
  {
    id: "R13",
    risk: "Rechazo de EmpowerLink al modelo de pago B2B triangulado",
    category: "Procurement",
    p: 3,
    i: 3,
    strategy: "Negociar",
    response:
      "Dictamen legal conjunto CO-VE sobre el modelo de Mandato. Presentar Opción C como única vía operativa viable.",
    owner: "PM / Legal",
    trigger: "Objeción formal de la Dirección Jurídica del Sponsor.",
  },
  {
    id: "R15",
    risk: "Captura sin autorizaciones individuales de datos (Hábeas Data)",
    category: "Compliance",
    p: 2,
    i: 3,
    strategy: "Mitigar",
    response:
      "Auditoría obligatoria del 100 % de Consent Forms previo a la activación del sitio. Bloqueo de pago si falta autorización.",
    owner: "Oficial Compliance",
    trigger: "Carga de datos de un sitio sin soporte de consentimiento.",
  },
  {
    id: "R9",
    risk: "Despliegue comercial B2B prematuro sin casos de éxito",
    category: "Comercial",
    p: 2,
    i: 3,
    strategy: "Evitar",
    response:
      "Prohibir contratación de fuerza de ventas hasta documentar y calibrar ≥ 2 pilotos exitosos operados por supervisores.",
    owner: "Director Comercial",
    trigger: "Presión de escalamiento previo a Gate 1.",
  },
  {
    id: "R11",
    risk: "Subutilización de equipos en comodato (ROI negativo)",
    category: "Financiero",
    p: 2,
    i: 3,
    strategy: "Mitigar",
    response:
      "Reasignación de hardware si un sitio o agente no alcanza un promedio mínimo de 60 h/mes tras 30 días de activación.",
    owner: "Ops Lead",
    trigger: "Reporte de utilización de hardware < 60 %.",
  },
  {
    id: "R12",
    risk: "Ambigüedad en la definición contractual de «Hora Aprobada»",
    category: "Financiero",
    p: 2,
    i: 3,
    strategy: "Evitar",
    response:
      "Inclusión de anexo técnico con criterios explícitos de aceptación, ventanas de corrección y plazos de facturación.",
    owner: "EmpowerLink / PM",
    trigger: "Disputa sobre la liquidación del primer lote de horas.",
  },
  {
    id: "R14",
    risk: "Propietario B2B retiene la compensación de sus empleados",
    category: "Financiero",
    p: 2,
    i: 2,
    strategy: "Transferir",
    response:
      "Cláusula de rescisión inmediata en el Subcontrato B2B + canal confidencial de denuncias para capturadores.",
    owner: "Legal / Auditoría",
    trigger: "Reclamo directo o deserción masiva en un sitio B2B.",
  },
  {
    id: "R6",
    risk: "Productividad B2C por debajo del objetivo (baja adopción)",
    category: "Recursos",
    p: 2,
    i: 2,
    strategy: "Mitigar",
    response:
      "Despliegue del Plan de Incentivos Voluntarios de ByP Solutions para impulsar la producción hacia 120 h–160 h/mes.",
    owner: "PM (ByP)",
    trigger: "Promedio de cohorte B2C < 80 h/mes.",
  },
];

export type RaciValue = "R" | "A" | "C" | "I" | "A/R" | "";

export const raciColumns = [
  "EmpowerLink\n(Sponsor)",
  "ByP Solutions\n(PMO / Exec)",
  "Propietario\nB2B",
  "Agente B2C /\nCapturador",
  "Legal\nCO",
  "Legal\nVE",
];

export const raciGroups: {
  phase: string;
  rows: { activity: string; values: RaciValue[] }[];
}[] = [
  {
    phase: "Fase 0 · Iniciación y Legal",
    rows: [
      { activity: "Validar modelo de Mandato de Pago B2B", values: ["A", "C", "I", "I", "R", "C"] },
      { activity: "Suscripción del Acuerdo Marco Principal", values: ["A", "R", "I", "I", "C", "C"] },
      { activity: "Especificaciones Técnicas del Dato", values: ["A/R", "I", "I", "I", "I", "I"] },
    ],
  },
  {
    phase: "Fase 1 · Adquisición y Hardware",
    rows: [
      { activity: "Compra y suministro de hardware", values: ["A/R", "I", "I", "I", "I", "I"] },
      { activity: "Suscripción de Actas de Comodato B2B / B2C", values: ["I", "A", "R", "R", "I", "I"] },
    ],
  },
  {
    phase: "Fase 2 · Capacitación y Despliegue",
    rows: [
      { activity: "Reclutamiento de agentes B2C", values: ["I", "A/R", "I", "I", "I", "I"] },
      { activity: "Formación «Minute Data Baker Data»", values: ["C", "A/R", "C", "C", "I", "I"] },
      { activity: "Recolección de Consent Forms", values: ["I", "A", "R", "R", "C", "I"] },
    ],
  },
  {
    phase: "Fase 3 · Operaciones y Calidad",
    rows: [
      { activity: "Captura de datos en campo", values: ["I", "I", "C", "A/R", "I", "I"] },
      { activity: "Auditoría técnica y aprobación de horas", values: ["A/R", "C", "I", "I", "I", "I"] },
      { activity: "Reporte de estado mensual", values: ["C", "A/R", "I", "I", "I", "I"] },
      { activity: "Decisión de transición de Stage-Gate", values: ["A", "R", "I", "I", "I", "I"] },
    ],
  },
  {
    phase: "Fase 4 · Gestiones Financieras",
    rows: [
      { activity: "Pago por hora aprobada a ByP", values: ["A/R", "I", "I", "I", "I", "I"] },
      { activity: "Dispersión de pago a agentes B2C", values: ["I", "A/R", "I", "C", "I", "I"] },
      { activity: "Pago consolidado y mandato B2B", values: ["I", "A/R", "C", "I", "I", "I"] },
      { activity: "Entrega de compensación a empleados B2B", values: ["I", "I", "A/R", "C", "I", "I"] },
    ],
  },
];

export const incentiveTiers = [
  { level: "Nivel Base", hours: "0 – 99 horas", empowerRate: "USD 2.00 / hora", bypBonus: "Tarifa base estándar · sin bono", calc: "USD 2.00 / hora", accent: "brand" },
  { level: "Nivel Cumplimiento", hours: "100 – 119 horas", empowerRate: "USD 2.50 / hora", bypBonus: "Sin bono de ByP", calc: "USD 2.50 / hora", accent: "brand" },
  { level: "Nivel Destacado", hours: "120 – 139 horas", empowerRate: "USD 2.50 / hora", bypBonus: "+ $[X] · Partner de Calidad", calc: "USD 2.50 / hora + $[X]", accent: "mint" },
  { level: "Nivel Alto Rendimiento", hours: "140 – 159 horas", empowerRate: "USD 2.50 / hora", bypBonus: "+ $[Y] · High Performer", calc: "USD 2.50 / hora + $[Y]", accent: "mint" },
  { level: "Nivel Excelencia", hours: "160+ horas", empowerRate: "USD 2.50 / hora", bypBonus: "+ $[Z] + $[W] · Master Cap", calc: "USD 2.50 / hora + $[Z] + $[W]", accent: "gold" },
];

export const ragDimensions = [
  { dim: "Alcance", note: "Detalle del cumplimiento de WBS y entregables" },
  { dim: "Cronograma", note: "Hitos de cohortes y estado de Stage-Gates" },
  { dim: "Costos / Pagos", note: "Estado de liquidaciones y margen operativo" },
  { dim: "Calidad", note: "Tasa de rechazo de horas acumulada vs. umbral" },
  { dim: "Riesgos", note: "Evolución de riesgos críticos y disparadores activados" },
];

export const kpiB2C = [
  { label: "Agentes activos en el mes", value: "[ # ]", hint: "Meta: [ # target ]" },
  { label: "Total horas capturadas", value: "[ # h ]", hint: "Volumen bruto de captura" },
  { label: "Horas aprobadas por EmpowerLink", value: "[ # h ]", hint: "% Aprobación: [ % ]" },
  { label: "Promedio horas / agente", value: "[ # h ]", hint: "Referencia: 100 h/mes" },
  { label: "Agentes en tramo voluntario ≥ 120 h", value: "[ # ]", hint: "[ % ] de la fuerza B2C" },
];

export const kpiB2B = [
  { label: "Sitios comerciales activos", value: "[ # ]", hint: "Meta: [ # target ]" },
  { label: "Nuevas activaciones certificadas", value: "[ # ]", hint: "Con acta de activación" },
  { label: "Horas aprobadas canal B2B", value: "[ # h ]", hint: "Consolidado por sitio" },
  { label: "Cumplimiento de Consent Forms", value: "100 %", hint: "Obligatorio · no negociable" },
  { label: "Equipos en comodato desplegados", value: "[ # ] / [ # ]", hint: "Celulares / Headmounts" },
];

export const gateChecklist = [
  "Tasa de aprobación de datos ≥ [ % ] definido",
  "Auditoría de autorizaciones de datos al 100 %",
  "Trazabilidad de pagos por Mandato sin incidencias legales",
  "Rendimiento de hardware en comodato dentro de parámetros",
];

export const slides = [
  {
    n: 1,
    title: "Portada",
    kicker: "Apertura",
    bullets: [
      "Escalamiento Controlado — Operación Venezuela BPO",
      "Estrategia de expansión dual (B2C / B2B), gobernanza y mitigación de riesgos",
      "Presentado por ByP Solutions (PMO) para EmpowerLink BPO",
    ],
  },
  {
    n: 2,
    title: "Enfoque de Dirección de Proyectos (PMBOK 7)",
    kicker: "Marco",
    bullets: [
      "Principio guía: escalamiento controlado por cohortes vs. crecimiento abrupto",
      "Mitigación de riesgos como motor operativo: protección del CapEx en equipos",
      "Filosofía: resultados sostenibles a largo plazo mediante gobernanza estricta",
    ],
  },
  {
    n: 3,
    title: "Objetivos Estratégicos y Línea Base",
    kicker: "Objetivos",
    bullets: [
      "Meta 120 días: 100 agentes B2C + 60–100 sitios B2B activos",
      "Criterio de pago: 100 % orientado a horas aprobadas por EmpowerLink",
      "Garantía de calidad: Stage-Gates no negociables en días 30, 60, 90 y 120",
    ],
  },
  {
    n: 4,
    title: "Canal B2B y Resolución Legal de Pagos",
    kicker: "Legal",
    bullets: [
      "Conflicto: Hábeas Data (Colombia) vs. prácticas informales (Venezuela)",
      "Solución: Modelo de Mandato de Gestión de Compensación por Datos",
      "Triangulación: pago consolidado a ByP → fee infraestructura + compensación al titular",
    ],
  },
  {
    n: 5,
    title: "Hardware en Comodato y Capacitación",
    kicker: "Operación",
    bullets: [
      "Propiedad legal: 100 % EmpowerLink BPO — custodia: propietario del comercio",
      "Programa de formación: metodología «Minute Data Baker Data» (6 módulos)",
      "Requisito de activación: certificación técnica + autorizaciones de datos",
    ],
  },
  {
    n: 6,
    title: "Ciclo de Vida y Stage-Gates",
    kicker: "Gobernanza",
    bullets: [
      "Roadmap visual de Fase 0 a Fase 3",
      "Regla de transición: cero avance con desvíos en calidad o pagos",
      "Vendedores desplegados solo tras 2 casos de éxito B2B",
    ],
  },
  {
    n: 7,
    title: "Registro de Riesgos Críticos (Top 5)",
    kicker: "Riesgos",
    bullets: [
      "R1 laboral Venezuela: modelo a resultados sin control horario",
      "R13 rechazo esquema B2B: validación jurídica del Mandato",
      "R5 caída de calidad: detención automática de cohortes",
      "R2 cadena de suministro HW: SLA de entrega previa",
      "R15 Hábeas Data: auditoría al 100 % de Consent Forms",
    ],
  },
  {
    n: 8,
    title: "Plan de Incentivos Voluntarios (B2C)",
    kicker: "Productividad",
    bullets: [
      "Motivación sin subordinación: bonos por tramos (120 h – 160 h+)",
      "Financiamiento: 100 % cubierto por ByP Solutions",
      "Regla legal: cero sanciones a agentes en nivel base",
    ],
  },
  {
    n: 9,
    title: "Matriz de Gobernanza (RACI simplificada)",
    kicker: "Roles",
    bullets: [
      "EmpowerLink: aprobación de datos, propiedad de hardware y pago base",
      "ByP Solutions: operaciones, PMO, reclutamiento, formación y dispersión B2B",
      "Propietario del comercio: custodia de hardware y gestión interna",
    ],
  },
  {
    n: 10,
    title: "Confirmaciones Requeridas para Gate 0",
    kicker: "Cierre",
    bullets: [
      "Lista de bloqueadores contractuales (tarifas, SLA de hardware, hora aprobada)",
      "Aprobación formal del Project Charter y dictámenes legales",
      "Autorización para inicio del piloto con 20 agentes B2C",
    ],
  },
];

export const approvals = [
  {
    n: "01",
    title: "Prevalencia Contractual",
    text: "Confirmación escrita de que el modelo flexible de operaciones acordado para Venezuela prevalece sobre los manuales estándar de BPO.",
  },
  {
    n: "02",
    title: "Estructura Tarifaria Base",
    text: "Confirmación de tarifas por hora aprobada: USD 1.00 (canal B2C individual) y USD 2.00 (canal B2B comercial).",
  },
  {
    n: "03",
    title: "Tarifa de Intermediación y Dispersión B2B",
    text: "Acuerdo sobre la tarifa fija o porcentual asignada a ByP por la administración del esquema de Mandato B2B.",
  },
  {
    n: "04",
    title: "Definición de «Hora Aprobada»",
    text: "Documento anexo con criterios técnicos de aceptación, tolerancias, tiempo máximo de revisión (SLA de EmpowerLink) y calendario de pago.",
  },
  {
    n: "05",
    title: "Política de Hardware",
    text: "Emisión del procedimiento para manejo de pérdidas, robos, daños fortuitos y reposición de equipos en comodato.",
  },
  {
    n: "06",
    title: "Calendario de Cohortes",
    text: "Aprobación formal de las metas de crecimiento por Stage-Gates (días 30, 60, 90 y 120).",
  },
  {
    n: "07",
    title: "Compensación de Activación Comercial",
    text: "Fijación del incentivo o fee por cada sitio B2B prospectado, auditado y activado exitosamente.",
  },
  {
    n: "08",
    title: "Validación Legal del Mandato",
    text: "Dictamen favorable de las firmas legales de Colombia y Venezuela autorizando la estructura contractual de pagos B2B.",
  },
];
