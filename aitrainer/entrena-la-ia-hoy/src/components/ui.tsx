import type { CSSProperties, ReactNode } from "react";
import { cn } from "../utils/cn";
import { useReveal } from "../hooks";

/* Revelado al hacer scroll */
export function Reveal({
  children,
  className,
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const { ref, inView } = useReveal<HTMLDivElement>();
  const style: CSSProperties | undefined = delay ? { transitionDelay: `${delay}ms` } : undefined;
  return (
    <div ref={ref} style={style} className={cn("reveal", inView && "in", className)}>
      {children}
    </div>
  );
}

/* Etiqueta monoespaciada tipo telemetría */
export function Tag({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      className={cn(
        "font-mono text-[10px] uppercase tracking-[0.2em] text-signaldeep sm:text-[11px]",
        className,
      )}
    >
      {children}
    </p>
  );
}

/* Punto "en vivo" con pulso */
export function LiveDot({ className }: { className?: string }) {
  return (
    <span className={cn("relative inline-flex size-2 shrink-0", className)}>
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-live opacity-60" />
      <span className="relative inline-flex size-2 rounded-full bg-live" />
    </span>
  );
}

/* Marcas "+" en las esquinas (viewfinder) */
export function CornerTicks({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cn("pointer-events-none absolute inset-0 font-mono", className)}>
      <span className="absolute left-1.5 top-1 text-[10px] leading-none">+</span>
      <span className="absolute right-1.5 top-1 text-[10px] leading-none">+</span>
      <span className="absolute bottom-1 left-1.5 text-[10px] leading-none">+</span>
      <span className="absolute bottom-1 right-1.5 text-[10px] leading-none">+</span>
    </span>
  );
}

/* Cinta continua de actividades */
export function Ticker({ items }: { items: string[] }) {
  const row = [...items, ...items];
  return (
    <div aria-hidden="true" className="overflow-hidden border-y border-ink bg-ink py-2.5 text-cream">
      <div className="ticker-track">
        {row.map((t, i) => (
          <span
            key={i}
            className="flex items-center gap-6 whitespace-nowrap pr-6 font-mono text-[11px] tracking-[0.22em]"
          >
            {t}
            <span className="text-signal">◉</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/* Flecha → (se desliza al hover del contenedor .group) */
export function ArrowRight({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("size-4 transition-transform duration-300 group-hover:translate-x-1", className)}
      aria-hidden="true"
    >
      <path d="M2 8h11M9.5 3.5 14 8l-4.5 4.5" />
    </svg>
  );
}

/* Flecha ↗ */
export function ArrowUpRight({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("size-3.5 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5", className)}
      aria-hidden="true"
    >
      <path d="M4 12 12 4M6 4h6v6" />
    </svg>
  );
}

/* Mirilla / retícula de la marca */
export function Reticle({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn("size-5", className)} aria-hidden="true">
      <circle cx="12" cy="12" r="6.2" stroke="currentColor" strokeWidth="1.7" className="text-signal" />
      <circle cx="12" cy="12" r="1.8" fill="currentColor" className="text-signal" />
      <path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}
