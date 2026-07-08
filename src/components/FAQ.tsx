import { useState } from 'react';
import { motion } from 'framer-motion';
import { Plus } from 'lucide-react';
import { cn } from '../lib/utils';

const faqData = [
  {
    question: 'How does the productized service model work?',
    answer: 'Instead of hourly billing, you pick a plan (Starter, Growth, or Scale) and choose which of our specialized services to activate. Predictable pricing, no surprises.'
  },
  {
    question: 'Do you only accept crypto payments?',
    answer: 'We prefer USDT, USDC, or BTC, but we also accept Fiat via wire transfer for corporate clients depending on jurisdiction.'
  },
  {
    question: 'What if an agent is not the right fit?',
    answer: 'Zero downtime guaranteed. We replace agents within 48 hours from our pre-vetted crypto-native talent pool.'
  },
  {
    question: 'How do I track the work being done?',
    answer: 'Every client gets access to a modern CRM and reporting dashboard with real-time task completion, lead metrics, and agent activity.'
  },
  {
    question: 'Can I upgrade or downgrade my plan?',
    answer: 'Yes, at any time. We handle the transition seamlessly with no lock-in periods after your initial month.'
  },
  {
    question: 'How fast is the onboarding?',
    answer: 'From signature to live operations in 7 days or less. Our onboarding team handles CRM setup, workflow mapping, and agent training.'
  }
];

const FAQ = () => {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section id="faq" className="py-24 bg-slate-50/50">
      <div className="max-w-3xl mx-auto px-6">
        <div className="text-center mb-14">
          <motion.p 
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-xs font-bold text-emerald-600 uppercase tracking-widest mb-4"
          >
            FAQ
          </motion.p>
          <motion.h2 
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-4xl md:text-5xl font-bold text-slate-900 tracking-tight"
          >
            Questions? <span className="text-emerald-600">Answered.</span>
          </motion.h2>
        </div>

        <div className="space-y-3">
          {faqData.map((faq, idx) => {
            const isOpen = openIndex === idx;
            return (
              <motion.div 
                key={idx}
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: idx * 0.05 }}
                className={cn(
                  "rounded-2xl bg-white border transition-all overflow-hidden",
                  isOpen ? "border-emerald-300 shadow-sm" : "border-slate-200/70"
                )}
              >
                <button 
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  className="w-full px-6 py-5 text-left flex items-center justify-between gap-4"
                >
                  <span className="text-slate-900 font-semibold">{faq.question}</span>
                  <div className={cn(
                    "shrink-0 w-8 h-8 rounded-full flex items-center justify-center transition-all",
                    isOpen ? "bg-emerald-500 text-white rotate-45" : "bg-slate-100 text-slate-600"
                  )}>
                    <Plus size={16} />
                  </div>
                </button>
                <motion.div 
                  initial={false}
                  animate={{ height: isOpen ? 'auto' : 0, opacity: isOpen ? 1 : 0 }}
                  transition={{ duration: 0.25 }}
                  className="overflow-hidden"
                >
                  <div className="px-6 pb-5 text-slate-600 leading-relaxed">
                    {faq.answer}
                  </div>
                </motion.div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default FAQ;
