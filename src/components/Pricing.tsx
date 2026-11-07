import { motion } from 'framer-motion';
import { Check, ArrowRight } from 'lucide-react';
import { cn } from '../lib/utils';

const plans = [
  {
    name: 'Starter',
    price: '599',
    tagline: 'Validate & get started',
    description: 'Ideal for early-stage founders testing operational leverage.',
    features: [
      '1 service from Support or Ops',
      'Dedicated account manager',
      'Standard CRM reporting',
      'Email support',
      'USDT / Crypto payments',
    ],
    cta: 'Start with Starter',
    highlight: false
  },
  {
    name: 'Growth',
    price: '1,299',
    tagline: 'Most popular',
    description: 'For startups in traction, scaling operations without hiring.',
    features: [
      '2 combined services',
      'Full CRM integration',
      'Priority support',
      'Bi-weekly performance reviews',
      'Fast personnel replacement',
      'USDT / Crypto payments',
    ],
    cta: 'Scale with Growth',
    highlight: true
  },
  {
    name: 'Scale',
    price: '2,499',
    tagline: 'Full backoffice',
    description: 'A complete operational layer for teams ready to move fast.',
    features: [
      'Up to 4 services',
      'Custom operational workflow',
      '24/7 priority access',
      'Dedicated talent strategist',
      'Advanced analytics dashboard',
      'White-glove onboarding',
    ],
    cta: 'Go Scale',
    highlight: false
  }
];

const Pricing = () => {
  return (
    <section id="pricing" className="py-24 bg-white">
      <div className="max-w-6xl mx-auto px-6">
        <div className="text-center mb-16">
          <motion.p 
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-xs font-bold text-emerald-600 uppercase tracking-widest mb-4"
          >
            Pricing
          </motion.p>
          <motion.h2 
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-4xl md:text-5xl font-bold text-slate-900 tracking-tight mb-4"
          >
            Buy <span className="text-emerald-600">capacity</span>, not hours
          </motion.h2>
          <motion.p 
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-slate-600 text-lg max-w-xl mx-auto"
          >
            Productized plans. Predictable pricing. Upgrade or downgrade anytime.
          </motion.p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 max-w-5xl mx-auto">
          {plans.map((plan, idx) => (
            <motion.div 
              key={plan.name}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: idx * 0.1 }}
              className={cn(
                "relative rounded-2xl p-7 flex flex-col transition-all",
                plan.highlight 
                  ? "bg-slate-900 text-white shadow-2xl shadow-slate-900/20 md:-translate-y-2" 
                  : "bg-white border border-slate-200/70 hover:border-slate-300"
              )}
            >
              {plan.highlight && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-emerald-500 text-white text-[10px] font-bold uppercase tracking-widest">
                  Popular
                </div>
              )}

              <div className="mb-6">
                <p className={cn("text-xs font-semibold uppercase tracking-wider mb-2", plan.highlight ? "text-emerald-400" : "text-emerald-600")}>
                  {plan.tagline}
                </p>
                <h3 className={cn("text-2xl font-bold mb-3", plan.highlight ? "text-white" : "text-slate-900")}>
                  {plan.name}
                </h3>
                <div className="flex items-baseline gap-1 mb-3">
                  <span className={cn("text-5xl font-bold tracking-tight", plan.highlight ? "text-white" : "text-slate-900")}>
                    ${plan.price}
                  </span>
                  <span className={cn("text-sm", plan.highlight ? "text-slate-400" : "text-slate-500")}>
                    /month
                  </span>
                </div>
                <p className={cn("text-sm leading-relaxed", plan.highlight ? "text-slate-300" : "text-slate-600")}>
                  {plan.description}
                </p>
              </div>

              <div className="space-y-3 mb-8 flex-grow">
                {plan.features.map((feat) => (
                  <div key={feat} className="flex items-start gap-2.5">
                    <div className={cn(
                      "shrink-0 w-4 h-4 rounded-full flex items-center justify-center mt-0.5",
                      plan.highlight ? "bg-emerald-500/20" : "bg-emerald-50"
                    )}>
                      <Check size={11} className={cn(plan.highlight ? "text-emerald-400" : "text-emerald-600")} strokeWidth={3} />
                    </div>
                    <span className={cn("text-sm", plan.highlight ? "text-slate-200" : "text-slate-700")}>
                      {feat}
                    </span>
                  </div>
                ))}
              </div>

              <a 
                href="#contact" 
                className={cn(
                  "group w-full py-3 rounded-xl font-semibold text-sm text-center transition-all inline-flex items-center justify-center gap-1.5",
                  plan.highlight 
                    ? "bg-emerald-500 text-white hover:bg-emerald-400" 
                    : "bg-slate-900 text-white hover:bg-slate-800"
                )}
              >
                {plan.cta}
                <ArrowRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
              </a>
            </motion.div>
          ))}
        </div>

        <p className="text-center text-slate-500 text-sm mt-10">
          Need a custom setup? <a href="#contact" className="text-slate-900 font-semibold underline underline-offset-4 hover:text-emerald-600 transition-colors">Talk to us →</a>
        </p>
      </div>
    </section>
  );
};

export default Pricing;
