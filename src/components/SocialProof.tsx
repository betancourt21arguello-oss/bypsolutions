import { motion } from 'framer-motion';

const logos = ['Base', 'Arbitrum', 'Optimism', 'Polygon', 'Solana', 'Avalanche'];

const SocialProof = () => {
  return (
    <section className="py-16 bg-white border-y border-slate-100">
      <div className="max-w-6xl mx-auto px-6">
        <motion.p 
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          className="text-center text-xs font-semibold text-slate-500 uppercase tracking-widest mb-8"
        >
          Trusted by founders operating in the Web3 ecosystem
        </motion.p>

        <div className="flex flex-wrap items-center justify-center gap-x-12 gap-y-6">
          {logos.map((logo, idx) => (
            <motion.div 
              key={logo}
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: idx * 0.05 }}
              className="text-slate-400 hover:text-slate-700 transition-colors font-bold text-lg tracking-tight"
            >
              {logo}
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default SocialProof;
