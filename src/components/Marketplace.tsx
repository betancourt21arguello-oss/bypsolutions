import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  BadgeCheck,
  BarChart3,
  Blocks,
  BookHeart,
  Bot,
  BrainCircuit,
  BriefcaseBusiness,
  Check,
  CircleGauge,
  Coins,
  FileCheck2,
  FileText,
  HeartHandshake,
  Megaphone,
  Palette,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  Wrench,
} from 'lucide-react';
import { cn } from '../lib/utils';

type Lang = 'en' | 'es';

type BilingualText = { en: string; es: string };
type Capability = BilingualText & { key: string };

type Department = {
  id: string;
  code: string;
  icon: React.ReactNode;
  color: string;
  bg: string;
  en: { name: string; tagline: string; description: string; servicesLabel: string };
  es: { name: string; tagline: string; description: string; servicesLabel: string };
  capabilities: Capability[];
};

const departments: Department[] = [
  {
    id: 'revenue', code: '01', icon: <TrendingUp size={18} strokeWidth={1.8} />, color: 'text-emerald-700', bg: 'bg-emerald-50',
    en: { name: 'Revenue Department', tagline: 'The capability to generate qualified meetings and pipeline.', description: 'Everything tied directly to revenue generation, follow-up speed, pipeline movement, and commercial execution.', servicesLabel: 'Capabilities' },
    es: { name: 'Revenue Department', tagline: 'La capacidad de generar reuniones calificadas y pipeline.', description: 'Todo lo que impacta directamente la generación de ingresos, velocidad de seguimiento, avance del pipeline y ejecución comercial.', servicesLabel: 'Capacidades' },
    capabilities: [
      { key: 'leadgen', en: 'Lead Generation', es: 'Generación de Leads' },
      { key: 'outbound', en: 'Outbound', es: 'Outbound' },
      { key: 'appointments', en: 'Appointment Setting', es: 'Agendamiento de Citas' },
      { key: 'crmfollowup', en: 'CRM Follow-up', es: 'Seguimiento CRM' },
      { key: 'proposaldesk', en: 'Proposal Management', es: 'Gestión de Propuestas' },
      { key: 'salesadmin', en: 'Sales Admin', es: 'Administración Comercial' },
      { key: 'partneroutreach', en: 'Partnership Outreach', es: 'Outreach de Alianzas' },
    ],
  },
  {
    id: 'customer-success', code: '02', icon: <HeartHandshake size={18} strokeWidth={1.8} />, color: 'text-rose-700', bg: 'bg-rose-50',
    en: { name: 'Customer Success', tagline: 'The capability to retain, support, and grow accounts.', description: 'Everything after the sale: onboarding, support, renewals, retention, upsells, reviews, and community continuity.', servicesLabel: 'Capabilities' },
    es: { name: 'Customer Success', tagline: 'La capacidad de retener, soportar y expandir cuentas.', description: 'Todo lo que ocurre después de la venta: onboarding, soporte, renovaciones, retención, upsells, reseñas y continuidad de comunidad.', servicesLabel: 'Capacidades' },
    capabilities: [
      { key: 'onboarding', en: 'Onboarding', es: 'Onboarding' }, { key: 'support', en: 'Support', es: 'Soporte' }, { key: 'renewals', en: 'Renewals', es: 'Renovaciones' },
      { key: 'retention', en: 'Retention', es: 'Retención' }, { key: 'upsells', en: 'Upsells', es: 'Upsells' }, { key: 'community', en: 'Community', es: 'Comunidad' }, { key: 'reviews', en: 'Reviews', es: 'Reseñas' },
    ],
  },
  {
    id: 'operations', code: '03', icon: <Wrench size={18} strokeWidth={1.8} />, color: 'text-slate-700', bg: 'bg-slate-100',
    en: { name: 'Operations Department', tagline: 'The capability to keep your business running every day.', description: 'Your virtual COO layer: processes, reporting, admin support, documentation, inbox, and operational follow-through.', servicesLabel: 'Capabilities' },
    es: { name: 'Operations Department', tagline: 'La capacidad de mantener tu operación funcionando todos los días.', description: 'Tu capa de COO virtual: procesos, reportes, soporte administrativo, documentación, inbox y seguimiento operativo.', servicesLabel: 'Capacidades' },
    capabilities: [
      { key: 'sops', en: 'SOP Builder', es: 'Constructor de SOPs' }, { key: 'reporting', en: 'Reporting', es: 'Reportes' }, { key: 'ea', en: 'Executive Assistant', es: 'Asistente Ejecutivo' },
      { key: 'inbox', en: 'Inbox', es: 'Inbox' }, { key: 'dataentry', en: 'Data Entry', es: 'Data Entry' }, { key: 'projectfollowup', en: 'Project Follow-up', es: 'Seguimiento de Proyectos' },
      { key: 'vendorops', en: 'VendorOps', es: 'Gestión de Proveedores' }, { key: 'meetingnotes', en: 'Meeting Notes', es: 'Notas de Reunión' }, { key: 'doccontrol', en: 'Document Control', es: 'Control Documental' },
    ],
  },
  {
    id: 'finance', code: '04', icon: <Coins size={18} strokeWidth={1.8} />, color: 'text-amber-700', bg: 'bg-amber-50',
    en: { name: 'Finance Department', tagline: 'The capability to control cash flow, treasury, and collections.', description: 'Built for international teams, agencies, crypto businesses, and founders who need operational finance without hiring a full accounting team.', servicesLabel: 'Capabilities' },
    es: { name: 'Finance Department', tagline: 'La capacidad de controlar tesorería, cobranzas y flujo de caja.', description: 'Diseñado para equipos internacionales, agencias, empresas crypto y founders que necesitan finanzas operativas sin contratar un departamento contable completo.', servicesLabel: 'Capacidades' },
    capabilities: [
      { key: 'treasury', en: 'Treasury', es: 'Tesorería' }, { key: 'wallets', en: 'Wallet Monitoring', es: 'Monitoreo de Wallets' }, { key: 'invoice', en: 'Invoice Collection', es: 'Cobranza de Facturas' },
      { key: 'usdt', en: 'USDT Reconciliation', es: 'Conciliación USDT' }, { key: 'expense', en: 'Expense Reports', es: 'Reportes de Gastos' }, { key: 'payments', en: 'Payment Follow-ups', es: 'Seguimiento de Pagos' },
      { key: 'payroll', en: 'Payroll Tracking', es: 'Seguimiento de Nómina' }, { key: 'vendors', en: 'Vendor Payments', es: 'Pagos a Proveedores' },
    ],
  },
  {
    id: 'compliance', code: '05', icon: <ShieldCheck size={18} strokeWidth={1.8} />, color: 'text-blue-700', bg: 'bg-blue-50',
    en: { name: 'Compliance Department', tagline: 'The capability to stay audit-ready and operationally protected.', description: 'High-value support for Europe, fintech, SaaS and regulated sectors that need reliable compliance execution.', servicesLabel: 'Capabilities' },
    es: { name: 'Compliance Department', tagline: 'La capacidad de estar listo para auditorías y protegido operativamente.', description: 'Soporte de alto valor para Europa, fintech, SaaS y sectores regulados que necesitan una ejecución de compliance confiable.', servicesLabel: 'Capacidades' },
    capabilities: [
      { key: 'kyc', en: 'KYC', es: 'KYC' }, { key: 'kyb', en: 'KYB', es: 'KYB' }, { key: 'aml', en: 'AML', es: 'AML' },
      { key: 'docs', en: 'Document Collection', es: 'Recolección Documental' }, { key: 'contracts', en: 'Contract Tracking', es: 'Seguimiento de Contratos' }, { key: 'gdpr', en: 'GDPR Requests', es: 'Solicitudes GDPR' },
      { key: 'due', en: 'Due Diligence', es: 'Due Diligence' }, { key: 'audit', en: 'Audit Preparation', es: 'Preparación de Auditorías' },
    ],
  },
  {
    id: 'growth', code: '06', icon: <Megaphone size={18} strokeWidth={1.8} />, color: 'text-violet-700', bg: 'bg-violet-50',
    en: { name: 'Growth Department', tagline: 'The capability to expand awareness, reach, and demand.', description: 'Marketing operations focused on output and execution, not vanity. Designed to create attention that compounds into pipeline.', servicesLabel: 'Capabilities' },
    es: { name: 'Growth Department', tagline: 'La capacidad de expandir awareness, alcance y demanda.', description: 'Operaciones de marketing enfocadas en output y ejecución, no en vanity metrics. Diseñado para crear atención que se convierte en pipeline.', servicesLabel: 'Capacidades' },
    capabilities: [
      { key: 'content', en: 'Content', es: 'Contenido' }, { key: 'podcast', en: 'Podcast Outreach', es: 'Outreach a Podcasts' }, { key: 'grants', en: 'Grant Applications', es: 'Aplicaciones a Grants' },
      { key: 'events', en: 'Event Applications', es: 'Aplicaciones a Eventos' }, { key: 'influencers', en: 'Influencer Outreach', es: 'Outreach a Influencers' }, { key: 'social', en: 'Social Media', es: 'Social Media' },
      { key: 'newsletter', en: 'Newsletter', es: 'Newsletter' }, { key: 'research', en: 'Research', es: 'Research' }, { key: 'seo', en: 'SEO Support', es: 'Soporte SEO' },
    ],
  },
  {
    id: 'community', code: '07', icon: <Users size={18} strokeWidth={1.8} />, color: 'text-teal-700', bg: 'bg-teal-50',
    en: { name: 'Community Department', tagline: 'The capability to grow and sustain a living audience.', description: 'For crypto, education, memberships, nonprofits, and movements that need moderation, engagement, response, and continuity across platforms.', servicesLabel: 'Capabilities' },
    es: { name: 'Community Department', tagline: 'La capacidad de crecer y sostener una audiencia viva.', description: 'Para crypto, educación, memberships, nonprofits y movimientos que necesitan moderación, engagement, respuesta y continuidad en múltiples plataformas.', servicesLabel: 'Capacidades' },
    capabilities: [
      { key: 'discord', en: 'Discord', es: 'Discord' }, { key: 'telegram', en: 'Telegram', es: 'Telegram' }, { key: 'whatsapp', en: 'WhatsApp', es: 'WhatsApp' },
      { key: 'skool', en: 'Skool', es: 'Skool' }, { key: 'facebook', en: 'Facebook Groups', es: 'Facebook Groups' }, { key: 'circle', en: 'Circle', es: 'Circle' },
      { key: 'mighty', en: 'Mighty Networks', es: 'Mighty Networks' }, { key: 'moderation', en: 'Moderation', es: 'Moderación' }, { key: 'engagement', en: 'Engagement', es: 'Engagement' },
    ],
  },
  {
    id: 'creative', code: '08', icon: <Palette size={18} strokeWidth={1.8} />, color: 'text-pink-700', bg: 'bg-pink-50',
    en: { name: 'Creative Studio', tagline: 'The capability to produce world-class visual content.', description: 'A full creative execution layer for brands that need content, visuals, editing, and asset production without building an internal studio.', servicesLabel: 'Services' },
    es: { name: 'Creative Studio', tagline: 'La capacidad de producir contenido visual de clase mundial.', description: 'Una capa completa de ejecución creativa para marcas que necesitan contenido, visuales, edición y producción de assets sin construir un estudio interno.', servicesLabel: 'Servicios' },
    capabilities: [
      { key: 'smm', en: 'Social Media Management', es: 'Gestión de Social Media' }, { key: 'cm', en: 'Community Management', es: 'Gestión de Comunidad' }, { key: 'gd', en: 'Graphic Design', es: 'Diseño Gráfico' },
      { key: 'brand', en: 'Brand Assets', es: 'Assets de Marca' }, { key: 'video', en: 'Video Editing', es: 'Edición de Video' }, { key: 'aivideo', en: 'AI Video Editing', es: 'Edición de Video con IA' },
      { key: 'shorts', en: 'Short-form Clips', es: 'Clips de Formato Corto' }, { key: 'motion', en: 'Motion Graphics', es: 'Motion Graphics' }, { key: 'captions', en: 'Captions & Subtitles', es: 'Captions y Subtítulos' },
      { key: 'color', en: 'Color Correction', es: 'Corrección de Color' }, { key: 'thumbs', en: 'Thumbnail Design', es: 'Diseño de Thumbnails' }, { key: 'multiplatform', en: 'Multi-platform Publishing', es: 'Publicación Multiplataforma' },
    ],
  },
  {
    id: 'technology', code: '09', icon: <Blocks size={18} strokeWidth={1.8} />, color: 'text-indigo-700', bg: 'bg-indigo-50',
    en: { name: 'Technology', tagline: 'The capability to build and maintain your digital infrastructure.', description: 'A high-demand department for startups and modern operators who need CRM, websites, integrations, chatbots, and working systems.', servicesLabel: 'Services' },
    es: { name: 'Technology', tagline: 'La capacidad de construir y mantener tu infraestructura digital.', description: 'Un departamento de alta demanda para startups y operadores modernos que necesitan CRM, sitios, integraciones, chatbots y sistemas funcionando.', servicesLabel: 'Servicios' },
    capabilities: [
      { key: 'ghl', en: 'GoHighLevel', es: 'GoHighLevel' }, { key: 'hubspot', en: 'HubSpot', es: 'HubSpot' }, { key: 'crmdev', en: 'CRM Development', es: 'Desarrollo CRM' },
      { key: 'webflow', en: 'Webflow', es: 'Webflow' }, { key: 'wordpress', en: 'WordPress', es: 'WordPress' }, { key: 'shopify', en: 'Shopify', es: 'Shopify' },
      { key: 'api', en: 'API Integrations', es: 'Integraciones API' }, { key: 'zapier', en: 'Zapier', es: 'Zapier' }, { key: 'make', en: 'Make', es: 'Make' },
      { key: 'n8n', en: 'n8n', es: 'n8n' }, { key: 'supabase', en: 'Supabase', es: 'Supabase' }, { key: 'firebase', en: 'Firebase', es: 'Firebase' },
      { key: 'fullstack', en: 'Full Stack Development', es: 'Desarrollo Full Stack' }, { key: 'landing', en: 'Landing Pages', es: 'Landing Pages' }, { key: 'chatbots', en: 'Chatbots', es: 'Chatbots' }, { key: 'agents', en: 'AI Agents', es: 'Agentes de IA' },
    ],
  },
  {
    id: 'data-automation', code: '10', icon: <BarChart3 size={18} strokeWidth={1.8} />, color: 'text-cyan-700', bg: 'bg-cyan-50',
    en: { name: 'Data & Automation', tagline: 'The capability to turn data into decisions.', description: 'Ideal for companies that need clean data, enriched pipelines, dashboards, imports, migrations, and repeatable reporting.', servicesLabel: 'Services' },
    es: { name: 'Data & Automation', tagline: 'La capacidad de convertir datos en decisiones.', description: 'Ideal para empresas que necesitan datos limpios, pipelines enriquecidos, dashboards, importaciones, migraciones y reportes repetibles.', servicesLabel: 'Servicios' },
    capabilities: [
      { key: 'entry', en: 'Data Entry', es: 'Data Entry' }, { key: 'scraping', en: 'Advanced Web Scraping', es: 'Web Scraping Avanzado' }, { key: 'enrichment', en: 'Lead Enrichment', es: 'Enriquecimiento de Leads' },
      { key: 'cleaning', en: 'Data Cleaning', es: 'Limpieza de Datos' }, { key: 'migration', en: 'Data Migration', es: 'Migración de Datos' }, { key: 'imports', en: 'CRM Imports', es: 'Importaciones CRM' },
      { key: 'sheets', en: 'Spreadsheet Automation', es: 'Automatización de Hojas de Cálculo' }, { key: 'dashboards', en: 'Dashboards', es: 'Dashboards' }, { key: 'etl', en: 'ETL', es: 'ETL' },
      { key: 'db', en: 'Database Maintenance', es: 'Mantenimiento de Base de Datos' }, { key: 'bi', en: 'Business Intelligence', es: 'Business Intelligence' }, { key: 'reportsauto', en: 'Report Automation', es: 'Automatización de Reportes' },
    ],
  },
  {
    id: 'executive-office', code: '11', icon: <BriefcaseBusiness size={18} strokeWidth={1.8} />, color: 'text-stone-700', bg: 'bg-stone-100',
    en: { name: 'Executive Office', tagline: 'The capability to operate the office of the CEO.', description: 'A premium department for founders, executives, and operators who need leverage at the highest level of decision-making and follow-through.', servicesLabel: 'Services' },
    es: { name: 'Executive Office', tagline: 'La capacidad de operar la oficina del CEO.', description: 'Un departamento premium para founders, ejecutivos y operadores que necesitan apalancamiento al nivel más alto de decisión y ejecución.', servicesLabel: 'Servicios' },
    capabilities: [
      { key: 'assistant', en: 'Executive Assistant', es: 'Asistente Ejecutivo' }, { key: 'execinbox', en: 'Inbox', es: 'Inbox' }, { key: 'calendar', en: 'Calendar', es: 'Calendario' },
      { key: 'travel', en: 'Travel', es: 'Viajes' }, { key: 'notes', en: 'Meeting Notes', es: 'Notas de Reunión' }, { key: 'research', en: 'Research', es: 'Research' },
      { key: 'presentations', en: 'Presentations', es: 'Presentaciones' }, { key: 'kpis', en: 'KPI Reports', es: 'Reportes KPI' }, { key: 'board', en: 'Board Reports', es: 'Reportes para Board' },
      { key: 'followups', en: 'Follow-ups', es: 'Follow-ups' }, { key: 'vendorscoord', en: 'Vendor Coordination', es: 'Coordinación de Proveedores' },
    ],
  },
  {
    id: 'faith-operations', code: '12', icon: <BookHeart size={18} strokeWidth={1.8} />, color: 'text-orange-700', bg: 'bg-orange-50',
    en: { name: 'Faith Operations', tagline: 'The capability to support churches, movements, schools, and Catholic NGOs.', description: 'A broader operating layer for ministries, diocesan offices, foundations, associations, schools, and mission-driven organizations.', servicesLabel: 'Services' },
    es: { name: 'Faith Operations', tagline: 'La capacidad de apoyar iglesias, movimientos, colegios y ONGs católicas.', description: 'Una capa operativa más amplia para ministerios, oficinas diocesanas, fundaciones, asociaciones, colegios y organizaciones con propósito.', servicesLabel: 'Servicios' },
    capabilities: [
      { key: 'office', en: 'Church Office', es: 'Oficina de Iglesia' }, { key: 'volunteers', en: 'Volunteer Management', es: 'Gestión de Voluntarios' }, { key: 'pastoral', en: 'Pastoral Follow-up', es: 'Seguimiento Pastoral' },
      { key: 'donors', en: 'Donor Management', es: 'Gestión de Donantes' }, { key: 'events', en: 'Event Registration', es: 'Registro de Eventos' }, { key: 'pilgrimage', en: 'Pilgrimage Logistics', es: 'Logística de Peregrinaciones' },
      { key: 'catechesis', en: 'Catechesis Enrollment', es: 'Inscripción a Catequesis' }, { key: 'certificates', en: 'Certificate Requests', es: 'Solicitud de Certificados' }, { key: 'mass', en: 'Mass Intentions', es: 'Intenciones de Misa' },
      { key: 'whatsappsupport', en: 'WhatsApp Support', es: 'Atención por WhatsApp' }, { key: 'newsletter', en: 'Newsletter', es: 'Newsletter' }, { key: 'crm', en: 'CRM', es: 'CRM' },
      { key: 'fundraising', en: 'Fundraising', es: 'Fundraising' }, { key: 'campaigns', en: 'Campaigns', es: 'Campañas' }, { key: 'schools', en: 'Schools', es: 'Colegios' },
      { key: 'diocese', en: 'Diocesan Offices', es: 'Oficinas Diocesanas' }, { key: 'movements', en: 'Movements', es: 'Movimientos' }, { key: 'ngos', en: 'Catholic NGOs', es: 'ONGs Católicas' },
    ],
  },
];

const includesSeal = [
  { en: 'Dedicated AI', es: 'IA Dedicada', icon: <Bot size={14} /> }, { en: 'Certified Operator', es: 'Operador Certificado', icon: <BadgeCheck size={14} /> },
  { en: 'Custom SOPs', es: 'SOPs Personalizados', icon: <FileText size={14} /> }, { en: 'Automation Layer', es: 'Capa de Automatización', icon: <Sparkles size={14} /> },
  { en: 'Live Dashboard', es: 'Dashboard en Vivo', icon: <BarChart3 size={14} /> }, { en: 'QA & Supervision', es: 'QA y Supervisión', icon: <FileCheck2 size={14} /> },
  { en: 'Weekly Reports', es: 'Reportes Semanales', icon: <CircleGauge size={14} /> }, { en: '48-hour Deployment', es: 'Despliegue en 48h', icon: <ArrowRight size={14} /> },
  { en: 'Secure Operations', es: 'Operaciones Seguras', icon: <ShieldCheck size={14} /> }, { en: 'Continuous Improvement', es: 'Mejora Continua', icon: <BrainCircuit size={14} /> },
];

const plans = [
  { id: 'build', en: { name: 'BUILD', desc: 'Empieza con las capacidades esenciales.' }, es: { name: 'BUILD', desc: 'Empieza con las capacidades esenciales.' }, price: 699, max: 3, target: 'Startups • Founders • Agencias pequeñas' },
  { id: 'grow', en: { name: 'GROW', desc: 'Construye tu primer departamento operativo.' }, es: { name: 'GROW', desc: 'Construye tu primer departamento operativo.' }, price: 1299, max: 7, target: 'Empresas de 5-20 personas' },
  { id: 'scale', en: { name: 'SCALE', desc: 'Conecta varios departamentos y escala sin contratar más personal.' }, es: { name: 'SCALE', desc: 'Conecta varios departamentos y escala sin contratar más personal.' }, price: 2199, max: 14, target: 'Agencias • SaaS • Crypto • Equipos remotos' },
  { id: 'os', en: { name: 'OPERATING SYSTEM', desc: 'Instala un sistema operativo completo para tu empresa.' }, es: { name: 'OPERATING SYSTEM', desc: 'Instala un sistema operativo completo para tu empresa.' }, price: 3799, max: 30, target: 'Empresas que ya facturan' },
];

const extraCapacityPrice = 149;

const copy = {
  en: {
    eyebrow: 'The Operations Marketplace', h2: 'Assemble Your Operations Team',
    p: 'You are installing operational capabilities. Not hiring an assistant. You pay for active capabilities, never per hour.',
    selectedLabel: 'Active Capabilities',
    includedTitle: 'Every Department Includes', includedSeal: 'ByP Operating Standard',
    tiersEyebrow: 'Pricing based on active capabilities', tiersH2: 'Pay for capabilities activated. Never per hour.',
    cta: 'Activate this capability', ctaSelection: 'Book my configuration', quoteBtn: 'Get quote',
    capabilitiesLabel: 'Capabilities selected', departmentWordSingular: 'department', departmentWordPlural: 'departments',
    extra: '+ Extra capability', extraPrice: '$149/mo', nextPlan: 'Next recommended plan', from: 'from',
  },
  es: {
    eyebrow: 'Marketplace de Operaciones', h2: 'Ensambla tu Equipo Operativo',
    p: 'Estás instalando capacidades operativas. No contratas un asistente. Pagas por capacidades activas, nunca por hora.',
    selectedLabel: 'Capacidades Activas', includedTitle: 'Cada Departamento Incluye', includedSeal: 'Estándar Operativo ByP',
    tiersEyebrow: 'Precios según capacidades activas', tiersH2: 'Pagas por capacidades activadas. Nunca por hora.',
    cta: 'Activar esta capacidad', ctaSelection: 'Agendar mi configuración', quoteBtn: 'Cotizar',
    capabilitiesLabel: 'Capacidades seleccionadas', departmentWordSingular: 'departamento', departmentWordPlural: 'departamentos',
    extra: '+ Capacidad adicional', extraPrice: '$149/mes', nextPlan: 'Próximo plan recomendado', from: 'desde',
  },
};

const Marketplace = ({ lang }: { lang: Lang }) => {
  const [activeDept, setActiveDept] = useState<string>('revenue');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const t = copy[lang];
  const current = departments.find((d) => d.id === activeDept)!;

  const toggleCapability = (deptId: string, capKey: string) => {
    const id = `${deptId}:${capKey}`;
    const next = new Set(selected);
    if (next.has(id)) next.delete(id); else next.add(id);
    setSelected(next);
  };

  const selectedCount = selected.size;
  const currentPlan = plans.find((p) => selectedCount <= p.max) || plans[3];
  const nextPlan = plans.find((p) => p.max > currentPlan.max);
  const extraCount = Math.max(0, selectedCount - currentPlan.max);

  return (
    <section id="marketplace" className="py-28 relative overflow-hidden bg-[#FDFCFB]">
      <div className="absolute inset-0 pointer-events-none opacity-[0.03]" style={{ backgroundImage: 'radial-gradient(circle, #1A202C 1px, transparent 1px)', backgroundSize: '32px 32px' }} />
      <div className="absolute top-40 -left-20 w-96 h-96 bg-amber-100/40 blur-[120px] rounded-full pointer-events-none" />
      <div className="absolute bottom-40 -right-20 w-96 h-96 bg-blue-100/30 blur-[120px] rounded-full pointer-events-none" />

      <div className="relative max-w-7xl mx-auto px-6">
        <div className="text-center mb-16 max-w-4xl mx-auto">
          <div className="inline-flex items-center gap-2 text-[10px] font-bold text-amber-700 uppercase tracking-[0.25em] mb-6">
            <span className="w-8 h-px bg-amber-400" />{t.eyebrow}<span className="w-8 h-px bg-amber-400" />
          </div>
          <h2 className="text-4xl md:text-6xl font-serif font-bold text-[#1A202C] tracking-tight mb-6 leading-[1.05]">{t.h2}</h2>
          <p className="text-slate-600 text-lg leading-relaxed font-light">{t.p}</p>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-6 md:p-8 shadow-xl shadow-slate-200/30 mb-14">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-5 mb-6">
            <div><p className="text-[10px] font-bold uppercase tracking-[0.25em] text-amber-700 mb-2">{t.includedSeal}</p><h3 className="text-2xl md:text-3xl font-serif font-bold text-[#1A202C]">{t.includedTitle}</h3></div>
            <div className="inline-flex items-center gap-2 rounded-full bg-[#1A202C] px-4 py-2 text-white text-xs font-semibold w-fit"><BadgeCheck size={14} />{t.includedSeal}</div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
            {includesSeal.map((item) => (
              <div key={item.en} className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-700">
                <div className="w-8 h-8 rounded-xl bg-white border border-slate-200 text-amber-700 flex items-center justify-center shrink-0">{item.icon}</div>
                <span className="leading-tight font-medium">{item[lang]}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-24">
          <div className="lg:col-span-4 space-y-2 max-h-[780px] overflow-y-auto pr-1">
            {departments.map((dept) => {
              const isActive = activeDept === dept.id;
              const deptSelectedCount = Array.from(selected).filter((s) => s.startsWith(`${dept.id}:`)).length;
              return (
                <button key={dept.id} onClick={() => setActiveDept(dept.id)} className={cn('w-full text-left p-4 rounded-2xl border transition-all flex items-center gap-4 group', isActive ? 'bg-[#1A202C] text-white border-[#1A202C] shadow-xl shadow-slate-900/10' : 'bg-white border-slate-200 hover:border-slate-300')}>
                  <div className={cn('w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors', isActive ? 'bg-white/10 text-white' : cn(dept.bg, dept.color))}>{dept.icon}</div>
                  <div className="flex-grow min-w-0">
                    <div className="flex items-center gap-2"><span className={cn('text-[10px] font-mono font-bold', isActive ? 'text-amber-400' : 'text-slate-400')}>{dept.code}</span><span className="font-serif font-bold text-base truncate">{dept[lang].name}</span></div>
                    <p className={cn('text-xs mt-0.5 truncate', isActive ? 'text-slate-300' : 'text-slate-500')}>{dept[lang].tagline}</p>
                  </div>
                  {deptSelectedCount > 0 && <div className={cn('shrink-0 w-6 h-6 rounded-full text-[10px] font-bold flex items-center justify-center', isActive ? 'bg-amber-500 text-white' : 'bg-[#1A202C] text-white')}>{deptSelectedCount}</div>}
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-8">
            <AnimatePresence mode="wait">
              <motion.div key={activeDept} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.3 }} className="rounded-3xl bg-white border border-slate-200 p-8 md:p-10 shadow-xl shadow-slate-200/40">
                <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-6 mb-8 pb-8 border-b border-slate-100">
                  <div className="flex items-start gap-4">
                    <div className={cn('w-14 h-14 rounded-2xl flex items-center justify-center', current.bg, current.color)}>{current.icon}</div>
                    <div>
                      <p className="text-[10px] font-mono font-bold text-slate-400 tracking-widest mb-1">DEPARTMENT {current.code}</p>
                      <h3 className="text-2xl md:text-3xl font-serif font-bold text-[#1A202C]">{current[lang].name}</h3>
                      <p className="text-slate-500 text-sm mt-1 italic">{current[lang].tagline}</p>
                      <p className="text-slate-600 text-sm leading-7 mt-4 max-w-2xl">{current[lang].description}</p>
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 w-fit"><BadgeCheck size={14} className="text-amber-700" />{t.includedSeal}</div>
                </div>

                <div className="mb-4 flex items-center justify-between gap-4">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.25em]">{current[lang].servicesLabel}</p>
                  <p className="text-xs text-slate-500">{t.capabilitiesLabel}: {Array.from(selected).filter((s) => s.startsWith(`${current.id}:`)).length}</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-8">
                  {current.capabilities.map((cap, idx) => {
                    const id = `${current.id}:${cap.key}`;
                    const isSelected = selected.has(id);
                    return (
                      <motion.button key={cap.key} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: idx * 0.03 }} onClick={() => toggleCapability(current.id, cap.key)} className={cn('group flex items-center gap-3 p-4 rounded-xl border transition-all text-left', isSelected ? 'bg-[#1A202C] border-[#1A202C] text-white' : 'bg-slate-50/60 border-slate-200 hover:border-slate-900/40 hover:bg-white')}>
                        <div className={cn('w-5 h-5 rounded-md border-2 shrink-0 flex items-center justify-center transition-all', isSelected ? 'bg-amber-500 border-amber-500' : 'border-slate-300 group-hover:border-slate-900')}>{isSelected && <Check size={12} className="text-white" strokeWidth={3} />}</div>
                        <span className={cn('text-sm font-medium', isSelected ? 'text-white' : 'text-slate-700')}>{cap[lang]}</span>
                      </motion.button>
                    );
                  })}
                </div>

                <a href="#audit" className="flex-grow inline-flex items-center justify-center gap-2 bg-[#1A202C] text-white px-6 py-3.5 rounded-xl font-bold text-sm hover:bg-slate-800 transition-all">{t.cta}<ArrowRight size={16} /></a>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        <AnimatePresence>
          {selectedCount > 0 && (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }} className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 max-w-2xl w-[calc(100%-3rem)]">
              <div className="bg-[#1A202C] text-white rounded-2xl shadow-2xl shadow-slate-900/40 p-5 flex flex-col md:flex-row items-center justify-between gap-4 border border-white/10">
                <div>
                  <div className="flex items-center gap-4">
                    <div><p className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">{t.selectedLabel}</p><p className="text-xl font-serif font-bold text-amber-400 tracking-tight">{selectedCount} / {currentPlan.max}</p></div>
                    <div className="w-px h-9 bg-white/10" />
                    <div className="flex flex-wrap gap-1 text-xs max-w-[220px]"><span className="font-semibold text-amber-400">{currentPlan.en.name}</span><span className="text-slate-400">— {currentPlan.en.desc}</span></div>
                  </div>
                  <div className="mt-2 flex items-center gap-1 text-xs text-slate-400">Active capabilities: {Array.from(selected).map((s) => s.split(':')[1]).join(', ')}</div>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <div className="text-right"><span className="text-2xl font-serif font-bold">${currentPlan.price}</span><span className="text-xs text-slate-400">/mo</span>{extraCount > 0 && <div className="text-xs text-amber-400">+ {extraCount} × {t.extra} (${extraCapacityPrice * extraCount})</div>}</div>
                  <a href="#audit" className="bg-amber-500 hover:bg-amber-400 text-white text-sm font-bold px-5 py-2 rounded-xl transition-colors">{t.ctaSelection}</a>
                </div>
              </div>
              {nextPlan && <div className="text-center mt-3 text-xs text-slate-500">{t.nextPlan}: <span className="font-bold text-white">{nextPlan.en.name}</span> — ${nextPlan.price}/mo</div>}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="mt-16 pt-16 border-t border-slate-200/70">
          <div className="text-center mb-12"><p className="text-[10px] font-bold text-amber-700 uppercase tracking-[0.25em] mb-4">{t.tiersEyebrow}</p><h3 className="text-3xl md:text-4xl font-serif font-bold text-[#1A202C] tracking-tight">{t.tiersH2}</h3></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {plans.map((plan, i) => (
              <div key={i} className={cn('relative rounded-2xl p-6 border transition-all', i === 1 ? 'bg-[#1A202C] text-white border-[#1A202C] shadow-xl shadow-slate-900/20' : 'bg-white border-slate-200 hover:border-slate-300')}>
                {i === 1 && <div className="absolute -top-2 left-6 px-2 py-0.5 rounded-full bg-amber-500 text-white text-[9px] font-bold uppercase tracking-widest">★ Popular</div>}
                <h4 className={cn('font-serif font-bold text-xl mb-1', i === 1 ? 'text-white' : 'text-[#1A202C]')}>{plan[lang].name}</h4>
                <p className={cn('text-xs mb-4', i === 1 ? 'text-slate-400' : 'text-slate-500')}>{plan[lang].desc}</p>
                <div className="flex items-baseline gap-1 mb-5"><span className={cn('text-xs', i === 1 ? 'text-slate-400' : 'text-slate-500')}>{t.from}</span><span className={cn('text-3xl font-serif font-bold', i === 1 ? 'text-white' : 'text-[#1A202C]')}>${plan.price}</span><span className={cn('text-xs', i === 1 ? 'text-slate-400' : 'text-slate-500')}>USD/mo</span></div>
                <div className="text-xs text-slate-500 mb-6">Up to {plan.max} active capabilities<br />{plan.target}</div>
                <a href="#audit" className={cn('block w-full text-center py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest transition-all', i === 1 ? 'bg-amber-500 hover:bg-amber-400 text-white' : 'bg-slate-100 hover:bg-slate-900 hover:text-white text-slate-700')}>{t.quoteBtn}</a>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

export default Marketplace;
