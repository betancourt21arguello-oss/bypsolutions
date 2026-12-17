import { Download, Share, X } from "lucide-react";

interface InstallModalProps {
  open: boolean;
  isIOS: boolean;
  onClose: () => void;
}

export function InstallModal({ open, isIOS, onClose }: InstallModalProps) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-4 backdrop-blur-sm sm:items-center"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Instalar aiTrainer App"
    >
      <div
        className="rise relative w-full max-w-sm rounded-3xl border p-6 shadow-2xl"
        style={{
          background: "var(--surface-solid)",
          borderColor: "var(--border-strong)",
          color: "var(--text)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="icon-btn absolute right-4 top-4 h-8 w-8"
          aria-label="Cerrar"
        >
          <X className="h-4 w-4" />
        </button>

        <div
          className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl text-white"
          style={{ background: "var(--grad)", boxShadow: "var(--glow)" }}
        >
          <Download className="h-5 w-5" />
        </div>

        <h3 className="text-lg font-bold">Instala aiTrainer App</h3>
        <p className="mt-1 text-xs leading-relaxed" style={{ color: "var(--text-2)" }}>
          Agrégala a tu pantalla de inicio para abrir tus horas y saldo como una app nativa.
        </p>

        <ol
          className="mt-4 space-y-2.5 rounded-2xl border p-4 text-[13px]"
          style={{
            background: "var(--surface-2)",
            borderColor: "var(--border)",
            color: "var(--text)",
          }}
        >
          {isIOS ? (
            <>
              <li className="flex items-start gap-2.5">
                <span className="font-bold" style={{ color: "var(--accent-2)" }}>
                  1.
                </span>
                <span>
                  Toca el botón <strong>Compartir</strong>{" "}
                  <Share className="inline h-3.5 w-3.5 align-text-bottom" /> en Safari.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-bold" style={{ color: "var(--accent-2)" }}>
                  2.
                </span>
                <span>
                  Elige <strong>“Añadir a pantalla de inicio”</strong>.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-bold" style={{ color: "var(--accent-2)" }}>
                  3.
                </span>
                <span>
                  Confirma tocando <strong>“Añadir”</strong>.
                </span>
              </li>
            </>
          ) : (
            <>
              <li className="flex items-start gap-2.5">
                <span className="font-bold" style={{ color: "var(--accent-2)" }}>
                  1.
                </span>
                <span>
                  Abre el menú de tu navegador (<strong>⋮</strong>).
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-bold" style={{ color: "var(--accent-2)" }}>
                  2.
                </span>
                <span>
                  Selecciona <strong>“Instalar aplicación”</strong> o{" "}
                  <strong>“Añadir a pantalla principal”</strong>.
                </span>
              </li>
            </>
          )}
        </ol>

        <button type="button" onClick={onClose} className="btn-primary mt-5">
          Entendido
        </button>
      </div>
    </div>
  );
}
