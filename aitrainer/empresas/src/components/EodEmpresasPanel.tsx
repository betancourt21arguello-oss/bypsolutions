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

interface DeviceDay {
  validas: number;
  grabadas: number;
  rechazadas: number;
  estado: string | null;
}

interface Cuenta {
  nombre: string;
  email: string;
  modo: string;
}

interface Device {
  key: string;
  telefono: string;
  empresas: string[];
  modo: string;
  supervisor: string;
  cuentas: Cuenta[];
  days: Map<string, DeviceDay>;
}

type EstadoSemana = "cumple" | "riesgo" | "incumple" | "sin_reporte";

const DIAS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

/**
 * Agrupa las filas por TELEFONO (dispositivo). Varias cuentas que comparten
 * telefono se fusionan en un solo dispositivo: sus horas se SUMAN y el
 * telefono debe producir 3 h/dia entre todas. Una cuenta sin telefono es su
 * propio dispositivo (1 cuenta = 1 telefono).
 */
function buildDevices(rows: EmpresaEodRow[]): Device[] {
  const map = new Map<string, Device>();

  for (const row of rows) {
    const telefono = (row.telefono || "").trim();
    const key = telefono
      ? `tel:${telefono.toLowerCase()}`
      : `solo:${(row.minute_email || "").toLowerCase()}`;
    const nombreCuenta = (row.podio_agent || row.minute_email || "Sin nombre").trim();

    let device = map.get(key);
    if (!device) {
      device = {
        key,
        telefono: telefono || nombreCuenta,
        empresas: [],
        modo: "",
        supervisor: "",
        cuentas: [],
        days: new Map(),
      };
      map.set(key, device);
    }

    if (row.empresa && !device.empresas.includes(row.empresa)) {
      device.empresas.push(row.empresa);
    }
    if (row.supervisor_nombre && !device.supervisor) {
      device.supervisor = row.supervisor_nombre;
    }

    const modo = (row.empresa_modo || "").toLowerCase();
    if (modo.includes("comodato")) device.modo = "empresa-comodato";
    else if (!device.modo && modo.includes("propio")) device.modo = "empresa-propio";

    if (row.minute_email && !device.cuentas.some((c) => c.email === row.minute_email)) {
      device.cuentas.push({ nombre: nombreCuenta, email: row.minute_email, modo });
    }

    if (row.fecha) {
      const validas = num(row.horas_validas);
      const grabadas = num(row.horas_grabadas);
      const rechazadas = num(row.horas_rechazadas);
      const prev = device.days.get(row.fecha);
      device.days.set(row.fecha, {
        validas: prev ? prev.validas + validas : validas,
        grabadas: prev ? prev.grabadas + grabadas : grabadas,
        rechazadas: prev ? prev.rechazadas + rechazadas : rechazadas,
        estado: prev?.estado ?? row.estado ?? null,
      });
    }
  }

  return [...map.values()];
}

function totalSemana(device: Device, inicio: string): { total: number; dias: number } {
  let total = 0;
  let dias = 0;
  for (let i = 0; i < 7; i++) {
    const day = device.days.get(addDays(inicio, i));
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

  const devices = useMemo(() => (raw ? buildDevices(raw) : []), [raw]);
  const esSemanaActual = semana === domingoActual;

  const resumen = useMemo(() => {
    const calculados = devices.map((device) => {
      const { total, dias } = totalSemana(device, semana);
      const estado = estadoSemana(total, dias, esSemanaActual);
      const hoyHoras = device.days.get(hoy)?.validas ?? 0;
      return { device, total, dias, estado, hoyHoras };
    });

    const cumplen = calculados.filter((a) => a.estado === "cumple").length;
    const riesgo = calculados.filter((a) => a.estado === "riesgo" || a.estado === "incumple").length;
    const sinReporteHoy = calculados.filter((a) => !a.device.days.has(hoy)).length;
    const horasSemana = calculados.reduce((s, a) => s + a.total, 0);
    const cuentas = devices.reduce((s, d) => s + d.cuentas.length, 0);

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
      cuentas,
      pagoSemana: horasSemana * TARIFA_EMPRESA,
    };
  }, [devices, semana, esSemanaActual, hoy]);

  /** Resumen por empresa: meta = 3 h x telefono, producido = suma de telefonos. */
  const empresas = useMemo(() => {
    const mapa = new Map<string, { nombre: string; telefonos: Set<string>; total: number; hoy: number }>();
    for (const { device, total, hoyHoras } of resumen.calculados) {
      for (const nombre of device.empresas.length ? device.empresas : ["Sin empresa"]) {
        let e = mapa.get(nombre);
        if (!e) {
          e = { nombre, telefonos: new Set(), total: 0, hoy: 0 };
          mapa.set(nombre, e);
        }
        e.telefonos.add(device.key);
        e.total += total;
        e.hoy += hoyHoras;
      }
    }
    return [...mapa.values()]
      .map((e) => ({
        nombre: e.nombre,
        telefonos: e.telefonos.size,
        metaDiaria: e.telefonos.size * META_DIARIA,
        metaSemanal: e.telefonos.size * META_SEMANAL,
        total: e.total,
        hoy: e.hoy,
        cumpleHoy: e.hoy >= e.telefonos.size * META_DIARIA,
      }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre));
  }, [resumen.calculados]);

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
            Cumplimiento por teléfono
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Mínimo 3 h/día o 15 h/semana por teléfono (domingo a domingo) · {formatoUsd(TARIFA_EMPRESA)} por hora válida.
            Cuentas que comparten teléfono suman horas.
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
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Teléfonos</p>
          <p className="mt-1 text-xl font-bold text-slate-900">{devices.length}</p>
          <p className="text-[10px] text-slate-400">{resumen.cuentas} cuentas</p>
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

      {empresas.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {empresas.map((e) => (
            <div key={e.nombre} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-bold text-slate-900">{e.nombre}</p>
                <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700">
                  <PhoneIcon />
                  {e.telefonos} tel.
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                Meta {formatoHoras(e.metaDiaria)}/día · {formatoHoras(e.metaSemanal)}/semana
              </p>
              <div className="mt-3 flex items-baseline justify-between text-[11px]">
                <span className="text-slate-500">Hoy</span>
                <b className={`tabular-nums ${e.cumpleHoy ? "text-emerald-700" : "text-amber-700"}`}>
                  {formatoHoras(e.hoy)} / {formatoHoras(e.metaDiaria)}
                </b>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full ${e.cumpleHoy ? "bg-emerald-500" : e.hoy > 0 ? "bg-amber-400" : "bg-slate-300"}`}
                  style={{ width: `${Math.min(100, (e.hoy / (e.metaDiaria || 1)) * 100)}%` }}
                />
              </div>
              <div className="mt-2 flex items-baseline justify-between text-[11px]">
                <span className="text-slate-500">Semana</span>
                <b className="tabular-nums text-slate-800">
                  {formatoHoras(e.total)} / {formatoHoras(e.metaSemanal)}
                </b>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {alertas.length > 0 ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
            <AlertIcon />
            {alertas.length} teléfono{alertas.length === 1 ? "" : "s"} por debajo de la meta semanal
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {alertas.slice(0, 10).map((a) => (
              <span
                key={a.device.key}
                className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-white px-2.5 py-1 text-[11px] text-amber-800"
              >
                <b className="font-semibold">{a.device.telefono}</b>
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
          Todos los teléfonos de empresa cumplen la meta semanal.
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[980px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
              <th className="px-4 py-3 font-semibold">Teléfono / Cuentas</th>
              <th className="px-3 py-3 font-semibold">Empresa</th>
              <th className="px-3 py-3 font-semibold">Modalidad</th>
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
                  No hay teléfonos de empresa configurados.
                </td>
              </tr>
            ) : (
              resumen.ordenados.map(({ device, total, dias, estado, hoyHoras }) => {
                const ui = ESTADO_UI[estado];
                return (
                  <tr key={device.key} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${ui.className}`}>
                          <PhoneIcon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">{device.telefono}</p>
                          <p className="truncate text-[10px] text-slate-400">
                            {device.cuentas.map((c) => c.nombre).join(" · ")}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="max-w-[160px] px-3 py-3">
                      <p className="truncate text-xs font-medium text-slate-700">{device.empresas.join(" · ") || "—"}</p>
                      <p className="truncate text-[10px] text-slate-400">{device.supervisor || "Sin supervisor"}</p>
                    </td>
                    <td className="px-3 py-3">
                      <TelefonoBadge modo={device.modo} />
                    </td>
                    {diasSemana.map((d) => {
                      const day = device.days.get(d);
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
        Horas válidas = horas grabadas − horas rechazadas. Cada teléfono debe producir {META_DIARIA} h/día
        (la meta de la empresa es {META_DIARIA} h × sus teléfonos). El pago se calcula a{" "}
        {formatoUsd(TARIFA_EMPRESA)} por hora válida.
      </p>
    </section>
  );
}

function horasFormat(value: number): string {
  return horas.format(value);
}