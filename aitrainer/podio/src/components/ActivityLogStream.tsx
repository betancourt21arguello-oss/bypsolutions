import { useEffect, useRef } from "react";
import { Terminal, Radio, Play, Pause, ChevronRight } from "lucide-react";

export interface ActivityLog {
  id: string;
  timestamp: string;
  mensaje: string;
  tipo: "success" | "info" | "warning" | "achievement";
}

interface ActivityLogStreamProps {
  logs: ActivityLog[];
  isActive: boolean;
  onToggleActive: (active: boolean) => void;
  onClearLogs: () => void;
}

export default function ActivityLogStream({
  logs,
  isActive,
  onToggleActive,
  onClearLogs
}: ActivityLogStreamProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto scroll to bottom when a new log arrives
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs]);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-zinc-900 bg-zinc-950 p-5 shadow-xl text-zinc-100 h-full flex flex-col justify-between">
      
      {/* Header */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className={`p-1.5 rounded-lg border transition-all ${
              isActive 
                ? "bg-emerald-950/40 border-emerald-800/40 text-emerald-400" 
                : "bg-zinc-900 border-zinc-800 text-zinc-550"
            }`}>
              <Radio className={`w-4 h-4 ${isActive ? "animate-pulse" : ""}`} />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-bold tracking-tight">Actividad en Tiempo Real</h3>
                {isActive && (
                  <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500 animate-ping" />
                )}
              </div>
              <p className="text-[11px] text-zinc-500">Monitorea cambios y simulaciones en vivo</p>
            </div>
          </div>

          {/* Toggle Action */}
          <button
            onClick={() => onToggleActive(!isActive)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all duration-300 active:scale-95 ${
              isActive 
                ? "bg-red-950/30 border border-red-900/30 text-red-400 hover:bg-red-950/50" 
                : "bg-violet-600 hover:bg-violet-500 text-white shadow-lg shadow-violet-600/15"
            }`}
          >
            {isActive ? (
              <>
                <Pause className="w-3 h-3" /> Pausar
              </>
            ) : (
              <>
                <Play className="w-3 h-3 text-white" /> Simular
              </>
            )}
          </button>
        </div>

        {/* Explain info */}
        <p className="text-[10px] text-zinc-500 leading-normal mb-4 bg-zinc-900/20 p-2.5 rounded-xl border border-zinc-900">
          💡 Al activar la simulación, el sistema añadirá de forma aleatoria horas aprobadas a diferentes miembros del equipo cada 8 segundos, actualizando automáticamente el podio y la clasificación.
        </p>
      </div>

      {/* Terminal logs list */}
      <div className="flex-1 flex flex-col justify-between min-h-[160px] max-h-[220px]">
        <div 
          ref={scrollRef}
          className="flex-1 overflow-y-auto bg-black/60 rounded-xl border border-zinc-900 p-3 font-mono text-[11px] leading-relaxed space-y-2 h-44 scrollbar-thin scrollbar-thumb-zinc-800"
        >
          {logs.length === 0 ? (
            <div className="text-zinc-650 h-full flex flex-col items-center justify-center text-center italic">
              <Terminal className="w-5 h-5 mb-1.5 opacity-30" />
              <span>Ningún evento registrado. Pulsa 'Simular' para iniciar.</span>
            </div>
          ) : (
            logs.map((log) => {
              const colorText = {
                success: "text-emerald-400",
                info: "text-violet-400",
                warning: "text-amber-500",
                achievement: "text-amber-400 font-bold"
              }[log.tipo];

              return (
                <div key={log.id} className="flex items-start gap-1 group border-b border-zinc-950 pb-1.5">
                  <ChevronRight className="w-3.5 h-3.5 text-zinc-650 shrink-0 mt-0.5 group-hover:text-violet-500 transition-colors" />
                  <span className="text-zinc-600 font-semibold select-none mr-1">{log.timestamp}</span>
                  <span className={colorText}>{log.mensaje}</span>
                </div>
              );
            })
          )}
        </div>

        {logs.length > 0 && (
          <div className="flex justify-end mt-2">
            <button
              onClick={onClearLogs}
              className="text-[9px] font-mono text-zinc-550 hover:text-zinc-400 uppercase tracking-widest"
            >
              Limpiar terminal
            </button>
          </div>
        )}
      </div>

    </div>
  );
}
