import { StrictMode, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";

const RootFallback = () => (
  <div
    className="min-h-screen flex items-center justify-center"
    aria-busy="true"
    aria-live="polite"
  >
    <div className="flex items-center gap-2 text-sm font-semibold text-slate-500">
      <div className="h-2 w-2 animate-spin rounded-full border-2 border-slate-300 border-t-slate-600" />
      <span>Cargando el informe diario…</span>
    </div>
  </div>
);

const KpiStrip = lazy(() => import("./components/KpiStrip"));
const AgentCard = lazy(() => import("./components/AgentCard"));
const PasteModal = lazy(() => import("./components/PasteModal"));
const JustifyModal = lazy(() => import("./components/JustifyModal"));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Suspense fallback={<RootFallback />}>
      <App />
    </Suspense>
  </StrictMode>
);
