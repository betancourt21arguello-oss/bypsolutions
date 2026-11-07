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
    title: "Desarrollo Orgánico del Canal B2B",
    text: "Desarrollar progresivamente el canal B2B mediante incorporación orgánica y controlada de sitios comerciales, sin establecer cuotas mensuales rígidas de adquisición. El ritmo de incorporación estará determinado por la disponibilidad real de establecimientos elegibles, validación jurídica, capacidad operativa y calidad de los datos.",
    tag: "Orgánico",
  },
  {
    n: "04",
    title: "Capacidad Productiva por Unidad de Captura",
    text: "Gestionar la operación con un objetivo productivo orientativo de aproximadamente 100 horas aprobadas por unidad de captura activa (1 celular + 1 headmount), como referencia de capacidad productiva para unidades activas, sujeto a disponibilidad de actividad elegible, continuidad operativa, calidad y aprobación del dato por EmpowerLink. Cada sitio comercial podrá albergar múltiples unidades de captura, sujeto a aprobación y disponibilidad de hardware por parte del Sponsor.",
    tag: "~100 h/unidad",
  },
  {
    n: "05",
    title: "Conformidad Legal Dual",
    text: "Implementar la estructura legal de Pago Escindido (Bifurcado) aceptada por Colombia (Hábeas Data) y Venezuela (practicidad mercantil/laboral) previa al inicio de producción en Gate 1.",
    tag: "CO + VE",
  },
];

export const scopeIn = [
  "Reclutamiento, onboarding y validación técnica local (B2C y B2B).",
  "Estructura de pago escindido/bifurcado B2B (Modelo de Pago Escindido).",
  "Administración del esquema de Comodato de Hardware (celulares + headmounts).",
  "Múltiples unidades de captura por sitio comercial (1 comercio = 1 o más celulares/headmounts).",
  "Capacitación técnica bajo la metodología «Minute Data Baker Data».",
  "Custodia de autorizaciones de datos personales (Consent Forms).",
  "Trazabilidad por unidad de hora aprobada / agente / sitio / equipo.",
  "Ejecución del Plan de Incentivos Voluntarios financiado por ByP Solutions.",
  "Dispersión directa de compensación a empleados/capturadores B2B por parte de ByP.",
];

export const scopeOut = [
  "Definición y modificación de especificaciones técnicas del dato (EmpowerLink).",
  "Revisión final, auditoría técnica y aprobación/rechazo del dato (EmpowerLink).",
  "Adquisición de propiedad de hardware (EmpowerLink mantiene la propiedad legal).",
  "Relación laboral directa con agentes B2C o trabajadores B2B (inexistente).",
  "Cuota mensual rígida de adquisición de comercios B2B (no aplicable).",
];

export const bypControls = [
  "Reclutamiento y selección de agentes y validadores.",
  "Validación técnica y documental de cada sitio.",
  "Capacitación y certificación «Minute Data Baker Data».",
  "Activación de sitios y agentes.",
  "Supervisión y control de calidad del dato.",
  "Administración del hardware en comodato.",
  "Utilización y trazabilidad de equipos.",
  "Producción mensual por unidad de captura.",
];

export const bypNoControls = [
  "Cuántos comercios aceptan participar.",
  "Cuándo un propietario acepta incorporarse.",
  "Tiempo de negociación con cada establecimiento.",
  "Condiciones particulares de cada comercio.",
  "Disponibilidad de trabajadores en cada sitio.",
  "Entorno regulatorio local.",
  "Riesgo reputacional de captación masiva.",
  "Velocidad sostenible de expansión en el mercado.",
];

export const hardwareCapacity = [
  { units: "1", hours: "~100 h/mes" },
  { units: "5", hours: "~500 h/mes" },
  { units: "10", hours: "~1.000 h/mes" },
  { units: "20", hours: "~2.000 h/mes" },
  { units: "50", hours: "~5.000 h/mes" },
  { units: "100", hours: "~10.000 h/mes" },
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
    items: ["50 agentes B2C activos", "≥ 2 pilotos B2B documentados", "Blindaje legal CO / VE"],
  },
  {
    code: "Gate 2",
    day: "Día 90",
    title: "Expansión Orgánica",
    items: ["60–80 agentes B2C", "Expansión orgánica B2B", "Hardware como unidad de capacidad"],
  },
  {
    code: "Gate 3",
    day: "Día 120",
    title: "Línea Base de Operación",
    items: ["Hasta 100 agentes B2C", "Crecimiento B2B según mercado", "Capacidad productiva validada"],
  },
];

export const paymentSteps = [
  {
    n: "1",
    title: "EmpowerLink paga directamente a agentes B2C y propietarios B2B",
    text: "EmpowerLink realiza el pago base directamente: a cada agente B2C por horas aprobadas, y al propietario B2B por concepto de fee de locación, custodia de hardware y supervisión del sitio.",
  },
  {
    n: "2",
    title: "ByP Solutions dispersa compensación directamente a empleados/capturadores B2B",
    text: "ByP Solutions recibe de EmpowerLink el componente de compensación por datos correspondiente a cada capturador, y lo transfiere directamente a la cuenta personal del empleado (vía Pago Móvil, transferencia bancaria o cripto). El propietario nunca toca ni intermedia el dinero del trabajador.",
  },
  {
    n: "3",
    title: "ByP Solutions dispersa bonos voluntarios a agentes B2C",
    text: "Los bonos voluntarios por tramos de productividad (Nivel Destacado en adelante) son pagados directamente por ByP Solutions a cada agente B2C que los alcance, sin intermediarios.",
  },
  {
    n: "4",
    title: "Separación total de flujos · El propietario nunca toca el dinero del empleado",
    text: "El Modelo de Pago Escindido garantiza trazabilidad individual bajo Hábeas Data (Colombia) y elimina el riesgo de que el propietario retenga la compensación de sus trabajadores. Cada capturador recibe su pago en cuenta propia.",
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
    mechanism: "ByP paga el 100 % al propietario sin desglose ni dispersión al trabajador.",
    viability: "Alta",
    risk: "Muy Alto — falta de trazabilidad Hábeas Data (CO)",
    riskLevel: "high",
    decision: "Rechazado",
    state: "rejected",
  },
  {
    code: "Opción B",
    name: "Pago Individual Directo de EmpowerLink a Empleados",
    mechanism: "EmpowerLink paga individualmente a cada empleado B2B.",
    viability: "Baja en VE",
    risk: "Alto — rechazo absoluto de los propietarios",
    riskLevel: "high",
    decision: "Inviable",
    state: "unviable",
  },
  {
    code: "Opción C",
    name: "Pago Escindido (Bifurcado)",
    mechanism: "EmpowerLink paga al propietario (fee locación). ByP paga directamente al empleado (compensación por datos). Flujos separados; el dueño nunca toca el dinero del trabajador.",
    viability: "Alta",
    risk: "Bajo — trazabilidad Hábeas Data completa y separación de flujos",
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
    risk: "Rechazo de EmpowerLink al modelo de pago B2B bifurcado",
    category: "Procurement",
    p: 2,
    i: 3,
    strategy: "Negociar",
    response:
      "Dictamen legal conjunto CO-VE sobre el Modelo de Pago Escindido. Presentar Opción C como la única que garantiza trazabilidad individual Hábeas Data y elimina el riesgo de retención de pagos por el propietario.",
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
    risk: "Despliegue B2B prematuro sin validación completa del modelo",
    category: "Comercial",
    p: 2,
    i: 3,
    strategy: "Evitar",
    response:
      "Prohibir expansión B2B hasta documentar y calibrar ≥ 2 pilotos exitosos. El canal B2B crece orgánicamente, sin cuotas de adquisición ni fuerza comercial masiva.",
    owner: "PM (ByP)",
    trigger: "Presión de escalamiento B2B previo a Gate 1.",
  },
  {
    id: "R11",
    risk: "Subutilización de equipos en comodato (ROI negativo)",
    category: "Financiero",
    p: 2,
    i: 3,
    strategy: "Mitigar",
    response:
      "Protocolo de tres niveles: ≥ 100 h/mes → Objetivo operativo (sin acción). 60–99 h/mes → Zona de revisión: análisis de causa raíz y optimización. < 60 h/mes → Zona de reasignación: reubicación del hardware a otro agente o sitio con capacidad productiva demostrada.",
    owner: "Ops Lead",
    trigger: "Reporte mensual de utilización por unidad de captura.",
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
    p: 1,
    i: 2,
    strategy: "Evitar",
    response:
      "Modelo de Pago Escindido: ByP paga directamente al empleado en cuenta propia. El propietario nunca intermediar el flujo de compensación por datos. Riesgo residual mínimo.",
    owner: "ByP Solutions",
    trigger: "Reclamo directo o deserción masiva en un sitio B2B (riesgo residual).",
  },
  {
    id: "R6",
    risk: "Productividad B2C por debajo del orientativo (~100 h/unidad/mes)",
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
      { activity: "Validar modelo de Pago Escindido B2B", values: ["A", "C", "I", "I", "R", "C"] },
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
      { activity: "Pago por hora aprobada a agentes B2C (EmpowerLink)", values: ["A/R", "I", "I", "C", "I", "I"] },
      { activity: "Pago de fee de locación a propietario B2B (EmpowerLink)", values: ["A/R", "I", "C", "I", "I", "I"] },
      { activity: "Dispersión de compensación a capturadores B2B (ByP)", values: ["I", "A/R", "I", "C", "I", "I"] },
      { activity: "Dispersión de bonos voluntarios B2C (ByP)", values: ["I", "A/R", "I", "C", "I", "I"] },
    ],
  },
];

export const incentiveTiers = [
  { level: "Nivel Base", hours: "0 – 99 horas", empowerRate: "USD 2.50 / hora", bypBonus: "Tarifa base · sin bono", calc: "USD 2.50 / hora", accent: "brand" },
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
  { label: "Promedio horas / agente", value: "[ # h ]", hint: "Referencia orientativa: ~100 h/mes" },
  { label: "Agentes en tramo voluntario ≥ 120 h", value: "[ # ]", hint: "[ % ] de la fuerza B2C" },
];

export const kpiB2B = [
  { label: "Sitios comerciales activos", value: "[ # ]", hint: "Crecimiento orgánico · sin cuota" },
  { label: "Nuevas activaciones certificadas", value: "[ # ]", hint: "Con acta de activación" },
  { label: "Unidades de captura B2B activas", value: "[ # ]", hint: "Celulares + headmounts desplegados" },
  { label: "Horas aprobadas canal B2B", value: "[ # h ]", hint: "Consolidado por unidad de captura" },
  { label: "Cumplimiento de Consent Forms", value: "100 %", hint: "Obligatorio · no negociable" },
];

export const gateChecklist = [
  "Tasa de aprobación de datos ≥ [ % ] definido",
  "Auditoría de autorizaciones de datos al 100 %",
  "Trazabilidad de pagos por Pago Escindido sin incidencias legales",
  "Rendimiento de hardware en comodato dentro de parámetros",
];
