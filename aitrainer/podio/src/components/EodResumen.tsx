import { useEffect, useMemo, useState } from "react";
import { FileCheck2, CalendarDays, Info, CheckCircle2, RefreshCw } from "lucide-react";
import { EodQaSummary, EodSemanaDia, EodSnapshot, EquipoMember } from "../types";
import { fetchEodFromSupabase, fetchEodRangoFromSupabase } from "../supabase";
import { conciliarMes, fechaCaracas } from "../utils/conciliacion";
import { mesActivo } from "../utils/periodo";
import { getTierMeta } from "../utils/tiers";
import { fechaCorta } from "../utils/racha";

function fmt1(n: number): string {
  return (Number.isFinite(n) ? n : 0).toFixed(1);
}

function pct(part: number, goal: number): number {
  if (!goal || goal <= 0) return 0;
  return Math.max(0, Math.min(100, (part / goal) * 100));
}

function num(v: unknown): number {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
}

/** Horas de una ventana separadas por estado de Minute (aprobado/pendiente/rechazado). */
interface SplitHours {
  approved: number;
  pending: number;
  rejected: number;
  produced: number;
}

/**
 * La ventana que guarda el EoD trae minutos grabados y, desde la API de Minute,
 * el desglose por estado (`approvedMinutes`, `pendingMinutes`, `rejectedMinutes`).
 * `produced` = aprobadas + pendientes, que es lo mismo que grabadas - rechazadas.
 * Para snapshots viejos sin desglose se cae a grabadas - rechazadas.
 */
function splitHours(summary: EodQaSummary | undefined, fallbackMinutes = 0): SplitHours {
  const rawMin = summary ? num(summary.minutes) : fallbackMinutes;
  const rejMin = num(summary?.rejectedMinutes);
  const hasApproved = !!summary && Number.isFinite(Number(summary.approvedMinutes));
  const hasPending = !!summary && Number.isFinite(Number(summary.pendingMinutes));

  const approvedMin = hasApproved
    ? num(summary?.approvedMinutes)
    : Math.max(0, rawMin - rejMin);
  const pendingMin = hasPending
    ? num(summary?.pendingMinutes)
    : Math.max(0, rawMin - rejMin - approvedMin);

  const approved = approvedMin / 60;
  const pending = pendingMin / 60;
  const rejected = rejMin / 60;

  return {
    approved,
    pending,
    rejected,
    produced: Math.max(0, approved + pending),
  };
}

function Ring({ value }: { value: number }) {
  const r = 15;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - Math.min(100, Math.max(0, value)) / 100);
  return (
    <div className="relative w-10 h-10 shrink-0">
      <svg viewBox="0 0 40 40" className="w-10 h-10 -rotate-90">
        <circle cx="20" cy="20" r={r} fill="none" stroke="#e2e8f0" strokeWidth="4" />
        <circle
          cx="20"
          cy="20"
          r={r}
          fill="none"
          stroke="#10b981"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[9px] font-black text-emerald-600">
        {Math.round(value)}%
      </span>
    </div>
  );
}

function MiniBar({ value, gradient }: { value: number; gradient: string }) {
  return (
    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
      <div
        className={`h-full rounded-full bg-gradient-to-r ${gradient}`}
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}

function CardLabel({ label, color }: { label: string; color: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest text-slate-400">
      <span className={`w-1.5 h-1.5 rounded-full ${color}`} />
      {label}
    </span>
  );
}

function StateRow({
  color,
  label,
  hours,
  videos,
}: {
  color: string;
  label: string;
  hours: number;
  videos: number;
}) {
  return (
    <div className="flex items-center justify-between gap-2 text-[10px] font-bold">
      <span className="inline-flex items-center gap-1.5 text-slate-500">
        <span className={`w-1.5 h-1.5 rounded-full ${color}`} />
        {label}
      </span>
      <span className="font-mono text-slate-700 tabular-nums">
        {fmt1(hours)}h
        {videos > 0 && (
          <span className="text-slate-400 font-semibold"> · {videos} vid</span>
        )}
      </span>
    </div>
  );
}

function VideoChip({
  color,
  label,
  value,
}: {
  color: string;
  label: string;
  value: number;
}) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-1 text-[9px] font-bold text-slate-500">
      <span className={`w-1.5 h-1.5 rounded-full ${color}`} />
      {label} <span className="font-mono font-black text-slate-700">{value}</span>
    </span>
  );
}

const PANEL_CLASS =
  "rounded-3xl bg-white border border-blue-100 p-5 shadow-[0_4px_24px_-10px_rgba(2,132,199,0.1)] space-y-4";

function Bucket({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "emerald" | "amber" | "sky";
}) {
  const estilos = {
    emerald: "bg-white border-emerald-100 text-emerald-600",
    amber: "bg-amber-50/80 border-amber-200 text-amber-600",
    sky: "bg-sky-50/80 border-sky-200 text-sky-600",
  }[tone];
  const valor = {
    emerald: "text-slate-900",
    amber: "text-amber-800",
    sky: "text-sky-800",
  }[tone];
  return (
    <div className={`rounded-xl border px-2 py-2 text-center ${estilos}`}>
      <p className="text-[8px] font-black uppercase tracking-wide">{label}</p>
      <p className={`text-[15px] font-black font-mono mt-0.5 ${valor}`}>
        {fmt1(value)}
        <span className="text-[9px] text-slate-400 ml-0.5">h</span>
      </p>
    </div>
  );
}

function PanelHeader() {
  return (
    <div className="flex items-start gap-2.5">
      <div className="p-2.5 rounded-2xl bg-sky-50 border border-sky-100 text-sky-600 shrink-0">
        <FileCheck2 className="w-4 h-4" />
      </div>
      <div className="min-w-0">
        <h3 className="text-sm font-black text-slate-900">Reportes diarios (EoD)</h3>
        <p className="text-[10px] text-slate-400 font-semibold">
          Aprobado · pendiente · rechazado (API de Minute)
        </p>
      </div>
    </div>
  );
}

export default function EodResumen({ member }: { member: EquipoMember }) {
  const [data, setData] = useState<EodSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const emailsKey = [member.email, ...(member.emails ?? [])]
    .filter((e): e is string => typeof e === "string" && e.trim().length > 0)
    .map((e) => e.trim().toLowerCase())
    .join("|");

  useEffect(() => {
    let cancel = false;
    const emails = emailsKey ? emailsKey.split("|") : [];
    setLoading(true);
    setError(false);
    fetchEodFromSupabase(member.nombre, emails)
      .then((snap) => {
        if (!cancel) setData(snap);
      })
      .catch(() => {
        if (!cancel) {
          setData(null);
          setError(true);
        }
      })
      .finally(() => {
        if (!cancel) setLoading(false);
      });
    return () => {
      cancel = true;
    };
  }, [member.nombre, emailsKey]);

  // Días del mes del EoD (la misma RPC del semanario, con rango mensual). Es la
  // otra mitad del libro mayor: sin esto el mes solo podría mostrar EmpowerLink.
  const rangoMes = useMemo(() => mesActivo(), []);
  const [eodMes, setEodMes] = useState<EodSemanaDia[]>([]);
  useEffect(() => {
    let cancel = false;
    const emails = emailsKey ? emailsKey.split("|") : [];
    fetchEodRangoFromSupabase(
      member.nombre,
      emails,
      rangoMes.desde,
      rangoMes.hasta
    )
      .then((dias) => {
        if (!cancel) setEodMes(dias);
      })
      .catch(() => {
        if (!cancel) setEodMes([]);
      });
    return () => {
      cancel = true;
    };
  }, [member.nombre, emailsKey, rangoMes.desde, rangoMes.hasta]);

  const metaMes = useMemo(
    () =>
      num(data?.goals?.monthly) ||
      getTierMeta(member.tier ?? 1).metaHoras ||
      100,
    [data, member.tier]
  );

  const conc = useMemo(
    () =>
      conciliarMes({
        mes: rangoMes.mes,
        hoy: rangoMes.hoy,
        dias: member.diasMes ?? [],
        eod: eodMes,
        // Mientras el día esté en la semana en curso, el EoD puede completar lo
        // que EmpowerLink aún no captura. En días cerrados manda EmpowerLink.
        desdeProvisional: member.racha?.semana?.inicio,
        manual: member.ajusteManual ?? null,
        t1AprobadoMes:
          member.racha?.mesConDatos && member.racha.horasMesAprobadas != null
            ? member.racha.horasMesAprobadas
            : null,
        meta: metaMes,
      }),
    [
      member.diasMes,
      member.ajusteManual,
      member.racha?.semana?.inicio,
      member.racha?.mesConDatos,
      member.racha?.horasMesAprobadas,
      eodMes,
      rangoMes,
      metaMes,
    ]
  );

  if (loading) {
    return (
      <section className={`${PANEL_CLASS} animate-pulse`}>
        <PanelHeader />
        <div className="h-9 rounded-2xl bg-slate-100" />
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
          {[0, 1].map((i) => (
            <div key={i} className="h-32 rounded-2xl bg-slate-100" />
          ))}
        </div>
      </section>
    );
  }

  if (error || !data) {
    return (
      <section className={PANEL_CLASS}>
        <PanelHeader />
        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-5 text-center space-y-1">
          <p className="text-xs font-bold text-slate-600">
            {error
              ? "No se pudieron cargar los reportes EoD"
              : "Aún no hay reportes EoD"}
          </p>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            {error
              ? "Revisa la conexión con Supabase y vuelve a cargar la ficha."
              : "Los reportes se registran al finalizar la jornada en el panel EoD."}
          </p>
          {!error && (
            <a
              href="/aitrainer/eod/"
              className="inline-block mt-1 text-[11px] font-bold text-blue-700 hover:text-blue-900"
            >
              Ir al panel EoD
            </a>
          )}
        </div>
      </section>
    );
  }

  const qa = data.datos_qa ?? null;

  const day = splitHours(qa?.daily, num(data.minutos_grabados));
  const hayEodHoy = data ? data.fecha === fechaCaracas() : false;
  const week = splitHours(qa?.weekly);
  // El "mes" de Minute se conserva solo para las rechazadas, que la
  // conciliación no reconstruye. El total del mes ya NO sale de aquí.
  const monthMinute = splitHours(qa?.monthly);

  const dayVideoChips = {
    approved: num(qa?.daily?.approvedVideos),
    pending: num(qa?.daily?.pendingVideos),
  };
  const hayVideosHoy = dayVideoChips.approved + dayVideoChips.pending > 0;

  const goals = data.goals;
  const dailyGoal = num(goals?.daily) || 5;
  const weeklyGoal = num(goals?.weekly) || 25;

  const hoyPct = pct(day.produced, dailyGoal);
  const semanaPct = pct(week.produced, weeklyGoal);

  // Segmentos de la barra contra la meta: confirmado + QC + por sincronizar.
  const barConfirmado = pct(conc.confirmado, conc.meta);
  const barQc = pct(conc.enQc, conc.meta);
  const barPendiente = pct(conc.porSincronizar, conc.meta);
  const diasPendientes = conc.filas.filter((f) => f.porSincronizar > 0.05).slice(-8);

  return (
    <section className={PANEL_CLASS}>
      <PanelHeader />

      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
        {/* HOY */}
        <div className="rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-50 p-3.5">
          <CardLabel label="Hoy" color="bg-emerald-400" />
          <div className="mt-2 flex items-end justify-between gap-2">
            <div className="min-w-0">
              {!hayEodHoy ? (
                <div className="text-[26px] leading-none font-black font-mono text-slate-400">
                  —
                </div>
              ) : (
                <div className="text-[26px] leading-none font-black font-mono text-slate-900">
                  {fmt1(day.produced)}
                  <span className="text-xs font-bold text-slate-400 ml-0.5">h</span>
                </div>
              )}
              <div className="text-[10px] font-semibold text-slate-500 mt-1">
                Declaradas hoy
              </div>
              {!hayEodHoy && (
                <div className="text-[9px] font-bold text-rose-600 mt-1">
                  aun no haz marcado finalizacion de jornada de hoy
                </div>
              )}
            </div>
            <div className="flex flex-col items-center shrink-0">
              {!hayEodHoy ? (
                <span className="text-[8px] font-bold text-slate-400 mt-0.5">
                  sin datos
                </span>
              ) : (
                <>
                  <Ring value={hoyPct} />
                  <span className="text-[8px] font-bold text-slate-400 mt-0.5">
                    de meta
                  </span>
                </>
              )}
            </div>
          </div>
          {!hayEodHoy ? null : (
            <div className="mt-3 space-y-1.5">
              <div className="flex items-center justify-between text-[9px] font-bold text-slate-400">
                <span>Meta: {dailyGoal.toFixed(1)}h</span>
                <span>{Math.round(hoyPct)}%</span>
              </div>
              <MiniBar value={hoyPct} gradient="from-emerald-400 to-emerald-500" />
              {hayVideosHoy && (
                <div className="flex flex-wrap gap-1 pt-1">
                  <VideoChip
                    color="bg-emerald-400"
                    label="Aprobados"
                    value={dayVideoChips.approved}
                  />
                  <VideoChip
                    color="bg-amber-400"
                    label="Pendientes"
                    value={dayVideoChips.pending}
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* ESTA SEMANA */}
        <div className="rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-50 p-3.5">
          <CardLabel label="Esta semana (Minute)" color="bg-blue-400" />
          <div className="mt-2">
            <div className="text-[26px] leading-none font-black font-mono text-slate-900">
              {fmt1(week.produced)}
              <span className="text-xs font-bold text-slate-400 ml-0.5">h</span>
            </div>
            <div className="text-[10px] font-semibold text-slate-500 mt-1">
              Producidas · solo Tier 1
            </div>
          </div>
          <div className="mt-3 space-y-1.5">
            <div className="flex items-center justify-between text-[9px] font-bold text-slate-400">
              <span>Meta: {weeklyGoal.toFixed(0)}h</span>
              <span>{Math.round(semanaPct)}%</span>
            </div>
            <MiniBar value={semanaPct} gradient="from-blue-400 to-sky-500" />
            <div className="space-y-1 pt-1.5 border-t border-slate-100">
              <StateRow
                color="bg-emerald-400"
                label="Aprobadas"
                hours={week.approved}
                videos={num(qa?.weekly?.approvedVideos)}
              />
              <StateRow
                color="bg-rose-400"
                label="Rechazadas"
                hours={week.rejected}
                videos={num(qa?.weekly?.rejectedVideos)}
              />
              <StateRow
                color="bg-amber-400"
                label="Pendientes"
                hours={week.pending}
                videos={num(qa?.weekly?.pendingVideos)}
              />
            </div>
          </div>
        </div>
      </div>

      {/* ================= CONCILIACIÓN DEL MES =================
          Una sola cifra por día: aprobado de EmpowerLink (T1 + T2) + ajuste
          manual; el EoD solo aporta la diferencia que EmpowerLink no captura. */}
      <div className="rounded-2xl border border-sky-100 bg-gradient-to-b from-sky-50/70 to-white p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest text-sky-600">
            <CalendarDays className="w-3 h-3" /> Conciliación del mes
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[8px] font-black uppercase tracking-wide ${
              conc.consolidado
                ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                : "bg-amber-50 border-amber-200 text-amber-700"
            }`}
            title={
              conc.consolidado
                ? "Todos los días tienen dato y las fuentes están al día"
                : "Hay días sin dato o fuentes atrasadas: la cifra es el mejor cálculo disponible"
            }
          >
            {conc.consolidado ? (
              <CheckCircle2 className="w-2.5 h-2.5" />
            ) : (
              <RefreshCw className="w-2.5 h-2.5" />
            )}
            {conc.consolidado ? "Consolidado" : "Provisional"}
          </span>
        </div>

        <div className="mt-2 flex items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[26px] leading-none font-black font-mono text-slate-900">
              {fmt1(conc.totalEsperado)}
              <span className="text-xs font-bold text-slate-400 ml-0.5">h</span>
            </div>
            <div className="text-[10px] font-semibold text-slate-500 mt-1">
              Total esperado del mes
            </div>
          </div>
          <div className="text-right">
            <div className="text-[15px] leading-none font-black font-mono text-emerald-700">
              {fmt1(conc.confirmado)}h
            </div>
            <div className="text-[9px] font-bold text-slate-400 mt-1">
              confirmadas
            </div>
          </div>
        </div>

        <div className="mt-3">
          <div className="flex items-center justify-between text-[9px] font-bold text-slate-400">
            <span>
              Meta mensual: <span className="font-mono text-slate-600">{fmt1(conc.meta)}h</span>
            </span>
            <span className="font-mono">
              {Math.round(conc.pctConfirmado)}% conf. · {Math.round(conc.pctEsperado)}% esp.
            </span>
          </div>
          <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-100 flex">
            <div className="bg-emerald-500" style={{ width: `${barConfirmado}%` }} />
            <div className="bg-amber-400" style={{ width: `${barQc}%` }} />
            <div className="bg-sky-400" style={{ width: `${barPendiente}%` }} />
          </div>
        </div>

        <div className="mt-2.5 grid grid-cols-3 gap-1.5 items-stretch">
          <Bucket label="Aprobadas" value={conc.confirmado} tone="emerald" />
          <Bucket label="En QC" value={conc.enQc} tone="amber" />
          <Bucket label="Por sincronizar" value={conc.porSincronizar} tone="sky" />
        </div>

        {member.horasFuentes && (
          <p className="mt-1.5 text-[8.5px] font-bold text-slate-500 text-center font-mono">
            EmpowerLink {fmt1(member.horasFuentes.empowerlink)}h · TTAI{" "}
            {fmt1(member.horasFuentes.ttai.aprobadas)}h · FieldMotion{" "}
            {fmt1(member.horasFuentes.fieldmotion.aprobadas)}h
            {Math.abs(member.horasFuentes.tier2Api) > 0.0001
              ? ` · TTAI T2 ${fmt1(member.horasFuentes.tier2Api)}h`
              : ""}
          </p>
        )}

        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[9.5px] font-bold">
          <span className="text-slate-400">
            EmpowerLink:{" "}
            <span className="font-mono text-slate-600">
              {conc.ultimaFechaEl ?? "sin datos"}
            </span>
          </span>
          <span className="text-slate-400">
            EoD:{" "}
            <span className="font-mono text-slate-600">
              {conc.ultimaFechaEod ?? "sin datos"}
            </span>
          </span>
          <span className="text-slate-400">
            Rechazadas (Minute):{" "}
            <span className="font-mono text-rose-500">{fmt1(monthMinute.rejected)}h</span>
          </span>
        </div>

        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[9px] font-bold text-slate-500">
          <span>
            Confirmado + por sincronizar:{" "}
            <span className="font-mono text-slate-700">
              {fmt1(conc.confirmado + conc.porSincronizar)}h
            </span>
          </span>
          <span>
            En QC:{" "}
            <span className="font-mono text-amber-700">
              {fmt1(conc.enQc)}h
            </span>
            <span className="text-slate-400">
              {" "}
              (T1 {fmt1(conc.enQcT1)} · T2 {fmt1(conc.enQcT2)})
            </span>
          </span>
        </div>

        {conc.manual !== 0 && (
          <p className="mt-1.5 text-[9px] font-bold text-slate-500">
            Incluye ajuste manual de{" "}
            <span className="font-mono text-slate-700">
              {conc.manual > 0 ? "+" : ""}
              {fmt1(conc.manual)}h
            </span>
            {conc.manualConcepto ? ` (${conc.manualConcepto})` : ""}.
          </p>
        )}

        {diasPendientes.length > 0 && (
          <div className="mt-2">
            <p className="text-[8.5px] font-black uppercase tracking-wide text-sky-600">
              Días declarados sin capturar
            </p>
            <div className="mt-1 flex flex-wrap gap-1">
              {diasPendientes.map((f) => (
                <span
                  key={f.fecha}
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[9px] font-bold text-sky-800"
                  title={`EoD ${fmt1(f.eodValidas)}h · EmpowerLink Tier 1 ${fmt1(f.t1Producidas)}h`}
                >
                  <span className="text-sky-500">{fechaCorta(f.fecha)}</span>
                  <span className="font-mono">+{fmt1(f.porSincronizar)}h</span>
                </span>
              ))}
            </div>
          </div>
        )}

        {conc.alertas.length > 0 && (
          <div className="mt-2 space-y-1">
            {conc.alertas.slice(0, 3).map((a, i) => (
              <p
                key={i}
                className="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[9px] font-bold leading-snug text-amber-800"
              >
                <Info className="w-3 h-3 shrink-0 mt-px" />
                <span>{a}</span>
              </p>
            ))}
          </div>
        )}

        <div className="mt-2 flex items-start gap-1.5 text-[9px] leading-snug text-slate-400 font-medium">
          <Info className="w-3 h-3 shrink-0 mt-px" />
          <span>
            Cada día se cuenta <span className="font-bold text-slate-600">una sola vez</span>:
            se toma lo aprobado en EmpowerLink + TTAI + FieldMotion y solo se añade la{" "}
            <span className="font-bold text-sky-500">diferencia</span> que el EoD declaró y
            EmpowerLink aún no captura. Lo que está en QC o pendiente se muestra aparte; nunca se
            suma dos veces. El EoD solo describe EmpowerLink (Minute), por eso no se compara contra
            las horas de TTAI ni FieldMotion.
          </span>
        </div>
      </div>
    </section>
  );
}
