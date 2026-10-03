import { useEffect, useState } from "react";
import { reporteWhatsApp, resumenWhatsApp, type DatosReporte } from "../lib/reporte";
import { META_DIARIA_HORAS, META_SEMANAL_HORAS, fechaBonita, horaCaracas } from "../lib/fechas";
import { cn } from "../lib/cn";
import { nombreVisible } from "../lib/nombre";

/**
 * Copiar al portapapeles con respaldo.
 *
 * navigator.clipboard NO existe en contextos no seguros (http://192.168.x.x,
 * que es como se prueba en la red de la oficina) y tira NotAllowedError sin
 * dejar aviso. El respaldo con execCommand funciona ahi, asi que va primero el
 * API moderno y se cae al viejo solo si hace falta.
 */
async function copiar(texto: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch {
    /* se intenta el respaldo */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = texto;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

type Pestana = "resumen" | "texto";

/**
 * El reporte del dia: la vista que se manda al grupo y la vista para imprimir.
 *
 * Se ofrecen DOS textos porque son dos momentos distintos: el completo para el
 * cierre del dia (lleva todas las incidencias) y el resumen de 5 lineas para
 * cuando alguien pide "mandame el numero". Mandar 60 lineas a las 2 de la tarde
 * no es un reporte, es ruido.
 */
export default function ReportModal({
  abierto,
  onCerrar,
  datos,
}: {
  abierto: boolean;
  onCerrar: () => void;
  datos: DatosReporte | null;
}) {
  const [pestana, setPestana] = useState<Pestana>("resumen");
  const [copiado, setCopiado] = useState<"reporte" | "resumen" | null>(null);

  useEffect(() => {
    if (!copiado) return;
    const t = setTimeout(() => setCopiado(null), 2200);
    return () => clearTimeout(t);
  }, [copiado]);

  if (!abierto || !datos) return null;

  const { kpis, filas, supervisores } = datos;
  const texto = reporteWhatsApp(datos);
  const resumen = resumenWhatsApp(datos);
  const rojos = filas.filter((f) => f.semaforo === "rojo");
  const sinJustificar = rojos.filter((f) => !(f.justificacion ?? "").trim());
  const justificados = rojos.filter((f) => (f.justificacion ?? "").trim());
  const top = [...filas].filter((f) => f.horasHoy > 0).sort((a, b) => b.horasHoy - a.horasHoy).slice(0, 5);

  const pct = (p: number, t: number) => (t > 0 ? Math.round((p / t) * 100) : 0);
  const n1 = (v: number) => (Math.round(v * 10) / 10).toFixed(1);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-reporte"
    >
      <div className="animate-fade-in w-full max-w-3xl rounded-2xl bg-white shadow-2xl">
        <header className="no-imprimir flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
          <div>
            <h2 id="titulo-reporte" className="text-lg font-bold text-slate-800">
              Informe diario de rendimiento
            </h2>
            <p className="text-xs text-slate-500">
              {fechaBonita(kpis.fecha)} · generado {horaCaracas(new Date().toISOString())}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs font-semibold">
              {(["resumen", "texto"] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPestana(p)}
                  className={cn(
                    "rounded-md px-3 py-1.5 transition-colors",
                    pestana === p ? "bg-white text-slate-800 shadow-sm" : "text-slate-500"
                  )}
                >
                  {p === "resumen" ? "Resumen" : "Texto WhatsApp"}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onCerrar}
              className="rounded-lg px-2 py-1 text-sm text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Cerrar"
            >
              ✕
            </button>
          </div>
        </header>

        {pestana === "texto" ? (
          <div className="p-5">
            <div className="no-imprimir mb-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => setCopiado((await copiar(texto)) ? "reporte" : null)}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
              >
                {copiado === "reporte" ? "✓ Copiado" : "Copiar informe completo"}
              </button>
              <button
                type="button"
                onClick={async () => setCopiado((await copiar(resumen)) ? "resumen" : null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                {copiado === "resumen" ? "✓ Copiado" : "Copiar resumen (5 líneas)"}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                Imprimir / PDF
              </button>
            </div>
            <p className="no-imprimir mb-2 text-[11px] text-slate-500">
              Pégalo directo en el grupo: el formato usa <b>*negrita*</b> y _cursiva_ de
              WhatsApp, no markdown.
            </p>
            <pre className="hoja-impresion max-h-[55vh] overflow-y-auto whitespace-pre-wrap rounded-xl bg-slate-900 p-4 font-mono text-[11px] leading-relaxed text-slate-100">
              {texto}
            </pre>
          </div>
        ) : (
          <div className="hoja-impresion max-h-[70vh] space-y-5 overflow-y-auto p-5">
            {/* KPI del dia */}
            <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-slate-500">Con login</p>
                <p className="text-2xl font-bold text-emerald-600">
                  {kpis.verdes}
                  <span className="text-sm font-normal text-slate-400">/{kpis.total}</span>
                </p>
                <p className="text-[10px] text-slate-400">
                  {pct(kpis.verdes, kpis.total)}% del equipo
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-slate-500">Sin login</p>
                <p className="text-2xl font-bold text-rose-600">{kpis.rojos}</p>
                <p className="text-[10px] text-slate-400">
                  {kpis.rojosSinJustificar} sin justificar
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-slate-500">Horas hechas</p>
                <p className="text-2xl font-bold text-slate-800">{n1(kpis.horasHechas)}</p>
                <p className="text-[10px] text-slate-400">
                  de {n1(kpis.horasProyectadas)} h proyectadas ({kpis.pctCumplimiento}%)
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-slate-500">En riesgo de 25h</p>
                <p className="text-2xl font-bold text-amber-600">{kpis.enRiesgoSemanal}</p>
                <p className="text-[10px] text-slate-400">
                  {kpis.cumplenMetaSemanal} ya cerraron la semana
                </p>
              </div>
            </section>


            {/* Metas */}
            <section className="rounded-xl border border-slate-200 p-4 text-xs">
              <h3 className="mb-2 font-bold text-slate-700">Metas del día</h3>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-slate-600 sm:grid-cols-3">
                <div className="flex justify-between gap-2">
                  <dt>Meta diaria equipo</dt>
                  <dd className="font-semibold">{kpis.metaDiariaTotal} h</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Falta para {META_DIARIA_HORAS}h c/u</dt>
                  <dd className="font-semibold text-rose-600">{n1(kpis.brechaDiaria)} h</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Llegaron a {META_DIARIA_HORAS} h</dt>
                  <dd className="font-semibold">{kpis.cumplenMetaDiaria}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Falta para {META_SEMANAL_HORAS}h c/u</dt>
                  <dd className="font-semibold text-amber-600">{n1(kpis.deficitSemanal)} h</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>En riesgo de 25h</dt>
                  <dd className="font-semibold">{kpis.enRiesgoSemanal}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Tareas proyectadas</dt>
                  <dd className="font-semibold">{kpis.tareasProyectadas}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Check-ins recibidos</dt>
                  <dd className="font-semibold">{kpis.conCheckin}</dd>
                </div>
              </dl>
            </section>

            {/* Incidencias */}
            <section>
              <h3 className="mb-2 text-sm font-bold text-slate-700">
                🚨 Incidencias — {rojos.length} sin login
              </h3>
              {rojos.length === 0 ? (
                <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                  Ninguna. Todo el equipo registrado.
                </p>
              ) : (
                <div className="space-y-3">
                  {sinJustificar.length > 0 && (
                    <div>
                      <p className="mb-1 text-[11px] font-bold text-rose-700">
                        Sin justificar ({sinJustificar.length})
                      </p>
                      <ul className="space-y-1">
                        {sinJustificar.map((f) => (
                          <li
                            key={f.nombre}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-100 bg-rose-50/50 px-2.5 py-1.5 text-xs"
                          >
                            <span className="font-medium text-slate-700">{nombreVisible(f.nombre)}</span>
                            <span className="text-[10px] text-slate-400">{f.supervisor}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {justificados.length > 0 && (
                    <div>
                      <p className="mb-1 text-[11px] font-bold text-amber-700">
                        Justificados ({justificados.length})
                      </p>
                      <ul className="space-y-1">
                        {justificados.map((f) => (
                          <li
                            key={f.nombre}
                            className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900"
                          >
                            <b>{nombreVisible(f.nombre)}</b> — {f.justificacion}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </section>


            {/* Por supervisor */}
            <section>
              <h3 className="mb-2 text-sm font-bold text-slate-700">📌 Por supervisor</h3>
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-[10px] uppercase tracking-wide text-slate-400">
                    <th className="py-1 font-semibold">Supervisor</th>
                    <th className="py-1 text-right font-semibold">Equipo</th>
                    <th className="py-1 text-right font-semibold">Con login</th>
                    <th className="py-1 text-right font-semibold">Horas</th>
                  </tr>
                </thead>
                <tbody>
                  {supervisores.map((s) => (
                    <tr key={s.supervisor} className="border-b border-slate-100">
                      <td className="py-1.5 font-medium text-slate-700">{s.supervisor}</td>
                      <td className="py-1.5 text-right text-slate-600">{s.total}</td>
                      <td className="py-1.5 text-right">
                        <span
                          className={cn(
                            "font-semibold",
                            s.pctCheckin >= 80
                              ? "text-emerald-600"
                              : s.pctCheckin >= 50
                                ? "text-amber-600"
                                : "text-rose-600"
                          )}
                        >
                          {s.verdes} · {s.pctCheckin}%
                        </span>
                      </td>
                      <td className="py-1.5 text-right text-slate-600">{n1(s.horasHechas)} h</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            {/* Top del dia */}
            {top.length > 0 && (
              <section>
                <h3 className="mb-2 text-sm font-bold text-slate-700">🏆 Top del día</h3>
                <ol className="space-y-1">
                  {top.map((f, i) => (
                    <li key={f.nombre} className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-700">
                        {["🥇", "🥈", "🥉", "4️⃣", "5️⃣"][i]} {nombreVisible(f.nombre)}
                      </span>
                      <span className="font-semibold text-slate-800">{n1(f.horasHoy)} h</span>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            <p className="border-t border-slate-100 pt-3 text-[10px] text-slate-400">
              Fuentes: equipo_empowerlink (patrón), podio_hoy (horas de hoy), v_daily_podio
              (horas de la semana) e informe_diario (check-ins y justificaciones). Entran
              los agentes con head_mount “entregado” y estado distinto de inactivo / debe
              entregar headmount: {kpis.total} de {kpis.rosterTotal}.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

