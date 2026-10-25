import { MemberTier } from "../types";

const TIER_META: Record<
  MemberTier,
  { label: string; className: string; title: string }
> = {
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

const TAMANOS = {
  sm: "px-1.5 py-0.5 text-[8.5px]",
  md: "px-2.5 py-1 text-[10px]",
} as const;

interface TierBadgeProps {
  tier?: MemberTier | null;
  size?: keyof typeof TAMANOS;
  className?: string;
}

export default function TierBadge({
  tier,
  size = "sm",
  className = "",
}: TierBadgeProps) {
  const meta = TIER_META[tier === 2 ? 2 : 1];

  return (
    <span
      title={meta.title}
      className={`inline-flex shrink-0 items-center rounded-full border font-black uppercase tracking-wider leading-none align-middle ${meta.className} ${TAMANOS[size]} ${className}`}
    >
      {meta.label}
    </span>
  );
}
