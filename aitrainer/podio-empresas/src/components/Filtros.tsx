import { useState } from "react";
import { Check, ChevronDown, Filter, X } from "lucide-react";
interface FiltrosProps {
  empresas: string[];
  empresaSeleccionada: string;
  medida: "prod" | "apr";
  onEmpresaChange: (empresa: string) => void;
  onMedidaChange: (medida: "prod" | "apr") => void;
}

export default function Filtros({
  empresas,
  empresaSeleccionada,
  medida,
  onEmpresaChange,
  onMedidaChange,
}: FiltrosProps) {
  const [abierto, setAbierto] = useState(false);

  return (
    <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-sm">
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600">
              <Filter className="w-3.5 h-3.5" />
            </span>
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Filtros
              </h3>
              <p className="text-[9px] text-slate-400">
                {medida === "prod" ? "Producidas" : "Aprobadas"} · Últimos 14 días
              </p>
            </div>
            <button
              onClick={() => setAbierto(!abierto)}
              className={`ml-auto p-1 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors ${abierto ? "text-blue-600 bg-blue-50" : ""}`}
              aria-label="Expandir filtros"
            >
              {abierto ? <ChevronDown className="w-4 h-4 rotate-180" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {abierto && (
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                Empresa
              </label>
              <select
                value={empresaSeleccionada}
                onChange={(e) => onEmpresaChange(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-[11px] font-medium text-slate-700 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all cursor-pointer appearance-none"
                style={{
                  backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='%2364748B'%3e%3cpath stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M19 9l-7 7-7-7'/%3e%3c/svg%3e")`,
                  backgroundRepeat: "no-repeat",
                  backgroundPosition: "right 10px center",
                  backgroundSize: "16px",
                  paddingRight: "35px",
                }}
              >
                <option value="">Todas las empresas</option>
                {empresas.map((e) => (
                  <option key={e} value={e}>
                    {e}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => onMedidaChange("prod")}
                className={`px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                  medida === "prod"
                    ? "bg-blue-50 border-blue-200 text-blue-700 shadow-sm"
                    : "bg-white border-slate-200 text-slate-600 hover:bg-blue-50/50 hover:border-blue-200"
                }`}
              >
                Producidas <Check className="w-3 h-3 ml-1 fill-current" />
              </button>
              <button
                onClick={() => onMedidaChange("apr")}
                className={`px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                  medida === "apr"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-700 shadow-sm"
                    : "bg-white border-slate-200 text-slate-600 hover:bg-emerald-50/50 hover:border-emerald-200"
                }`}
              >
                Aprobadas <Check className="w-3 h-3 ml-1 fill-current" />
              </button>
            </div>

            <div className="flex items-center gap-2 text-[9px] text-slate-500 mt-1">
              <X className="w-3 h-3" />
              <span>Datos desde el scraper unificado (unified_scraper.js)</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
