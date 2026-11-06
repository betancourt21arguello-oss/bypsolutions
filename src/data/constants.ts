export const industries = ['E-commerce / Retail', 'Marketing Agency', 'Real Estate', 'Consulting / Coaching', 'SaaS / Technology', 'Health & Wellness', 'Education', 'Professional Services', 'Construction / Contractor', 'Other'];
export const teamSizes = ['Just me (Solopreneur)', '2–5 people', '6–15 people', '16–50 people', '50+ people'];
export const QUIZ_KEYS = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8', 'q9'];

export const pricingPlans = [
  { id: 'general', title: { en: 'General VA', es: 'VA General' }, rate: 4.50, globalRate: 25, color: 'from-blue-500 to-indigo-500', tasks: ['Inbox management', 'Data entry & organization', 'Calendar & scheduling', 'Customer support', 'Basic research'] },
  { id: 'video', title: { en: 'Video Editor', es: 'Editor de Video' }, rate: 5.00, globalRate: 35, color: 'from-rose-400 to-pink-500', tasks: ['Short-form cuts', 'Transitions & effects', 'Color correction', 'Subtitles & captions', 'Multi-platform adaptation'], popular: true },
  { id: 'specialized', title: { en: 'Specialized VA', es: 'VA Especializado' }, rate: 5.50, globalRate: 40, color: 'from-violet-500 to-purple-500', tasks: ['CRM optimization', 'Project coordination', 'Research workflows', 'Pipeline management', 'Operational reports'] },
  { id: 'ai', title: { en: 'AI Specialist', es: 'Especialista IA' }, rate: 6.00, globalRate: 50, color: 'from-cyan-500 to-blue-500', tasks: ['Advanced scraping', 'Content automation', 'Make / Airtable', 'Zapier & n8n', 'Data integrations'] },
  { id: 'elite', title: { en: 'Elite Developer', es: 'Desarrollador Élite' }, rate: 15.00, globalRate: 85, color: 'from-orange-400 to-red-500', tasks: ['GoHighLevel & CRM dev', 'QuickBooks & finance', 'Full-stack web dev', 'Complex automations', 'API integrations'], topTier: true },
];

export const marketTable = [
  { category: 'General VA', bypRate: '$4.50', globalRate: '$25', savings: '82%' },
  { category: 'Video Editor', bypRate: '$5.00', globalRate: '$35', savings: '86%' },
  { category: 'Specialized VA', bypRate: '$5.50', globalRate: '$40', savings: '86%' },
  { category: 'AI Specialist', bypRate: '$6.00', globalRate: '$50', savings: '88%' },
  { category: 'Elite Developer', bypRate: '$15.00', globalRate: '$85', savings: '82%' },
];

export const fallbackTestimonials = [
  { id: '1', author_name: 'Roberto Sánchez', author_role: 'Founder & CEO', author_company: 'RS E-commerce', author_photo_url: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=100&h=100&fit=crop&crop=face', content_en: 'I delegated customer support to a ByP VA and it changed everything. My revenue grew 40% in 3 months because I finally had time to work ON my business.', content_es: 'Delegué la atención al cliente a un VA de ByP y todo cambió. Mis ingresos crecieron un 40% en 3 meses porque finalmente tuve tiempo para trabajar EN mi negocio.', rating: 5 },
  { id: '2', author_name: 'Sarah Mitchell', author_role: 'Marketing Director', author_company: 'GrowthStack Agency', author_photo_url: 'https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e?w=100&h=100&fit=crop&crop=face', content_en: 'ByP matched us with a video editor who now produces 20 Reels a week. The quality is outstanding, and the turnaround is faster than any US freelancer we tried.', content_es: 'ByP nos conectó con un editor que ahora produce 20 Reels por semana. La calidad es excepcional y la entrega es más rápida que cualquier freelancer de EE.UU.', rating: 5 },
  { id: '3', author_name: 'James Harrington', author_role: 'Operations Manager', author_company: 'PropTech Solutions', author_photo_url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&h=100&fit=crop&crop=face', content_en: 'The GoHighLevel specialist had our entire CRM rebuilt and automated within two weeks. We were paying $120/hr locally for less competent work.', content_es: 'El especialista en GoHighLevel reconstruyó y automatizó todo nuestro CRM en dos semanas. Pagábamos $120/hr localmente por trabajo menos competente.', rating: 5 },
];