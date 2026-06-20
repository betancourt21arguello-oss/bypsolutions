import { QUIZ_KEYS } from '@/data/constants';

export interface ScoreResult {
  score: number;
  status: 'healthy' | 'opportunity' | 'bottleneck';
  monthlyHours: number;
  costSelf: number;
  costVA: number;
  estimatedSavings: number;
  recommendedRole: { en: string; es: string };
  recommendedRate: string;
  recommendedTasks: { en: string; es: string }[];
  personalizedAnalysis: { en: string; es: string };
}

export function calculateScore(answers: Record<string, number>): ScoreResult {
  let score = 100;
  score -= [0, 5, 10, 20][answers.q1] ?? 0;
  score -= [0, 5, 10, 15][answers.q2] ?? 0;
  score -= [0, 5, 10, 15][answers.q3] ?? 0;
  score -= [0, 10, 10, 5][answers.q4] ?? 0;
  score -= [0, 10, 20][answers.q6] ?? 0;
  score = Math.max(0, Math.min(100, score));

  const monthlyHours = [20, 30, 60, 80][answers.q1] ?? 40;
  const costSelf = monthlyHours * 50;
  const costVA = monthlyHours * 4.5;
  const estimatedSavings = costSelf - costVA;
  const status = score >= 80 ? 'healthy' : score >= 50 ? 'opportunity' : 'bottleneck';

  const recs = [
    {
      role: { en: 'General VA', es: 'VA General' },
      rate: '$4.50/hr',
      tasks: [
        { en: '📧 Inbox management & email filtering', es: '📧 Gestión de bandeja de entrada y filtrado' },
        { en: '📅 Calendar management & meeting coordination', es: '📅 Gestión de calendario y coordinación de reuniones' },
        { en: '📊 Data entry & information organization', es: '📊 Data entry y organización de información' },
        { en: '💬 Routine message response & client comms', es: '💬 Respuesta a mensajes y comunicaciones' },
      ],
      analysis: {
        en: `📧 High administrative burden: You're investing ${monthlyHours} hours monthly on operational tasks that a General VA could handle — that's ${Math.round(monthlyHours / 8)} full working days you could dedicate to strategy, sales, and real growth.`,
        es: `📧 Carga administrativa elevada: Estás invirtiendo ${monthlyHours} horas mensuales en tareas operativas que un VA General podría manejar — eso son ${Math.round(monthlyHours / 8)} días completos de trabajo que podrías dedicar a estrategia, ventas y crecimiento real.`,
      },
    },
    {
      role: { en: 'Specialized VA', es: 'VA Especializado' },
      rate: '$5.50/hr',
      tasks: [
        { en: '🎯 Lead follow-up & CRM nurturing sequences', es: '🎯 Seguimiento de leads y secuencias de nutrición CRM' },
        { en: '⚡ Initial prospect response in < 5 minutes', es: '⚡ Respuesta inicial a prospectos en < 5 minutos' },
        { en: '📋 Sales pipeline updates & hygiene', es: '📋 Actualización y limpieza de pipeline de ventas' },
        { en: '📞 Discovery call & demo coordination', es: '📞 Coordinación de llamadas y demos' },
      ],
      analysis: {
        en: `🎯 Revenue leaking through slow response: With ${monthlyHours} hours monthly stuck on operations, your leads are going cold. Every hour of delay can cost you a sale. A Specialized VA managing your pipeline 24/7 turns missed opportunities into closed deals.`,
        es: `🎯 Pérdida de ingresos por respuesta lenta: Con ${monthlyHours} horas mensuales en operaciones, tus leads se enfrían. Cada hora de demora puede costar una venta. Un VA Especializado gestionando tu pipeline 24/7 convierte oportunidades perdidas en ventas cerradas.`,
      },
    },
    {
      role: { en: 'Video Editor', es: 'Editor de Video' },
      rate: '$5.00/hr',
      tasks: [
        { en: '🎬 Short-form video editing (Reels, TikTok, Shorts)', es: '🎬 Edición de videos (Reels, TikTok, Shorts)' },
        { en: '🎨 Visual content creation for social media', es: '🎨 Creación de contenido visual para redes' },
        { en: '✂️ Long-form to short-form content repurposing', es: '✂️ Recorte de contenido long-form a short-form' },
        { en: '📱 Consistent editorial calendar maintenance', es: '📱 Mantenimiento de calendario editorial constante' },
      ],
      analysis: {
        en: `📱 Costly digital absence: Without consistent social presence, your competitors are capturing your potential customers' attention. With ${monthlyHours}h/month recovered, a Video Editor keeps your brand active and visible 7 days a week.`,
        es: `📱 Ausencia digital costosa: Sin presencia consistente en redes, tus competidores capturan la atención de tus clientes potenciales. Con ${monthlyHours}h/mes recuperadas, un Editor de Video mantiene tu marca activa 7 días a la semana.`,
      },
    },
    {
      role: { en: 'AI Specialist / Elite Dev', es: 'Especialista IA / Dev Élite' },
      rate: '$6.00–$15.00/hr',
      tasks: [
        { en: '🤖 Automation workflows in Make/Zapier/n8n', es: '🤖 Flujos de automatización en Make/Zapier/n8n' },
        { en: '🔧 GoHighLevel setup & optimization', es: '🔧 Implementación y optimización de GoHighLevel' },
        { en: '📊 CRM integration & data synchronization', es: '📊 Integración de CRM y sincronización de datos' },
        { en: '⚙️ Automated workflow development', es: '⚙️ Desarrollo de flujos de trabajo automatizados' },
      ],
      analysis: {
        en: `⚙️ Unused systems = wasted money: You're paying for tools that aren't working for you. An AI Specialist or Elite Dev can turn that technical chaos into automations that work while you sleep. In ${monthlyHours}h/month, your entire operational stack could be fully functional.`,
        es: `⚙️ Sistemas sin aprovechar = dinero tirado: Tienes herramientas pagadas que no trabajan para ti. Un Especialista IA o Dev Élite puede convertir ese caos técnico en automatizaciones que trabajan mientras duermes. En ${monthlyHours}h/mes, tu stack operativo podría estar completamente funcional.`,
      },
    },
  ];

  const rec = recs[answers.q7] ?? recs[0];
  return {
    score,
    status,
    monthlyHours,
    costSelf,
    costVA,
    estimatedSavings,
    recommendedRole: rec.role,
    recommendedRate: rec.rate,
    recommendedTasks: rec.tasks,
    personalizedAnalysis: rec.analysis,
  };
}

export const fmtCur = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n);