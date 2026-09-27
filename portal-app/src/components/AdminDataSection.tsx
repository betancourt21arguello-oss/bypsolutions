import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../hooks/useSupabaseAuth";
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Download,
  Loader2,
  Users,
  Wallet,
} from "lucide-react";

/**
 * ============================================================================
 * ADMINDATA — Pago a supervisores
 * ============================================================================
 * Cuanto hay que pagarle a cada supervisor, y de donde sale cada centavo.
 *
 * LA REGLA (definida por el usuario el 2026-09-27):
 *   $0.30 por hora RESIDENCIAL y $0.70 por hora COMERCIAL que genera el equipo.
 *
 * DE DONDE SALE CADA NUMERO:
 *   - Las horas son `horas_aprobadas_dia` de daily_podio, verificado contra la
 *     RPC de EmpowerLink (migracion 00052). NO se usa la produccion: lo que QC
 *     aprueba es lo que genera el derecho a cobrar.
 *   - El desglose residencial/comercial lo resuelve get_pagos_supervisores
 *     (migracion 00053): aplica la fila de `agente_linea` si existe, si no la
 *     regla del nombre ("Asesor Comercial*"), y si no residencial.
 *   - Contraste con la plataforma: comercial 125.49h y total 449.21h, que es
 *     exactamente lo que reporta partner_mi_generado.
 *
 * POR QUE LOS AGENTES SIN SUPERVISOR APARECEN IGUAL:
 *   Hay 20 agentes con horas sin supervisor asignado. No se les inventa uno ni
 *   se les prorratea: se muestran aparte con su monto, para que la decision sea
 *   visible y esas horas no se pierdan.
 */

type SupervisorRow = {
  supervisor: string;
  personas: number;
  horas_residencial: number;
  horas_comercial: number;
  horas_total: number;
  pago_residencial: number;
  pago_comercial: number;
  pago_total: number;
};

type DetalleRow = {
  nombre: string;
  linea: string;
  horas: number;
  usd_por_hora: number;
  pago: number;
};

const SIN_SUPERVISOR = "Sin supervisor";
const usd = (n: number) => "$" + (Number(n) || 0).toFixed(2);
const h = (n: number) => (Number(n) || 0).toFixed(2);

/** El mes actual en zona Caracas, como 'YYYY-MM'. */
const mesCaracas = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Caracas",
    year: "numeric",
    month: "2-digit",
  }).format(new Date());

const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

const etiquetaMes = (ym: string) => {
  const [a, m] = ym.split("-").map(Number);
  return `${MESES[m - 1]} ${a}`;
};

export default function AdminDataSection() {
  const [mes, setMes] = useState(mesCaracas);
  const [supervisores, setSupervisores] = useState<SupervisorRow[]>([]);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [detalle, setDetalle] = useState<Record<string, DetalleRow[]>>({});
  const [cargandoDetalle, setCargandoDetalle] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async (ym: string) => {
    if (!supabase) return;
    setCargando(true);
    setError(null);
    try {
      // La RPC coalesce NULL al mes actual en Caracas; se le pasa el dia 1 del
      // mes elegido para que el selector mande.
      const { data, error: e } = await supabase.rpc("get_pagos_supervisores", {
        p_mes: `${ym}-01`,
      });
      if (e) throw e;
      setSupervisores((data || []) as SupervisorRow[]);
      // Cambiar de mes invalida cualquier detalle abierto: son horas de otro
      // periodo y mostrarlas seria mezclar meses.
      setAbierto(null);
      setDetalle({});
    } catch (err: any) {
      setError(err?.message || "No se pudo calcular el pago.");
      setSupervisores([]);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar(mes);
  }, [mes, cargar]);

  const toggle = useCallback(
    async (sup: string) => {
      if (abierto === sup) {
        setAbierto(null);
        return;
      }
      setAbierto(sup);
      if (detalle[sup]) return;
      setCargandoDetalle(sup);
      try {
        const { data, error: e } = await supabase.rpc("get_pagos_detalle", {
          p_mes: `${mes}-01`,
          p_supervisor: sup,
        });
        if (e) throw e;
        setDetalle((prev) => ({ ...prev, [sup]: (data || []) as DetalleRow[] }));
      } catch (err: any) {
        setError(err?.message || "No se pudo cargar el desglose.");
      } finally {
        setCargandoDetalle(null);
      }
    },
    [abierto, detalle, mes]
  );


  const conSupervisor = useMemo(
    () => supervisores.filter((s) => s.supervisor !== SIN_SUPERVISOR),
    [supervisores]
  );
  const sinSupervisor = useMemo(
    () => supervisores.find((s) => s.supervisor === SIN_SUPERVISOR) || null,
    [supervisores]
  );
  const totales = useMemo(
    () => ({
      personas: conSupervisor.reduce((a, s) => a + Number(s.personas), 0),
      horas: conSupervisor.reduce((a, s) => a + Number(s.horas_total), 0),
      resi: conSupervisor.reduce((a, s) => a + Number(s.horas_residencial), 0),
      comer: conSupervisor.reduce((a, s) => a + Number(s.horas_comercial), 0),
      pago: conSupervisor.reduce((a, s) => a + Number(s.pago_total), 0),
    }),
    [conSupervisor]
  );

  const exportar = useCallback(() => {
    const filas: string[][] = [
      ["Supervisor", "Personas", "Horas residenciales", "Horas comerciales",
       "Horas total", "Pago residencial", "Pago comercial", "Pago total"],
    ];
    for (const s of conSupervisor) {
      filas.push([
        s.supervisor, String(s.personas), h(s.horas_residencial),
        h(s.horas_comercial), h(s.horas_total), usd(s.pago_residencial),
        usd(s.pago_comercial), usd(s.pago_total),
      ]);
    }
    filas.push(["TOTAL", String(totales.personas), h(totales.resi),
      h(totales.comer), h(totales.horas), "", "", usd(totales.pago)]);
    if (sinSupervisor) {
      filas.push(["(sin supervisor, no se paga)", String(sinSupervisor.personas),
        h(sinSupervisor.horas_residencial), h(sinSupervisor.horas_comercial),
        h(sinSupervisor.horas_total), "", "", usd(sinSupervisor.pago_total)]);
    }
    const csv = filas
      .map((f) => f.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
    // BOM al principio para que Excel abra los acentos bien.
    const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `pago-supervisores-${mes}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [conSupervisor, sinSupervisor, totales, mes]);

  const mesesDisponibles = useMemo(() => {
    const ahora = mesCaracas();
    const [a, m] = ahora.split("-").map(Number);
    const out: string[] = [];
    for (let i = 0; i < 6; i++) {
      const d = new Date(Date.UTC(a, m - 1 - i, 1));
      out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
    }
    return out;
  }, []);

  if (cargando) {
    return (
      <div className="flex items-center gap-2 text-slate-500 py-10 justify-center">
        <Loader2 className="w-4 h-4 animate-spin" /> Calculando pagos…
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="overline">Pago a supervisores</span>
          <h2 className="text-xl font-black text-slate-800 mt-0.5">{etiquetaMes(mes)}</h2>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={mes}
            onChange={(e) => setMes(e.target.value)}
            className="text-sm rounded-xl border border-slate-200 bg-white px-3 py-2"
            aria-label="Mes"
          >
            {mesesDisponibles.map((m) => (
              <option key={m} value={m}>{etiquetaMes(m)}</option>
            ))}
          </select>
          <button
            onClick={exportar}
            className="flex items-center gap-1.5 text-sm rounded-xl border border-slate-200 bg-white px-3 py-2 hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 text-sm rounded-xl bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-px" /> {error}
        </div>
      )}

      <div className="rounded-2xl bg-slate-900 text-white p-5">
        <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider text-slate-400">
          <Wallet className="w-3.5 h-3.5" /> Total a pagar · {etiquetaMes(mes)}
        </div>
        <div className="text-4xl font-black font-mono mt-1">{usd(totales.pago)}</div>
        <div className="flex flex-wrap gap-x-5 gap-y-1 mt-3 text-xs text-slate-300">
          <span><Users className="w-3 h-3 inline mr-1" />{totales.personas} agentes</span>
          <span>{h(totales.horas)} horas aprobadas</span>
          <span>{h(totales.resi)}h residencial × $0.30</span>
          <span>{h(totales.comer)}h comercial × $0.70</span>
        </div>
      </div>


      {conSupervisor.length === 0 ? (
        <p className="text-sm text-slate-500 py-6 text-center">
          No hay horas aprobadas para {etiquetaMes(mes)}.
        </p>
      ) : (
        <div className="space-y-2">
          {conSupervisor.map((s) => {
            const abiertoAhora = abierto === s.supervisor;
            const filas = detalle[s.supervisor];
            const Icono = abiertoAhora ? ChevronDown : ChevronRight;
            return (
              <div key={s.supervisor} className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                <button
                  onClick={() => toggle(s.supervisor)}
                  className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-slate-50"
                  aria-expanded={abiertoAhora}
                >
                  <Icono className="w-4 h-4 text-slate-400 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-slate-800 truncate">{s.supervisor}</div>
                    <div className="text-[11px] text-slate-500">
                      {s.personas} agentes · {h(s.horas_total)}h · {h(s.horas_residencial)}h resi · {h(s.horas_comercial)}h comer
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-black font-mono text-slate-900">{usd(s.pago_total)}</div>
                    <div className="text-[10px] text-slate-400">
                      {usd(s.pago_residencial)} + {usd(s.pago_comercial)}
                    </div>
                  </div>
                </button>

                {abiertoAhora && (
                  <div className="border-t border-slate-100 px-4 py-3 bg-slate-50/50">
                    {cargandoDetalle === s.supervisor ? (
                      <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Cargando desglose…
                      </div>
                    ) : filas && filas.length ? (
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="text-slate-400 text-[10px] uppercase tracking-wider">
                            <th className="text-left font-bold pb-1">Agente</th>
                            <th className="text-left font-bold pb-1 w-24">Línea</th>
                            <th className="text-right font-bold pb-1 w-20">Horas</th>
                            <th className="text-right font-bold pb-1 w-14">$/h</th>
                            <th className="text-right font-bold pb-1 w-24">Pago</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filas.map((f) => (
                            <tr key={f.nombre} className="border-t border-slate-100">
                              <td className="py-1 pr-2 text-slate-700 truncate max-w-[240px]">{f.nombre}</td>
                              <td className="py-1 pr-2">
                                <span
                                  className={
                                    f.linea === "comercial"
                                      ? "text-amber-700 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5 text-[10px] font-bold"
                                      : "text-slate-500 bg-slate-100 border border-slate-200 rounded px-1.5 py-0.5 text-[10px] font-bold"
                                  }
                                >
                                  {f.linea}
                                </span>
                              </td>
                              <td className="py-1 text-right font-mono text-slate-700">{h(f.horas)}</td>
                              <td className="py-1 text-right font-mono text-slate-400">{usd(Number(f.usd_por_hora))}</td>
                              <td className="py-1 text-right font-mono font-bold text-slate-900">{usd(f.pago)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <p className="text-xs text-slate-500 py-2">Sin agentes.</p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {sinSupervisor && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <div className="font-bold text-amber-900 text-sm">
                {sinSupervisor.personas} agentes sin supervisor asignado
              </div>
              <div className="text-xs text-amber-800 mt-0.5">
                {h(sinSupervisor.horas_total)} horas aprobadas que hoy no se le pagan a
                nadie ({usd(sinSupervisor.pago_total)}). No se prorratean: asignales un
                supervisor y entran en su pago.
              </div>
            </div>
          </div>
        </div>
      )}

      <p className="text-[11px] text-slate-400 leading-relaxed">
        Las horas son las <b>aprobadas por QC</b> verificadas contra la RPC de
        EmpowerLink, no la producción: lo aprobado es lo que genera el derecho a
        cobrar. El corte de la línea comercial (125.49h) coincide con lo que
        reporta la plataforma.
      </p>
    </div>
  );
}

  // El total excluye "Sin supervisor": esas horas no van a ningun supervisor,
  // asi que sumarlas seria inventar un pago.