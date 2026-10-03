import { useEffect, useMemo, useState } from "react";
import { META_DIARIA_HORAS, META_SEMANAL_HORAS, fechaBonita } from "../lib/fechas";
import {
  aplicarCorte,
  describirCorte,
  enRiesgoSemanal,
  type ClaveCorte,
  type ContextoCorte,
} from "../lib/metricas";
import { cn } from "../lib/cn";
import { lineaMinute } from "../lib/minute";
import { coincideNombre, nombreVisible } from "../lib/nombre";
import type { FilaAgente } from "../types";

/**
 * Copiar al portapapeles con respaldo (mismo criterio que ReportModal).
 *
 * navigator.clipboard NO existe en contextos no seguros (http://192.168.x.x,
 * que es como se prueba en la red de la oficina) y tira NotAllowedError sin
 * dejar aviso. El respaldo con execCommand funciona ahi.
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

const n1 = (v: number) => (Math.round(v * 10) / 10).toFixed(1);

/**
 * El drill-down de las tarjetas de KPI: "Meta 5h hoy: 31" -> quienes son esas 31.
 *
 * Muestra horas de hoy y de la semana en CADA fila porque la pregunta nunca es
 * solo "llego a la meta de hoy": al mandar el nombre al grupo hay que poder
 * decir de una vez cuanto le falta a cada quien para el cierre de la semana.
 */
export default function DetalleCorteModal({
  corte,
  filas,
  ctx,
  fecha,
  onCerrar,
  onFiltrar,
}: {
  corte: ClaveCorte | null;
  filas: FilaAgente[];
  ctx: ContextoCorte;
  fecha: string;
  onCerrar: () => void;
  /** Aplica el corte como filtro del tablero (el modal se cierra solo). */
  onFiltrar: (c: ClaveCorte) => void;
}) {
  const [copiado, setCopiado] = useState(false);
  const [busca, setBusca] = useState("");

  const desc = useMemo(() => (corte ? describirCorte(corte, ctx) : null), [corte, ctx]);

  // Busca DENTRO del corte, no sobre todo el informe: si no, escribir "va"
  // traeria gente que no esta en la lista y el buscador pareceria roto.
  const lista = useMemo(() => {
    if (!corte) return [];
    const base = aplicarCorte(filas, corte, ctx);
    const q = busca.trim().toLowerCase();
    if (!q) return base;
    return base.filter((f) => {
      if (coincideNombre(q, f.nombre)) return true;
      return `${f.supervisor}`.toLowerCase().includes(q);
    });
  }, [corte, filas, ctx, busca]);

  // Escape cierra. Sin esto el modal solo se sale con el raton, y el supervisor
  // lo abre y lo cierra veinte veces por dia.
  useEffect(() => {
    if (!corte) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCerrar();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [corte, onCerrar]);

  useEffect(() => {
    if (!copiado) return;
    const t = setTimeout(() => setCopiado(false), 2200);
    return () => clearTimeout(t);
  }, [copiado]);

  // El texto buscado se limpia al cambiar de corte: buscar "val" en una lista
  // y cambiar de tarjeta debe empezar de cero.
  useEffect(() => {
    setBusca("");
  }, [corte]);

  if (!corte || !desc) return null;

  const contraparte = desc.contraparte ? describirCorte(desc.contraparte.clave, ctx) : null;
  const nContraparte = contraparte ? filas.filter(contraparte.coincide).length : 0;
  const accionContraparte = desc.contraparte?.etiqueta ?? "";
  const horasDelGrupo = lista.reduce((s, f) => s + f.horasHoy, 0);

  // Los cortes de Minute se leen distinto: la columna que decide es Minute, no
  // las horas del portal, y el total del grupo es de video producido. Sin esto,
  // abrir "Produjeron en Minute" ensenaria una tabla que no habla de Minute.
  const esMinute = corte === "conMinute" || corte === "sinMinute";
  const minutosDelGrupo = lista.reduce((s, f) => s + (f.minuteMinutos ?? 0), 0);

  /**
   * El nombre que se copia al portapapeles, con la metrica del corte pegado.
   * Sin `esMinute`, mandar la lista de "quienes produjeron en Minute" al grupo
   * obligaria a cruzarla a mano con los minutos.
   */
  const textoDe = (f: FilaAgente) =>
    esMinute
      ? `${nombreVisible(f.nombre)} (${lineaMinute({
          minutos: f.minuteMinutos ?? 0,
          videos: f.minuteVideos ?? 0,
          flagged: f.minuteFlagged ?? 0,
          bonus: 0,
        })})`
      : `${nombreVisible(f.nombre)} (${n1(f.horasHoy)} h)`;

  const copiarNombres = async () => {
    setCopiado(await copiar(lista.map(textoDe).join("\n")));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-corte"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCerrar();
      }}
    >
      <div className="animate-fade-in my-4 w-full max-w-2xl rounded-2xl bg-white shadow-2xl">
        <header className="flex items-start justify-between gap-4 border-b border-slate-100 p-5">
          <div className="min-w-0">
            <h2 id="titulo-corte" className="text-base font-bold text-slate-800">
              {desc.titulo} · {lista.length}
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500">{fechaBonita(fecha)}</p>
            {/* La regla en pantalla: un listado sin explicar por que alguien
                esta en el se vuelve una acusacion sin respuesta. */}
            <p className="mt-1.5 max-w-lg text-[11px] leading-relaxed text-slate-500">
              {desc.regla}
            </p>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-lg px-2 py-1 text-sm text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Cerrar"
          >
            ✕
          </button>
        </header>

        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-5 py-3">
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Filtrar por nombre…"
            aria-label="Filtrar por nombre dentro del listado"
            className="min-w-40 flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs sm:max-w-56"
          />
          {lista.length > 0 && (
            <span className="text-[11px] text-slate-400">
              {esMinute
                ? `${n1(minutosDelGrupo / 60)} h de video · ${n1(horasDelGrupo)} h en el portal`
                : `${n1(horasDelGrupo)} h en total`}
            </span>
          )}
          <button
            type="button"
            onClick={copiarNombres}
            disabled={lista.length === 0}
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-40"
          >
            {copiado ? "✓ Copiados" : "📋 Copiar nombres"}
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto px-5 py-3">
          {lista.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-400">
              {busca
                ? `Nadie de este grupo se llama “${busca}”.`
                : "No hay nadie en este grupo hoy."}
            </p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-[10px] uppercase tracking-wide text-slate-400">
                  <th scope="col" className="py-1 pr-2 font-semibold">
                    Agente
                  </th>
                  <th scope="col" className="py-1 px-2 text-right font-semibold">
                    Hoy
                  </th>
                  <th scope="col" className="py-1 px-2 text-right font-semibold">
                    Semana
                  </th>
                  {esMinute && (
                    <th scope="col" className="py-1 px-2 text-right font-semibold">
                      Minute
                    </th>
                  )}
                  <th scope="col" className="py-1 pl-2 font-semibold">
                    Señal
                  </th>
                </tr>
              </thead>
              <tbody>
                {lista.map((f) => {
                  const faltaHoy = Math.max(0, META_DIARIA_HORAS - f.horasHoy);
                  const faltaSemana = Math.max(0, META_SEMANAL_HORAS - f.horasSemana);
                  return (
                    <tr key={f.nombre} className="border-t border-slate-100">
                      <td className="py-1.5 pr-2">
                        <span className="font-medium text-slate-700">{nombreVisible(f.nombre)}</span>
                        <span className="block text-[10px] text-slate-400">{f.supervisor}</span>
                      </td>
                      {/* El color de hoy es el del semaforo del tablero: la lista
                          tiene que decir lo mismo que la tarjeta de al lado. */}
                      <td
                        className={cn(
                          "px-2 py-1.5 text-right font-semibold tabular-nums",
                          f.horasHoy >= META_DIARIA_HORAS
                            ? "text-emerald-600"
                            : f.horasHoy > 0
                              ? "text-amber-600"
                              : "text-rose-600"
                        )}
                      >
                        {n1(f.horasHoy)} h
                        {faltaHoy > 0 && (
                          <span className="block text-[10px] font-normal text-slate-400">
                            faltan {n1(faltaHoy)}
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-1.5 text-right tabular-nums text-slate-600">
                        {n1(f.horasSemana)} h
                        {faltaSemana > 0 && (
                          <span className="block text-[10px] text-slate-400">
                            faltan {n1(faltaSemana)}
                          </span>
                        )}
                      </td>
                      {esMinute && (
                        <td className="px-2 py-1.5 text-right tabular-nums">
                          {f.minuteMinutos === null ? (
                            <span className="text-slate-300">—</span>
                          ) : (
                            <span
                              className={cn(
                                "font-semibold",
                                (f.minuteVideos ?? 0) > 0 || f.minuteMinutos > 0
                                  ? "text-indigo-700"
                                  : "text-slate-400"
                              )}
                            >
                              {n1(f.minuteMinutos / 60)} h
                              <span className="block text-[10px] font-normal text-slate-400">
                                {f.minuteVideos ?? 0} videos
                                {/* El desglose aprobado/marcado es lo que hace
                                    util el dato: no es lo mismo 4 videos
                                    aprobados que 4 sin marcar. */}
                                {(f.minuteAprobados ?? 0) > 0 &&
                                  ` · ${f.minuteAprobados} aprob.`}
                                {(f.minuteFlagged ?? 0) > 0 && (
                                  <span className="text-rose-500">
                                    {" "}
                                    · {f.minuteFlagged} marc.
                                  </span>
                                )}
                              </span>
                            </span>
                          )}
                        </td>
                      )}
                      <td className="py-1.5 pl-2">
                        <span className="text-[10px]">
                          {f.tieneCheckin ? (
                            <span className="text-emerald-600">✓ Check-in</span>
                          ) : (
                            <span className="text-slate-400">✕ Sin check-in</span>
                          )}
                          {enRiesgoSemanal(f, ctx.diasRestantes) && (
                            <span className="block text-rose-500">en riesgo 25 h</span>
                          )}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4">
          {/* El salto del "si" al "no": la pregunta que sigue a esta. */}
          {contraparte && nContraparte > 0 ? (
            <button
              type="button"
              onClick={() => onFiltrar(contraparte.clave)}
              className="rounded-lg px-2 py-2 text-xs font-semibold text-sky-700 transition-colors hover:bg-sky-50"
            >
              {accionContraparte} ({nContraparte})
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onCerrar}
              className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              Cerrar
            </button>
            <button
              type="button"
              disabled={lista.length === 0}
              onClick={() => onFiltrar(corte)}
              className="rounded-lg bg-slate-800 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-900 disabled:opacity-40"
            >
              Filtrar el tablero
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}