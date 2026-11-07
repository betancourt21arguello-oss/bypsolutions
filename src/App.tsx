import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  BarChart3,
  ChevronRight,
  Heart,
  Sparkles,
  BadgeCheck,
  Compass,
  ScanSearch,
  Workflow,
  PanelTopClose,
  Blocks,
  CircleDashed,
  NotebookText,
  CircleGauge,
  BriefcaseBusiness,
  LibraryBig,
  Orbit,
  ArrowUpRight,
  ShieldEllipsis,
  Zap,
  Clock,
  Globe2,
  TrendingUp,
} from 'lucide-react';
import { cn } from './lib/utils';
import Marketplace from './components/Marketplace';
import MobileLanding from './components/MobileLanding';
import DiagnosticQuiz from './components/DiagnosticQuiz';
import ActivitiesCatalog from './components/ActivitiesCatalog';
import { Spotlight } from './components/ui/spotlight';
import Robot from './components/Robot';
import { Marquee } from './components/ui/marquee';
import { NumberTicker } from './components/ui/number-ticker';
import { BorderBeam } from './components/ui/border-beam';
import { BentoGrid, BentoGridItem } from './components/ui/bento-grid';

type Lang = 'en' | 'es';

interface Content {
  nav: { works: string; why: string; pricing: string; audit: string; activities: string };
  hero: { badge: string; h1: string; p: string; cta: string; fomo: string };
  configurator: { h2: string; p: string; btn: string };
  thesis: { h2: string; p: string; cols: { title: string; desc: string }[] };
  process: {
    eyebrow: string;
    h2: string;
    p: string;
    note: string;
    steps: { title: string; desc: string }[];
  };
  whyChoose: {
    eyebrow: string;
    h2: string;
    p: string;
    items: { title: string; desc: string }[];
  };
  marketplace: { h2: string; p: string; btn: string; items: { name: string; price: string; desc: string }[] };
  standard: { h2: string; items: string[] };
  index: { h2: string; metrics: { label: string; value: number; suffix: string; desc: string }[] };
  footer: { h2: string; p: string; cta: string; fomo: string; ethic: string; donate: string };
}

const translations: Record<Lang, Content> = {
  en: {
    nav: { works: 'How It Works', why: 'Why Us', pricing: 'Pricing', audit: 'Get Your Free Audit', activities: 'Activities Catalog' },
    hero: {
      badge: 'ByP Solutions | Executive AI Departments',
      h1: 'Stop managing tasks. Start leading with purpose.',
      p: 'Access the hidden gem of operational support: modular capabilities powered by AI and executed by elite talent.',
      cta: "Discover How Much Time You're Losing →",
      fomo: '⏳ Solo tomamos 5 empresas nuevas al mes para garantizar excelencia. Cupos de este mes: 5/5.',
    },
    configurator: {
      h2: 'Your time is your most sacred asset. Where are you losing it?',
      p: 'We are not a catalog of assistants. We are operational architects. Take the 60-second diagnostic and design your ideal structure.',
      btn: 'Start Operations Design',
    },
    thesis: {
      h2: 'The best-kept secret in global efficiency.',
      p: 'We don\'t base our trust on promises, but on the reality of the world\'s most resilient talent and unwavering ethics.',
      cols: [
        { title: 'Resilience - Venezuelan Talent', desc: 'Venezuelan talent is globally recognized for its adaptability in complex environments. You don\'t just hire an employee; you hire pure ingenuity and resilience.' },
        { title: 'Values - Stewardship', desc: 'Guided by principles of integrity and stewardship. We treat your business with the dedication of those who see work as a true vocation.' },
        { title: 'AI Synergy', desc: 'The perfect bridge: Tenacious human talent + Cutting-edge automations = Exponential productivity.' },
      ],
    },
    process: {
      eyebrow: 'Process',
      h2: 'From zero to operating in 48 hours',
      p: 'A simple, transparent process designed for results from week one.',
      note: 'No long-term contracts · SOPs included · Weekly KPIs · VA swap without penalty',
      steps: [
        { title: 'Operational Diagnostic', desc: 'We analyze your current operation, identify bottlenecks, and define what to delegate first for maximum impact.' },
        { title: 'Talent Matching', desc: 'We select the specialist that best fits your needs. Vetted, tested and specialized. Never random.' },
        { title: 'Onboarding in 48h', desc: 'Your department goes live quickly with systems access, documented workflows and performance metrics from day one.' },
        { title: 'Reports & Scale', desc: 'Weekly reviews, clear KPIs and the flexibility to scale your team whenever your business needs it.' },
      ],
    },
    whyChoose: {
      eyebrow: 'Why choose ByP Solutions',
      h2: 'The difference between hiring a random freelancer and having a strategic operations partner.',
      p: 'We build departments, not individual tasks. Each capability involves AI, SOPs, trained human support and QA.',
      items: [
        { title: 'Vetted Hidden Gems', desc: 'Every professional passes through rigorous skill testing, communication evaluation and autonomy assessment.' },
        { title: 'Multi-skilled professionals', desc: 'Our talent brings cross-functional skills that multiply output without multiplying headcount.' },
        { title: 'Transparent metrics', desc: 'Productivity dashboard, tasks completed and KPI visibility without micromanagement.' },
        { title: 'Systems from day one', desc: 'We deliver SOPs, workflows and documentation from the start. Your department is ready to produce.' },
        { title: 'Resilient & trustworthy', desc: 'NDAs, controlled access and security protocols. Backup coverage included.' },
        { title: 'Real scalability', desc: 'Start with one department and scale to a full operating stack without friction.' },
      ],
    },
    marketplace: {
      h2: 'Build Your AI Department',
      p: 'You do not buy a support assistant. You install a department. Each module is built around AI, SOPs, trained humans, dashboards and QA.',
      btn: 'Activate Module',
      items: [
        { name: 'Revenue Dept', price: '$999/mo', desc: 'Lead Generation, Outbound, Appointment Setting, CRM Follow-up.' },
        { name: 'Customer Success Dept', price: '$1,299/mo', desc: 'Onboarding, Retention, Support 24/7, Reviews.' },
        { name: 'Operations Dept (The COO)', price: '$1,499/mo', desc: 'SOPs, reporting, executive assistance, inbox and project follow-up.' },
        { name: 'Finance & Treasury Dept', price: '$1,399/mo', desc: 'Wallet monitoring, invoicing, USDT reconciliation, payment follow-ups.' },
        { name: 'Compliance Dept', price: '$1,499/mo', desc: 'KYC/KYB, AML, GDPR requests, due diligence and audit prep.' },
        { name: 'Growth Dept', price: '$1,299/mo', desc: 'Podcast outreach, grants, events, content distribution and research.' },
      ],
    },
    standard: {
      h2: 'The infrastructure that makes it all work. Included in your plan.',
      items: [
        'Express Implementation (48h)',
        'Included SOP Documentation',
        'Proprietary AI Stack Integrated',
        'Real-time KPI Dashboard',
        'Zero-Downtime Guarantee',
      ],
    },
    index: {
      h2: 'Resilience & Value Index',
      metrics: [
        { label: 'Talent Retention Rate', value: 92, suffix: '%', desc: 'Based on stability of LATAM teams.' },
        { label: 'Cost Efficiency', value: 3, suffix: 'x', desc: 'Higher output per dollar than traditional hiring.' },
        { label: 'Bilingual Adaptability', value: 95, suffix: '%', desc: 'Proficiency in global culture & technical execution.' },
      ],
    },
    footer: {
      h2: "Operational chaos isn't solved with more hours, but with better systems.",
      p: 'Reclaim your freedom. Let us take care of the machinery while you take care of the vision.',
      cta: 'Schedule My Free Operational Audit',
      fomo: 'Spots available this month: 3/5.',
      ethic: 'Every project we manage directly supports Venezuelan families, fostering professional development and dignity through honest work.',
      donate: 'Support Venezuela 2026 Emergency',
    },
  },
  es: {
    nav: { works: 'Cómo Funciona', why: 'Por Qué Nosotros', pricing: 'Precios', audit: 'Obtén tu Auditoría', activities: 'Catálogo de Actividades' },
    hero: {
      badge: 'ByP Solutions | Departamentos Ejecutivos IA',
      h1: 'Deja de gestionar tareas. Empieza a liderar con propósito.',
      p: 'Accede a la joya escondida del soporte operativo: capacidades modulares impulsadas por IA y ejecutadas por talento de élite.',
      cta: 'Descubre Cuánto Tiempo Estás Perdiendo →',
      fomo: '⏳ Solo tomamos 5 empresas nuevas al mes para garantizar excelencia. Cupos de este mes: 5/5.',
    },
    configurator: {
      h2: 'Tu tiempo es tu activo más sagrado. ¿Dónde lo estás perdiendo?',
      p: 'No somos un catálogo de asistentes. Somos arquitectos de operaciones. Realiza el diagnóstico de 60 segundos y diseña tu estructura ideal.',
      btn: 'Iniciar Diseño de Operaciones',
    },
    thesis: {
      h2: 'El secreto mejor guardado de la eficiencia global.',
      p: 'No basamos nuestra confianza en promesas, sino en la realidad del talento más resiliente del mundo y una ética inquebrantable.',
      cols: [
        { title: 'Resiliencia - Talento Venezolano', desc: 'El talento venezolano es reconocido por su adaptabilidad en entornos complejos. No contratas un empleado, contratas ingenio puro y resiliencia.' },
        { title: 'Valores - Mayordomía', desc: 'Guiados por principios de integridad y mayordomía. Tratamos tu negocio con la dedicación de quien entiende el trabajo como una vocación.' },
        { title: 'Sinergia IA', desc: 'El puente perfecto: Talento humano tenaz + Automatizaciones de vanguardia = Productividad exponencial.' },
      ],
    },
    process: {
      eyebrow: 'Proceso',
      h2: 'De cero a operar en 48 horas',
      p: 'Un proceso simple, transparente y diseñado para resultados desde la primera semana.',
      note: 'Sin contratos a largo plazo · SOPs incluidos · KPIs semanales · Cambio de VA sin penalización',
      steps: [
        { title: 'Diagnóstico Operativo', desc: 'Analizamos tu operación actual, detectamos cuellos de botella y definimos qué delegar primero para máximo impacto.' },
        { title: 'Match de Talento', desc: 'Seleccionamos al especialista que mejor encaja con tus necesidades. Pre-evaluado, probado y especializado.' },
        { title: 'Onboarding en 48h', desc: 'Tu departamento entra en acción con acceso a sistemas, flujos documentados y métricas desde el día uno.' },
        { title: 'Reportes y Escalabilidad', desc: 'Revisiones semanales, KPIs claros y flexibilidad para escalar cuando tu negocio lo necesite.' },
      ],
    },
    whyChoose: {
      eyebrow: '¿Por qué elegir ByP Solutions?',
      h2: 'La diferencia entre contratar un freelancer al azar y tener un socio operativo estratégico.',
      p: 'Construimos departamentos, no tareas aisladas. Cada capacidad incluye IA, SOPs, operador humano entrenado y QA.',
      items: [
        { title: 'Joyas ocultas evaluadas', desc: 'Cada profesional pasa por pruebas rigurosas de habilidades, evaluación de comunicación y autonomía.' },
        { title: 'Profesionales multifacéticos', desc: 'Nuestro talento aporta habilidades transversales que multiplican la productividad sin multiplicar el headcount.' },
        { title: 'Métricas transparentes', desc: 'Dashboard de productividad, tareas completadas y visibilidad de KPI sin micromanagement.' },
        { title: 'Sistemas desde el día 1', desc: 'Entregamos SOPs, flujos y documentación desde el inicio. Tu departamento entra a producir.' },
        { title: 'Resilientes y confiables', desc: 'NDAs, accesos controlados y protocolos de seguridad. Cobertura de respaldo incluida.' },
        { title: 'Escalabilidad real', desc: 'Empieza con un departamento y escala a una pila operativa completa sin fricción.' },
      ],
    },
    marketplace: {
      h2: 'Construye tu Departamento IA',
      p: 'No compras un asistente de soporte. Instalas un departamento. Cada módulo se construye sobre IA, SOPs, humanos entrenados, dashboards y QA.',
      btn: 'Activar Módulo',
      items: [
        { name: 'Revenue Dept', price: '$999/mo', desc: 'Generación de Leads, Prospección, Agendamiento y Seguimiento CRM.' },
        { name: 'Customer Success Dept', price: '$1,299/mo', desc: 'Onboarding, Retención, Soporte 24/7, Reseñas.' },
        { name: 'Operations Dept (The COO)', price: '$1,499/mo', desc: 'SOPs, reportes, asistencia ejecutiva, inbox y seguimiento de proyectos.' },
        { name: 'Finance & Treasury Dept', price: '$1,399/mo', desc: 'Monitoreo de wallets, facturación, conciliación USDT y cobranza.' },
        { name: 'Compliance Dept', price: '$1,499/mo', desc: 'KYC/KYB, AML, solicitudes GDPR, due diligence y prep. de auditorías.' },
        { name: 'Growth Dept', price: '$1,299/mo', desc: 'Outreach de podcasts, grants, eventos, distribución de contenido e investigación.' },
      ],
    },
    standard: {
      h2: 'La infraestructura que hace que todo funcione. Incluido en tu plan.',
      items: [
        'Implementación Express (48h)',
        'Documentación de SOPs incluida',
        'Stack de IA propietario integrado',
        'Dashboard de KPIs en tiempo real',
        'Garantía Zero-Downtime',
      ],
    },
    index: {
      h2: 'Índice de Resiliencia y Valor',
      metrics: [
        { label: 'Tasa de Retención', value: 92, suffix: '%', desc: 'Basado en estabilidad de equipos LATAM.' },
        { label: 'Eficiencia de Costos', value: 3, suffix: 'x', desc: 'Mayor output por dólar que contratación tradicional.' },
        { label: 'Adaptabilidad Bilingüe', value: 95, suffix: '%', desc: 'Dominio de cultura global y ejecución técnica.' },
      ],
    },
    footer: {
      h2: 'El caos operativo no se resuelve con más horas, sino con mejores sistemas.',
      p: 'Recupera tu libertad. Deja que nosotros cuidemos de la maquinaria mientras tú cuidas de la visión.',
      cta: 'Agendar mi Auditoría Operativa Gratuita',
      fomo: 'Espacios disponibles para este mes: 3/5.',
      ethic: 'Cada proyecto que gestionamos apoya directamente a familias venezolanas, fomentando el desarrollo profesional y la dignidad a través del trabajo honesto.',
      donate: 'Apoyo ante Emergencia Venezuela 2026',
    },
  },
};

const clientLogos = [
  "https://raw.githubusercontent.com/konfig-sdks/openapi-examples/HEAD/fastspring/logo.png",
  "https://reporting-pal.com/logo/full_logo.png",
  "https://mdinsurance.net/wp-content/uploads/2019/08/pequeno.png",
  "https://mma.prnewswire.com/media/1443194/RecargaPay_Logo.jpg?p=facebook",
  "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcR-U4O1JBfXEZUpMQ8d14_jttx9JHTx1lYElLnxc4SM_w&s=10",
  "https://highlevel-solutions.com/wp-content/uploads/2024/09/logo3.png",
];

const trustIndicators = [
  { icon: <Clock size={18} />, label: 'Live in 48h' },
  { icon: <ShieldEllipsis size={18} />, label: 'NDA & Security' },
  { icon: <Globe2 size={18} />, label: 'Bilingual Teams' },
  { icon: <TrendingUp size={18} />, label: 'Weekly KPIs' },
  { icon: <Zap size={18} />, label: 'AI-Powered' },
];

function App() {
  const [lang, setLang] = useState<Lang>('es');
  const [isMobile, setIsMobile] = useState(false);
  const [quizOpen, setQuizOpen] = useState(false);
  const t = translations[lang];

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    document.body.style.overflow = quizOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [quizOpen]);

  const openQuiz = () => setQuizOpen(true);

  const getCupoDelMes = (): number => {
    const day = new Date().getDate();
    if (day <= 3) return 5;
    if (day <= 10) return 4;
    if (day <= 15) return 3;
    if (day <= 21) return 2;
    return 1;
  };

  const getHeroFomo = (lang: Lang): string => {
    const cupo = getCupoDelMes();
    if (lang === 'en') {
      return `\u23F3 We only take 5 new businesses per month to guarantee excellence. Spots this month: ${cupo}/5.`;
    }
    return `\u23F3 Solo tomamos 5 empresas nuevas al mes para garantizar excelencia. Cupos de este mes: ${cupo}/5.`;
  };

  if (isMobile) {
    return (
      <>
        <MobileLanding lang={lang} setLang={setLang} t={t} heroFomo={getHeroFomo(lang)} onOpenQuiz={openQuiz} />
        <AnimatePresence>
          {quizOpen && <DiagnosticQuiz lang={lang} setLang={setLang} onClose={() => setQuizOpen(false)} />}
        </AnimatePresence>
      </>
    );
  }

  return (
    <>
      <div className="min-h-screen bg-[#FDFCFB] text-[#1A202C] selection:bg-amber-100 selection:text-amber-900">
        {/* ===== NAV ===== */}
        <nav className="fixed top-0 left-0 right-0 z-50 glass py-4">
          <div className="max-w-7xl mx-auto px-6 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <img src="https://bypsolutionsbpo.com/img/logo.png" alt="ByP" className="h-10 w-auto" />
              <span className="font-serif font-bold text-xl tracking-tight">ByP Solutions</span>
            </div>
            <div className="flex items-center gap-4">
              <div className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
                <a href="#process" className="hover:text-slate-900 transition-colors">{t.nav.works}</a>
                <a href="#why-choose" className="hover:text-slate-900 transition-colors">{t.nav.why}</a>
                <a href="#marketplace" className="hover:text-slate-900 transition-colors">{t.nav.pricing}</a>
                <a href="#actividades" className="hover:text-slate-900 transition-colors">{t.nav.activities}</a>
              </div>
              <div className="flex items-center bg-slate-100 rounded-full p-1 text-[10px] font-bold">
                <button onClick={() => setLang('en')} className={cn('px-3 py-1.5 rounded-full transition-all', lang === 'en' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500')}>EN</button>
                <button onClick={() => setLang('es')} className={cn('px-3 py-1.5 rounded-full transition-all', lang === 'es' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500')}>ES</button>
              </div>
              <button onClick={openQuiz} className="hidden sm:inline-flex items-center gap-2 bg-[#1A202C] text-white px-5 py-2.5 rounded-full text-sm font-semibold hover:bg-slate-800 transition-all">
                {t.nav.audit} <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </nav>

        <main>
          {/* ===== HERO ===== */}
          <section className="pt-40 md:pt-48 pb-20 relative overflow-hidden bg-grid">
            <div className="absolute inset-0 pointer-events-none">
              <div className="absolute top-20 left-1/4 w-96 h-96 bg-amber-100/40 blur-[120px] rounded-full" />
              <div className="absolute bottom-20 right-1/4 w-96 h-96 bg-blue-100/30 blur-[120px] rounded-full" />
            </div>
            <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center relative z-10">
              <div>
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="inline-flex items-center gap-2 rounded-full bg-white border border-slate-200 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.25em] text-amber-700 mb-8">
                  <Sparkles size={12} />
                  {t.hero.badge}
                </motion.div>
                <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} className="text-5xl md:text-6xl xl:text-7xl font-serif font-bold text-[#1A202C] tracking-tight leading-[1.05] mb-8">
                  {t.hero.h1}
                </motion.h1>
                <motion.p initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.16 }} className="max-w-xl text-lg md:text-xl text-slate-600 leading-8 mb-10 font-light">
                  {t.hero.p}
                </motion.p>
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.24 }} className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                  <button onClick={openQuiz} className="relative inline-flex items-center gap-2 rounded-full bg-[#1A202C] px-8 py-4 text-white font-semibold shadow-xl shadow-slate-900/10 hover:scale-[1.01] transition-all overflow-hidden">
                    {t.hero.cta}
                    <ArrowRight size={18} />
                    <BorderBeam size={120} duration={6} colorFrom="#f59e0b" colorTo="#fbbf24" />
                  </button>
                  <a href="#process" className="text-sm font-semibold text-slate-600 hover:text-slate-900 transition-colors">{t.nav.works} →</a>
                </motion.div>
                <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="mt-8 text-[11px] font-bold uppercase tracking-[0.2em] text-amber-700">
                  {getHeroFomo(lang)}
                </motion.p>
              </div>

              <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.2, duration: 0.6 }} className="relative h-[420px] lg:h-[520px] rounded-[2rem] overflow-hidden border border-slate-200 bg-white shadow-2xl shadow-slate-200/50">
                <Spotlight className="-top-20 left-0 md:left-40 md:-top-10" size={320} />
                <Robot />
              </motion.div>
            </div>
          </section>

          {/* ===== SOCIAL PROOF / TRUST ===== */}
          <section className="py-16 bg-white border-y border-slate-200/70">
            <div className="max-w-7xl mx-auto px-6">
              <motion.p initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} className="text-center text-[10px] font-bold uppercase tracking-[0.3em] text-slate-400 mb-8">
                {lang === 'es' ? 'Empresas que confían en nosotros' : 'Companies that trust us'}
              </motion.p>
              <Marquee pauseOnHover className="[--duration:30s]">
                {clientLogos.map((logo, idx) => (
                  <img key={idx} src={logo} alt="" className="h-10 md:h-12 w-auto mx-8 shrink-0 opacity-70 hover:opacity-100 transition-opacity" />
                ))}
              </Marquee>

              <div className="mt-12 grid grid-cols-2 md:grid-cols-5 gap-4">
                {trustIndicators.map((item, idx) => (
                  <motion.div key={item.label} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: idx * 0.06 }} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-3">
                    <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">{item.icon}</div>
                    <span className="text-sm font-semibold text-slate-700">{item.label}</span>
                  </motion.div>
                ))}
              </div>
            </div>
          </section>

          {/* ===== VISUAL FEATURES (Bento) ===== */}
          <section id="process" className="py-24 bg-[#FDFCFB]">
            <div className="max-w-7xl mx-auto px-6">
              <div className="text-center max-w-3xl mx-auto mb-16">
                <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-amber-700 mb-4">{t.process.eyebrow}</p>
                <h2 className="text-3xl md:text-5xl font-serif font-semibold text-[#1A202C] mb-5">{t.process.h2}</h2>
                <p className="text-slate-600 text-lg leading-8 font-light">{t.process.p}</p>
              </div>

              <BentoGrid className="md:auto-rows-[16rem]">
                {t.process.steps.map((step, idx) => {
                  const iconSet = [<Compass size={28} />, <BadgeCheck size={28} />, <Workflow size={28} />, <BarChart3 size={28} />];
                  return (
                    <BentoGridItem
                      key={step.title}
                      className={idx === 0 ? 'md:col-span-2' : ''}
                      icon={<div className="w-12 h-12 rounded-2xl bg-[#1A202C] text-white flex items-center justify-center mb-3">{iconSet[idx]}</div>}
                      title={<span className="text-lg font-serif font-semibold text-slate-900">{step.title}</span>}
                      description={<span className="text-sm text-slate-600 leading-6">{step.desc}</span>}
                      header={<div className="flex items-center gap-3"><span className="text-[10px] font-semibold uppercase tracking-[0.25em] text-amber-600">0{idx + 1}</span><div className="h-px flex-1 bg-slate-200" /></div>}
                    />
                  );
                })}
              </BentoGrid>

              <motion.div initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="mt-10 grid grid-cols-1 md:grid-cols-4 gap-4">
                {[
                  { label: 'No long-term contracts', icon: <CircleDashed size={20} /> },
                  { label: 'SOPs included', icon: <NotebookText size={20} /> },
                  { label: 'Weekly KPIs', icon: <CircleGauge size={20} /> },
                  { label: 'VA swap without penalty', icon: <ArrowUpRight size={20} /> },
                ].map((item) => (
                  <div key={item.label} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
                    <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">{item.icon}</div>
                    <span className="text-sm font-semibold text-slate-700">{item.label}</span>
                  </div>
                ))}
              </motion.div>
            </div>
          </section>

          {/* ===== WHY CHOOSE (condensed) ===== */}
          <section id="why-choose" className="py-24 bg-white">
            <div className="max-w-7xl mx-auto px-6">
              <div className="text-center max-w-3xl mx-auto mb-16">
                <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-amber-700 mb-4">{t.whyChoose.eyebrow}</p>
                <h2 className="text-3xl md:text-5xl font-serif font-semibold text-[#1A202C] mb-5">{t.whyChoose.h2}</h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {t.whyChoose.items.map((item, idx) => {
                  const icons = [<ScanSearch size={24} />, <Blocks size={24} />, <PanelTopClose size={24} />, <LibraryBig size={24} />, <ShieldEllipsis size={24} />, <Orbit size={24} />];
                  return (
                    <motion.div key={item.title} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: idx * 0.05 }} className="group rounded-[1.75rem] border border-slate-200 bg-white p-7 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all">
                      <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-amber-50 via-white to-slate-100 text-amber-700 flex items-center justify-center mb-5 shadow-inner group-hover:scale-110 transition-transform">
                        {icons[idx]}
                      </div>
                      <h3 className="font-serif text-xl font-semibold text-slate-900 mb-3">{item.title}</h3>
                      <p className="text-sm text-slate-600 leading-7">{item.desc}</p>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* ===== METRICS (NumberTicker) ===== */}
          <section className="py-24 bg-slate-900 text-white">
            <div className="max-w-6xl mx-auto px-6">
              <div className="text-center mb-14">
                <h2 className="text-3xl md:text-4xl font-serif font-semibold">{t.index.h2}</h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {t.index.metrics.map((metric, idx) => (
                  <motion.div key={metric.label} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: idx * 0.07 }} className="rounded-[1.75rem] border border-white/10 bg-white/5 p-8 backdrop-blur-sm">
                    <p className="text-slate-400 text-sm mb-5">{metric.label}</p>
                    <div className="text-5xl md:text-6xl font-serif font-semibold text-amber-400 mb-4">
                      <NumberTicker value={metric.value} suffix={metric.suffix} />
                    </div>
                    <p className="text-slate-300 text-sm leading-7 mb-6">{metric.desc}</p>
                    <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                      <motion.div initial={{ width: 0 }} whileInView={{ width: `${metric.value}%` }} viewport={{ once: true }} transition={{ duration: 1.2, delay: 0.2 }} className="h-full rounded-full bg-gradient-to-r from-amber-400 to-amber-500" />
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          </section>

          {/* ===== MARKETPLACE ===== */}
          <Marketplace lang={lang} />

          {/* ===== CTA ===== */}
          <section className="py-24 bg-white">
            <div className="max-w-5xl mx-auto px-6">
              <div className="rounded-[2.25rem] bg-[#1A202C] text-white p-10 md:p-16 relative overflow-hidden">
                <div className="absolute top-0 left-1/4 w-64 h-64 bg-amber-500/10 blur-[120px] rounded-full" />
                <div className="absolute bottom-0 right-1/4 w-64 h-64 bg-emerald-500/10 blur-[120px] rounded-full" />
                <Spotlight className="-top-20 left-1/2 -translate-x-1/2" size={400} />
                <div className="relative z-10">
                  <div className="text-center mb-10">
                    <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-amber-400 mb-4">{t.footer.cta}</p>
                    <h2 className="text-3xl md:text-5xl font-serif font-semibold mb-4">{t.footer.h2}</h2>
                    <p className="text-slate-300 text-lg leading-8 max-w-2xl mx-auto font-light">{t.footer.p}</p>
                  </div>
                  <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                    <a href="mailto:contact@bypsolutionsbpo.com" className="relative inline-flex items-center gap-2 rounded-full bg-amber-500 px-7 py-3.5 text-slate-900 font-semibold hover:bg-amber-400 transition-all overflow-hidden">
                      {t.footer.cta}
                      <ArrowRight size={16} />
                      <BorderBeam size={100} duration={5} colorFrom="#ffffff" colorTo="#fbbf24" />
                    </a>
                    <a href="#marketplace" className="text-white/80 hover:text-white font-semibold transition-colors">{t.marketplace.btn} →</a>
                  </div>
                </div>
              </div>
            </div>
          </section>
          {/* ===== ACTIVITIES CATALOG ===== */}
          <ActivitiesCatalog />

        </main>

        {/* ===== FOOTER ===== */}
        <footer className="border-t border-slate-200 bg-[#FDFCFB] py-16">
          <div className="max-w-6xl mx-auto px-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
              <div className="md:col-span-2">
                <div className="flex items-center gap-2 mb-5">
                  <img src="https://bypsolutionsbpo.com/img/logo.png" alt="ByP" className="h-8 w-auto" />
                  <span className="font-serif font-bold text-lg">ByP Solutions</span>
                </div>
                <p className="text-slate-600 leading-8 max-w-xl font-light flex items-start gap-3">
                  <Heart size={18} className="text-rose-500 mt-1 shrink-0" />
                  {t.footer.ethic}
                </p>
              </div>
              <div className="flex flex-col gap-3 text-sm">
                <a href="#" className="inline-flex items-center gap-2 text-slate-600 hover:text-slate-900 transition-colors"><img width="40" height="40" src="https://img.icons8.com/office/40/about.png" alt="about" className="h-5 w-auto" /> About us</a>
                <a href="#" className="inline-flex items-center gap-2 text-slate-600 hover:text-slate-900 transition-colors"><img width="64" height="64" src="https://img.icons8.com/cute-clipart/64/terms-and-conditions.png" alt="terms-and-conditions" className="h-5 w-auto" /> Terms & Conditions</a>
                <a href="https://www.linkedin.com/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-slate-600 hover:text-slate-900 transition-colors"><img width="48" height="48" src="https://img.icons8.com/fluency/48/linkedin.png" alt="linkedin" className="h-5 w-auto" /> LinkedIn</a>
                <a href="https://www.instagram.com/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-slate-600 hover:text-slate-900 transition-colors"><img width="48" height="48" src="https://img.icons8.com/fluency/48/instagram-new.png" alt="instagram-new" className="h-5 w-auto" /> Instagram</a>
                <a href="https://www.facebook.com/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-slate-600 hover:text-slate-900 transition-colors"><img width="48" height="48" src="https://img.icons8.com/fluency/48/facebook-new.png" alt="facebook-new" className="h-5 w-auto" /> Facebook</a>
                <a href="https://x.com/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-slate-600 hover:text-slate-900 transition-colors"><img width="48" height="48" src="https://img.icons8.com/color/48/twitterx--v1.png" alt="twitterx--v1" className="h-5 w-auto" /> X</a>
                <a href="https://www.threads.net/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-slate-600 hover:text-slate-900 transition-colors"><img width="50" height="50" src="https://img.icons8.com/ios-filled/50/threads.png" alt="threads" className="h-5 w-auto" /> Threads</a>
                <a href="mailto:contact@bypsolutionsbpo.com" className="inline-flex items-center gap-2 text-slate-600 hover:text-slate-900 transition-colors"><img width="94" height="94" src="https://img.icons8.com/3d-fluency/94/email.png" alt="email" className="h-5 w-auto" /> Contact us</a>
                <a href="https://www.youtube.com/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-slate-600 hover:text-slate-900 transition-colors"><img width="48" height="48" src="https://img.icons8.com/fluency/48/youtube-play.png" alt="youtube-play" className="h-5 w-auto" /> YouTube</a>
                <a href="mailto:talent@bypsolutionsbpo.com" className="inline-flex items-center gap-2 text-slate-600 hover:text-slate-900 transition-colors"><BriefcaseBusiness size={15} /> Apply as Talent</a>
              </div>
            </div>
            <div className="mt-10 flex flex-col md:flex-row items-center justify-between gap-4 border-t border-slate-200 pt-8 text-sm text-slate-500">
              <p>© {new Date().getFullYear()} ByP Solutions BPO</p>
              <a href="https://caritasvenezuela.org/donaciones/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-4 py-2 hover:bg-slate-100 transition-colors text-rose-600 font-semibold">
                <Heart size={14} />
                {t.footer.donate}
              </a>
            </div>
          </div>
        </footer>

        <AnimatePresence>
          {quizOpen && <DiagnosticQuiz lang={lang} setLang={setLang} onClose={() => setQuizOpen(false)} />}
        </AnimatePresence>
      </div>
    </>
  );
}

export default App;