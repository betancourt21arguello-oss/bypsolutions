import { Info, Clock } from "lucide-react";

interface EmptyStateProps {
  onRetry: () => void;
}

export default function EmptyState({ onRetry }: EmptyStateProps) {
  return (
    <div className="rounded-[24px] border border-slate-200 bg-white p-8 text-center shadow-sm space-y-4">
      <div className="p-3 rounded-full bg-slate-100 border border-slate-200 text-slate-400 inline-flex items-center">
        <Clock className="w-8 h-8" />
      </div>
      <h3 className="text-sm font-black text-slate-900">No hay datos disponibles</h3>
      <p className="text-[11px] text-slate-500 leading-relaxed max-w-sm mx-auto">
        No se pudieron cargar los datos de podio_comercios. Puede ser un problema
        de conexión, permisos de lectura (RLS), o que el scraper aún no haya
        escrito filas.
      </p>
      <div className="flex items-center gap-2 text-xs text-slate-400 font-mono">
        <Info className="w-3.5 h-3.5" />
        <span>Verificar: unified_scraper.js → procesarComercios()</span>
      </div>
      <button
        onClick={onRetry}
        className="px-4 py-2 rounded-full bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 active:scale-95 transition-all"
      >
        Reintentar
      </button>
    </div>
  );
}
