import { motion } from "framer-motion";

type Props = {
  onAplicar: () => void;
};

export function LandingSection({ onAplicar }: Props) {
  return (
    <section className="relative overflow-hidden border-t border-white/5 py-24 sm:py-32">
      {/* Background glow */}
      <div className="pointer-events-none absolute -left-40 -top-40 h-96 w-96 rounded-full bg-emerald-500/10 blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-40 -right-40 h-80 w-80 rounded-full bg-violet-500/10 blur-[100px]" />

      <div className="mx-auto max-w-3xl px-6 text-center relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
        >
          {/* Decorative icon */}
          <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500/20 to-violet-500/20 border border-emerald-500/20">
            <svg className="h-8 w-8 text-emerald-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5}>
              <path d="M12 2a10 10 0 1 0 10 10" strokeLinecap="round" />
              <path d="M12 6v6l4 2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M22 12a10 10 0 0 0-10-10" strokeDasharray="2 2" />
            </svg>
          </div>

          <h2 className="text-2xl font-bold leading-tight text-white sm:text-3xl sm:leading-tight">
            Si tu empresa ya hace una o varias de estas actividades, entonces eres{" "}
            <span className="gradient-text">ideal para enseñarle a la inteligencia artificial</span>{" "}
            y ganar un ingreso extra por ello.
          </h2>

          <motion.p
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ delay: 0.2, duration: 0.5 }}
            className="mx-auto mt-6 max-w-xl text-base text-slate-400"
          >
            Graba a tus trabajadores realizando las actividades que ya dominan. Cada hora de grabación aprobada genera ingresos
            para tu negocio.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.35, duration: 0.4 }}
            className="mt-8"
          >
            <button
              onClick={onAplicar}
              className="group relative inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 px-8 py-3.5 text-base font-semibold text-white shadow-xl shadow-emerald-500/25 transition-all hover:from-emerald-400 hover:to-emerald-500 hover:shadow-emerald-400/30 hover:-translate-y-0.5"
            >
              Aplica con nosotros
              <svg
                className="h-4 w-4 transition-transform group-hover:translate-x-1"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.5}
              >
                <path d="M5 12h14M13 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}