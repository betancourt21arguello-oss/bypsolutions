import { motion } from 'framer-motion';
import { MessageSquare, Users, Rocket } from 'lucide-react';

const steps = [
  {
    n: '01',
    icon: <MessageSquare size={20} />,
    title: 'Free Audit Call',
    desc: 'A 30-minute call to map your operational bottlenecks. No fluff, no obligation.'
  },
  {
    n: '02',
    icon: <Users size={20} />,
    title: 'Team Deployment',
    desc: 'We assemble a crypto-native team of AI-augmented specialists tailored to your stack.'
  },
  {
    n: '03',
    icon: <Rocket size={20} />,
    title: 'Scale in 7 Days',
    desc: 'Onboarding, CRM setup, and workflows live in less than one week.'
  },
];

const HowItWorks = () => {
  return (
    <section id="how" className="py-24 bg-white">
      <div className="max-w-6xl mx-auto px-6">
        <div className="text-center mb-16">
          <motion.p 
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-xs font-bold text-emerald-600 uppercase tracking-widest mb-4"
          >
            How It Works
          </motion.p>
          <motion.h2 
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-4xl md:text-5xl font-bold text-slate-900 tracking-tight max-w-2xl mx-auto"
          >
            From chaos to clarity in <span className="text-emerald-600">3 steps</span>
          </motion.h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {steps.map((step, idx) => (
            <motion.div 
              key={step.n}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: idx * 0.1 }}
              className="relative p-8 rounded-2xl bg-slate-50/60 border border-slate-200/60 hover:border-emerald-300 hover:bg-white transition-all group"
            >
              <div className="flex items-center justify-between mb-6">
                <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-emerald-600 group-hover:scale-110 group-hover:border-emerald-300 transition-all">
                  {step.icon}
                </div>
                <span className="text-4xl font-bold text-slate-200 group-hover:text-emerald-200 transition-colors">
                  {step.n}
                </span>
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-2">{step.title}</h3>
              <p className="text-slate-600 leading-relaxed">{step.desc}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default HowItWorks;
