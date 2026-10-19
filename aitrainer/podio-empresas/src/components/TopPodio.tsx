import { PersonaAgregada } from "../utils/agregar";
import { formatearMoneda, formatearHoras } from "../utils/agregar";
import { Medal } from "lucide-react";

interface TopPodioProps {
  top3: PersonaAgregada[];
}

export default function TopPodio({ top3 }: TopPodioProps) {
  const medals = ["🥇", "🥈", "🥉"];
  const colors = ["bg-amber-50 border-amber-200", "bg-blue-50 border-blue-200", "bg-orange-50 border-orange-200"];

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between px-1 mb-2">
        <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-500 flex items-center gap-1.5">
          <Medal className="w-3 h-3 text-slate-400" />
          Top 3 personas
        </h3>
        <span className="text-[10px] font-mono text-slate-400">
          {top3.length} persona{top3.length !== 1 ? "s" : ""}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {top3.map((p, idx) => {
          const color = colors[idx] ?? colors[2];
          return (
            <div key={p.nombre} className={`rounded-[18px] border ${color} p-4 flex flex-col gap-2`}>
              <div className="flex items-center gap-2">
                <span className="text-2xl">{medals[idx]}</span>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">#{idx + 1}</div>
                  <div className="text-sm font-black text-slate-900 truncate max-w-[130px]">{p.nombre}</div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-current/20">
                <div>
                  <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Horas</div>
                  <div className="text-lg font-black font-mono text-slate-900">{formatearHoras(p.horasPagadas)}</div>
                </div>
                <div className="text-right">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Pagar</div>
                  <div className="text-lg font-black font-mono text-emerald-700">{formatearMoneda(p.pago)}</div>
                </div>
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-[9px] font-mono text-slate-500">Prom./día: {p.promedioDia.toFixed(1)} h</span>
                <span className="text-[9px] font-bold text-amber-700">{p.clasificacion ?? "—"}</span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
