import { cn } from "@/lib/utils";

interface BorderBeamProps {
  size?: number;
  duration?: number;
  delay?: number;
  colorFrom?: string;
  colorTo?: string;
  className?: string;
  borderWidth?: number;
}

export function BorderBeam({
  size = 50,
  duration = 6,
  colorFrom = "#ffaa40",
  colorTo = "#9c40ff",
  className,
  borderWidth = 1,
}: BorderBeamProps) {
  return (
    <div
      className="pointer-events-none absolute inset-0 rounded-[inherit]"
      style={
        {
          "--border-beam-width": `${borderWidth}px`,
          borderWidth,
          borderStyle: "solid",
          borderColor: "transparent",
          maskImage:
            "linear-gradient(transparent, transparent), linear-gradient(#000, #000)",
          WebkitMaskImage:
            "linear-gradient(transparent, transparent), linear-gradient(#000, #000)",
          maskClip: "padding-box, border-box",
          WebkitMaskClip: "padding-box, border-box",
          maskComposite: "intersect",
          WebkitMaskComposite: "source-in, xor",
        } as React.CSSProperties
      }
    >
      <div
        className={cn(
          "absolute aspect-square rounded-[inherit]",
          "bg-gradient-to-l from-[var(--color-from)] via-[var(--color-to)] to-transparent",
          "magic-border-beam",
          className
        )}
        style={
          {
            width: size,
            offsetPath: `rect(0 auto auto 0 round ${size}px)`,
            "--color-from": colorFrom,
            "--color-to": colorTo,
            "--beam-duration": `${duration}s`,
          } as React.CSSProperties
        }
      />
    </div>
  );
}
