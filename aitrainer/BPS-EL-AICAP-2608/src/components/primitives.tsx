import { type ReactNode } from "react";
import { useLogos } from "./LogoProvider";
import { cn } from "../utils/cn";

/* ------------------------------------------------------------------ */
/* Logos (con respaldo tipográfico si la imagen no puede cargarse)      */
/* ------------------------------------------------------------------ */

function WordMark({
  main,
  sub,
  className,
}: {
  main: string;
  sub: string;
  className?: string;
}) {
  return (
    <div className={cn("flex w-fit items-center gap-2.5 overflow-visible", className)}>
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-700 text-sm font-semibold text-white shadow-sm shadow-brand-200">
        {main.slice(0, 1)}
      </div>
      <div className="leading-tight">
        <div className="text-[15px] font-semibold tracking-tight text-brand-900">{main}</div>
        <div className="text-[10px] font-medium uppercase tracking-[0.18em] text-brand-500">{sub}</div>
      </div>
    </div>
  );
}

function Plate({ on, children }: { on: boolean; children: ReactNode }) {
  if (!on) return <>{children}</>;
  return (
    <span className="inline-flex items-center rounded-lg bg-brand-900 px-3 py-2">{children}</span>
  );
}

export function BypLogo({ className }: { className?: string }) {
  const { sources, failed, markFailed, darkPlate } = useLogos();
  if (failed.byp) return <WordMark main="ByP Solutions" sub="BPO" className={className} />;
  return (
    <Plate on={darkPlate.byp}>
      <img
        src={sources.byp}
        alt="ByP Solutions BPO"
        onError={() => markFailed("byp")}
        className={cn("w-auto object-contain", className)}
      />
    </Plate>
  );
}

export function EmpowerLinkLogo({ className }: { className?: string }) {
  const { sources, failed, markFailed, darkPlate } = useLogos();
  if (failed.empower) return <WordMark main="EmpowerLink" sub="BPO" className={className} />;
  return (
    <Plate on={darkPlate.empower}>
      <img
        src={sources.empower}
        alt="EmpowerLink BPO"
        onError={() => markFailed("empower")}
        className={cn("w-auto object-contain", className)}
      />
    </Plate>
  );
}

/* ------------------------------------------------------------------ */
/* Estructura documental                                                */
/* ------------------------------------------------------------------ */

export function Sheet({
  children,
  className,
  id,
  breakBefore = false,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
  breakBefore?: boolean;
}) {
  return (
    <section
      id={id}
      className={cn(
        "sheet relative mb-8 scroll-mt-28 overflow-hidden rounded-2xl border border-brand-200/80 bg-white shadow-[0_1px_2px_rgba(18,41,63,0.04),0_18px_40px_-24px_rgba(18,41,63,0.28)]",
        breakBefore && "page-break",
        className,
      )}
    >
      {children}
    </section>
  );
}

export function SectionHeader({
  num,
  title,
  subtitle,
}: {
  num: string;
  title: string;
  subtitle?: string;
}) {
  return (
    <header className="avoid-break border-b border-brand-150 bg-gradient-to-r from-brand-100 via-brand-50 to-white px-7 py-6 sm:px-10">
      <div className="flex items-start gap-4">
        <div className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-brand-200 bg-white text-lg font-semibold text-brand-700 shadow-sm">
          {num}
        </div>
        <div>
          <h2 className="font-display text-[26px] leading-tight font-medium tracking-tight text-brand-900 sm:text-[30px]">
            {title}
          </h2>
          {subtitle ? (
            <p className="mt-1.5 max-w-3xl text-[13.5px] leading-relaxed text-ink-500">{subtitle}</p>
          ) : null}
        </div>
      </div>
    </header>
  );
}

export function Body({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("px-7 py-7 sm:px-10 sm:py-9", className)}>{children}</div>;
}

export function SubTitle({
  n,
  children,
  hint,
}: {
  n?: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <div className="avoid-break mb-4 flex items-baseline gap-2.5">
      {n ? (
        <span className="text-[11px] font-semibold tabular tracking-widest text-brand-500">{n}</span>
      ) : null}
      <h3 className="text-[15.5px] font-semibold tracking-tight text-brand-900">{children}</h3>
      {hint ? <span className="text-[12px] text-ink-400">— {hint}</span> : null}
    </div>
  );
}

export function Prose({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn("text-[13.8px] leading-[1.75] text-ink-700", className)}>{children}</p>
  );
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-brand-600",
        className,
      )}
    >
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Tablas                                                               */
/* ------------------------------------------------------------------ */

export function TableWrap({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "thin-scroll avoid-break overflow-x-auto rounded-xl border border-brand-200 bg-white",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Th({
  children,
  className,
  align = "left",
}: {
  children?: ReactNode;
  className?: string;
  align?: "left" | "center";
}) {
  return (
    <th
      className={cn(
        "border-b border-brand-200 bg-brand-100/70 px-3.5 py-3 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-brand-800",
        align === "center" ? "text-center" : "text-left",
        className,
      )}
    >
      {children}
    </th>
  );
}

export function Td({
  children,
  className,
  align = "left",
}: {
  children?: ReactNode;
  className?: string;
  align?: "left" | "center";
}) {
  return (
    <td
      className={cn(
        "border-b border-brand-100 px-3.5 py-3 align-top text-[12.6px] leading-relaxed text-ink-700",
        align === "center" ? "text-center" : "text-left",
        className,
      )}
    >
      {children}
    </td>
  );
}

/* ------------------------------------------------------------------ */
/* Indicadores                                                          */
/* ------------------------------------------------------------------ */

const toneMap = {
  brand: "border-brand-200 bg-brand-50 text-brand-700",
  mint: "border-mint-200 bg-mint-100 text-mint-700",
  gold: "border-amber-soft-200 bg-amber-soft-100 text-amber-soft-600",
  rose: "border-rose-soft-200 bg-rose-soft-100 text-rose-soft-600",
  lilac: "border-lilac-100 bg-lilac-100 text-lilac-600",
  slate: "border-brand-150 bg-brand-50/60 text-ink-500",
} as const;

export type Tone = keyof typeof toneMap;

export function Pill({
  children,
  tone = "brand",
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap",
        toneMap[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Callout({
  title,
  tone = "brand",
  icon,
  children,
}: {
  title?: string;
  tone?: Tone;
  icon?: ReactNode;
  children: ReactNode;
}) {
  const bar = {
    brand: "bg-brand-400",
    mint: "bg-mint-600",
    gold: "bg-amber-soft-600",
    rose: "bg-rose-soft-600",
    lilac: "bg-lilac-600",
    slate: "bg-brand-300",
  }[tone];

  return (
    <div
      className={cn(
        "avoid-break relative overflow-hidden rounded-xl border px-5 py-4",
        toneMap[tone].replace(/text-[a-z-]+\d+/, ""),
      )}
    >
      <span className={cn("absolute top-0 left-0 h-full w-1", bar)} />
      {title ? (
        <div className="mb-1.5 flex items-center gap-2 text-[12.5px] font-semibold tracking-tight text-brand-900">
          {icon}
          {title}
        </div>
      ) : null}
      <div className="text-[13px] leading-relaxed text-ink-700">{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Diagramas                                                            */
/* ------------------------------------------------------------------ */

export function ArrowDown({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center py-1.5">
      {label ? (
        <span className="mb-1 rounded-full border border-brand-200 bg-white px-2.5 py-0.5 text-[10.5px] font-medium text-brand-600">
          {label}
        </span>
      ) : null}
      <span className="h-5 w-px bg-brand-300" />
      <svg viewBox="0 0 12 8" className="h-2 w-3 fill-brand-400">
        <path d="M6 8 0 0h12z" />
      </svg>
    </div>
  );
}

export function FlowNode({
  title,
  subtitle,
  tone = "brand",
  className,
}: {
  title: string;
  subtitle?: string;
  tone?: Tone;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "avoid-break rounded-xl border px-4 py-3 text-center shadow-[0_1px_0_rgba(255,255,255,0.9)_inset]",
        toneMap[tone],
        className,
      )}
    >
      <div className="text-[13px] font-semibold tracking-tight text-brand-900">{title}</div>
      {subtitle ? <div className="mt-0.5 text-[11.5px] text-ink-500">{subtitle}</div> : null}
    </div>
  );
}

export function CheckIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={cn("h-3.5 w-3.5", className)} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <path d="m4 10.5 4 4 8-9" />
    </svg>
  );
}

export function CrossIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={cn("h-3.5 w-3.5", className)} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round">
      <path d="M5 5l10 10M15 5 5 15" />
    </svg>
  );
}
