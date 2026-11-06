import { ComercioAgregado } from "../types";
import { formatearMoneda, formatearHoras } from "../utils/agregar";
import Sparkline from "./Sparkline";

interface CompanyDetailProps {
  comercio: ComercioAgregado | null;
  onBack: () => void;
  medidaLabel: string;
}

export default function CompanyDetail({
  comercio,
  onBack,
  medidaLabel,
}: CompanyDetailProps) {
  if (!comercio) return null;

  const {
    empresa,
    totalPersonas,
    totalHoras,
    totalPago,
    promedioHorasPorPersona,
    ultimaFecha,
    sparkline,
    personas,
  } = comercio;

  return (
    <div className="space-y-5">
      {/* Back + Header */}
      <div className="flex items-center justify-between bg-white border border-blue-100 rounded-[20px] p-4 shadow-sm">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-full px-3 py-1.5 transition-colors shadow-xs"
        >
          <span className="w-3.5 h-3.5 rotate-180">◀</span> Volver al ranking
        </button>
        <div>
          <h2 className="text-sm font-black text-slate-900 truncate max-w-[200px]">
            {empresa}
          </h2>
          <p className="text-[10px] text-slate-500 font-medium mt-0.5">
            {medidaLabel} · {totalPersonas} persona{totalPersonas !== 1 ? "s" : ""} · Última actualización: {ultimaFecha}
          </p>
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="rounded-xl bg-white border border-slate-100 p-4 shadow-sm">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Personas</div>
          <div className="text-2xl font-black font-mono text-slate-900 leading-none">{totalPersonas}</div>
        </div>
        <div className="rounded-xl bg-white border border-slate-100 p-4 shadow-sm">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Total horas</div>
          <div className="text-2xl font-black font-mono text-slate-900 leading-none">{formatearHoras(totalHoras)}</div>
        </div>
        <div className="rounded-xl bg-white border border-slate-100 p-4 shadow-sm">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Promedio / persona</div>
          <div className="text-2xl font-black font-mono text-slate-900 leading-none">{promedioHorasPorPersona.toFixed(1)} h</div>
        </div>
        <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-4 shadow-sm">
          <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 mb-1">Total a pagar ($3/h)</div>
          <div className="text-2xl font-black font-mono text-emerald-800 leading-none">{formatearMoneda(totalPago)}</div>
        </div>
      </div>

      {/* Sparkline */}
      <div className="rounded-xl bg-white border border-slate-100 p-4 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Evolución diaria — Últimos 14 días
          </h3>
          <span className="text-[10px] font-mono font-bold text-blue-600">
            {sparkline.length} días
          </span>
        </div>
        <Sparkline datos={sparkline} width={0} height={64} color="#2563eb" />
      </div>

      {/* People table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-sm">
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-blue-500 flex shrink-0" /> Miembros de {empresa}
          </h4>
          <span className="text-[10px] text-slate-400 font-mono">{personas.length} personas</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-100 bg-white text-[9px] font-bold uppercase tracking-wider text-slate-400">
                <th className="py-3 px-4 w-12 text-center">#</th>
                <th className="py-3 px-4">Persona</th>
                <th className="py-3 px-4 text-right">Horas</th>
                <th className="py-3 px-4 text-right">Pagar ($3/h)</th>
                <th className="py-3 px-4 text-center">Prom./día</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {personas.map((p, idx) => (
                <tr key={p.nombre} className="hover:bg-blue-50/30 transition-colors">
                  <td className="py-3 px-4 text-center">
                    <span className={`w-6 text-center font-mono font-bold text-xs ${idx === 0 ? "text-amber-600" : "text-slate-400"}`}>
                      #{idx + 1}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center font-bold text-[10px] text-slate-600 shadow-xs">
                        {p.nombre.split(" ").map((n) => n[0]).join("").toUpperCase()}
                      </div>
                      <div className="text-[12px] font-semibold text-slate-800 truncate max-w-[140px]">
                        {p.nombre}
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <span className="text-[13px] font-black font-mono text-slate-900">{formatearHoras(p.horas)}</span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <span className="text-[12px] font-bold font-mono text-emerald-700">{formatearMoneda(p.horas * 3)}</span>
                  </td>
                  <td className="py-3 px-4 text-center">
                    <span className="text-[10px] font-mono text-slate-500">
                      {(p.horas / 14).toFixed(1)} h/día
                    </span>
                  </td>
                </tr>
              ))}
              {personas.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-400 text-xs italic">
                    No hay personas registradas para esta empresa.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
