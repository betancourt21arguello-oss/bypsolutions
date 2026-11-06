import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  ArrowRight,
  Loader2,
  CheckCircle2,
  Sparkles,
  Building2,
  Users,
  Gauge,
  Target,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { fetchMatchedCandidates, type MatchedCandidate } from '../utils/supabase';

type Lang = 'en' | 'es';
type View = 'quiz-intro' | 'quiz-step' | 'loading' | 'results';
type Tier = 'Starter' | 'Growth' | 'Scale';

interface Props {
  lang: Lang;
  setLang: (l: Lang) => void;
  onClose: () => void;
}

// ---------- Department engine ----------
type DeptKey = 'revenue' | 'exec' | 'ops' | 'tech' | 'finance' | 'cs' | 'growth' | 'creative' | 'data' | 'community' | 'compliance' | 'faith';

const DEPT_NAMES: Record<DeptKey, { en: string; es: string }> = {
  revenue: { en: 'Revenue Department', es: 'Revenue Department' },
  exec: { en: 'Executive Office', es: 'Executive Office' },
  ops: { en: 'Operations Department', es: 'Operations Department' },
  tech: { en: 'Technology', es: 'Technology' },
  finance: { en: 'Finance Department', es: 'Finance Department' },
  cs: { en: 'Customer Success', es: 'Customer Success' },
  growth: { en: 'Growth Department', es: 'Growth Department' },
  creative: { en: 'Creative Studio', es: 'Creative Studio' },
  data: { en: 'Data & Automation', es: 'Data & Automation' },
  community: { en: 'Community Department', es: 'Community Department' },
  compliance: { en: 'Compliance Department', es: 'Compliance Department' },
  faith: { en: 'Faith Operations', es: 'Faith Operations' },
};

// Tie-break hierarchy: earlier index wins ties
const DEPT_HIERARCHY: DeptKey[] = ['revenue', 'exec', 'ops', 'tech', 'finance', 'cs', 'growth', 'creative', 'data', 'community', 'compliance', 'faith'];

interface QOption {
  en: string;
  es: string;
  points: number; // deduction (negative) or 0
  votes: Partial<Record<DeptKey, number>>;
  tag?: string;
}

interface Question {
  id: string;
  block: 'A' | 'B';
  en: { q: string; hint: string };
  es: { q: string; hint: string };
  options: QOption[];
}

const QUESTIONS: Question[] = [
  {
    id: 'q1', block: 'A',
    es: { q: 'Cuando miras tu negocio hoy, ¿qué sientes que te está frenando más?', hint: 'El cuello de botella del fundador' },
    en: { q: 'When you look at your business today, what is holding you back the most?', hint: "The founder's bottleneck" },
    options: [
      { es: 'Estoy atrapado en tareas, inbox y coordinación diaria.', en: "I'm trapped in tasks, inbox and daily coordination.", points: -20, votes: { exec: 1, ops: 0.5 } },
      { es: 'Todo depende de mí; si me desconecto, el negocio se frena.', en: 'Everything depends on me; if I disconnect, the business stops.', points: -20, votes: { ops: 1 } },
      { es: 'No tengo suficiente pipeline o ventas predecibles.', en: "I don't have enough pipeline or predictable sales.", points: -20, votes: { revenue: 1 } },
      { es: 'Mi operación fluye, pero busco escalar y optimizar.', en: 'My operation flows, but I want to scale and optimize.', points: 0, votes: { growth: 0.5 } },
    ],
  },
  {
    id: 'q2', block: 'A',
    es: { q: '¿Cuál es la realidad de tu generación de ingresos y demanda actual?', hint: 'El dolor de los ingresos' },
    en: { q: 'What is the reality of your current revenue and demand generation?', hint: 'The revenue pain' },
    options: [
      { es: 'Tengo leads, pero no hay seguimiento consistente y se enfrían.', en: 'I have leads, but no consistent follow-up and they go cold.', points: -20, votes: { revenue: 1 } },
      { es: 'No estoy generando suficiente volumen de demanda.', en: "I'm not generating enough demand volume.", points: -20, votes: { growth: 1 } },
      { es: 'Nuestro contenido y marca visual no convierten o se ven amateur.', en: "Our content and visual brand don't convert or look amateur.", points: -10, votes: { creative: 1 } },
      { es: 'Mis ingresos y flujos de leads son estables y predecibles.', en: 'My revenue and lead flow are stable and predictable.', points: 0, votes: {} },
    ],
  },
  {
    id: 'q3', block: 'A',
    es: { q: 'Después de cerrar un cliente o contrato… ¿qué ocurre realmente?', hint: 'El abismo post-venta' },
    en: { q: 'After closing a client or contract… what actually happens?', hint: 'The post-sale abyss' },
    options: [
      { es: 'El onboarding es desordenado y genera quejas o fricción.', en: 'Onboarding is messy and generates complaints or friction.', points: -20, votes: { cs: 1 } },
      { es: 'Cobrar facturas, conciliar pagos y gestionar tesorería es un caos.', en: 'Collecting invoices, reconciling payments and managing treasury is chaos.', points: -20, votes: { finance: 1 } },
      { es: 'No tengo claridad sobre métricas de retención o churn.', en: "I don't have clarity on retention or churn metrics.", points: -10, votes: { data: 1 } },
      { es: 'La retención y experiencia de nuestros clientes es sólida.', en: 'Our client retention and experience is solid.', points: 0, votes: {} },
    ],
  },
  {
    id: 'q4', block: 'A',
    es: { q: '¿Cómo se siente tu operación de equipo en el día a día?', hint: 'La operación interna' },
    en: { q: 'How does your team operation feel day to day?', hint: 'The internal operation' },
    options: [
      { es: 'Caótica, todo es urgente y vivimos apagando incendios.', en: 'Chaotic, everything is urgent and we live putting out fires.', points: -20, votes: { ops: 1 } },
      { es: 'Funciona, pero depende peligrosamente de una o dos personas clave.', en: 'It works, but dangerously depends on one or two key people.', points: -10, votes: { ops: 1 } },
      { es: 'Existen procesos, pero nada está documentado (todo es verbal).', en: 'Processes exist, but nothing is documented (all verbal).', points: -10, votes: { ops: 1 } },
      { es: 'Tenemos procesos estables, documentados (SOPs) y repetibles.', en: 'We have stable, documented (SOPs) and repeatable processes.', points: 0, votes: {} },
    ],
  },
  {
    id: 'q5', block: 'A',
    es: { q: 'Sé honesto sobre tus herramientas (CRM, Bases de Datos, Zapier)...', hint: 'El stack tecnológico' },
    en: { q: 'Be honest about your tools (CRM, Databases, Zapier)...', hint: 'The tech stack' },
    options: [
      { es: 'Pagamos herramientas potentes pero nadie las configura o gestiona.', en: 'We pay for powerful tools but nobody configures or manages them.', points: -20, votes: { tech: 1 } },
      { es: 'Copiamos y pegamos datos manualmente entre distintos sistemas.', en: 'We copy-paste data manually between systems.', points: -20, votes: { tech: 1, data: 0.5 } },
      { es: 'Hay demasiados procesos manuales que podrían ser automáticos.', en: 'Too many manual processes that could be automated.', points: -10, votes: { tech: 1 } },
      { es: 'Todo está conectado, sincronizado y automatizado.', en: 'Everything is connected, synced and automated.', points: 0, votes: {} },
    ],
  },
  {
    id: 'q6', block: 'A',
    es: { q: 'Cuando tienes que tomar decisiones estratégicas en tu negocio...', hint: 'Datos y toma de decisiones' },
    en: { q: 'When you have to make strategic decisions in your business...', hint: 'Data & decision-making' },
    options: [
      { es: 'Decido puramente por intuición; no tengo visibilidad clara.', en: 'I decide purely by intuition; no clear visibility.', points: -20, votes: { data: 1 } },
      { es: 'Todo está regado en hojas de cálculo rotas y desactualizadas.', en: 'Everything is scattered in broken, outdated spreadsheets.', points: -20, votes: { data: 1 } },
      { es: 'Uso datos, pero me cuesta confiar en su limpieza o exactitud.', en: 'I use data, but struggle to trust its cleanliness or accuracy.', points: -10, votes: { data: 1 } },
      { es: 'Confío plenamente en mis tableros (dashboards) y métricas.', en: 'I fully trust my dashboards and metrics.', points: 0, votes: {} },
    ],
  },
  {
    id: 'q7', block: 'A',
    es: { q: 'Tu producción de contenido y posicionamiento hoy es…', hint: 'Marketing y presencia digital' },
    en: { q: 'Your content production and positioning today is…', hint: 'Marketing & digital presence' },
    options: [
      { es: 'Casi inexistente; somos invisibles en el mercado.', en: 'Almost nonexistent; we are invisible in the market.', points: -20, votes: { creative: 1, growth: 0.5 } },
      { es: 'Tenemos grandes ideas estratégicas, pero nunca las ejecutamos.', en: 'We have great strategic ideas, but never execute them.', points: -20, votes: { creative: 1 } },
      { es: 'Irregular; publicamos solo cuando hay tiempo libre.', en: 'Irregular; we only publish when there is free time.', points: -10, votes: { creative: 1 } },
      { es: 'Constante, delegada y completamente alineada a ventas.', en: 'Consistent, delegated and fully aligned to sales.', points: 0, votes: { growth: 0.5 } },
    ],
  },
  {
    id: 'q8', block: 'A',
    es: { q: 'Si tu modelo de negocio depende de una comunidad o audiencia masiva...', hint: 'Gestión de comunidad / audiencia' },
    en: { q: 'If your business model depends on a community or large audience...', hint: 'Community / audience management' },
    options: [
      { es: 'Está muerta, abandonada o llena de spam.', en: "It's dead, abandoned or full of spam.", points: -20, votes: { community: 1 } },
      { es: 'Existe y hay miembros, pero nadie modera ni fomenta el engagement.', en: 'It exists with members, but nobody moderates or drives engagement.', points: -10, votes: { community: 1 } },
      { es: 'No tenemos comunidad y nuestro modelo B2B no lo requiere.', en: "We don't have a community and our B2B model doesn't require it.", points: 0, votes: {} },
      { es: 'Está altamente activa y profesionalmente moderada.', en: "It's highly active and professionally moderated.", points: 0, votes: {} },
    ],
  },
  {
    id: 'q9', block: 'A',
    es: { q: '¿Cómo está el control de tu flujo de caja y seguimiento de pagos?', hint: 'Control financiero operativo' },
    en: { q: 'How is your cash flow control and payment tracking?', hint: 'Operational financial control' },
    options: [
      { es: 'Me genera estrés o ansiedad profunda revisar las finanzas.', en: 'Reviewing finances gives me deep stress or anxiety.', points: -20, votes: { finance: 1 } },
      { es: 'Los cobros, pagos a proveedores y nóminas son manuales y propensos a error.', en: 'Collections, vendor payments and payroll are manual and error-prone.', points: -20, votes: { finance: 1 } },
      { es: 'Sé cuánto dinero entra, pero me falta control de tesorería fina.', en: 'I know how much comes in, but lack fine treasury control.', points: -10, votes: { finance: 1 } },
      { es: 'Es transparente, delegado y altamente predecible.', en: "It's transparent, delegated and highly predictable.", points: 0, votes: {} },
    ],
  },
  {
    id: 'q10', block: 'A',
    es: { q: '¿Tienes presión regulatoria, requerimientos KYC/AML o auditorías?', hint: 'Compliance y riesgo regulatorio' },
    en: { q: 'Do you have regulatory pressure, KYC/AML requirements or audits?', hint: 'Compliance & regulatory risk' },
    options: [
      { es: 'Sí, y el desorden documental me genera un riesgo y estrés constante.', en: 'Yes, and documentary chaos creates constant risk and stress.', points: -20, votes: { compliance: 1 } },
      { es: 'Sí; lo manejamos internamente, pero drena muchísimo tiempo del equipo.', en: 'Yes; we handle it internally, but it drains a lot of team time.', points: -10, votes: { compliance: 1 } },
      { es: 'Controlado; estamos listos para cualquier auditoría o due diligence.', en: 'Under control; ready for any audit or due diligence.', points: 0, votes: {} },
      { es: 'No aplica a nuestro modelo o industria.', en: 'Not applicable to our model or industry.', points: 0, votes: {} },
    ],
  },
  // ---- BLOCK B: Commercial profiler ----
  {
    id: 'q11', block: 'B',
    es: { q: '¿Cuál describe mejor el tamaño de tu operación actual?', hint: 'Tamaño de la organización' },
    en: { q: 'Which best describes the size of your current operation?', hint: 'Organization size' },
    options: [
      { es: '1–5 personas', en: '1–5 people', points: 0, votes: { exec: 0.5 }, tag: 'Micro' },
      { es: '6–20 personas', en: '6–20 people', points: 0, votes: { ops: 0.5 }, tag: 'Pequeña' },
      { es: '20+ personas', en: '20+ people', points: 0, votes: { ops: 0.5, data: 0.5 }, tag: 'Escalando' },
      { es: 'Organización con propósito (Iglesia, Ministerio, ONG)', en: 'Purpose-driven organization (Church, Ministry, NGO)', points: 0, votes: { faith: 1 }, tag: 'Faith/Non-profit' },
    ],
  },
  {
    id: 'q12', block: 'B',
    es: { q: 'Si nada cambia en los próximos 90 días en tu empresa...', hint: 'Urgencia operativa' },
    en: { q: 'If nothing changes in your company in the next 90 days...', hint: 'Operational urgency' },
    options: [
      { es: 'Pierdo dinero o leads directamente de la mesa.', en: 'I lose money or leads directly off the table.', points: 0, votes: { revenue: 1 }, tag: 'Urgencia Alta - Dinero' },
      { es: 'Me quemo yo por exceso de trabajo (Burnout) o rompo a mi equipo.', en: 'I burn out from overwork or break my team.', points: 0, votes: { exec: 1 }, tag: 'Urgencia Alta - Burnout' },
      { es: 'El crecimiento simplemente se estanca en una meseta.', en: 'Growth simply stalls on a plateau.', points: 0, votes: { growth: 1 }, tag: 'Urgencia Media' },
      { es: 'No pasa nada grave; solo estoy explorando opciones.', en: 'Nothing serious happens; just exploring options.', points: 0, votes: {}, tag: 'Urgencia Baja' },
    ],
  },
  {
    id: 'q13', block: 'B',
    es: { q: 'Para solucionar estos cuellos de botella, ¿qué has intentado antes?', hint: 'Madurez de delegación' },
    en: { q: 'To solve these bottlenecks, what have you tried before?', hint: 'Delegation maturity' },
    options: [
      { es: 'Tratar de hacerlo todo yo mismo trabajando más horas.', en: 'Trying to do everything myself by working more hours.', points: 0, votes: {}, tag: 'Solopreneur' },
      { es: 'Contratar freelancers rotativos en plataformas baratas.', en: 'Hiring rotating freelancers on cheap platforms.', points: 0, votes: { ops: 0.5 }, tag: 'Outsourcing Básico' },
      { es: 'Contratar equipo interno, pero es caro y lento de entrenar.', en: 'Hiring internal team, but expensive and slow to train.', points: 0, votes: { ops: 0.5 }, tag: 'Equipo Ineficiente' },
      { es: 'Ya tengo equipo consolidado, pero los cuellos de botella persisten.', en: 'I already have a solid team, but bottlenecks persist.', points: 0, votes: { ops: 1, exec: 0.5 }, tag: 'Madurez Alta' },
    ],
  },
  {
    id: 'q14', block: 'B',
    es: { q: 'Si mañana pudieras "soltar" mágicamente un bloque entero de tu negocio, ¿qué delegarías primero?', hint: 'La llave maestra' },
    en: { q: 'If tomorrow you could magically "let go" of one entire block of your business, what would you delegate first?', hint: 'The master key' },
    options: [
      { es: 'Adquisición y Tracción: ventas, seguimiento CRM, marketing y contenido visual.', en: 'Acquisition & Traction: sales, CRM follow-up, marketing and visual content.', points: 0, votes: { revenue: 1, creative: 0.5, growth: 0.5 }, tag: 'Intención Revenue' },
      { es: 'Estructura y Sistemas: procesos, CRMs conectados, automatización y datos limpios.', en: 'Structure & Systems: processes, connected CRMs, automation and clean data.', points: 0, votes: { ops: 1, tech: 1, data: 0.5 }, tag: 'Intención Sistemas' },
      { es: 'Control y Estabilidad: facturación, cobranzas, compliance y soporte a clientes.', en: 'Control & Stability: invoicing, collections, compliance and client support.', points: 0, votes: { finance: 1, cs: 0.5, compliance: 0.5 }, tag: 'Intención Retención' },
      { es: 'Mi Tiempo Personal: liberar mi agenda, delegar mi inbox y salir del trabajo administrativo.', en: 'My Personal Time: free my calendar, delegate my inbox, exit admin work.', points: 0, votes: { exec: 1 }, tag: 'Intención Founders' },
      { es: 'Mi Comunidad: engagement, respuestas en plataformas y cuidado de miembros o feligreses.', en: 'My Community: engagement, platform responses, care of members or parishioners.', points: 0, votes: { community: 1, faith: 1 }, tag: 'Intención Comunidad' },
    ],
  },
];

// ---------- i18n ----------
const dict = {
  en: {
    qi: {
      back: '← Back', title1: 'How Much Is', title2: 'Not Delegating', title3: 'Costing You?',
      sub: "Find out exactly how many hours you're losing each week on tasks someone else could handle — freeing you to focus on what truly grows your business.",
      familiar: 'Sound familiar?',
      checks: ['You feel like you work IN your business, not ON it.', 'Your inbox consumes your mornings.', "You lose leads because you can't respond fast enough.", 'Your social media is abandoned or inconsistent.', "You bought tools (CRM, AI) you don't use.", 'You know you need help, but hiring feels overwhelming.'],
      stats: [{ n: '33%', l: 'of time on emails' }, { n: '20h+', l: 'recoverable/week' }, { n: '3x', l: 'more output/$' }],
      formTitle: 'First, who are we talking to?', formSub: 'We need your email to send your personalized report.',
      fullName: 'Full name', fullNamePh: 'e.g. Sarah Mitchell', email: 'Work email', emailPh: 'sarah@yourcompany.com',
      whatsapp: 'WhatsApp number', whatsappPh: '+1 (555) 000-0000',
      industry: 'Industry', industryPh: 'Select your industry',
      submit: 'Start My Diagnostic', required: 'Required', invalidEmail: 'Invalid Email',
      industries: ['E-commerce / Retail', 'Marketing Agency', 'Real Estate', 'Consulting / Coaching', 'SaaS / Technology', 'Health & Wellness', 'Education', 'Professional Services', 'Construction / Contractor', 'Crypto / Web3', 'Church / Non-profit', 'Other'],
    },
    qs: { prev: '← Previous', qOf: 'of', question: 'Question', blockA: 'Operational Thermometer', blockB: 'Strategic Profile' },
    loading: {
      title: 'Analyzing your operation', sub: 'This will only take a few seconds',
      steps: ['Processing your answers...', 'Calculating your operational score...', 'Weighing your department needs...', 'Syncing your record to secure database...', 'Generating your personalized report...'],
    },
    res: {
      hello: 'Hello', title: 'Your Operational Diagnostic', score: 'Operational Score',
      tier: 'Recommended Tier', depts: 'Departments to activate', deptSub: 'Based on your answers, these are the operational capabilities your business needs first.',
      intel: 'Your operational profile', industry: 'Industry', teamSize: 'Team size', urgency: 'Urgency', maturity: 'Delegation maturity', intent: 'Primary intent',
      status: { Starter: 'Healthy Operation', Growth: 'Clear Improvement Opportunities', Scale: 'Bottleneck Alert' },
      analysisTitle: 'What this means for you',
      analysis: {
        Starter: 'Your operation is fundamentally healthy. Your opportunity is optimization: delegating one high-leverage capability frees you to compound what already works.',
        Growth: 'Your business works, but you are paying an invisible tax in friction, follow-up gaps and manual work. Activating the right departments recovers margin and momentum quickly.',
        Scale: 'Your operation has structural bottlenecks that are actively costing you money, energy and growth. The good news: this is exactly what an operational system fixes fastest.',
      },
      ctaTitle: 'Ready to reclaim your time', ctaSub: 'Book a free 15-minute strategic audit and we will map your first department based on this exact diagnostic.',
      ctaBtn: 'Book my free audit', restart: 'Retake diagnostic',
    },
  },
  es: {
    qi: {
      back: '← Volver', title1: '¿Cuánto Te Está', title2: 'Costando No', title3: 'Delegar?',
      sub: 'Descubre exactamente cuántas horas pierdes cada semana en tareas que alguien más podría manejar — liberándote para enfocarte en lo que realmente crece tu negocio.',
      familiar: '¿Te suena familiar?',
      checks: ['Sientes que trabajas EN tu negocio, no PARA tu negocio.', 'Tu bandeja de entrada te consume las mañanas.', 'Pierdes leads por no responder a tiempo.', 'Tus redes sociales están abandonadas.', 'Compraste herramientas (CRM, IA) que no usas.', 'Sabes que necesitas ayuda, pero contratar parece complicado.'],
      stats: [{ n: '33%', l: 'del tiempo en emails' }, { n: '20h+', l: 'recuperables/semana' }, { n: '3x', l: 'más output/$' }],
      formTitle: 'Primero, ¿con quién hablamos?', formSub: 'Necesitamos tu email para enviarte tu reporte personalizado.',
      fullName: 'Nombre completo', fullNamePh: 'Ej: María García', email: 'Email de trabajo', emailPh: 'maria@tuempresa.com',
      whatsapp: 'Número de WhatsApp', whatsappPh: '+1 (555) 000-0000',
      industry: 'Industria', industryPh: 'Selecciona tu industria',
      submit: 'Iniciar mi Diagnóstico', required: 'Campo Obligatorio', invalidEmail: 'Email Inválido',
      industries: ['E-commerce / Retail', 'Agencia de Marketing', 'Bienes Raíces', 'Consultoría / Coaching', 'SaaS / Tecnología', 'Salud & Bienestar', 'Educación', 'Servicios Profesionales', 'Construcción / Contratista', 'Crypto / Web3', 'Iglesia / ONG', 'Otro'],
    },
    qs: { prev: '← Anterior', qOf: 'de', question: 'Pregunta', blockA: 'Termómetro Operativo', blockB: 'Perfil Estratégico' },
    loading: {
      title: 'Analizando tu operación', sub: 'Esto tomará solo unos segundos',
      steps: ['Procesando tus respuestas...', 'Calculando tu puntaje operativo...', 'Ponderando tus necesidades por departamento...', 'Sincronizando expediente en base de datos segura...', 'Generando tu reporte personalizado...'],
    },
    res: {
      hello: 'Hola', title: 'Tu Diagnóstico Operativo', score: 'Puntaje Operativo',
      tier: 'Tier Recomendado', depts: 'Departamentos a activar', deptSub: 'Según tus respuestas, estas son las capacidades operativas que tu negocio necesita primero.',
      intel: 'Tu perfil operativo', industry: 'Industria', teamSize: 'Tamaño de equipo', urgency: 'Urgencia', maturity: 'Madurez de delegación', intent: 'Intención principal',
      status: { Starter: 'Operación Saludable', Growth: 'Oportunidades Claras de Mejora', Scale: 'Alerta de Cuello de Botella' },
      analysisTitle: 'Qué significa esto para ti',
      analysis: {
        Starter: 'Tu operación es fundamentalmente saludable. Tu oportunidad es la optimización: delegar una capacidad de alto apalancamiento te libera para componer lo que ya funciona.',
        Growth: 'Tu negocio funciona, pero estás pagando un impuesto invisible en fricción, seguimiento perdido y trabajo manual. Activar los departamentos correctos recupera margen y momentum rápido.',
        Scale: 'Tu operación tiene cuellos de botella estructurales que te están costando dinero, energía y crecimiento activamente. La buena noticia: esto es exactamente lo que un sistema operativo resuelve más rápido.',
      },
      ctaTitle: 'Listo para recuperar tu tiempo', ctaSub: 'Agenda una auditoría estratégica gratuita de 15 minutos y mapeamos tu primer departamento con base en este diagnóstico exacto.',
      ctaBtn: 'Agendar mi auditoría gratis', restart: 'Repetir diagnóstico',
    },
  },
};

const TIER_COLOR: Record<Tier, string> = { Starter: '#10b981', Growth: '#f59e0b', Scale: '#ef4444' };
const TIER_TO_STATUS: Record<Tier, string> = { Starter: 'healthy', Growth: 'opportunity', Scale: 'bottleneck' };

function computeDiagnostic(answers: Record<string, number>) {
  let score = 100;
  const votes: Record<DeptKey, number> = { revenue: 0, exec: 0, ops: 0, tech: 0, finance: 0, cs: 0, growth: 0, creative: 0, data: 0, community: 0, compliance: 0, faith: 0 };
  const tags: Record<string, string> = {};

  for (const q of QUESTIONS) {
    const ansIdx = answers[q.id];
    if (ansIdx === undefined) continue;
    const opt = q.options[ansIdx];
    if (!opt) continue;
    score += opt.points;
    for (const [dept, w] of Object.entries(opt.votes)) {
      votes[dept as DeptKey] += w as number;
    }
    if (opt.tag) tags[q.id] = opt.tag;
  }

  score = Math.max(0, Math.min(100, score));
  const tier: Tier = score >= 80 ? 'Starter' : score >= 50 ? 'Growth' : 'Scale';
  const topN = tier === 'Starter' ? 1 : tier === 'Growth' ? 2 : 3;

  // Sort by votes desc, hierarchy for ties
  const sorted = (Object.entries(votes) as [DeptKey, number][])
    .filter(([, v]) => v > 0)
    .sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      return DEPT_HIERARCHY.indexOf(a[0]) - DEPT_HIERARCHY.indexOf(b[0]);
    });

  const topDepts = sorted.slice(0, topN).map(([k]) => k);
  // Fallback if no votes at all
  if (topDepts.length === 0) topDepts.push('exec');

  return { score, tier, votes, tags, topDepts, sorted };
}

const DiagnosticQuiz = ({ lang, setLang, onClose }: Props) => {
  const t = dict[lang];
  const [view, setView] = useState<View>('quiz-intro');
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [leadId, setLeadId] = useState<string | null>(null);
  const [loadingStep, setLoadingStep] = useState(0);

  const [form, setForm] = useState({ full_name: '', email: '', whatsapp: '', industry: '', team_size: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [matched, setMatched] = useState<MatchedCandidate[]>([]);
  const [matchedLoaded, setMatchedLoaded] = useState(false);
  const [utm, setUtm] = useState<{ source?: string; medium?: string; campaign?: string }>({});

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setUtm({
      source: params.get('utm_source') || undefined,
      medium: params.get('utm_medium') || undefined,
      campaign: params.get('utm_campaign') || undefined,
    });
  }, []);

  const computed = useMemo(() => computeDiagnostic(answers), [answers]);

  const talentLink = `/talent.html?from=quiz&lang=${lang}&score=${computed.score}&role=${encodeURIComponent(computed.topDepts.map((d) => DEPT_NAMES[d].en).join(', '))}&depts=${encodeURIComponent(computed.topDepts.join(','))}&name=${encodeURIComponent(form.full_name)}&email=${encodeURIComponent(form.email)}&whatsapp=${encodeURIComponent(form.whatsapp)}`;

  useEffect(() => {
    if (view !== 'results') return;
    const needs = computed.topDepts.flatMap((d) => [d, DEPT_NAMES[d].en]);
    fetchMatchedCandidates(needs).then((res) => {
      setMatched(res);
      setMatchedLoaded(true);
    });
  }, [view, computed]);

  const validate = () => {
    const e: Record<string, string> = {};
    if (!form.full_name.trim()) e.full_name = t.qi.required;
    if (!form.email.trim()) e.email = t.qi.required;
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e.email = t.qi.invalidEmail;
    if (!form.industry) e.industry = t.qi.required;
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmitLead = async () => {
    if (!validate()) return;
    setIsSubmitting(true);
    try {
      if (supabase && isSupabaseConfigured) {
        const { data, error } = await supabase
          .from('leads')
          .insert({
            full_name: form.full_name,
            email: form.email,
            whatsapp: form.whatsapp || null,
            industry: form.industry,
            team_size: form.team_size || null,
            utm_source: utm.source ?? null,
            utm_medium: utm.medium ?? null,
            utm_campaign: utm.campaign ?? null,
            referrer: document.referrer || null,
            language: lang,
            status: 'partial',
            lead_info: {
              name: form.full_name,
              email: form.email,
              whatsapp: form.whatsapp,
              industry: form.industry,
              team_size: form.team_size || null,
              language: lang,
            },
          })
          .select('id')
          .single();
        if (!error && data) setLeadId(data.id);
      }
    } catch (err) {
      console.error('Supabase insert error:', err);
    } finally {
      setIsSubmitting(false);
      setView('quiz-step');
    }
  };

  const handleAnswer = (optIndex: number) => {
    const q = QUESTIONS[step];
    setAnswers((prev) => ({ ...prev, [q.id]: optIndex }));
    setTimeout(() => {
      if (step === QUESTIONS.length - 1) setView('loading');
      else setStep((s) => s + 1);
    }, 400);
  };

  useEffect(() => {
    if (view !== 'loading') return;
    setLoadingStep(0);
    const timers: number[] = [];
    for (let i = 1; i <= 5; i++) timers.push(window.setTimeout(() => setLoadingStep(i), i * 600));

    const updateLead = async () => {
      try {
        if (supabase && isSupabaseConfigured && leadId) {
          const diag = computeDiagnostic(answers);
          const rawVotes: Record<string, number> = {};
          diag.sorted.forEach(([k, v]) => { rawVotes[DEPT_NAMES[k].en] = v });

          const q11 = QUESTIONS.find((q) => q.id === 'q11');
          const teamSizeAns = q11 && answers.q11 !== undefined ? q11.options[answers.q11].en : '';
          if (teamSizeAns) setForm((f) => ({ ...f, team_size: teamSizeAns }));

          const urgencyLevel = diag.tags.q12 || 'N/A';
          const buyingMaturity = diag.tags.q13 || 'N/A';
          const primaryIntent = diag.tags.q14 || 'N/A';

          const leadInfo = {
            name: form.full_name,
            email: form.email,
            whatsapp: form.whatsapp,
            industry: form.industry,
            team_size: teamSizeAns || null,
            language: lang,
          };

          const diagnosticResults = {
            operational_score: diag.score,
            recommended_tier: diag.tier,
            operational_status: TIER_TO_STATUS[diag.tier],
            departments_to_activate: diag.topDepts.map((k) => DEPT_NAMES[k].en),
            all_votes: diag.votes,
            tags: diag.tags,
            top_depts_keys: diag.topDepts,
          };

          const salesIntelligence = {
            organization_size: `${teamSizeAns || 'N/A'} (${q11?.options[answers.q11 ?? 0]?.tag || diag.tags.q11 || 'N/A'})`,
            industry: form.industry,
            urgency_level: urgencyLevel,
            buying_maturity: buyingMaturity,
            primary_intent: primaryIntent,
          };

          const payload = {
            ...leadInfo,
            ...diagnosticResults,
            ...salesIntelligence,
            raw_votes: rawVotes,
            raw_answers: answers,
            utm_source: utm.source ?? null,
            utm_medium: utm.medium ?? null,
            utm_campaign: utm.campaign ?? null,
            referrer: document.referrer || null,
          };

          await supabase
            .from('leads')
            .update({
              quiz_answers: payload,
              lead_info: leadInfo,
              diagnostic_results: diagnosticResults,
              sales_intelligence: salesIntelligence,
              raw_votes: rawVotes,
              raw_answers: answers,
              team_size: teamSizeAns || null,
              score: diag.score,
              operational_status: TIER_TO_STATUS[diag.tier],
              status: 'completed',
            })
            .eq('id', leadId);
        }
      } catch (err) {
        console.error('Supabase update error:', err);
      }
    };
    updateLead();

    timers.push(window.setTimeout(() => setView('results'), 3500));
    return () => timers.forEach((tm) => clearTimeout(tm));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  const currentQ = QUESTIONS[step];
  const firstName = form.full_name.trim().split(' ')[0] || '';

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[100] overflow-y-auto bg-gradient-to-br from-white via-slate-50 to-blue-50/30">
      {/* Header */}
      <div className="sticky top-0 z-20 bg-white/80 backdrop-blur-md border-b border-slate-200/70">
        <div className="max-w-5xl mx-auto px-5 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <img src="https://bypsolutionsbpo.com/img/logo.png" alt="ByP" className="h-8 w-auto" />
            <span className="font-serif font-bold text-lg hidden sm:block">ByP Solutions</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center bg-slate-100 rounded-full p-1 text-[10px] font-bold">
              <button onClick={() => setLang('en')} className={`px-3 py-1.5 rounded-full transition-all ${lang === 'en' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}>EN</button>
              <button onClick={() => setLang('es')} className={`px-3 py-1.5 rounded-full transition-all ${lang === 'es' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}>ES</button>
            </div>
            <button onClick={onClose} aria-label="Close" className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center transition-colors"><X size={18} /></button>
          </div>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {/* ---------- INTRO ---------- */}
        {view === 'quiz-intro' && (
          <motion.div key="intro" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} className="max-w-6xl mx-auto px-5 py-10 md:py-16">
            <button onClick={onClose} className="text-sm font-semibold text-slate-500 hover:text-slate-900 mb-8">{t.qi.back}</button>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
              <div>
                <h1 className="text-4xl md:text-6xl font-serif font-bold text-[#1A202C] leading-[1.05] mb-6">
                  {t.qi.title1} <span className="text-blue-600">{t.qi.title2}</span> {t.qi.title3}
                </h1>
                <p className="text-slate-600 text-lg leading-8 mb-8 font-light">{t.qi.sub}</p>
                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm mb-6">
                  <p className="font-semibold text-slate-900 mb-4">{t.qi.familiar}</p>
                  <ul className="space-y-3">
                    {t.qi.checks.map((c, i) => (
                      <li key={i} className="flex items-start gap-3 text-sm text-slate-600"><CheckCircle2 size={18} className="text-blue-500 shrink-0 mt-0.5" />{c}</li>
                    ))}
                  </ul>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  {t.qi.stats.map((s, i) => (
                    <div key={i} className="rounded-2xl bg-slate-900 text-white p-4 text-center">
                      <div className="text-2xl font-serif font-bold text-amber-400">{s.n}</div>
                      <div className="text-[11px] text-slate-300 mt-1 leading-tight">{s.l}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-3xl border border-slate-200 bg-white p-7 md:p-9 shadow-xl h-fit lg:sticky lg:top-24">
                <h2 className="text-2xl font-serif font-bold text-[#1A202C] mb-1">{t.qi.formTitle}</h2>
                <p className="text-slate-500 text-sm mb-6">{t.qi.formSub}</p>
                <div className="space-y-4">
                  <Field label={t.qi.fullName} error={errors.full_name}>
                    <input type="text" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} placeholder={t.qi.fullNamePh} className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-400 transition-all" />
                  </Field>
                  <Field label={t.qi.email} error={errors.email}>
                    <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder={t.qi.emailPh} className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-400 transition-all" />
                  </Field>
                  <Field label={t.qi.whatsapp}>
                    <input type="tel" value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} placeholder={t.qi.whatsappPh} className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-400 transition-all" />
                  </Field>
                  <Field label={t.qi.industry} error={errors.industry}>
                    <select value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-400 transition-all">
                      <option value="">{t.qi.industryPh}</option>
                      {t.qi.industries.map((ind) => <option key={ind} value={ind}>{ind}</option>)}
                    </select>
                  </Field>
                  <button onClick={handleSubmitLead} disabled={isSubmitting} className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold py-3.5 transition-all disabled:opacity-70">
                    {isSubmitting ? <Loader2 size={18} className="animate-spin" /> : <Sparkles size={16} />}
                    {t.qi.submit}
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* ---------- QUIZ STEP ---------- */}
        {view === 'quiz-step' && (
          <motion.div key="step" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="max-w-2xl mx-auto px-5 py-10 md:py-16">
            <div className="mb-8">
              <div className="flex items-center justify-between mb-3">
                <button onClick={() => (step > 0 ? setStep((s) => s - 1) : setView('quiz-intro'))} className="text-sm font-semibold text-slate-500 hover:text-slate-900">{t.qs.prev}</button>
                <div className="flex items-center gap-3">
                  <span className={`text-[10px] font-bold uppercase tracking-widest px-2 py-1 rounded-full ${currentQ.block === 'A' ? 'bg-blue-50 text-blue-600' : 'bg-violet-50 text-violet-600'}`}>
                    {currentQ.block === 'A' ? t.qs.blockA : t.qs.blockB}
                  </span>
                  <span className="text-sm font-semibold text-slate-400">{t.qs.question} {step + 1} {t.qs.qOf} {QUESTIONS.length}</span>
                </div>
              </div>
              <div className="bg-slate-200/60 h-1.5 rounded-full overflow-hidden">
                <motion.div className="h-full bg-gradient-to-r from-blue-500 to-indigo-500 rounded-full" animate={{ width: `${((step + 1) / QUESTIONS.length) * 100}%` }} transition={{ duration: 0.4 }} />
              </div>
            </div>

            <AnimatePresence mode="wait">
              <motion.div key={step} initial={{ opacity: 0, scale: 0.97, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97, y: -12 }} transition={{ duration: 0.3 }}>
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-400 mb-3">{currentQ[lang].hint}</p>
                <h2 className="text-2xl md:text-3xl font-serif font-bold text-[#1A202C] mb-8 leading-snug">{currentQ[lang].q}</h2>
                <div className="space-y-3">
                  {currentQ.options.map((opt, i) => {
                    const selected = answers[currentQ.id] === i;
                    return (
                      <button key={i} onClick={() => handleAnswer(i)} className={`group w-full text-left rounded-2xl border-2 px-5 py-4 flex items-center justify-between transition-all ${selected ? 'border-blue-500 bg-blue-50' : 'border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50'}`}>
                        <span className={`font-medium pr-4 ${selected ? 'text-blue-700' : 'text-slate-700'}`}>{opt[lang]}</span>
                        <span className={`w-6 h-6 rounded-full border-2 shrink-0 flex items-center justify-center transition-all ${selected ? 'border-blue-500 bg-blue-500' : 'border-slate-300 group-hover:border-blue-400'}`}>
                          {selected && <CheckCircle2 size={14} className="text-white" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            </AnimatePresence>
          </motion.div>
        )}

        {/* ---------- LOADING ---------- */}
        {view === 'loading' && (
          <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="max-w-lg mx-auto px-5 min-h-[70vh] flex flex-col items-center justify-center text-center">
            <Loader2 size={56} className="text-blue-600 animate-spin mb-8" />
            <h2 className="text-2xl md:text-3xl font-serif font-bold text-[#1A202C] mb-2">{t.loading.title}</h2>
            <p className="text-slate-500 mb-10">{t.loading.sub}</p>
            <div className="w-full space-y-3">
              {t.loading.steps.map((s, i) => {
                const active = loadingStep >= i + 1;
                return (
                  <motion.div key={i} initial={{ opacity: 0.4 }} animate={{ opacity: active ? 1 : 0.4 }} className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-all ${active ? 'border-blue-200 bg-blue-50 text-slate-800' : 'border-slate-200 bg-white text-slate-400'}`}>
                    {active ? <CheckCircle2 size={18} className="text-blue-600 shrink-0" /> : <Loader2 size={18} className="animate-spin shrink-0" />}
                    {s}
                  </motion.div>
                );
              })}
            </div>
          </motion.div>
        )}

        {/* ---------- RESULTS ---------- */}
        {view === 'results' && (
          <motion.div key="results" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="max-w-4xl mx-auto px-5 py-10 md:py-16 relative">
            {computed.score >= 50 && <Confetti />}

            <div className="text-center mb-10">
              <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-blue-600 mb-3">{t.res.title}</p>
              <h1 className="text-3xl md:text-5xl font-serif font-bold text-[#1A202C]">
                {t.res.hello}, {firstName} 👋
              </h1>
            </div>

            {/* Score + tier */}
            <div className="rounded-3xl border border-slate-200 bg-white p-8 md:p-10 shadow-xl mb-6 flex flex-col md:flex-row items-center gap-10">
              <ScoreRing score={computed.score} color={TIER_COLOR[computed.tier]} label={t.res.score} />
              <div className="flex-1 text-center md:text-left">
                <div className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-bold mb-3" style={{ backgroundColor: `${TIER_COLOR[computed.tier]}1a`, color: TIER_COLOR[computed.tier] }}>
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: TIER_COLOR[computed.tier] }} />
                  {t.res.status[computed.tier]}
                </div>
                <p className="text-slate-500 text-sm mb-1">{t.res.tier}</p>
                <p className="text-3xl font-serif font-bold text-[#1A202C] mb-4">{computed.tier}</p>
                <p className="text-slate-600 leading-7 text-sm">{t.res.analysis[computed.tier]}</p>
              </div>
            </div>

            {/* Departments to activate */}
            <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm mb-6">
              <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-slate-400 mb-2">{t.res.depts}</p>
              <p className="text-slate-500 text-sm mb-6">{t.res.deptSub}</p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {computed.topDepts.map((deptKey, i) => (
                  <motion.div key={deptKey} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + i * 0.15 }} className={`rounded-2xl p-5 border-2 ${i === 0 ? 'border-blue-500 bg-blue-50' : 'border-slate-200 bg-slate-50'}`}>
                    <div className={`text-[10px] font-bold uppercase tracking-widest mb-2 ${i === 0 ? 'text-blue-600' : 'text-slate-400'}`}>
                      {i === 0 ? '★ TOP PRIORITY' : `PRIORITY ${i + 1}`}
                    </div>
                    <p className="font-serif font-bold text-lg text-[#1A202C]">{DEPT_NAMES[deptKey][lang]}</p>
                    <div className="mt-3 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                      <motion.div initial={{ width: 0 }} animate={{ width: `${Math.min(100, (computed.votes[deptKey] / (computed.sorted[0]?.[1] || 1)) * 100)}%` }} transition={{ duration: 1, delay: 0.4 }} className={`h-full rounded-full ${i === 0 ? 'bg-blue-500' : 'bg-slate-400'}`} />
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>

            {/* Personalized profile (uses intro form data) */}
            <div className="rounded-3xl border border-slate-200 bg-slate-50 p-8 mb-6">
              <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-slate-400 mb-5">{t.res.intel}</p>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                <ProfileItem icon={<Building2 size={16} />} label={t.res.industry} value={form.industry} />
                <ProfileItem icon={<Users size={16} />} label={t.res.teamSize} value={form.team_size} />
                <ProfileItem icon={<Gauge size={16} />} label={t.res.urgency} value={computed.tags.q12 || '—'} />
                <ProfileItem icon={<CheckCircle2 size={16} />} label={t.res.maturity} value={computed.tags.q13 || '—'} />
                <ProfileItem icon={<Target size={16} />} label={t.res.intent} value={computed.tags.q14 || '—'} />
              </div>
            </div>

            {/* Talent Bench match (live Supabase lookup) */}
            {matchedLoaded && (
            <div className="rounded-3xl border border-indigo-200 bg-white p-8 shadow-sm mb-6">
              {matched.length > 0 ? (
                <>
                  <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-indigo-600 mb-2">{lang === 'es' ? 'Coincidencia en el Talent Bench' : 'Talent Bench Match'}</p>
                  <h3 className="font-serif font-bold text-xl text-[#1A202C] mb-1">{lang === 'es' ? 'Encontramos perfiles para ti' : 'We found profiles for you'}</h3>
                  <p className="text-slate-500 text-sm mb-5">{lang === 'es' ? 'Basado en tu diagnóstico, estos candidatos disponibles encajan con lo que necesitas.' : 'Based on your diagnostic, these available candidates match what you need.'}</p>
                  <div className="space-y-3">
                    {matched.map((c, i) => (
                      <div key={c.id || i} className="flex items-center gap-4 p-3 bg-slate-50 rounded-xl border border-slate-100">
                        <img src={c.photo_url || `https://api.dicebear.com/7.x/initials/svg?seed=${c.full_name || 'C'}`} alt={c.full_name} className="w-12 h-12 rounded-full object-cover border-2 border-white shadow-sm flex-shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div className="font-bold text-slate-800 text-sm">{c.full_name}</div>
                          <div className="text-xs text-slate-400 truncate">{c.role_type}</div>
                          {c.skills && c.skills.length > 0 && (
                            <div className="flex gap-1 mt-1 flex-wrap">
                              {c.skills.slice(0, 3).map((s: string, j: number) => (
                                <span key={j} className="text-[9px] bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded font-semibold">{s}</span>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          <div className="w-2 h-2 rounded-full bg-emerald-400" />
                          <span className="text-xs font-semibold text-emerald-600">{lang === 'es' ? 'Disponible' : 'Available'}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  <a href={talentLink} className="inline-flex items-center gap-2 mt-5 bg-slate-900 text-white font-semibold text-sm px-6 py-3 rounded-xl hover:bg-slate-800 transition">
                    {lang === 'es' ? 'Ver Talent Bench Completo →' : 'View Full Talent Bench →'}
                  </a>
                </>
              ) : (
                <div className="text-center">
                  <div className="text-3xl mb-3">🎯</div>
                  <h3 className="font-bold text-slate-800 mb-1">{lang === 'es' ? 'Aún no hay coincidencia exacta' : 'No exact match yet'}</h3>
                  <p className="text-sm text-slate-400 mb-4">{lang === 'es' ? 'Explora el Talent Bench completo y filtra por tu rol recomendado.' : 'Explore the full Talent Bench and filter by your recommended role.'}</p>
                  <a href={talentLink} className="inline-flex items-center gap-2 bg-slate-900 text-white font-semibold text-sm px-6 py-3 rounded-xl hover:bg-slate-800 transition">
                    {lang === 'es' ? 'Explorar Talent Bench →' : 'Explore Talent Bench →'}
                  </a>
                </div>
              )}
            </div>
            )}

            {/* Final CTA */}
            <div className="rounded-3xl bg-gradient-to-r from-blue-600 to-indigo-700 p-8 md:p-10 text-white text-center shadow-2xl shadow-blue-600/20">
              <h3 className="text-2xl md:text-3xl font-serif font-bold mb-3">{firstName}, {t.res.ctaTitle}?</h3>
              <p className="text-blue-100 max-w-xl mx-auto mb-6">{t.res.ctaSub}</p>
              <a href="mailto:contact@bypsolutionsbpo.com" className="inline-flex items-center gap-2 rounded-full bg-white text-blue-700 px-7 py-3.5 font-bold hover:bg-blue-50 transition-all">
                {t.res.ctaBtn} <ArrowRight size={18} />
              </a>
            </div>

            <div className="text-center mt-8">
              <button onClick={() => { setAnswers({}); setStep(0); setView('quiz-intro'); }} className="text-sm font-semibold text-slate-500 hover:text-slate-900">{t.res.restart}</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

// --- Small components ---
const Field = ({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) => (
  <div>
    <label className="block text-xs font-semibold text-slate-600 mb-1.5">{label}</label>
    {children}
    {error && <span className="block text-xs mt-1" style={{ color: '#ef4444' }}>{error}</span>}
  </div>
);

const ProfileItem = ({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) => (
  <div className="rounded-2xl bg-white border border-slate-200 p-4">
    <div className="flex items-center gap-2 text-slate-400 mb-2">{icon}<span className="text-[10px] font-bold uppercase tracking-wider">{label}</span></div>
    <p className="text-sm font-semibold text-slate-800 leading-tight">{value}</p>
  </div>
);

const ScoreRing = ({ score, color, label }: { score: number; color: string; label: string }) => {
  const circumference = 283;
  const offset = circumference - (score / 100) * circumference;
  return (
    <div className="relative w-40 h-40 shrink-0">
      <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
        <circle cx="50" cy="50" r="45" fill="none" stroke="#e2e8f0" strokeWidth="8" />
        <circle cx="50" cy="50" r="45" fill="none" stroke={color} strokeWidth="8" strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={offset} style={{ transition: 'stroke-dashoffset 1.2s ease-out' }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-4xl font-serif font-bold" style={{ color }}>{score}</span>
        <span className="text-[10px] uppercase tracking-widest text-slate-400 mt-1">{label}</span>
      </div>
    </div>
  );
};

const Confetti = () => {
  const pieces = Array.from({ length: 40 });
  const colors = ['#3b82f6', '#6366f1', '#10b981', '#f59e0b', '#ef4444'];
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {pieces.map((_, i) => (
        <span key={i} className="confetti-piece" style={{ left: `${Math.random() * 100}%`, backgroundColor: colors[i % colors.length], animationDelay: `${Math.random() * 1.5}s`, animationDuration: `${2 + Math.random() * 2}s` }} />
      ))}
    </div>
  );
};

export default DiagnosticQuiz;
