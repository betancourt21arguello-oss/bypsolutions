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
          <div className="pointer-events-none absolute -top-6 left-0 right-0 h-6 bg-gradient-to-t from-sky-100 to-transparent" />

          <div className="glass-strong mx-auto flex max-w-2xl items-center gap-3 rounded-t-2xl border-t border-sky-200 px-5 py-3.5 shadow-2xl shadow-sky-200/40 sm:gap-4 sm:px-6 sm:py-4">
            {/* Counter */}
            <div className="flex shrink-0 items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-500 text-sm font-bold text-white shadow-sm">
                {count}
              </div>
              <div className="hidden min-[380px]:block">
                <p className="text-sm font-semibold text-sky-700">Actividades</p>
                <p className="text-xs text-slate-500">
                  {count} seleccionada{count !== 1 && "s"}
                </p>
              </div>
            </div>

            {/* Selected chip preview */}
            <div className="hidden flex-1 flex-wrap gap-1.5 overflow-hidden sm:flex">
              {Array.from(selected)
                .slice(0, 5)
                .map((title) => (
                  <span
                    key={title}
                    className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-1 text-xs text-sky-700"
                    title={title}
                  >
                    {title.length > 20 ? title.slice(0, 18) + "…" : title}
                  </span>
                ))}
              {count > 5 && (
                <span className="inline-flex items-center rounded-full bg-sky-50 px-2.5 py-1 text-xs text-slate-500">
                  +{count - 5} más
                </span>
              )}
            </div>

            {/* Actions */}
            <div className="flex shrink-0 items-center gap-2">
              <button
                onClick={onClear}
                className="rounded-xl border border-sky-200 px-3.5 py-2 text-xs font-medium text-slate-500 transition-all hover:border-sky-400 hover:text-sky-700"
              >
                Limpiar
              </button>
              <button
                onClick={onContinue}
                className="rounded-xl bg-gradient-to-r from-sky-500 to-blue-500 px-5 py-2 text-sm font-semibold text-white shadow-lg shadow-sky-300/50 transition-all hover:from-sky-400 hover:to-blue-400 hover:shadow-sky-300/70"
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