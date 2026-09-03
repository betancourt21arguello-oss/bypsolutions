import { useEffect, useState } from "react";
import TopBar from "./components/TopBar";
import Hero from "./components/Hero";
import AdVideo from "./components/AdVideo";
import JobDetails from "./components/JobDetails";
import LeadForm from "./components/LeadForm";
import Sheet from "./components/Sheet";
import { ArrowRight, LiveDot, Ticker } from "./components/ui";
import { useLiveCount } from "./hooks";
import { cn } from "./utils/cn";

const TICKER_ITEMS = [
  "Armado de muebles",
  "Limpiar la caja de arena de gatos",
  "Guardar las compras del supermercado",
  "Preparar café",
  "Limpieza profunda de electrodomésticos",
  "Preparar un Sándwich o Ensalada",
  "Cambiar sábanas y hacer la cama",
  "Revisión del refrigerador y despensa",
  "Colgar cortinas en una habitación",
  "Poner la mesa",
  "Sacar la basura",
  "Recoger y organizar juguetes",
  "Panadería - amasar/extender",
  "Hacer compras (Shopping)",
  "Limpiar el baño",
];

export default function App() {
  const [dossier, setDossier] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [past, setPast] = useState(false);
  const { count } = useLiveCount();

  useEffect(() => {
    const onScroll = () => setPast(window.scrollY > 620);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const openDossier = () => setDossier(true);
  const showBar = past && !submitted;

  return (
    <div id="top" className="min-h-screen">
      <div aria-hidden="true" className="noise-overlay" />

      <TopBar />

      <main>
        <Hero onDossier={openDossier} />
        <Ticker items={TICKER_ITEMS} />
        <AdVideo />
        <JobDetails onDossier={openDossier} />
        <LeadForm onSubmitted={() => setSubmitted(true)} onDossier={openDossier} />
      </main>

      <footer className="bg-ink text-cream">
        <div className="mx-auto max-w-6xl px-4 py-10">
          <div className="flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <img
                src="https://bypsolutionsbpo.com/img/logo.png"
                alt="ByP Solutions"
                className="mb-3 size-10 object-contain"
              />
          <p className="font-display text-lg font-bold">
            ByP<span className="text-signal">/</span>Solutions
          </p>
          <p className="mt-1 font-mono text-[10px] tracking-[0.2em] text-cream/50">
            OPERADORES IA · VENEZUELA
          </p>
          <p className="mt-2 font-mono text-[10px] tracking-[0.14em] text-cream/45">
            Alianza operativa con Empowerlink BPO
          </p>
          <a
            href="mailto:contacto@byposolutionsbpo.com"
            className="mt-3 inline-block font-mono text-[11px] text-cream/70 underline decoration-cream/30 underline-offset-4 transition-colors hover:text-cream"
          >
            contacto@byposolutionsbpo.com
          </a>
            </div>
            <div className="flex flex-col items-start gap-2.5 font-mono text-[10px] tracking-[0.14em] text-cream/45 sm:items-end">
              <button
                type="button"
                onClick={openDossier}
                className="underline decoration-cream/30 underline-offset-4 transition-colors hover:text-cream"
              >
                DOSSIER DEL PROYECTO ↗
              </button>
              <span>GUÍA DEL PARTICIPANTE POV · v2.5</span>
              <span>© {new Date().getFullYear()} BYP SOLUTIONS · DERECHOS RESERVADOS</span>
            </div>
          </div>
        </div>
      </footer>

      {/* barra CTA fija (mobile) */}
      <div
        className={cn(
          "fixed inset-x-0 bottom-0 z-40 bg-ink pb-[env(safe-area-inset-bottom)] shadow-[0_-14px_40px_-18px_rgba(23,19,11,0.7)] transition-transform duration-500",
          showBar ? "translate-y-0" : "translate-y-full",
        )}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <span className="flex min-w-0 items-center gap-2 font-mono text-[10px] tracking-[0.12em] text-cream/70">
            <LiveDot />
            <span className="truncate">
              {count != null
                ? `${count.toLocaleString("es-VE")}`
                : "PROYECTO ACTIVO · VENEZUELA"}
            </span>
          </span>
          <a
            href="#formulario"
            className="group inline-flex shrink-0 items-center gap-2 rounded-md bg-signal px-4 py-2.5 font-display text-[13px] font-semibold text-cream transition-colors hover:bg-signaldeep active:scale-[0.98]"
          >
            Enviar preselección <ArrowRight className="size-3.5" />
          </a>
        </div>
      </div>

      <Sheet open={dossier} onClose={() => setDossier(false)} />
    </div>
  );
}
