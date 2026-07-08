import { motion } from 'framer-motion';
import { ArrowRight, Sparkles, ShieldCheck, Zap } from 'lucide-react';

const Hero = () => {
  return (
    <section className="relative pt-36 pb-20 md:pt-44 md:pb-32 overflow-hidden bg-gradient-to-b from-emerald-50/40 via-white to-white">
      {/* Subtle grid pattern */}
      <div 
        className="absolute inset-0 opacity-[0.15] pointer-events-none"
        style={{
          backgroundImage: 'radial-gradient(circle, #94a3b8 1px, transparent 1px)',
          backgroundSize: '32px 32px',
          maskImage: 'radial-gradient(ellipse at center, black 40%, transparent 75%)'
        }}
      />
      
      {/* Ambient gradient blobs */}
      <div className="absolute top-20 left-1/4 w-96 h-96 bg-emerald-200/30 blur-[120px] rounded-full pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-blue-200/30 blur-[120px] rounded-full pointer-events-none" />

      <div className="relative z-10 max-w-6xl mx-auto px-6 text-center">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold uppercase tracking-wider mb-8"
        >
          <Sparkles size={14} />
          <span>AI + Human Ops for Web3 Founders</span>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.05 }}
          className="text-5xl md:text-7xl font-bold text-slate-900 leading-[1.05] tracking-tight mb-6"
        >
          Scale your crypto venture,<br />
          <span className="text-emerald-600">without the operational burn</span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.15 }}
          className="text-lg md:text-xl text-slate-600 max-w-2xl mx-auto mb-10 leading-relaxed"
        >
          Elite virtual assistants powered by AI. We handle lead gen, community 24/7, 
          and back-office ops — so founders can focus on building the roadmap.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.25 }}
          className="flex flex-col sm:flex-row items-center justify-center gap-3 mb-16"
        >
          <a 
            href="#contact" 
            className="group inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white px-6 py-3.5 rounded-xl font-semibold text-base transition-all shadow-lg shadow-slate-900/10 hover:shadow-slate-900/20"
          >
            Get Your Free Audit
            <ArrowRight size={18} className="group-hover:translate-x-0.5 transition-transform" />
          </a>
          <a 
            href="#services" 
            className="inline-flex items-center gap-2 text-slate-700 hover:text-slate-900 px-6 py-3.5 rounded-xl font-semibold text-base transition-all"
          >
            Explore services →
          </a>
        </motion.div>

        {/* Trust indicators */}
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5, duration: 0.8 }}
          className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm text-slate-500"
        >
          <div className="flex items-center gap-2">
            <ShieldCheck size={16} className="text-emerald-600" />
            <span>USDT / Crypto payments</span>
          </div>
          <div className="hidden sm:block w-1 h-1 bg-slate-300 rounded-full" />
          <div className="flex items-center gap-2">
            <Zap size={16} className="text-emerald-600" />
            <span>7-day onboarding</span>
          </div>
          <div className="hidden sm:block w-1 h-1 bg-slate-300 rounded-full" />
          <div className="flex items-center gap-2">
            <Sparkles size={16} className="text-emerald-600" />
            <span>48h replacement guarantee</span>
          </div>
        </motion.div>
      </div>
    </section>
  );
};

export default Hero;
