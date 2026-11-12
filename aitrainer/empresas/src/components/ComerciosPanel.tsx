import { useEffect, useMemo, useState } from "react";
import {
  fetchComerciosRaw,
  filtra,
  periodos,
  resumenDesdeRaw,
  type ComercioRow,
  type EmpresaResumen,
  type Periodo,
} from "../lib/comercios";

const horas = new Intl.NumberFormat("es-VE", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const formatoHoras = (value: number | null) => (value == null ? "—" : `${horas.format(value)} h`);

function MesSelector({
  opciones,
  valor,
  onCambio,
}: {
  opciones: Periodo[];
  valor: string;
  onCambio: (v: string) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        Periodo
      </span>
      <select
        value={valor}
        onChange={(e) => onCambio(e.target.value)}
        className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 min-w-[170px]"
      >
        {opciones.map((o) => (
          <option key={o.v} value={o.v}>
            {o.t}
          </option>
        ))}
      </select>
    </div>
  );
}

export default function ComerciosPanel() {
  const [raw, setRaw] = useState<ComercioRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [periodo, setPeriodo] = useState<string>("mes");
  const [opciones, setOpciones] = useState<Periodo[]>([{ v: "mes", t: "Este mes" }]);

  useEffect(() => {
    let vivo = true;
    setRaw(null);
    setError(null);

    fetchComerciosRaw()
      .then((rows) => {
        if (!vivo) return;
        setRaw(rows);
        setOpciones(periodos(rows));
      })
      .catch((err) => {
        if (!vivo) return;
        setError(err.message || String(err));
        setRaw([]);
      });

    return () => {
      vivo = false;
    };
  }, []);

  const empresas = useMemo<EmpresaResumen[]>(() => {
    if (!raw) return [];
    const filtered = filtra(raw, periodo);
    return resumenDesdeRaw(filtered);
  }, [raw, periodo]);

  const totales = useMemo(() => {
    const rows = empresas;
    return {
      empresas: rows.length,
      personas: rows.reduce((s, r) => s + r.personas, 0),
      producidas: rows.reduce((s, r) => s + r.producidas, 0),
      aprobadas: rows.reduce((s, r) => s + r.aprobadas, 0),
    };
  }, [empresas]);

  const rawFiltrado = useMemo<ComercioRow[]>(() => {
    if (!raw) return [];
    return filtra(raw, periodo);
  }, [raw, periodo]);

  if (error) {
    return (
      <div className="mx-auto max-w-4xl rounded-2xl border border-rose-200 bg-white p-6 text-sm text-rose-800 shadow-sm">
        <b className="block">No se pudo cargar el ranking de comercios</b>
        <span className="mt-1 block">{error}</span>
      </div>
    );
  }

  if (!raw) {
    return (
      <div className="mx-auto max-w-4xl rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 shadow-sm">
        Cargando datos de comercios…
      </div>
    );
  }

  return (
    <section className="mx-auto w-full max-w-6xl space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-indigo-600">
            EmpowerLink · Gente de sus empresas
          </p>
          <h1 className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">Ranking de su gente</h1>
          <p className="mt-1 text-xs text-slate-500">
            Sin login. Todos los datos de todas las empresas, por mes.
          </p>
        </div>
        <MesSelector opciones={opciones} valor={periodo} onCambio={setPeriodo} />
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Empresas</p>
          <p className="mt-1 text-xl font-bold text-slate-900">{totales.empresas}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Personas</p>
          <p className="mt-1 text-xl font-bold text-slate-900">{totales.personas}</p>
        </div>
        <div className="rounded-xl border border-indigo-100 bg-white p-3 shadow-sm">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-indigo-700">
            Producidas · {periodo === "mes" ? "este mes" : periodo}
          </p>
          <p className="mt-1 text-xl font-bold tabular-nums text-indigo-800">
            {horas.format(totales.producidas)} h
          </p>
        </div>
        <div className="rounded-xl border border-emerald-100 bg-white p-3 shadow-sm">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
            Aprobadas · {periodo === "mes" ? "este mes" : periodo}
          </p>
          <p className="mt-1 text-xl font-bold tabular-nums text-emerald-800">
            {horas.format(totales.aprobadas)} h
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
              <th className="px-4 py-3 font-semibold">Empresa</th>
              <th className="px-4 py-3 font-semibold text-right">Supervisor</th>
              <th className="px-4 py-3 font-semibold text-right">Referido</th>
              <th className="px-4 py-3 font-semibold text-right">Personas</th>
              <th className="px-4 py-3 font-semibold text-right">Producidas</th>
              <th className="px-4 py-3 font-semibold text-right">Aprobadas</th>
            </tr>
          </thead>
          <tbody>
            {empresas.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">
                  No hay datos para este periodo.
                </td>
              </tr>
            ) : (
              empresas.map((emp) => (
                <tr
                  key={emp.empresa_id || emp.empresa}
                  className="border-b border-slate-100 last:border-0 hover:bg-slate-50"
                >
                  <td className="px-4 py-3 text-sm font-medium text-slate-900 truncate max-w-[200px]">
                    {emp.empresa}
                  </td>
                  <td className="px-4 py-3 text-sm text-right text-slate-700 tabular-nums">
                    {emp.supervisor_nombre || "—"}
                  </td>
                  <td className="px-4 py-3 text-sm text-right text-slate-700 tabular-nums">
                    {emp.referido_nombre || "—"}
                  </td>
                  <td className="px-4 py-3 text-sm text-right text-slate-700 tabular-nums">
                    {emp.personas}
                  </td>
                  <td className="px-4 py-3 text-sm font-semibold text-right text-indigo-800 tabular-nums">
                    {formatoHoras(emp.producidas)}
                  </td>
                  <td className="px-4 py-3 text-sm font-semibold text-right text-emerald-700 tabular-nums">
                    {formatoHoras(emp.aprobadas)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-4 space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
          Detalle por persona · {periodo === "mes" ? "este mes" : periodo}
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[600px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3 font-semibold">Persona</th>
                <th className="px-4 py-3 font-semibold text-right">Empresa</th>
                <th className="px-4 py-3 font-semibold text-right">Supervisor</th>
                <th className="px-4 py-3 font-semibold text-right">Referido</th>
                <th className="px-4 py-3 font-semibold text-right">Fecha</th>
                <th className="px-4 py-3 font-semibold text-right">Horas día</th>
                <th className="px-4 py-3 font-semibold text-right">Vista</th>
                <th className="px-4 py-3 font-semibold text-right">Medida</th>
                <th className="px-4 py-3 font-semibold text-right">Clasificación</th>
              </tr>
            </thead>
            <tbody>
              {rawFiltrado.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-sm text-slate-500">
                    Sin filas de detalle.
                  </td>
                </tr>
              ) : (
                rawFiltrado.map((f) => (
                  <tr
                    key={`${f.fecha}-${f.nombre}-${f.vista}-${f.medida}`}
                    className="border-b border-slate-100 last:border-0"
                  >
                    <td className="px-4 py-2 text-xs font-medium text-slate-800">
                      {f.nombre}
                    </td>
                    <td className="px-4 py-2 text-xs text-right text-slate-700 truncate max-w-[140px]">
                      {f.empresa || "—"}
                    </td>
                    <td className="px-4 py-2 text-xs text-right text-slate-700">
                      {f.supervisor_nombre || "—"}
                    </td>
                    <td className="px-4 py-2 text-xs text-right text-slate-700">
                      {f.agente_id || "—"}
                    </td>
                    <td className="px-4 py-2 text-xs text-right text-slate-700 tabular-nums">
                      {f.fecha}
                    </td>
                    <td className="px-4 py-2 text-xs text-right text-slate-900 tabular-nums">
                      {formatoHoras(f.horas_del_dia)}
                    </td>
                    <td className="px-4 py-2 text-xs text-right text-slate-500">{f.vista}</td>
                    <td className="px-4 py-2 text-xs text-right text-slate-500">{f.medida}</td>
                    <td className="px-4 py-2 text-xs text-right text-slate-500">
                      {f.clasificacion || "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
