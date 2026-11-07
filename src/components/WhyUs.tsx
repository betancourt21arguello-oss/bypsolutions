import { motion } from 'framer-motion';
import { BarChart3, RefreshCw, GraduationCap, Coins, ShieldCheck, Cpu } from 'lucide-react';

const perks = [
  {
    title: 'Real-time CRM reporting',
    desc: 'Every task, lead and interaction tracked in a modern dashboard.',
    icon: <BarChart3 size={20} />,
  },
  {
    title: '48h replacement guarantee',
    desc: 'If an agent is not the right fit, we replace them — zero downtime.',
    icon: <RefreshCw size={20} />,
  },
  {
    title: 'Continuous training',
    desc: 'Agents constantly trained on the latest Web3 tools & security protocols.',
    icon: <GraduationCap size={20} />,
  },
  {
    title: 'USDT / Crypto payments',
    desc: 'Pay seamlessly in USDT, USDC or BTC. We speak your treasury\'s language.',
    icon: <Coins size={20} />,
  },
  {
    title: 'Security-first',
    desc: 'Strict NDAs and protocols to protect your keys, community and data.',
    icon: <ShieldCheck size={20} />,
  },
  {
    title: 'AI-augmented humans',
    desc: 'Every agent works alongside AI for scale, accuracy and consistency.',
    icon: <Cpu size={20} />,
  },
];

const WhyUs = () => {
  return (
    <section id="why" className="py-24 bg-white">
      <div className="max-w-6xl mx-auto px-6">
        <div className="text-center mb-16">
          <motion.p 
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-xs font-bold text-emerald-600 uppercase tracking-widest mb-4"
          >
            Why ByP Solutions
          </motion.p>
          <motion.h2 
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-4xl md:text-5xl font-bold text-slate-900 tracking-tight max-w-3xl mx-auto"
          >
            More than a VA. A <span className="text-emerald-600">scalable ops layer</span>.
          </motion.h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {perks.map((perk, idx) => (
            <motion.div 
              key={perk.title}
              initial={{ opacity: 0, y: 15 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: idx * 0.05 }}
              className="p-6 rounded-2xl bg-slate-50/60 border border-slate-200/50 hover:bg-white hover:border-emerald-200 hover:shadow-md transition-all"
            >
              <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-emerald-600 mb-4">
                {perk.icon}
              </div>
              <h3 className="text-slate-900 font-bold mb-1.5">{perk.title}</h3>
              <p className="text-slate-600 text-sm leading-relaxed">{perk.desc}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default WhyUs;
