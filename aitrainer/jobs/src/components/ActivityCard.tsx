import { motion } from "framer-motion";
import { cn } from "../utils/cn";

type Props = {
  title: string;
  description: string;
  selected: boolean;
  onToggle: () => void;
};

export function ActivityCard({ title, description, selected, onToggle }: Props) {
  return (
    <motion.button
      layout
      onClick={onToggle}
      className={cn(
        "card-glow group relative flex w-full flex-col items-start rounded-2xl border p-5 text-left shadow-sm transition-all",
        selected
          ? "border-sky-400 bg-sky-50 shadow-sky-200 ring-1 ring-sky-300"
          : "border-sky-100 bg-white hover:border-sky-300 hover:shadow-lg hover:shadow-sky-100"
      )}
      whileHover={{ y: -3, scale: 1.01 }}
      whileTap={{ scale: 0.98 }}
    >
      {/* Selection check indicator */}
      <div
        className={cn(
          "absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full border-2 transition-all duration-300",
          selected
            ? "scale-100 border-sky-500 bg-sky-500 text-white"
            : "scale-90 border-sky-200 bg-white text-transparent"
        )}
      >
        <motion.svg
          initial={false}
          animate={selected ? { scale: 1, opacity: 1 } : { scale: 0, opacity: 0 }}
          transition={{ type: "spring", stiffness: 400, damping: 25 }}
          className="h-3.5 w-3.5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline points="20 6 9 17 4 12" />
        </motion.svg>
      </div>

      {/* Title */}
      <h3
        className={cn(
          "text-base font-semibold transition-colors",
          selected ? "text-sky-700" : "text-slate-800 group-hover:text-sky-800"
        )}
      >
        {title}
      </h3>

      {/* Description */}
      <p className="mt-2 text-left text-sm leading-relaxed text-slate-500 transition-colors group-hover:text-slate-600">
        {description}
      </p>

      {/* Selected shimmer line */}
      {selected && (
        <motion.div
          layoutId="selected-line"
          className="mt-3 h-0.5 w-full rounded-full bg-gradient-to-r from-sky-400 to-blue-400"
          initial={{ scaleX: 0, opacity: 0 }}
          animate={{ scaleX: 1, opacity: 1 }}
          transition={{ duration: 0.3 }}
        />
      )}
    </motion.button>
  );
}