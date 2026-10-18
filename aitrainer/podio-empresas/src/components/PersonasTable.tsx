import { PersonaAgregada } from "../utils/agregar";
import { formatearMoneda, formatearHoras, inicialesNombre } from "../utils/agregar";
import { Clock } from "lucide-react";

interface PersonasTableProps {
  personas: PersonaAgregada[];
  onGuardarAjuste: (nombre: string, minutos: number) => void;
  guardando?: string | null;
}

export default function PersonasTable({
  personas,
  onGuardarAjuste,
  guardando = null,
}: PersonasTableProps) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-sm">
      <div className="px-4 py-3 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
        <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-2">
          <Clock className="w-3 h-3 text-slate-400 flex shrink-0" />
          Personas — {personas.length}
        </h4>
        <span className="text-[10px] text-slate-400 font-mono">
          Últimos 14 días · $3.00/h
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-slate-100 bg-white text-[9px] font-bold uppercase tracking-wider text-slate-400">
              <th className="py-3 px-4 w-10 text-center">#</th>
              <th className="py-3 px-4">Persona</th>
              <th className="py-3 px-4 text-right">Horas</th>
              <th className="py-3 px-4 text-right">Ajuste (min)</th>
              <th className="py-3 px-4 text-right">Pagar ($3/h)</th>
              <th className="py-3 px-4 text-right">Prom./día</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {personas.map((p, idx) => (
              <tr
                key={p.nombre}
                className={
                  idx < 3 ? "bg-amber-50/30" : "hover:bg-blue-50/30 transition-colors"
                }
              >
                <td className="py-3 px-4 text-center">
                  <span className={`w-6 text-center font-mono font-bold text-xs ${
                    idx === 0 ? "text-amber-600" : idx === 1 ? "text-blue-600" : idx === 2 ? "text-orange-600" : "text-slate-400"
                  }`}>
                    #{idx + 1}
                  </span>
                </td>
                <td className="py-3 px-4">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center font-bold text-[10px] text-slate-600 shadow-xs">
                      {inicialesNombre(p.nombre)}
                    </div>
                    <div className="text-[12px] font-semibold text-slate-800 truncate max-w-[130px]">{p.nombre}</div>
                  </div>
                </td>
                <td className="py-3 px-4 text-right">
                  <span className="text-[13px] font-black font-mono text-slate-900">
                    {formatearHoras(p.horasPagadas)}
                  </span>
                  {p.ajusteManualMinutos > 0 && (
                    <span className="text-[10px] text-blue-600 font-mono ml-1 block">
                      +{p.ajusteManualMinutos} min
                    </span>
                  )}
                </td>
                <td className="py-3 px-4 text-right">
                  {guardando === p.nombre ? (
                    <span className="text-[10px] text-slate-400">guardando…</span>
                  ) : (
                    <input
                      defaultValue={p.ajusteManualMinutos}
                      onBlur={(e) =>
                        onGuardarAjuste(p.nombre, Math.max(0, Number(e.target.value) || 0))
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          (e.target as HTMLInputElement).blur();
                        }
                      }}
                      step="0.01"
                      min="0"
                      disabled={guardando === p.nombre}
                      className={`w-16 text-[11px] font-mono text-right border border-slate-200 rounded-lg px-2 py-1 focus:ring-1 focus:ring-blue-500 outline-none transition-all ${
                        p.ajusteManualMinutos > 0 ? "bg-amber-50" : ""
                      }`}
                    />
                  )}
                </td>
                <td className="py-3 px-4 text-right">
                  <span className="text-[12px] font-bold font-mono text-emerald-700">
                    {formatearMoneda(p.pago)}
                  </span>
                </td>
                <td className="py-3 px-4 text-right">
                  <span className="text-[10px] font-mono text-slate-500">{p.promedioDia.toFixed(1)} h</span>
                </td>
              </tr>
            ))}
            {personas.length === 0 && (
              <tr>
                <td colSpan={6} className="py-12 text-center text-slate-400 text-xs italic">
                  No hay personas registradas.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="px-4 py-2 border-t border-slate-100 bg-slate-25/50 flex items-center justify-between text-[10px] font-bold text-slate-400">
        <span>Total personas: {personas.length}</span>
        <span>
          Total horas: {personas.reduce((s, p) => s + p.horasPagadas, 0).toFixed(1)} h
        </span>
        <span>
          Total a pagar: {formatearMoneda(personas.reduce((s, p) => s + p.pago, 0))}
        </span>
      </div>
    </div>
  );
}
