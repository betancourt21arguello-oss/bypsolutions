import { useTimecode } from "../hooks";
import { LiveDot, Reticle } from "./ui";

export default function TopBar() {
  const tc = useTimecode();
  return (
    <header className="sticky top-0 z-50 border-b border-linesoft bg-paper/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
        <a href="#top" className="flex items-center gap-2.5">
          <Reticle />
          <span className="font-display text-[15px] font-bold tracking-tight">
            ByP<span className="text-signal">/</span>Solutions
          </span>
          <span className="hidden font-mono text-[9px] tracking-[0.24em] text-mute md:inline">
            OPERADORES IA · VENEZUELA
          </span>
        </a>
        <div className="flex items-center gap-3">
          <span
            className="flex items-center gap-1.5 font-mono text-[10px] tabular-nums text-mute"
            title="Tiempo de sesión"
          >
            <span className="rec-dot size-1.5 rounded-full bg-signal" />
            REC {tc}
          </span>
          <span className="hidden items-center gap-1.5 rounded-full border border-line bg-cream px-2.5 py-1 font-mono text-[9px] tracking-[0.18em] sm:flex">
            <LiveDot /> PROYECTO ACTIVO
          </span>
        </div>
      </div>
    </header>
  );
}
