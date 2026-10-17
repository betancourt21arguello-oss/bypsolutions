
interface CalidadAlerta {
  nombre: string;
  categoria?: string | null;
  avisos_numero?: number | null;
  avisos_limite?: number | null;
  aviso_expira?: string | null;
  aviso_cliente?: string | null;
  detalle_mejora?: string | null;
  tendencia?: string | null;
  contexto?: string | null;
  creado_at?: string;
}

interface CalidadAlertasProps {
  alertas: CalidadAlerta[];
}

const CATEGORIA_COLOR: Record<string, string> = {
  alto: "bg-emerald-50 border-emerald-100 text-emerald-700",
  nuevo: "bg-blue-50 border-blue-100 text-blue-700",
  empeorando: "bg-amber-50 border-amber-100 text-amber-700",
};

function categoriaBadge(categoria?: string | null) {
  if (!categoria) return <span className="text-[9px] text-slate-400 font-mono">—</span>;
  const key = categoria.toLowerCase().split(" ")[0];
  const cls = CATEGORIA_COLOR[key] || "bg-slate-100 border-slate-200 text-slate-600";
  return (
    <span className={`px-2 py-0.5 rounded-md text-[9px] font-bold ${cls} border`}>
      {categoria}
    </span>
  );
}

function tendenciaChip(tendencia?: string | null) {
  if (!tendencia) return null;
  const cls =
    /empeor/i.test(tendencia)
      ? "bg-rose-50 text-rose-700 border-rose-100"
      : /mejor/i.test(tendencia)
        ? "bg-emerald-50 text-emerald-700 border-emerald-100"
        : "bg-slate-50 text-slate-700 border-slate-100";
  return (
    <span className={`px-2 py-0.5 rounded-md text-[9px] font-bold border ${cls}`}>
      {tendencia}
    </span>
  );
}

export default function CalidadAlertas({ alertas }: CalidadAlertasProps) {
  const conAvisos = alertas.filter((a) => a.avisos_numero && a.avisos_numero > 0);
  const empeorando = alertas.filter((a) => /empeor/i.test(a.tendencia ?? ""));

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-sm">
      <div className="px-4 py-3 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
        <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-2">
          <span className="w-3 h-3 rounded-full bg-rose-500 flex shrink-0" />
          Alertas de calidad — empoderlink_calidad
        </h4>
        <div className="flex gap-2">
          {conAvisos.length > 0 && (
            <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-100 text-[9px] font-bold">
              {conAvisos.length} con avisos
            </span>
          )}
          {empeorando.length > 0 && (
            <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-100 text-[9px] font-bold">
              {empeorando.length} empeorando
            </span>
          )}
        </div>
      </div>

      {alertas.length === 0 ? (
        <div className="px-4 py-8 text-center text-slate-400 text-xs italic">
          No hay alertas de calidad en los últimos 14 días.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-100 bg-white text-[9px] font-bold uppercase tracking-wider text-slate-400">
                <th className="py-3 px-4">Persona</th>
                <th className="py-3 px-4 text-center">Categoría</th>
                <th className="py-3 px-4 text-center">Avisos</th>
                <th className="py-3 px-4 text-center">Tendencia</th>
                <th className="py-3 px-4">Aviso del cliente</th>
                <th className="py-3 px-4 text-right">Expira</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {alertas.map((a) => (
                <tr key={a.nombre + (a.creado_at ?? "")} className="hover:bg-rose-50/30 transition-colors">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center font-bold text-[9px] text-slate-600 shadow-xs">
                        {a.nombre.split(" ").map((n) => n[0]).join("").toUpperCase()}
                      </div>
                      <div className="text-[12px] font-semibold text-slate-800 truncate max-w-[130px]">{a.nombre}</div>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-center">{categoriaBadge(a.categoria)}</td>
                  <td className="py-3 px-4 text-center">
                    {a.avisos_numero != null && a.avisos_limite != null ? (
                      <span className={`font-mono font-bold text-xs ${
                        a.avisos_numero >= a.avisos_limite ? "text-rose-600" : "text-slate-700"
                      }`}>
                        {a.avisos_numero} de {a.avisos_limite}
                      </span>
                    ) : (
                      <span className="text-[10px] text-slate-400 font-mono">—</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-center">{tendenciaChip(a.tendencia)}</td>
                  <td className="py-3 px-4">
                    <span className="text-[11px] text-slate-600 truncate max-w-[200px] block">
                      {a.aviso_cliente ?? "—"}
                    </span>
                    {a.detalle_mejora && (
                      <span className="text-[10px] text-slate-400 block mt-0.5 italic">
                        {a.detalle_mejora}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <span className="text-[10px] font-mono text-slate-500">
                      {a.aviso_expira ?? "—"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
