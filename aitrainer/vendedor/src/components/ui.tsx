import type { ReactNode } from "react";

export function Section({
  id,
  n,
  titulo,
  kicker,
  children,
}: {
  id?: string;
  n: string;
  titulo: string;
  kicker?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="mt-14 scroll-mt-24">
      <div className="flex items-start gap-3">
        <span className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded border border-[#1b2531] bg-[#0b1016] text-[11px] tape acid">
          {n}
        </span>
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">{titulo}</h2>
          {kicker && <p className="mt-1 text-sm text-slate-400">{kicker}</p>}
        </div>
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`panel rounded-xl p-5 ${className}`}>{children}</div>;
}

export function Badge({
  children,
  tone = "slate",
}: {
  children: ReactNode;
  tone?: "slate" | "acid" | "sky" | "amber" | "rose" | "violet";
}) {
  const tones: Record<string, string> = {
    slate: "border-[#1b2531] text-slate-300",
    acid: "border-lime-400/40 bg-lime-400/10 text-lime-300",
    sky: "border-sky-400/40 bg-sky-400/10 text-sky-300",
    amber: "border-amber-400/40 bg-amber-400/10 text-amber-300",
    rose: "border-rose-500/40 bg-rose-500/10 text-rose-300",
    violet: "border-violet-400/40 bg-violet-400/10 text-violet-300",
  };
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-1 text-[10px] tape ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

export function Stat({
  label,
  value,
  sub,
  tone = "acid",
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "acid" | "sky" | "amber" | "rose";
}) {
  const tones: Record<string, string> = {
    acid: "text-lime-300",
    sky: "text-sky-300",
    amber: "text-amber-300",
    rose: "text-rose-300",
  };
  return (
    <div className="panel rounded-xl p-4">
      <p className="text-[10px] tape text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-bold tabular-nums ${tones[tone]}`}>{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-400">{sub}</p>}
    </div>
  );
}

export function Bullets({
  items,
  tone = "acid",
}: {
  items: string[];
  tone?: "acid" | "rose" | "sky";
}) {
  const mark = tone === "rose" ? "✕" : tone === "sky" ? "→" : "✔";
  const color = tone === "rose" ? "text-rose-400" : tone === "sky" ? "text-sky-400" : "text-lime-400";
  return (
    <ul className="space-y-2">
      {items.map((t) => (
        <li key={t} className="flex gap-3 text-sm text-slate-300">
          <span className={`mt-0.5 shrink-0 text-xs ${color}`}>{mark}</span>
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}

export function Callout({
  titulo,
  children,
  tone = "acid",
}: {
  titulo: string;
  children: ReactNode;
  tone?: "acid" | "rose" | "amber";
}) {
  const border =
    tone === "rose" ? "border-rose-500/40" : tone === "amber" ? "border-amber-400/40" : "border-lime-400/40";
  const text = tone === "rose" ? "text-rose-300" : tone === "amber" ? "text-amber-300" : "text-lime-300";
  return (
    <div className={`rounded-xl border ${border} bg-black/30 p-4`}>
      <p className={`text-[10px] tape ${text}`}>{titulo}</p>
      <div className="mt-2 text-sm text-slate-300">{children}</div>
    </div>
  );
}

export function PageHeader({
  tag,
  titulo,
  sub,
  children,
}: {
  tag: string;
  titulo: ReactNode;
  sub: string;
  children?: ReactNode;
}) {
  return (
    <div className="grid-lines scan relative overflow-hidden rounded-2xl border border-[#1b2531] p-6 sm:p-9">
      <p className="text-[10px] tape acid">{tag}</p>
      <h1 className="mt-3 text-3xl font-black leading-[1.05] tracking-tight text-white sm:text-5xl">
        {titulo}
      </h1>
      <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">{sub}</p>
      {children && <div className="mt-6 flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}
