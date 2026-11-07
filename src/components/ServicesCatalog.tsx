import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  TrendingUp, 
  Headset, 
  Settings, 
  Rocket,
  ArrowUpRight,
  ShieldAlert,
  Users,
  PenTool,
  Send
} from 'lucide-react';
import { cn } from '../lib/utils';

type Service = {
  name: string;
  price: string;
  hook: string;
};

type Category = {
  id: string;
  label: string;
  icon: React.ReactNode;
  services: Service[];
};

const categories: Category[] = [
  {
    id: 'sales',
    label: 'Sales & Lead Gen',
    icon: <TrendingUp size={16} />,
    services: [
      { name: 'Pipeline Pro', price: '$1,199/mo', hook: 'B2B lead generation with AI volume and human precision. Costs less than a junior SDR.' },
      { name: 'Booking Machine', price: '$899/mo', hook: 'Turn your audience into sales calls on autopilot via DM prospecting.' },
      { name: 'Deal Closer', price: '$799/mo', hook: 'Proposals sent in under 24 hours. Win deals by speed.' },
      { name: 'Estate Match', price: '$699/mo', hook: 'Only ready-to-visit prospects delivered. No more time-wasters.' },
    ]
  },
  {
    id: 'support',
    label: 'Customer & Retention',
    icon: <Headset size={16} />,
    services: [
      { name: 'Support Hub', price: '$1,499/mo', hook: '24/7 tech support desk. AI solves 80% instantly; our agents handle the complex 20%.' },
      { name: 'Retention Desk', price: '$1,199/mo', hook: 'Keep your Telegram / Discord / Skool community alive and reduce churn.' },
      { name: 'OmniReception', price: '$599/mo', hook: 'Respond to leads in less than 5 minutes, guaranteed.' },
      { name: 'ShowUp Shield', price: '$599/mo', hook: 'Protect daily revenue by eliminating no-shows.' },
    ]
  },
  {
    id: 'ops',
    label: 'Operations & Backoffice',
    icon: <Settings size={16} />,
    services: [
      { name: 'PaySync', price: '$899/mo', hook: 'Smart collections and USDT/Fiat reconciliation without destroying relationships.' },
      { name: 'Cart Saver', price: '$699/mo + 5%', hook: 'E-commerce rescue. We only win if you win more.' },
      { name: 'Inbox Zero', price: '$699/mo', hook: 'Recover 15 hours a week. Your assistant filters what actually matters.' },
      { name: 'DocuFlow', price: '$599/mo', hook: 'Eliminate human error in data entry and document processing.' },
    ]
  },
  {
    id: 'growth',
    label: 'Marketing & Talent',
    icon: <Rocket size={16} />,
    services: [
      { name: 'Content Multiplier', price: '$1,299/mo', hook: 'You record 1 hour, we give you a month of polished, published content.' },
      { name: 'Talent Sprint', price: '$999/hire', hook: 'Top 3 candidates ready to hire, filtered by AI and interviewed by humans.' },
      { name: 'Trust Builder', price: '$599/mo', hook: 'Dominate online trust. Get 5-star reviews on autopilot.' },
    ]
  },
];

const eliteOps = [
  {
    icon: <ShieldAlert size={18} />,
    title: 'Community War Room 24/7',
    subtitle: 'For Protocols & DAOs',
    desc: 'Real-time Discord & Telegram moderation. Ban scammers instantly, manage FUD, and keep your community engaged around the clock.',
    tags: ['Discord Bots', 'Telegram Shield', 'FUD Detection']
  },
  {
    icon: <Users size={18} />,
    title: 'KOL & Influencer Desk',
    subtitle: 'Growth Engine',
    desc: 'Research, qualify and negotiate with real KOLs. Track deliverables, manage payments in USDT, and report on real conversion.',
    tags: ['Kaito', 'Lunarcrush', 'Airtable']
  },
  {
    icon: <PenTool size={18} />,
    title: 'Web3 Content Machine',
    subtitle: 'Narrative Engineering',
    desc: 'Threads, docs, litepapers, and newsletters — crafted by writers who actually understand crypto.',
    tags: ['GitBook', 'Mirror', 'Newsletter']
  },
  {
    icon: <Send size={18} />,
    title: 'X Ghost Operations',
    subtitle: 'Founder Omnipresence',
    desc: 'Daily tweets in your voice. Strategic engagement with VCs, KOLs, and other founders. From $1,200/mo.',
    tags: ['Typefully', 'Hypefury', 'Spaces']
  },
];

const ServicesCatalog = () => {
  const [activeTab, setActiveTab] = useState(categories[0].id);
  const activeCategory = categories.find(c => c.id === activeTab)!;

  return (
    <section id="services" className="py-24 bg-slate-50/50">
      <div className="max-w-6xl mx-auto px-6">
        <div className="text-center mb-14">
          <motion.p 
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-xs font-bold text-emerald-600 uppercase tracking-widest mb-4"
          >
            Service Catalog
          </motion.p>
          <motion.h2 
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-4xl md:text-5xl font-bold text-slate-900 tracking-tight mb-4"
          >
            Modular services, <span className="text-emerald-600">real outcomes</span>
          </motion.h2>
          <motion.p 
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-slate-600 text-lg max-w-2xl mx-auto"
          >
            Pick what you need. Combine them in a plan. Scale as you grow.
          </motion.p>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap items-center justify-center gap-2 mb-10">
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setActiveTab(cat.id)}
              className={cn(
                "inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-semibold transition-all",
                activeTab === cat.id
                  ? "bg-slate-900 text-white shadow-md"
                  : "bg-white text-slate-600 border border-slate-200 hover:border-slate-300"
              )}
            >
              {cat.icon}
              {cat.label}
            </button>
          ))}
        </div>

        {/* Services grid */}
        <AnimatePresence mode="wait">
          <motion.div 
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.25 }}
            className="grid grid-cols-1 md:grid-cols-2 gap-4"
          >
            {activeCategory.services.map((service) => (
              <div 
                key={service.name}
                className="group p-6 rounded-2xl bg-white border border-slate-200/70 hover:border-emerald-300 hover:shadow-lg hover:shadow-emerald-100/50 transition-all"
              >
                <div className="flex items-start justify-between mb-3 gap-4">
                  <h4 className="text-lg font-bold text-slate-900">{service.name}</h4>
                  <span className="shrink-0 text-emerald-600 font-mono text-sm font-semibold bg-emerald-50 px-2.5 py-1 rounded-lg">
                    {service.price}
                  </span>
                </div>
                <p className="text-slate-600 leading-relaxed text-sm mb-4">
                  {service.hook}
                </p>
                <a 
                  href="#contact" 
                  className="inline-flex items-center gap-1 text-sm font-semibold text-slate-700 group-hover:text-emerald-600 transition-colors"
                >
                  Learn more <ArrowUpRight size={14} />
                </a>
              </div>
            ))}
          </motion.div>
        </AnimatePresence>

        {/* Elite ops section */}
        <div className="mt-24">
          <div className="text-center mb-12">
            <motion.p 
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="text-xs font-bold text-emerald-600 uppercase tracking-widest mb-4"
            >
              Elite Tier
            </motion.p>
            <motion.h3 
              initial={{ opacity: 0, y: 15 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="text-3xl md:text-4xl font-bold text-slate-900 tracking-tight"
            >
              Specialized ops for Web3 teams
            </motion.h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {eliteOps.map((op, idx) => (
              <motion.div 
                key={op.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: idx * 0.08 }}
                className="group p-7 rounded-2xl bg-white border border-slate-200/70 hover:border-slate-900 transition-all"
              >
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center group-hover:bg-emerald-600 transition-colors">
                    {op.icon}
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900">{op.title}</h4>
                    <p className="text-xs text-slate-500">{op.subtitle}</p>
                  </div>
                </div>
                <p className="text-slate-600 leading-relaxed text-sm mb-4">{op.desc}</p>
                <div className="flex flex-wrap gap-1.5">
                  {op.tags.map(t => (
                    <span key={t} className="text-[11px] px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-medium">
                      {t}
                    </span>
                  ))}
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

export default ServicesCatalog;
