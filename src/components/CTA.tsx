import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';

const CTA = () => {
  return (
    <section id="contact" className="py-24 bg-white">
      <div className="max-w-5xl mx-auto px-6">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="relative rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 p-10 md:p-16 text-center overflow-hidden"
        >
          {/* Ambient blobs */}
          <div className="absolute top-0 left-1/4 w-64 h-64 bg-emerald-500/20 blur-[100px] rounded-full pointer-events-none" />
          <div className="absolute bottom-0 right-1/4 w-64 h-64 bg-emerald-400/10 blur-[100px] rounded-full pointer-events-none" />

          <div className="relative z-10">
            <p className="text-emerald-400 text-xs font-bold uppercase tracking-widest mb-4">
              Ready when you are
            </p>
            <h2 className="text-3xl md:text-5xl font-bold text-white tracking-tight mb-4">
              Give your ops a <span className="text-emerald-400">free audit</span>
            </h2>
            <p className="text-slate-300 text-lg max-w-xl mx-auto mb-8">
              30 minutes. Zero fluff. Walk away with a clear plan to reclaim your time.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <a 
                href="mailto:contact@bypsolutionsbpo.com" 
                className="group inline-flex items-center gap-2 bg-emerald-500 hover:bg-emerald-400 text-white px-6 py-3.5 rounded-xl font-semibold transition-all shadow-lg shadow-emerald-500/20"
              >
                Book a Free Audit
                <ArrowRight size={18} className="group-hover:translate-x-0.5 transition-transform" />
              </a>
              <a 
                href="#pricing" 
                className="inline-flex items-center gap-2 text-white/80 hover:text-white px-6 py-3.5 font-semibold transition-all"
              >
                See pricing →
              </a>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
};

export default CTA;
