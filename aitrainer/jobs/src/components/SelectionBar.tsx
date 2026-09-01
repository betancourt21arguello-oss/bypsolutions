import { motion, AnimatePresence } from "framer-motion";

type Props = {
  selected: Set<string>;
  onClear: () => void;
  onContinue: () => void;
};

export function SelectionBar({ selected, onClear, onContinue }: Props) {
  const count = selected.size;

  return (
    <AnimatePresence>
      {count >= 2 && (
        <motion.div
          initial={{ y: 80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 80, opacity: 0 }}
          transition={{ type: "spring", stiffness: 260, damping: 24 }}
          className="fixed bottom-0 left-0 right-0 z-30"
        >
          {/* Bottom gradient fade */}
          <div className="pointer-events-none absolute -top-6 left-0 right-0 h-6 bg-gradient-to-t from-slate-900 to-transparent" />

          <div className="glass-strong mx-auto flex max-w-2xl items-center gap-4 rounded-t-2xl border-t border-emerald-500/20 px-6 py-4 shadow-2xl shadow-emerald-500/5">
            {/* Counter */}
            <div className="flex shrink-0 items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-500 text-sm font-bold text-white">
                {count}
              </div>
              <div className="text-sm">
                <p className="font-semibold text-white">Actividades</p>
                <p className="text-xs text-slate-400">
                  {count} seleccionada{count !== 1 && "s"}
                </p>
              </div>
            </div>

            {/* Selected chip preview */}
            <div className="flex flex-1 flex-wrap gap-1.5 overflow-hidden">
              {Array.from(selected)
                .slice(0, 5)
                .map((title) => (
                  <span
                    key={title}
                    className="inline-flex items-center gap-1 rounded-full bg-slate-700/60 px-2.5 py-1 text-xs text-slate-300"
                    title={title}
                  >
                    {title.length > 20 ? title.slice(0, 18) + "…" : title}
                  </span>
                ))}
              {count > 5 && (
                <span className="inline-flex items-center rounded-full bg-slate-700/40 px-2.5 py-1 text-xs text-slate-500">
                  +{count - 5} más
                </span>
              )}
            </div>

            {/* Actions */}
            <div className="flex shrink-0 items-center gap-2">
              <button
                onClick={onClear}
                className="rounded-xl border border-slate-600/50 px-3.5 py-2 text-xs font-medium text-slate-400 transition-all hover:border-slate-500/70 hover:text-white"
              >
                Limpiar
              </button>
              <button
                onClick={onContinue}
                className="rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 px-5 py-2 text-sm font-semibold text-white shadow-lg shadow-emerald-500/25 transition-all hover:from-emerald-400 hover:to-emerald-500 hover:shadow-emerald-400/30"
              >
                Continuar
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}