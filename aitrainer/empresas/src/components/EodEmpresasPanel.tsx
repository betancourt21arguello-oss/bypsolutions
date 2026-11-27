import { useEffect, useMemo, useState } from "react";
import {
  addDays,
  domingoDe,
  fechaVE,
  fetchEmpresasEod,
  formatoHoras,
  formatoUsd,
  horas,
  num,
} from "../lib/eod";
import type { EmpresaEodRow } from "../types";
import { META_DIARIA, META_SEMANAL, TARIFA_EMPRESA } from "../types";

interface AgentDay {
  validas: number;
  grabadas: number;
  rechazadas: number;
  estado: string | null;
}

interface Agent {
  key: string;
  nombre: string;
  empresa: string;
  modo: string;
  supervisor: string;
  emails: string[];
  days: Map<string, AgentDay>;
}

type EstadoSemana = "cumple" | "riesgo" | "incumple" | "sin_reporte";

const DIAS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

function buildAgents(rows: EmpresaEodRow[]): Agent[] {
  const map = new Map<string, Agent>();

  for (const row of rows) {
    const nombre = (row.podio_agent || row.minute_email || "Sin nombre").trim();
    const key = nombre.toLowerCase();
    let agent = map.get(key);
    if (!agent) {
      agent = {
        key,
        nombre,
        empresa: "",
        modo: "",
        supervisor: "",
        emails: [],
        days: new Map(),
      };
      map.set(key, agent);
    }

    if (row.empresa && !agent.empresa) agent.empresa = row.empresa;
    if (row.supervisor_nombre && !agent.supervisor) agent.supervisor = row.supervisor_nombre;

    const modo = (row.empresa_modo || "").toLowerCase();
    if (modo.includes("comodato")) agent.modo = "empresa-comodato";
    else if (!agent.modo && modo.includes("propio")) agent.modo = "empresa-propio";

    if (row.minute_email && !agent.emails.includes(row.minute_email)) {
      agent.emails.push(row.minute_email);
    }

    if (row.fecha) {
      const validas = num(row.horas_validas);
      const grabadas = num(row.horas_grabadas);
      const rechazadas = num(row.horas_rechazadas);
      const prev = agent.days.get(row.fecha);
      agent.days.set(row.fecha, {
        validas: prev ? Math.max(prev.validas, validas) : validas,
        grabadas: prev ? Math.max(prev.grabadas, grabadas) : grabadas,
        rechazadas: prev ? Math.max(prev.rechazadas, rechazadas) : rechazadas,
        estado: prev?.estado ?? row.estado ?? null,
      });
    }
  }

  return [...map.values()];
}

function totalSemana(agent: Agent, inicio: string): { total: number; dias: number } {
  let total = 0;
  let dias = 0;
  for (let i = 0; i < 7; i++) {
    const day = agent.days.get(addDays(inicio, i));
    if (day) {
      total += day.validas;
      dias++;
    }
  }
  return { total, dias };
}

function estadoSemana(total: number, dias: number, esActual: boolean): EstadoSemana {
  if (total >= META_SEMANAL) return "cumple";
  if (dias === 0) return "sin_reporte";
  return esActual ? "riesgo" : "incumple";
}

function rangoSemana(inicio: string): string {
  const fin = addDays(inicio, 6);
  const fmt = (ymd: string) => {
    const [, m, d] = ymd.split("-").map(Number);
    return `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
  };
  return `${fmt(inicio)} – ${fmt(fin)}`;
}

function PhoneIcon({ className = "h-3 w-3" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="7" y="2" width="10" height="20" rx="2" />
      <path d="M11 18h2" />
    </svg>
  );
}

function AlertIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3Z" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </svg>
  );
}

function CheckIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

const ESTADO_UI: Record<EstadoSemana, { label: string; className: string }> = {
  cumple: { label: "Cumple", className: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  riesgo: { label: "En riesgo", className: "border-amber-200 bg-amber-50 text-amber-700" },
  incumple: { label: "Incumplió", className: "border-rose-200 bg-rose-50 text-rose-700" },
  sin_reporte: { label: "Sin reporte", className: "border-slate-200 bg-slate-50 text-slate-500" },
};

function EstadoBadge({ estado }: { estado: EstadoSemana }) {
  const ui = ESTADO_UI[estado];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-semibold ${ui.className}`}>
      {estado === "cumple" ? <CheckIcon className="h-3 w-3" /> : estado !== "sin_reporte" ? <AlertIcon className="h-3 w-3" /> : null}
      {ui.label}
    </span>
  );
}

function TelefonoBadge({ modo }: { modo: string }) {
  if (modo === "empresa-comodato") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700">
        <PhoneIcon />
        Comodato
      </span>
    );
  }
  if (modo === "empresa-propio") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
        <PhoneIcon />
        Propio
      </span>
    );
  }
  return <span className="text-slate-400">—</span>;
}

export default function EodEmpresasPanel() {
  const hoy = fechaVE();
  const domingoActual = domingoDe(hoy);
  const [raw, setRaw] = useState<EmpresaEodRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [semana, setSemana] = useState<string>(domingoActual);

  const semanas = useMemo(
    () => [0, 1, 2, 3, 4].map((i) => addDays(domingoActual, -7 * i)),
    [domingoActual],
  );

  useEffect(() => {
    let vivo = true;
    setRaw(null);
    setError(null);

    const desde = addDays(domingoActual, -35);
    const hasta = addDays(domingoActual, 6);

    fetchEmpresasEod(desde, hasta)
      .then((rows) => {
        if (vivo) setRaw(rows);
      })
      .catch((err) => {
        if (!vivo) return;
        setError(err.message || String(err));
        setRaw([]);
      });

    return () => {
      vivo = false;
    };
  }, [domingoActual]);

  const agentes = useMemo(() => (raw ? buildAgents(raw) : []), [raw]);
  const esSemanaActual = semana === domingoActual;

  const resumen = useMemo(() => {
    const calculados = agentes.map((agent) => {
      const { total, dias } = totalSemana(agent, semana);
      const estado = estadoSemana(total, dias, esSemanaActual);
      const hoyHoras = agent.days.get(hoy)?.validas ?? 0;
      return { agent, total, dias, estado, hoyHoras };
    });

    const cumplen = calculados.filter((a) => a.estado === "cumple").length;
    const riesgo = calculados.filter((a) => a.estado === "riesgo" || a.estado === "incumple").length;
    const sinReporteHoy = calculados.filter((a) => !a.agent.days.has(hoy)).length;
    const horasSemana = calculados.reduce((s, a) => s + a.total, 0);

    const prioridad: Record<EstadoSemana, number> = {
      incumple: 0,
      riesgo: 1,
      sin_reporte: 2,
      cumple: 3,
    };

    const ordenados = [...calculados].sort((a, b) => {
      const p = prioridad[a.estado] - prioridad[b.estado];
      if (p !== 0) return p;
      if (a.estado === "cumple" && b.estado === "cumple") return b.total - a.total;
      return a.total - b.total;
    });

    return {
      calculados,
      ordenados,
      cumplen,
      riesgo,
      sinReporteHoy,
      horasSemana,
      pagoSemana: horasSemana * TARIFA_EMPRESA,
    };
  }, [agentes, semana, esSemanaActual, hoy]);

  const alertas = useMemo(
    () =>
      resumen.calculados
        .filter((a) => a.estado === "riesgo" || a.estado === "incumple")
        .sort((a, b) => a.total - b.total),
    [resumen.calculados],
  );

  const diasSemana = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(semana, i)),
    [semana],
  );

  if (error) {
    return (
      <div className="mx-auto max-w-4xl rounded-2xl border border-rose-200 bg-white p-6 text-sm text-rose-800 shadow-sm">
        <b className="block">No se pudo cargar el seguimiento EoD de empresas</b>
        <span className="mt-1 block">{error}</span>
      </div>
    );
  }

  if (!raw) {
    return (
      <div className="mx-auto max-w-4xl rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 shadow-sm">
        Cargando cumplimiento de empresas…
      </div>
    );
  }

  return (
    <section className="mx-auto w-full max-w-7xl space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-indigo-600">
            Empresas · Seguimiento EoD
          </p>
          <h1 className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">
            Cumplimiento de meta
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Mínimo 3 h/día o 15 h/semana (domingo a domingo) · {formatoUsd(TARIFA_EMPRESA)} por hora válida
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Semana
          </span>
          <select
            value={semana}
            onChange={(e) => setSemana(e.target.value)}
            className="min-w-[210px] rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          >
            {semanas.map((inicio, i) => (
              <option key={inicio} value={inicio}>
                {i === 0 ? "Esta semana" : i === 1 ? "Semana pasada" : `Semana ${i}`} · {rangoSemana(inicio)}
              </option>
            ))}
          </select>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Asesores</p>
          <p className="mt-1 text-xl font-bold text-slate-900">{agentes.length}</p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 shadow-sm">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">Cumplen</p>
          <p className="mt-1 text-xl font-bold text-emerald-800">{resumen.cumplen}</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 shadow-sm">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-700">Bajo meta</p>
          <p className="mt-1 text-xl font-bold text-amber-800">{resumen.riesgo}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Sin reporte hoy</p>
          <p className="mt-1 text-xl font-bold text-slate-900">{resumen.sinReporteHoy}</p>
        </div>
        <div className="rounded-xl border border-indigo-100 bg-white p-3 shadow-sm">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-indigo-700">Horas válidas</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-indigo-800">{formatoHoras(resumen.horasSemana)}</p>
        </div>
        <div className="rounded-xl border border-emerald-100 bg-white p-3 shadow-sm">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">Pago semana</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-emerald-800">{formatoUsd(resumen.pagoSemana)}</p>
        </div>
      </div>

      {alertas.length > 0 ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
            <AlertIcon />
            {alertas.length} asesores por debajo de la meta semanal
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {alertas.slice(0, 10).map((a) => (
              <span
                key={a.agent.key}
                className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-white px-2.5 py-1 text-[11px] text-amber-800"
              >
                <b className="font-semibold">{a.agent.nombre}</b>
                <span className="text-amber-600">faltan {formatoHoras(Math.max(0, META_SEMANAL - a.total))}</span>
              </span>
            ))}
            {alertas.length > 10 ? (
              <span className="px-1 py-1 text-[11px] text-amber-700">+{alertas.length - 10} más</span>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
          <CheckIcon />
          Todos los asesores de empresa cumplen la meta semanal.
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[980px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
              <th className="px-4 py-3 font-semibold">Asesor</th>
              <th className="px-3 py-3 font-semibold">Empresa</th>
              <th className="px-3 py-3 font-semibold">Teléfono</th>
              {diasSemana.map((d, i) => (
                <th key={d} className="px-2 py-3 text-center font-semibold">
                  {DIAS[i]}
                  <span className="block text-[9px] font-normal normal-case text-slate-400">
                    {d.slice(8, 10)}/{d.slice(5, 7)}
                  </span>
                </th>
              ))}
              <th className="px-3 py-3 text-right font-semibold">Semana</th>
              <th className="px-4 py-3 text-right font-semibold">Estado</th>
            </tr>
          </thead>
          <tbody>
            {resumen.ordenados.length === 0 ? (
              <tr>
                <td colSpan={12} className="px-4 py-10 text-center text-sm text-slate-500">
                  No hay asesores de empresa configurados.
                </td>
              </tr>
            ) : (
              resumen.ordenados.map(({ agent, total, dias, estado, hoyHoras }) => {
                const ui = ESTADO_UI[estado];
                return (
                  <tr key={agent.key} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${ui.className}`}>
                          {agent.nombre.slice(0, 1).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">{agent.nombre}</p>
                          <p className="truncate text-[10px] text-slate-400">{agent.emails.join(" · ")}</p>
                        </div>
                      </div>
                    </td>
                    <td className="max-w-[160px] px-3 py-3">
                      <p className="truncate text-xs font-medium text-slate-700">{agent.empresa || "—"}</p>
                      <p className="truncate text-[10px] text-slate-400">{agent.supervisor || "Sin supervisor"}</p>
                    </td>
                    <td className="px-3 py-3">
                      <TelefonoBadge modo={agent.modo} />
                    </td>
                    {diasSemana.map((d) => {
                      const day = agent.days.get(d);
                      const futuro = d > hoy;
                      const valor = day?.validas;
                      const ok = (valor ?? 0) >= META_DIARIA;
                      const alguno = (valor ?? 0) > 0;
                      return (
                        <td key={d} className="px-1 py-3 text-center">
                          <span
                            className={`inline-flex h-7 min-w-[42px] items-center justify-center rounded-md text-[11px] font-semibold tabular-nums ${
                              futuro
                                ? "bg-slate-50 text-slate-300"
                                : valor == null
                                  ? "bg-slate-50 text-slate-400"
                                  : ok
                                    ? "bg-emerald-50 text-emerald-700"
                                    : alguno
                                      ? "bg-amber-50 text-amber-700"
                                      : "bg-slate-50 text-slate-400"
                            }`}
                          >
                            {futuro || valor == null ? "—" : horasFormat(valor)}
                          </span>
                        </td>
                      );
                    })}
                    <td className="px-3 py-3 text-right">
                      <div className="ml-auto w-24">
                        <div className="flex items-baseline justify-between text-[11px]">
                          <b className="tabular-nums text-slate-900">{horasFormat(total)}</b>
                          <span className="text-slate-400">/15</span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${total >= META_SEMANAL ? "bg-emerald-500" : total > 0 ? "bg-amber-400" : "bg-slate-300"}`}
                            style={{ width: `${Math.min(100, (total / META_SEMANAL) * 100)}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <EstadoBadge estado={estado} />
                      <p className="mt-1 text-[10px] text-slate-400">
                        {esSemanaActual
                          ? `Hoy ${horasFormat(hoyHoras)}`
                          : `${dias} día${dias === 1 ? "" : "s"} con reporte`}
                      </p>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <p className="text-center text-[11px] text-slate-400">
        Horas válidas = horas grabadas − horas rechazadas. El pago de la semana se calcula a{" "}
        {formatoUsd(TARIFA_EMPRESA)} por hora válida.
      </p>
    </section>
  );
}

function horasFormat(value: number): string {
  return horas.format(value);
}
