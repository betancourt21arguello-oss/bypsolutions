import { BadgeCheck } from "lucide-react";
import { MemberTier, RangoTier } from "../types";

const TIER_META: Record<
  MemberTier,
  { label: string; className: string; title: string }
> = {
  0: {
    label: "Tier 0",
    className: "bg-sky-50 text-sky-700 border-sky-200",
    title: "Miembro Tier 0 (tarifa plana)",
  },
  1: {
    label: "Tier 1",
    className: "bg-indigo-50 text-indigo-700 border-indigo-200",
    title: "Miembro de equipo_empowerlink (Tier 1)",
  },
  2: {
    label: "Tier 2",
    className: "bg-violet-50 text-violet-700 border-violet-200",
    title: "Miembro del equipo Tier 2",
  },
};

/** Variantes Tier 2 Pro / Elite (ascenso por cierre de mes, ver tierEstado.ts). */
const RANGO_META: Record<
  Exclude<RangoTier, "base">,
  { label: string; className: string; title: string }
> = {
  pro: {
    label: "Tier 2 Pro",
    className: "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200",
    title:
      "Tier 2 Pro: cerró el mes anterior con 115h o más. Misma tarifa que Tier 2 ($3.50/h desde 101h).",
  },
  elite: {
    label: "Tier 2 Elite",
    className: "bg-amber-50 text-amber-800 border-amber-300",
    title:
      "Tier 2 Elite: era Tier 2 Pro y cerró el mes con 115h o más. Misma tarifa que Tier 2 ($3.50/h desde 101h).",
  },
};

const TAMANOS = {
  sm: "px-1.5 py-0.5 text-[8.5px]",
  md: "px-2.5 py-1 text-[10px]",
} as const;

interface TierBadgeProps {
  tier?: MemberTier | null;
  /** Rango Tier 2 del mes ("pro" | "elite" muestra la variante especial). */
  rango?: RangoTier | null;
  size?: keyof typeof TAMANOS;
  className?: string;
  /** true cuando el miembro Tier 2 ya tenia su propio headmount. */
  headmountPropio?: boolean;
}

export default function TierBadge({
  tier,
  rango = "base",
  size = "sm",
  className = "",
  headmountPropio = false,
}: TierBadgeProps) {
  const esTier2 = tier === 2;
  const meta =
    esTier2 && rango && rango !== "base"
      ? RANGO_META[rango]
      : TIER_META[tier === 2 ? 2 : tier === 0 ? 0 : 1];
  const iconSize = size === "md" ? 12 : 10;

  return (
    <span className={`inline-flex shrink-0 items-center gap-1 align-middle ${className}`}>
      <span
        title={meta.title}
        className={`inline-flex shrink-0 items-center rounded-full border font-black uppercase tracking-wider leading-none ${meta.className} ${TAMANOS[size]}`}
      >
        {meta.label}
      </span>
      {headmountPropio && (
        <span
          title="Ya tiene headmount"
          aria-label="Ya tiene headmount"
          className="inline-flex shrink-0 items-center"
        >
          <BadgeCheck size={iconSize} className="shrink-0 text-emerald-600" aria-hidden />
        </span>
      )}
    </span>
  );
}
