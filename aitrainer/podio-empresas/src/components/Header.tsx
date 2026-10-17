import { BarChart3, DollarSign, Clock, Users } from "lucide-react";

interface HeaderProps {
  titulo: string;
  subtitulo: string;
  totalEmpresas: number;
  totalHoras: number;
  totalPago: number;
}

export default function Header({
  titulo,
  subtitulo,
  totalEmpresas,
  totalHoras,
  totalPago,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 bg-white/90 backdrop-blur border-b border-blue-100 shadow-xs">
      <div className="max-w-[640px] mx-auto px-4 py-3">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-sm">
            <BarChart3 className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-base font-black tracking-tight text-slate-900 leading-none">
              {titulo}
            </h1>
            <p className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">
              {subtitulo}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-3 border-t border-slate-50/40">
          <div className="rounded-xl bg-white border border-slate-100 p-3 shadow-sm">
            <div className="flex items-center gap-2 mb-1">
              <Users className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Empresas
              </span>
            </div>
            <div className="text-xl font-black font-mono text-slate-900 leading-none">
              {totalEmpresas}
            </div>
          </div>
          <div className="rounded-xl bg-white border border-slate-100 p-3 shadow-sm">
            <div className="flex items-center gap-2 mb-1">
              <BarChart3 className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Total horas
              </span>
            </div>
            <div className="text-xl font-black font-mono text-slate-900 leading-none">
              {totalHoras.toFixed(1)} h
            </div>
          </div>
          <div className="rounded-xl bg-white border border-slate-100 p-3 shadow-sm">
            <div className="flex items-center gap-2 mb-1">
              <DollarSign className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Total a pagar
              </span>
            </div>
            <div className="text-xl font-black font-mono text-emerald-700 leading-none">
              {totalPago.toFixed(2)}
            </div>
          </div>
          <div className="rounded-xl bg-white border border-slate-100 p-3 shadow-sm">
            <div className="flex items-center gap-2 mb-1">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Tarifa
              </span>
            </div>
            <div className="text-xl font-black font-mono text-blue-600 leading-none">
              $3.00/h
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
