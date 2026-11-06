import { BarChart3, DollarSign } from "lucide-react";

interface HeaderProps {
  tarifa: number;
}

export default function Header({ tarifa }: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 bg-white/90 backdrop-blur border-b border-blue-100 shadow-xs">
      <div className="max-w-[640px] mx-auto px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-sm">
              <BarChart3 className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-base font-black tracking-tight text-slate-900 leading-none">
                Podio Empresas
              </h1>
              <p className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">
                Ranking de comercios · ByP Solutions BPO
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Tarifa</span>
            <div className="flex items-center gap-1">
              <DollarSign className="w-3 h-3 text-blue-600" />
              <span className="text-sm font-black font-mono text-blue-700">${tarifa.toFixed(2)}/h</span>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
