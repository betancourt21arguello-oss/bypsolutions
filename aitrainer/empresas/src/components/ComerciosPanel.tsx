import { useEffect, useMemo, useState } from "react";
import { fetchEmpresasDashboard } from "../lib/comercios";
import type { CuentaCalidad, EmpresaDashboard, FeedbackCalidad } from "../types";

const horas = new Intl.NumberFormat("es-VE", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const enteros = new Intl.NumberFormat("es-VE", { maximumFractionDigits: 0 });
const formatoHoras = (value: number | null) => value == null ? "—" : `${horas.format(value)} h`;

function CuentaCard({ cuenta }: { cuenta: CuentaCalidad }) {
  const datos = [
    ["Subidas", cuenta.horas_subidas == null ? null : formatoHoras(cuenta.horas_subidas)],
    ["Aceptadas", cuenta.horas_aceptadas == null ? null : formatoHoras(cuenta.horas_aceptadas)],
    ["Pendientes", cuenta.horas_pendientes == null ? null : formatoHoras(cuenta.horas_pendientes)],
    ["Rechazadas", cuenta.horas_rechazadas == null ? null : formatoHoras(cuenta.horas_rechazadas)],
    ["% rechazado", cuenta.porcentaje_rechazado],
    ["Rechazos · 14 días", cuenta.rechazos_14d == null ? null : enteros.format(cuenta.rechazos_14d)],
  ].filter(([, valor]) => valor != null);

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold text-slate-800">{cuenta.etiqueta || "Cuenta"}</span>
        {cuenta.estado && (
          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
            {cuenta.estado}
          </span>
        )}
        {cuenta.es_actual && (
          <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-800">
            Actual
          </span>
        )}
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 lg:grid-cols-6">
        {datos.map(([label, valor]) => (
          <div key={label}>
            <dt className="text-[10px] font-medium text-slate-500">{label}</dt>
            <dd className="text-xs font-semibold tabular-nums text-slate-900">{valor}</dd>
          </div>
        ))}
      </dl>
      {cuenta.ultima_actividad && (
        <p className="mt-2 text-[10px] text-slate-500">Última actividad: {cuenta.ultima_actividad}</p>
      )}
    </div>
  );
}

function FeedbackCard({ feedback }: { feedback: FeedbackCalidad }) {
  const detalles = feedback.feedback_detalles.length > 0
    ? feedback.feedback_detalles
    : [{ titulo: feedback.feedback_titulo, lo_que_pide_cliente: feedback.lo_que_pide_cliente }];

  return (
    <article className="rounded-xl border border-amber-200 bg-white p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h5 className="text-sm font-bold text-slate-900">{feedback.nombre}</h5>
          {feedback.categoria && <p className="mt-0.5 text-[11px] text-slate-500">{feedback.categoria}</p>}
        </div>
        {feedback.tendencia && (
          <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-semibold text-orange-800">
            {feedback.tendencia}
          </span>
        )}
      </div>
      {detalles.map((detalle, index) => (detalle.titulo || detalle.lo_que_pide_cliente) && (
        <div key={`${feedback.data_id}-${index}`} className="mt-3 rounded-lg bg-indigo-50 p-3">
          {detalle.titulo && <p className="text-sm font-semibold text-indigo-900">{detalle.titulo}</p>}
          {detalle.lo_que_pide_cliente && (
            <div className={detalle.titulo ? "mt-2 border-t border-indigo-100 pt-2" : ""}>
              <p className="text-[10px] font-bold uppercase tracking-wide text-indigo-700">Lo que pide el cliente</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-700">{detalle.lo_que_pide_cliente}</p>
            </div>
          )}
        </div>
      ))}
      {feedback.aviso_cliente && (
        <p className="mt-2 text-xs leading-relaxed text-slate-600">
          <span className="font-semibold text-slate-700">Qué mejorar: </span>{feedback.aviso_cliente}
        </p>
      )}
      {feedback.cuentas.length > 0 && (
        <div className="mt-3 space-y-2">
          {feedback.cuentas.map((cuenta, index) => (
            <CuentaCard key={`${feedback.data_id}-${cuenta.etiqueta || index}`} cuenta={cuenta} />
          ))}
        </div>
      )}
      {feedback.aviso_expira && (
        <p className="mt-2 text-[10px] text-slate-500">Aviso vigente hasta {feedback.aviso_expira}</p>
      )}
    </article>
  );
}

function EmpresaCard({ empresa }: { empresa: EmpresaDashboard }) {
  return (
    <details open className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <summary className="grid cursor-pointer list-none gap-3 p-4 hover:bg-slate-50 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-bold text-slate-900">{empresa.empresa}</h3>
          <p className="mt-1 text-[11px] text-slate-500">
            {empresa.agentes} {empresa.agentes === 1 ? "persona" : "personas"}
            {empresa.feedback.length > 0 && ` · ${empresa.feedback.length} feedback de calidad`}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:min-w-64">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Producidas</p>
            <p className="text-base font-bold tabular-nums text-indigo-800">{formatoHoras(empresa.horas_producidas_14d)}</p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Aprobadas</p>
            <p className="text-base font-bold tabular-nums text-emerald-700">{formatoHoras(empresa.horas_aprobadas_14d)}</p>
          </div>
        </div>
        <span className="text-xs text-slate-400 transition-transform group-open:rotate-180">⌄</span>
      </summary>
      <div className="space-y-5 border-t border-slate-100 p-4">
        <section>
          <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600">Personas · últimos 14 días</h4>
          {empresa.personas.length === 0 ? (
            <p className="text-xs text-slate-500">No hay filas recientes del ranking.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[430px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-500">
                    <th className="pb-2 pr-3 font-semibold">Persona</th>
                    <th className="pb-2 pr-3 text-right font-semibold">Producidas</th>
                    <th className="pb-2 text-right font-semibold">Aprobadas</th>
                  </tr>
                </thead>
                <tbody>
                  {empresa.personas.map((persona) => (
                    <tr key={`${empresa.empresa_id || empresa.empresa}-${persona.nombre}`} className="border-b border-slate-100 last:border-0">
                      <td className="py-2 pr-3 text-xs font-medium text-slate-800">{persona.nombre}</td>
                      <td className="py-2 pr-3 text-right text-xs font-semibold tabular-nums text-indigo-800">{formatoHoras(persona.horas_producidas_14d)}</td>
                      <td className="py-2 text-right text-xs font-semibold tabular-nums text-emerald-700">{formatoHoras(persona.horas_aprobadas_14d)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section>
          <div className="mb-2 flex items-center justify-between gap-3">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600">Calidad · para hablar hoy</h4>
            <span className="text-[10px] text-slate-400">{empresa.feedback.length} avisos</span>
          </div>
          {empresa.feedback.length === 0 ? (
            <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">No hay feedback pendiente para esta empresa.</p>
          ) : (
            <div className="space-y-2">
              {empresa.feedback.map((feedback) => (
                <FeedbackCard key={feedback.data_id} feedback={feedback} />
              ))}
            </div>
          )}
        </section>
      </div>
    </details>
  );
}

export default function ComerciosPanel() {
  const [empresas, setEmpresas] = useState<EmpresaDashboard[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [consulta, setConsulta] = useState("");
  const [recarga, setRecarga] = useState(0);

  useEffect(() => {
    let vivo = true;
    setEmpresas(null);
    setError(null);
    fetchEmpresasDashboard()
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
  }, [recarga]);

  const filtradas = useMemo(() => {
    const query = consulta.trim().toLocaleLowerCase("es");
    if (!query) return empresas ?? [];
    return (empresas ?? []).filter((empresa) => {
      const contenido = [
        empresa.empresa,
        ...empresa.personas.map((persona) => persona.nombre),
        ...empresa.feedback.flatMap((feedback) => [
          feedback.nombre,
          feedback.categoria,
          feedback.feedback_titulo,
          feedback.lo_que_pide_cliente,
          feedback.aviso_cliente,
          ...feedback.feedback_detalles.flatMap((detalle) => [detalle.titulo, detalle.lo_que_pide_cliente]),
        ]),
      ].filter(Boolean).join(" ").toLocaleLowerCase("es");
      return contenido.includes(query);
    });
  }, [consulta, empresas]);

  const totales = useMemo(() => {
    const rows = empresas ?? [];
    return {
      empresas: rows.length,
      personas: rows.reduce((sum, row) => sum + row.agentes, 0),
      producidas: rows.reduce((sum, row) => sum + row.horas_producidas_14d, 0),
      aprobadas: rows.reduce((sum, row) => sum + row.horas_aprobadas_14d, 0),
      feedback: rows.reduce((sum, row) => sum + row.feedback.length, 0),
    };
  }, [empresas]);

  if (error) {
    return (
      <div className="mx-auto max-w-4xl rounded-2xl border border-rose-200 bg-white p-6 text-sm text-rose-800 shadow-sm">
        <b className="block">No se pudo cargar el ranking y la calidad</b>
        <span className="mt-1 block">{error.includes("Acceso denegado") ? "Se requiere una cuenta de supervisor o administrador." : error}</span>
      </div>
    );
  }

  if (!empresas) {
    return <div className="mx-auto max-w-4xl rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 shadow-sm">Cargando datos de empresas…</div>;
  }

  return (
    <section className="mx-auto w-full max-w-6xl space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-indigo-600">EmpowerLink · Gente de sus empresas</p>
          <h1 className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">Producción y calidad</h1>
          <p className="mt-1 text-xs text-slate-500">Horas del ranking en los últimos 14 días y feedback pendiente de calidad.</p>
        </div>
        <button
          type="button"
          onClick={() => setRecarga((value) => value + 1)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Actualizar datos
        </button>
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Empresas</p>
          <p className="mt-1 text-xl font-bold text-slate-900">{totales.empresas}</p>
        </div>
        <div className="rounded-xl border border-indigo-100 bg-white p-3 shadow-sm">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-indigo-700">Producidas · 14 días</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-indigo-800">{horas.format(totales.producidas)} h</p>
        </div>
        <div className="rounded-xl border border-emerald-100 bg-white p-3 shadow-sm">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">Aprobadas · 14 días</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-emerald-800">{horas.format(totales.aprobadas)} h</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Personas</p>
          <p className="mt-1 text-xl font-bold text-slate-900">{totales.personas}</p>
        </div>
        <div className="rounded-xl border border-amber-100 bg-white p-3 shadow-sm">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-700">Feedback pendiente</p>
          <p className="mt-1 text-xl font-bold text-amber-800">{totales.feedback}</p>
        </div>
      </div>

      <label className="block">
        <span className="sr-only">Buscar empresa, persona o feedback</span>
        <input
          value={consulta}
          onChange={(event) => setConsulta(event.target.value)}
          placeholder="Buscar empresa, persona o feedback…"
          className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
        />
      </label>

      {filtradas.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="text-sm font-semibold text-slate-700">{empresas.length === 0 ? "No hay datos recientes" : "No hay resultados"}</p>
          <p className="mt-1 text-xs text-slate-500">{empresas.length === 0 ? "El scraper mostrará aquí las horas de las empresas y sus avisos de calidad." : "Prueba con otro nombre, empresa o texto del feedback."}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtradas.map((empresa) => (
            <EmpresaCard key={empresa.empresa_id || empresa.empresa} empresa={empresa} />
          ))}
        </div>
      )}
    </section>
  );
}
