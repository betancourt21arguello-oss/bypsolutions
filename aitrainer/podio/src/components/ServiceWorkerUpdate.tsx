import { useEffect, useRef, useState } from "react";
import { RefreshCw, X } from "lucide-react";

const EVENTO_UPDATE = "podio:sw-update";

declare global {
  interface Window {
    __podioSwUpdate?: () => void;
  }
}

/**
 * Aviso de "hay version nueva". El service worker espera en 'waiting' y solo
 * se activa cuando el usuario pulsa Actualizar: recargar solo en esa accion
 * evita el bucle de reload que antes congelaba la pagina.
 */
export default function ServiceWorkerUpdate() {
  const aplicarRef = useRef<(() => void) | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onUpdate = (event: Event) => {
      const detalle = (event as CustomEvent<{ apply: () => void }>).detail;
      if (!detalle?.apply) return;
      aplicarRef.current = detalle.apply;
      setVisible(true);
    };

    window.addEventListener(EVENTO_UPDATE, onUpdate);
    if (window.__podioSwUpdate) {
      aplicarRef.current = window.__podioSwUpdate;
      setVisible(true);
    }
    return () => window.removeEventListener(EVENTO_UPDATE, onUpdate);
  }, []);

  if (!visible) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[100] flex items-center gap-3 rounded-2xl border border-blue-200 bg-white/95 px-4 py-3 shadow-lg shadow-blue-900/10 backdrop-blur">
      <RefreshCw className="w-4 h-4 text-blue-600 shrink-0" />
      <div className="text-[11px] font-bold text-slate-700 leading-tight">
        Hay una versión nueva disponible
      </div>
      <button
        onClick={() => {
          setVisible(false);
          aplicarRef.current?.();
        }}
        className="text-[11px] font-black px-3 py-1.5 rounded-full bg-blue-600 text-white hover:bg-blue-700 transition-colors shrink-0"
      >
        Actualizar
      </button>
      <button
        onClick={() => setVisible(false)}
        aria-label="Cerrar aviso de actualización"
        className="text-slate-400 hover:text-slate-600 transition-colors shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
