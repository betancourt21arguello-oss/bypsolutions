import { useEffect } from "react";
import { ArrowUpRight, LiveDot } from "./ui";

const DOSSIER_URL = "https://bypsolutionsbpo.com/aitrainer/";

export default function Sheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100]"
      role="dialog"
      aria-modal="true"
      aria-label="Dossier completo del proyecto"
    >
      <button
        type="button"
        aria-label="Cerrar dossier"
        onClick={onClose}
        className="backdrop-fade absolute inset-0 h-full w-full bg-ink/70 backdrop-blur-sm"
      />
      <div className="pointer-events-none absolute inset-0 flex items-end justify-center sm:items-center sm:p-6">
        <div className="sheet-panel pointer-events-auto flex h-[calc(100dvh-3.5rem)] w-full flex-col overflow-hidden rounded-t-xl border border-line bg-cream shadow-2xl sm:h-[86vh] sm:max-w-5xl sm:rounded-lg">
          {/* cabecera */}
          <div className="flex items-center justify-between gap-3 border-b border-line bg-paper px-4 py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <LiveDot />
              <div className="min-w-0">
                <p className="truncate font-mono text-[10px] tracking-[0.16em]">
                  DOSSIER · PARTICIPANTE DE RECOLECCIÓN DE VIDEO POV
                </p>
                <p className="truncate font-mono text-[9px] text-mute">
                  bypsolutionsbpo.com/aitrainer
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-ink/25 bg-cream px-3 py-2 font-mono text-[10px] tracking-[0.14em] transition-colors hover:border-ink"
            >
              CERRAR
              <svg viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="size-3" aria-hidden="true">
                <path d="M2 2l10 10M12 2L2 12" />
              </svg>
            </button>
          </div>

          {/* contenido */}
          <div className="relative flex-1 bg-ink2">
            <div className="absolute inset-0 grid place-items-center">
              <div className="text-center">
                <p className="font-mono text-[10px] tracking-[0.22em] text-cream/60">
                  EL DOSSIER SE ABRE EN UNA PESTAÑA SEPARADA
                </p>
                <a
                  href={DOSSIER_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-signal bg-paper px-4 py-2 font-mono text-[10px] tracking-[0.14em] text-ink transition-colors hover:bg-signal hover:text-paper"
                >
                  ABRIR EN PESTAÑA <ArrowUpRight />
                </a>
              </div>
            </div>
          </div>

          {/* pie */}
          <div className="flex items-center justify-between gap-3 border-t border-line bg-paper px-4 py-2.5">
            <a
              href={DOSSIER_URL}
              target="_blank"
              rel="noreferrer"
              className="group inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.14em] text-mute transition-colors hover:text-ink"
            >
              ABRIR EN PESTAÑA <ArrowUpRight />
            </a>
            <span className="hidden font-mono text-[9px] tracking-[0.14em] text-faint sm:inline">
              ESC PARA CERRAR
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
