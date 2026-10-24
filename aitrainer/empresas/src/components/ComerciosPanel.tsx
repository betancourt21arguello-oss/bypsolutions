/**
 * Panel "Comercios": una tarjeta por EMPRESA con el total de horas de todos sus
 * asesores, el valor a la tarifa de empresa ($3/h) y el bono del referrer
 * ($0.70/h cuando la empresa supera 51 h). El desglose por asesor se abre en la
 * misma tarjeta: el total manda, pero cada quien puede ver su contribucion.
 *
 * Es de solo lectura y publica, igual que el resto de /aitrainer/empresas/.
 */
import { useEffect, useMemo, useState } from "react";
import { fetchEmpresasPodio, type EmpresaPodio } from "../lib/comercios";

const nf = new Intl.NumberFormat("es-VE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const horas = (v: number) => nf.format(v);
const usd = (v: number) => "$" + nf.format(v);

function BarraUmbral({ horasMes, umbral }: { horasMes: number; umbral: number }) {
  const pct = umbral > 0 ? Math.min(100, (horasMes / umbral) * 100) : 0;
  const listo = horasMes > umbral;
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100" role="presentation">
      <div
        className={`h-full rounded-full transition-all ${
          listo ? "bg-gradient-to-r from-emerald-400 to-teal-500" : "bg-gradient-to-r from-blue-400 to-indigo-500"
        }`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

function EmpresaCard({ e }: { e: EmpresaPodio }) {
  const [abierto, setAbierto] = useState(false);
  const sinProduccion = e.horas_mes <= 0;

  return (
    <article
      className={`flex flex-col rounded-2xl border bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-shadow hover:shadow-[0_10px_30px_-18px_rgba(15,23,42,0.35)] ${
        sinProduccion ? "border-slate-200 opacity-80" : "border-slate-200"
      }`}
    >
      <header className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-[14px] font-bold text-slate-900" title={e.empresa}>
            {e.empresa}
          </h3>
          <p className="mt-0.5 truncate text-[11.5px] text-slate-400">
            {e.owner_name ?? e.business_name ?? "Sin lead vinculado"}
          </p>
        </div>
        <span className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-500">
          {e.agentes} {e.agentes === 1 ? "asesor" : "asesores"}
        </span>
      </header>

      <div className="grid grid-cols-3 gap-2">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Horas mes</div>
          <div className="text-[17px] font-bold tabular-nums text-slate-900">{horas(e.horas_mes)}</div>
        </div>
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">A $3/h</div>
          <div className="text-[17px] font-bold tabular-nums text-slate-900">{usd(e.usd_horas)}</div>
        </div>
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">14 días</div>
          <div className="text-[17px] font-bold tabular-nums text-slate-500">{horas(e.horas_14d)}</div>
        </div>
      </div>

      <div className="mt-3">
        <BarraUmbral horasMes={e.horas_mes} umbral={e.umbral_horas} />
        <div className="mt-1.5 flex items-center justify-between text-[11px]">
          <span className="text-slate-400">
            Umbral bono: {horas(e.umbral_horas)} h
          </span>
          {e.bono_califica ? (
            <span className="font-semibold text-emerald-600">Bono activo</span>
          ) : (
            <span className="font-semibold text-slate-500">Faltan {horas(e.faltan_umbral)} h</span>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {e.bono_califica ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11.5px] font-bold text-emerald-700">
            Bono referido {usd(e.bono_usd)}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-50 px-2.5 py-1 text-[11.5px] font-semibold text-slate-500">
            Bono {usd(0)}
          </span>
        )}
        {e.referrer ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[11.5px] font-semibold text-blue-700">
            Refirió <b className="font-bold">{e.supervisor_alias ?? e.referrer}</b>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11.5px] font-semibold text-amber-700">
            Sin referrer
          </span>
        )}
      </div>

      {e.detalle.length > 0 && (
        <div className="mt-3 border-t border-slate-100 pt-2">
          <button
            type="button"
            onClick={() => setAbierto((v) => !v)}
            className="flex w-full items-center justify-between rounded-lg px-1 py-1 text-[11.5px] font-semibold text-slate-500 hover:text-slate-800"
            aria-expanded={abierto}
          >
            <span>{abierto ? "Ocultar desglose" : `Ver desglose por asesor (${e.detalle.length})`}</span>
            <span className={`transition-transform ${abierto ? "rotate-180" : ""}`}>▾</span>
          </button>

          {abierto && (
            <table className="mt-1 w-full border-collapse">
              <thead>
                <tr>
                  <th className="pb-1 text-left text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    Asesor
                  </th>
                  <th className="pb-1 text-right text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    Horas
                  </th>
                  <th className="pb-1 text-right text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    USD
                  </th>
                </tr>
              </thead>
              <tbody>
                {e.detalle.map((d) => (
                  <tr key={d.agente_id ?? d.nombre} className="border-t border-slate-50">
                    <td className="py-1 pr-2 text-[12px] text-slate-700">{d.nombre}</td>
                    <td className="py-1 text-right text-[12px] tabular-nums text-slate-700">
                      {horas(d.horas_mes)}
                    </td>
                    <td className="py-1 text-right text-[12px] tabular-nums text-slate-500">{usd(d.usd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </article>
  );
}

export default function ComerciosPanel() {
  const [empresas, setEmpresas] = useState<EmpresaPodio[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    fetchEmpresasPodio()
      .then((rows) => {
        if (vivo) setEmpresas(rows);
      })
      .catch((err) => {
        if (vivo) {
          setError(err.message || String(err));
          setEmpresas([]);
        }
      });
    return () => {
      vivo = false;
    };
  }, []);

  const totales = useMemo(() => {
    const rows = empresas ?? [];
    return {
      empresas: rows.length,
      horas: rows.reduce((s, e) => s + e.horas_mes, 0),
      usd: rows.reduce((s, e) => s + e.usd_horas, 0),
      bono: rows.reduce((s, e) => s + e.bono_usd, 0),
      asesores: rows.reduce((s, e) => s + e.agentes, 0),
    };
  }, [empresas]);

  if (error) {
    return (
      <div className="vacio">
        <b>No se pudo cargar el podio de comercios</b>
        <span>{error}</span>
      </div>
    );
  }

  if (!empresas) {
    return (
      <div className="vacio">
        <b>Cargando comercios…</b>
      </div>
    );
  }

  return (
    <section className="mb-6">
      <div className="cab" style={{ marginBottom: 14 }}>
        <div>
          <h2 className="text-[17px] font-bold text-slate-900" style={{ margin: 0 }}>
            Comercios · total por empresa
          </h2>
          <p className="sub">
            Varios asesores suman al total de su empresa. Se paga ${nf.format(3)} la hora y el
            referrer cobra ${nf.format(0.7)}/h cuando la empresa supera {horas(51)} h del mes.
          </p>
        </div>
      </div>

      <section className="kpis">
        <div className="kpi">
          <div className="kpi-t">Empresas activas</div>
          <div className="kpi-v">{totales.empresas}</div>
          <div className="kpi-p">{totales.asesores} asesores en total</div>
        </div>
        <div className="kpi kpi-verde">
          <div className="kpi-t">Horas del mes</div>
          <div className="kpi-v">{horas(totales.horas)}</div>
          <div className="kpi-p">aprobadas (QC) del mes en curso</div>
        </div>
        <div className="kpi">
          <div className="kpi-t">Valor a $3/h</div>
          <div className="kpi-v">{usd(totales.usd)}</div>
          <div className="kpi-p">total de todas las empresas</div>
        </div>
        <div className={`kpi ${totales.bono > 0 ? "kpi-verde" : "kpi-ambar"}`}>
          <div className="kpi-t">Bono por referidos</div>
          <div className="kpi-v">{usd(totales.bono)}</div>
          <div className="kpi-p">
            {totales.bono > 0 ? "$0.70/h sobre empresas de 51 h+" : "ninguna empresa supera 51 h este mes"}
          </div>
        </div>
      </section>

      {empresas.length === 0 ? (
        <div className="vacio">
          <b>Sin comercios con producción</b>
          <span>Cuando el scraper registre horas aparecerán aquí, agrupados por empresa.</span>
        </div>
      ) : (
        <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(290px, 1fr))" }}>
          {empresas.map((e) => (
            <EmpresaCard key={e.empresa_id || e.empresa} e={e} />
          ))}
        </div>
      )}
    </section>
  );
}
