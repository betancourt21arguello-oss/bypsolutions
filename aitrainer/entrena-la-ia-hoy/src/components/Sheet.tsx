import { useEffect, useState } from "react";
import { ArrowUpRight, LiveDot } from "./ui";

const DOSSIER_URL = "https://bypsolutionsbpo.com/aitrainer/";

export default function Sheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoaded(false);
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
      aria-label="Dossier completo del puesto"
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
                  DOSSIER · AGENTE DE RECOLECCIÓN DE VIDEO POV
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
            {!loaded && (
              <div className="absolute inset-0 grid place-items-center">
                <div className="text-center">
                  <span className="mx-auto block size-8 animate-spin rounded-full border-2 border-cream/20 border-t-signal" />
                  <p className="mt-3 font-mono text-[10px] tracking-[0.22em] text-cream/60">
                    CARGANDO DOSSIER…
                  </p>
                </div>
              </div>
            )}
            <iframe
              src={DOSSIER_URL}
              title="Dossier del puesto — Agente de recolección de video POV"
              className="h-full w-full border-0 bg-white"
              onLoad={() => setLoaded(true)}
            />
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
              DESLIZA DENTRO DEL PANEL · ESC PARA CERRAR
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
