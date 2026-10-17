import InformeDiarioApp from "./InformeDiario/App";
import "./InformeDiario/index.css";

/**
 * Renderiza el informe diario de aitrainer/informediario dentro de la propia
 * app del portal (no en pestaña nueva). Va dentro del area de contenido de
 * App.tsx, así la barra inferior (bottom-nav) sigue visible en movil y el
 * esqueleto de la app (sidebar, topbar, tema) se mantiene.
 *
 * El contenedor es scrollable y con altura acotada para que el encabezado
 * pegajoso del informe se quede dentro del panel y no tape la navegacion del
 * portal.
 */
export default function InformeDiarioWrapper() {
  return (
    <section
      className="rounded-xl border border-slate-200 bg-white/90 shadow-sm overflow-hidden flex flex-col"
      style={{ minHeight: 320 }}
    >
      <div className="flex-1 overflow-y-auto no-scrollbar max-h-[calc(100dvh-200px)]">
        <InformeDiarioApp />
      </div>
    </section>
  );
}
