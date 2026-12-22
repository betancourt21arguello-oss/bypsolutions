import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { mensajeDeError } from '../lib/utils';
import {
  AlertCircle,
  Briefcase,
  Building2,
  Coins,
  Handshake,
  Loader2,
  Search,
  Users,
  Wallet,
} from 'lucide-react';
import {
  COMISION_COMERCIAL,
  COMISION_RECLUTADOR_COMERCIAL,
  COMISION_RECLUTADOR_RESIDENCIAL,
  COMISION_RESIDENCIAL,
  pagosPorEmpresa,
  pagosReclutadores,
  pagoSupervisor,
  sumarHorasAsesores,
  totalFinanzas,
  mesCaracas,
  type FilaEmpresaEod,
  type FilaReclutadorRpc,
  type PagoEmpresa,
  type PagoReclutador,
} from '../lib/finanzas';
import { fetchPagosDelMes, type PagoAgente } from '../lib/podioPago';

/** Fila de supervisores: comisiones EXACTAMENTE como las ve su portal. */
interface FilaSupervisor {
  nombre: string;
  resHoras: number;
  resMonto: number;
  comHoras: number;
  comMonto: number;
  total: number;
}

const usd = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);
const hrs = (n: number) => `${n.toFixed(2)} h`;

/** Pago de todos los supervisores del mes: RPC de comisiones + asesores. */
async function cargarSupervisores(mes: string): Promise<FilaSupervisor[]> {
  const [anio, numMes] = mes.split('-').map(Number);
  const { data: recs, error } = await supabase
    .from('recruiters')
    .select('id, full_name')
    .eq('role', 'supervisor')
    .order('full_name', { ascending: true });
  if (error) throw error;

  return Promise.all(
    ((recs || []) as { id: string; full_name: string }[]).map(async (r) => {
      const [com, ases] = await Promise.all([
        supabase.rpc('get_comisiones_supervisor', {
          p_supervisor_id: r.id,
          p_anio: anio,
          p_mes: numMes,
        }),
        supabase.rpc('get_podio_comercios_asignados', { p_supervisor_id: r.id }),
      ]);
      if (com.error) throw com.error;
      if (ases.error) throw ases.error;
      const filas = (com.data || []) as { linea: string; horas_total: number; pago: number }[];
      const res = filas.find((f) => f.linea === 'residencial');
      const resHoras = Number(res?.horas_total) || 0;
      const resPago = Number(res?.pago) || 0;
      const comHoras = sumarHorasAsesores((ases.data || []) as { horas_mes?: number | null }[]);
      const p = pagoSupervisor({ resHoras, resPago, comHoras });
      return { nombre: r.full_name, resHoras, resMonto: p.resMonto, comHoras, comMonto: p.comMonto, total: p.total };
    })
  );
}

/** Comisiones de reclutadores: horas del mes de sus referidos × $0.20 / $0.50. */
async function cargarReclutadores(mes: string): Promise<PagoReclutador[]> {
  const { data, error } = await supabase.rpc('get_reclutadores_comisiones', {
    p_mes: `${mes}-01`,
    p_recruiter_id: null,
  });
  if (error) throw error;
  return pagosReclutadores((data || []) as FilaReclutadorRpc[]);
}

/** Horas válidas del mes por empresa (RPC de la app empresas) × $3/h. */
async function cargarEmpresas(mes: string): Promise<PagoEmpresa[]> {
  const [anio, numMes] = mes.split('-').map(Number);
  const ultimoDia = new Date(Date.UTC(anio, numMes, 0)).getUTCDate();
  const { data, error } = await supabase.rpc('get_empresas_eod', {
    p_desde: `${mes}-01`,
    p_hasta: `${mes}-${String(ultimoDia).padStart(2, '0')}`,
  });
  if (error) throw error;
  return pagosPorEmpresa((data || []) as FilaEmpresaEod[]);
}

const ETIQUETA_TIER = (a: PagoAgente) =>
  a.tier === 2
    ? a.rango === 'elite'
      ? 'T2 Elite'
      : a.rango === 'pro'
      ? 'T2 Pro'
      : 'Tier 2'
    : a.tier === 0
    ? 'Tier 0'
    : 'Tier 1';

function Card({
  titulo,
  icono,
  fuente,
  total,
  totalLabel = 'Total a pagar',
  children,
}: {
  titulo: string;
  icono: React.ReactNode;
  fuente: string;
  total: number;
  totalLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-6 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-rose-600 shadow-xs">
            {icono}
          </span>
          <div>
            <h2 className="text-sm font-bold text-slate-800">{titulo}</h2>
            <p className="text-[11px] text-slate-500">{fuente}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            {totalLabel}
          </p>
          <p className="text-lg font-black font-mono text-emerald-700">{usd(total)}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

/**
 * FINANZAS — nómina del mes en una sola vista:
 *   · Agentes     → motor del podio (tarifas, ajustes, topes, referidos).
 *   · Supervisores→ idéntico a lo que ve cada supervisor en su portal.
 *   · Empresas    → horas válidas × $3 (app aitrainer/empresas).
 */
export default function FinanzasPanel() {
  const mes = useMemo(() => mesCaracas(), []);
  const [agentes, setAgentes] = useState<PagoAgente[]>([]);
  const [supervisores, setSupervisores] = useState<FilaSupervisor[]>([]);
  const [reclutadores, setReclutadores] = useState<PagoReclutador[]>([]);
  const [empresas, setEmpresas] = useState<PagoEmpresa[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [busqueda, setBusqueda] = useState('');

  useEffect(() => {
    let cancel = false;
    setCargando(true);
    setError('');
    Promise.all([
      fetchPagosDelMes(mes),
      cargarSupervisores(mes),
      cargarReclutadores(mes),
      cargarEmpresas(mes),
    ])
      .then(([ags, sups, recls, emps]) => {
        if (cancel) return;
        setAgentes(ags);
        setSupervisores(sups);
        setReclutadores(recls);
        setEmpresas(emps);
      })
      .catch((e: unknown) => {
        if (cancel) return;
        setError(mensajeDeError(e, 'Error al cargar finanzas'));
      })
      .finally(() => {
        if (!cancel) setCargando(false);
      });
    return () => {
      cancel = true;
    };
  }, [mes]);

  const agentesVisibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return agentes;
    return agentes.filter((a) => a.nombre.toLowerCase().includes(q));
  }, [agentes, busqueda]);

  const totalAgentes = useMemo(
    () => Math.round(agentes.reduce((s, a) => s + a.total, 0) * 100) / 100,
    [agentes]
  );
  const totalSupervisores = useMemo(
    () => Math.round(supervisores.reduce((s, x) => s + x.total, 0) * 100) / 100,
    [supervisores]
  );
  const totalReclutadores = useMemo(
    () => Math.round(reclutadores.reduce((s, x) => s + x.total, 0) * 100) / 100,
    [reclutadores]
  );
  const totalEmpresas = useMemo(
    () => Math.round(empresas.reduce((s, x) => s + x.pago, 0) * 100) / 100,
    [empresas]
  );
  const granTotal = totalFinanzas(agentes, supervisores, empresas, reclutadores);

  if (cargando) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="text-center">
          <Loader2 className="mx-auto h-10 w-10 animate-spin text-rose-600" />
          <p className="mt-3 text-sm text-slate-500">Cargando nómina del mes...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
        <AlertCircle className="mx-auto h-10 w-10 text-rose-600" />
        <h2 className="mt-3 text-lg font-bold text-rose-800">Error</h2>
        <p className="mt-1 text-sm text-rose-700">{error}</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* ===== TOTAL GENERAL ===== */}
      <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-5 shadow-sm">
        <p className="text-[10px] font-black uppercase tracking-widest text-emerald-600">
          Total a pagar · mes {mes}
        </p>
        <p className="mt-1 text-3xl font-black font-mono text-emerald-800">{usd(granTotal)}</p>
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs font-semibold text-slate-600">
          <span>
            Agentes <span className="font-mono text-slate-800">{usd(totalAgentes)}</span>
          </span>
          <span>
            Supervisores <span className="font-mono text-slate-800">{usd(totalSupervisores)}</span>
          </span>
          <span>
            Reclutadores <span className="font-mono text-slate-800">{usd(totalReclutadores)}</span>
          </span>
          <span>
            Empresas <span className="font-mono text-slate-800">{usd(totalEmpresas)}</span>
          </span>
        </div>
      </div>

      {/* ===== AGENTES (PODIO) ===== */}
      <Card
        titulo="Agentes — según el podio"
        icono={<Users className="h-4 w-4" />}
        fuente="Mismo motor de tarifas del podio: tramos, ajustes y topes de pago especial incluidos"
        total={totalAgentes}
      >
        <div className="flex items-center justify-between gap-3 px-6 py-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar agente..."
              className="w-64 rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20"
            />
          </div>
          <p className="text-xs text-slate-500">
            <span className="font-semibold text-slate-700">{agentesVisibles.length}</span> de{' '}
            {agentes.length} agentes
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-6 py-2.5">Agente</th>
                <th className="px-3 py-2.5">Tier</th>
                <th className="px-3 py-2.5 text-right">Horas</th>
                <th className="px-3 py-2.5 text-right">Tarifa</th>
                <th className="px-3 py-2.5 text-right">Pago</th>
                <th className="px-3 py-2.5">Binance ID</th>
                <th className="px-3 py-2.5 text-right">Referidos</th>
                <th className="px-6 py-2.5 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {agentesVisibles.map((a) => (
                <tr key={a.nombre} className="hover:bg-slate-50/70">
                  <td className="px-6 py-2.5">
                    <span className="font-medium text-slate-800">{a.nombre}</span>
                    {a.pagoEspecial && (
                      <span
                        className="ml-2 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700"
                        title="Pago especial del mes: el techo del trato limita la tarifa"
                      >
                        especial
                      </span>
                    )}
                    {(a.ajusteDolares > 0 || a.ajusteHoras > 0) && (
                      <span className="ml-1.5 text-[10px] font-bold text-amber-600" title="Ajuste manual del mes">
                        +ajuste
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold text-slate-600">
                      {ETIQUETA_TIER(a)}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-slate-700">
                    {a.horas.toFixed(1)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-slate-500">
                    ${a.tarifa.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-800">
                    {usd(a.pago)}
                  </td>
                  <td className="px-3 py-2.5">
                    {a.binanceId ? (
                      <span className="font-mono text-xs text-slate-700">{a.binanceId}</span>
                    ) : (
                      <span className="text-xs font-bold text-rose-600">falta</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-slate-500">
                    {a.referidos > 0 ? usd(a.referidos) : '—'}
                  </td>
                  <td className="px-6 py-2.5 text-right font-mono font-black text-slate-900">
                    {usd(a.total)}
                  </td>
                </tr>
              ))}
              {agentesVisibles.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-6 py-10 text-center text-sm text-slate-400">
                    Sin resultados para "{busqueda}"
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 bg-slate-50 text-right font-mono">
                <td className="px-6 py-3 text-xs font-sans font-bold uppercase tracking-wide text-slate-500" colSpan={4}>
                  {agentes.length} agentes
                </td>
                <td className="px-3 py-3 text-sm font-black text-slate-800">
                  {usd(agentes.reduce((s, a) => s + a.pago, 0))}
                </td>
                <td className="px-3 py-3 text-xs font-sans text-slate-500">
                  {agentes.filter((a) => !a.binanceId).length > 0
                    ? `${agentes.filter((a) => !a.binanceId).length} sin ID`
                    : 'todos'}
                </td>
                <td className="px-3 py-3 text-sm font-black text-slate-600">
                  {usd(agentes.reduce((s, a) => s + a.referidos, 0))}
                </td>
                <td className="px-6 py-3 text-base font-black text-emerald-700">
                  {usd(totalAgentes)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>

      {/* ===== SUPERVISORES ===== */}
      <Card
        titulo="Supervisores — según su portal"
        icono={<Wallet className="h-4 w-4" />}
        fuente={`Residencial $${COMISION_RESIDENCIAL.toFixed(2)}/h (RPC de comisiones) · Comercial $${COMISION_COMERCIAL.toFixed(2)}/h sobre asesores asignados`}
        total={totalSupervisores}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-6 py-2.5">Supervisor</th>
                <th className="px-3 py-2.5 text-right">Residencial</th>
                <th className="px-3 py-2.5 text-right">Comercial</th>
                <th className="px-6 py-2.5 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {supervisores.map((s) => (
                <tr key={s.nombre} className="hover:bg-slate-50/70">
                  <td className="px-6 py-3 font-medium text-slate-800">{s.nombre}</td>
                  <td className="px-3 py-3 text-right">
                    <span className="block font-mono font-semibold text-slate-800">
                      {usd(s.resMonto)}
                    </span>
                    <span className="block text-[11px] font-mono text-slate-400">
                      {hrs(s.resHoras)} × ${COMISION_RESIDENCIAL.toFixed(2)}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-right">
                    <span className="block font-mono font-semibold text-slate-800">
                      {usd(s.comMonto)}
                    </span>
                    <span className="block text-[11px] font-mono text-slate-400">
                      {hrs(s.comHoras)} × ${COMISION_COMERCIAL.toFixed(2)}
                    </span>
                  </td>
                  <td className="px-6 py-3 text-right font-mono font-black text-slate-900">
                    {usd(s.total)}
                  </td>
                </tr>
              ))}
              {supervisores.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-6 py-10 text-center text-sm text-slate-400">
                    Sin supervisores registrados
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 bg-slate-50">
                <td className="px-6 py-3 text-xs font-bold uppercase tracking-wide text-slate-500">
                  {supervisores.length} supervisores
                </td>
                <td className="px-3 py-3 text-right font-mono text-sm font-black text-slate-700">
                  {usd(supervisores.reduce((s, x) => s + x.resMonto, 0))}
                </td>
                <td className="px-3 py-3 text-right font-mono text-sm font-black text-slate-700">
                  {usd(supervisores.reduce((s, x) => s + x.comMonto, 0))}
                </td>
                <td className="px-6 py-3 text-right font-mono text-base font-black text-emerald-700">
                  {usd(totalSupervisores)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>

      {/* ===== RECLUTADORES ===== */}
      <Card
        titulo="Reclutadores — según sus referidos"
        icono={<Handshake className="h-4 w-4" />}
        fuente={`Horas aprobadas del mes de sus referidos: residencial $${COMISION_RECLUTADOR_RESIDENCIAL.toFixed(2)}/h · comercial $${COMISION_RECLUTADOR_COMERCIAL.toFixed(2)}/h`}
        total={totalReclutadores}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-6 py-2.5">Reclutador</th>
                <th className="px-3 py-2.5">Referido</th>
                <th className="px-3 py-2.5 text-right">Residencial</th>
                <th className="px-3 py-2.5 text-right">Comercial</th>
                <th className="px-6 py-2.5 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reclutadores.map((r) =>
                r.referidos.map((ref, idx) => (
                  <tr key={`${r.nombre}-${ref.nombre}-${idx}`} className="hover:bg-slate-50/70">
                    {idx === 0 && (
                      <td
                        rowSpan={r.referidos.length}
                        className="px-6 py-2.5 align-top font-medium text-slate-800"
                      >
                        {r.nombre}
                        {r.referidos.length > 1 && (
                          <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">
                            {r.referidos.length} referidos
                          </span>
                        )}
                      </td>
                    )}
                    <td className="px-3 py-2.5 text-slate-700">{ref.nombre}</td>
                    <td className="px-3 py-2.5 text-right">
                      <span className="block font-mono font-semibold text-slate-800">
                        {usd(ref.resMonto)}
                      </span>
                      <span className="block text-[11px] font-mono text-slate-400">
                        {hrs(ref.resHoras)} × ${COMISION_RECLUTADOR_RESIDENCIAL.toFixed(2)}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <span className="block font-mono font-semibold text-slate-800">
                        {usd(ref.comMonto)}
                      </span>
                      <span className="block text-[11px] font-mono text-slate-400">
                        {hrs(ref.comHoras)} × ${COMISION_RECLUTADOR_COMERCIAL.toFixed(2)}
                      </span>
                    </td>
                    <td className="px-6 py-2.5 text-right font-mono font-black text-slate-900">
                      {usd(ref.total)}
                    </td>
                  </tr>
                ))
              )}
              {reclutadores.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-10 text-center text-sm text-slate-400">
                    Sin referidos de reclutadores este mes
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 bg-slate-50">
                <td
                  className="px-6 py-3 text-xs font-bold uppercase tracking-wide text-slate-500"
                  colSpan={2}
                >
                  {reclutadores.length} reclutadores ·{' '}
                  {reclutadores.reduce((s, r) => s + r.referidos.length, 0)} referidos
                </td>
                <td className="px-3 py-3 text-right font-mono text-sm font-black text-slate-700">
                  {usd(reclutadores.reduce((s, r) => s + r.resMonto, 0))}
                </td>
                <td className="px-3 py-3 text-right font-mono text-sm font-black text-slate-700">
                  {usd(reclutadores.reduce((s, r) => s + r.comMonto, 0))}
                </td>
                <td className="px-6 py-3 text-right font-mono text-base font-black text-emerald-700">
                  {usd(totalReclutadores)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>

      {/* ===== EMPRESAS ===== */}
      <Card
        titulo="Empresas — según el panel de empresas"
        icono={<Building2 className="h-4 w-4" />}
        fuente="Horas válidas del mes (grabadas − rechazadas) × $3/h — app aitrainer/empresas"
        total={totalEmpresas}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-6 py-2.5">Empresa</th>
                <th className="px-3 py-2.5 text-right">Horas válidas</th>
                <th className="px-3 py-2.5 text-right">Tarifa</th>
                <th className="px-6 py-2.5 text-right">Pago</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {empresas.map((e) => (
                <tr key={e.empresa} className="hover:bg-slate-50/70">
                  <td className="px-6 py-3">
                    <span className="flex items-center gap-2 font-medium text-slate-800">
                      <Briefcase className="h-3.5 w-3.5 text-slate-400" />
                      {e.empresa}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-slate-700">
                    {e.horas.toFixed(1)}
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-slate-500">$3.00</td>
                  <td className="px-6 py-3 text-right font-mono font-black text-slate-900">
                    {usd(e.pago)}
                  </td>
                </tr>
              ))}
              {empresas.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-6 py-10 text-center text-sm text-slate-400">
                    Sin horas de empresas este mes
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 bg-slate-50">
                <td className="px-6 py-3 text-xs font-bold uppercase tracking-wide text-slate-500">
                  {empresas.length} empresas
                </td>
                <td className="px-3 py-3 text-right font-mono text-sm font-black text-slate-700">
                  {hrs(empresas.reduce((s, x) => s + x.horas, 0))}
                </td>
                <td />
                <td className="px-6 py-3 text-right font-mono text-base font-black text-emerald-700">
                  {usd(totalEmpresas)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>

      <p className="flex items-start gap-1.5 pb-4 text-xs text-slate-400">
        <Coins className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Los pagos de agentes usan el motor del podio (una sola ley de tarifas); los de
        supervisores replican el cálculo de su portal; los de empresas usan el panel de
        empresas. Los bonos por referidos se muestran aparte y ya están incluidos en el
        total de cada agente.
      </p>
    </div>
  );
}
