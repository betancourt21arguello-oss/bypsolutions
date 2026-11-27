import { useState } from "react";
import ComerciosPanel from "./components/ComerciosPanel";
import EodEmpresasPanel from "./components/EodEmpresasPanel";

type Tab = "eod" | "comercios";

export default function App() {
  const [tab, setTab] = useState<Tab>("eod");

  return (
    <main className="min-h-screen bg-[#f4f7fc] px-4 py-6 sm:px-6 sm:py-8">
      <div className="mx-auto mb-5 flex w-full max-w-7xl items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-[11px] font-black text-white">
            ByP
          </span>
          Empresas
        </div>
        <nav className="flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setTab("eod")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === "eod" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            Seguimiento EoD
          </button>
          <button
            type="button"
            onClick={() => setTab("comercios")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === "comercios" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            Producción por comercio
          </button>
        </nav>
      </div>

      {tab === "eod" ? <EodEmpresasPanel /> : <ComerciosPanel />}
    </main>
  );
}
