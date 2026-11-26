import { useEffect, useState } from "react";
import { CheckCircle2, Clock, FileCheck2, Video } from "lucide-react";
import { EodSnapshot, EquipoMember } from "../types";
import { fetchEodFromSupabase } from "../supabase";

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

function formatReporte(fecha: string, createdAt?: string): string {
  if (!fecha) return "Sin reportes";
  const todayVE = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Caracas",
  }).format(new Date());

  let fechaLabel = fecha;
  if (fecha === todayVE) {
    fechaLabel = "Hoy";
  } else {
    const d = new Date(`${fecha}T12:00:00`);
    if (!Number.isNaN(d.getTime())) {
      fechaLabel = new Intl.DateTimeFormat("es-VE", {
        day: "2-digit",
        month: "short",
      }).format(d);
    }
  }

  if (!createdAt) return fechaLabel;
  const d = new Date(createdAt);
  if (Number.isNaN(d.getTime())) return fechaLabel;
  const time = new Intl.DateTimeFormat("es-VE", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "America/Caracas",
  }).format(d);
  return `${fechaLabel} ${time}`;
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

const PANEL_CLASS =
  "rounded-3xl bg-white border border-blue-100 p-5 shadow-[0_4px_24px_-10px_rgba(2,132,199,0.1)] space-y-4";

function PanelHeader() {
  return (
    <div className="flex items-start gap-2.5">
      <div className="p-2.5 rounded-2xl bg-sky-50 border border-sky-100 text-sky-600 shrink-0">
        <FileCheck2 className="w-4 h-4" />
      </div>
      <div className="min-w-0">
        <h3 className="text-sm font-black text-slate-900">Reportes diarios (EoD)</h3>
        <p className="text-[11px] text-slate-500 font-medium leading-snug">
          Declaración de fin de jornada vs. Minute · Horas aprobadas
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

  if (loading) {
    return (
      <section className={`${PANEL_CLASS} animate-pulse`}>
        <PanelHeader />
        <div className="h-9 rounded-2xl bg-slate-100" />
        <div className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-slate-100" />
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

  const qa = data.datos_qa;

  const dailyMinutes = qa?.daily ? num(qa.daily.minutes) : num(data.minutos_grabados);
  const weeklyMinutes = num(qa?.weekly?.minutes);
  const monthlyMinutes = num(qa?.monthly?.minutes);
  const dailyRejected = num(qa?.daily?.rejectedMinutes);
  const weeklyRejected = num(qa?.weekly?.rejectedMinutes);
  const monthlyRejected = num(qa?.monthly?.rejectedMinutes);

  const hoy = dailyMinutes / 60;
  const semana = weeklyMinutes / 60;
  const mes = monthlyMinutes / 60;
  const semanaNeta = Math.max(0, weeklyMinutes - weeklyRejected) / 60;
  const mesNeto = Math.max(0, monthlyMinutes - monthlyRejected) / 60;
  const hoyRej = dailyRejected / 60;
  const semanaRej = weeklyRejected / 60;
  const mesRej = monthlyRejected / 60;

  const monthlyVideos = qa?.monthly ? num(qa.monthly.videos) : num(data.videos_subidos);
  const monthlySessions = qa?.monthly
    ? num(qa.monthly.sessions)
    : num(data.sesiones_grabadas);

  const goals = data.goals;
  const dailyGoal = num(goals?.daily) || 5;
  const weeklyGoal = num(goals?.weekly) || 25;
  const monthlyGoal = goals?.usar_meta_personal
    ? num(goals?.monthly) || 101
    : (member.tier ?? 1) === 2
      ? 81
      : 100;

  const hoyPct = pct(hoy, dailyGoal);
  const semanaPct = pct(semanaNeta, weeklyGoal);
  const mesPct = pct(mesNeto, monthlyGoal);
  const reporte = formatReporte(data.fecha, data.created_at);

  return (
    <section className={PANEL_CLASS}>
      <PanelHeader />

      <div className="rounded-2xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <p className="text-[11px] font-semibold text-slate-600 truncate">
            Último reporte:{" "}
            <span className="text-slate-900">{reporte}</span>
            <span className="text-slate-400"> · Checkout EoD</span>
          </p>
        </div>
        <span className="inline-flex items-center gap-1 shrink-0 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[9px] font-black text-emerald-700">
          <CheckCircle2 className="w-3 h-3" /> Enviado
        </span>
      </div>

      <div className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-3">
        <div className="rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-50 p-3.5">
          <CardLabel label="Hoy" color="bg-emerald-400" />
          <div className="mt-2 flex items-end justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[26px] leading-none font-black font-mono text-slate-900">
                {fmt1(hoy)}
                <span className="text-xs font-bold text-slate-400 ml-0.5">h</span>
              </div>
              <div className="text-[10px] font-semibold text-slate-500 mt-1">
                Declaradas hoy
              </div>
            </div>
            <div className="flex flex-col items-center shrink-0">
              <Ring value={hoyPct} />
              <span className="text-[8px] font-bold text-slate-400 mt-0.5">
                de meta
              </span>
            </div>
          </div>
          <div className="mt-3 space-y-1.5">
            <div className="flex items-center justify-between text-[9px] font-bold text-slate-400">
              <span>Meta: {dailyGoal.toFixed(1)}h</span>
              <span>{Math.round(hoyPct)}%</span>
            </div>
            <MiniBar value={hoyPct} gradient="from-emerald-400 to-emerald-500" />
            <p className="text-[10px] font-semibold text-rose-500">
              Horas rechazadas: {fmt1(hoyRej)}h
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-50 p-3.5">
          <CardLabel label="Esta semana" color="bg-blue-400" />
          <div className="mt-2">
            <div className="text-[26px] leading-none font-black font-mono text-slate-900">
              {fmt1(semana)}
              <span className="text-xs font-bold text-slate-400 ml-0.5">h</span>
            </div>
            <div className="text-[10px] font-semibold text-slate-500 mt-1">
              Reportadas
            </div>
          </div>
          <div className="mt-3 space-y-1.5">
            <div className="flex items-center justify-between text-[9px] font-bold text-slate-400">
              <span>Meta: {weeklyGoal.toFixed(0)}h</span>
              <span>{Math.round(semanaPct)}%</span>
            </div>
            <MiniBar value={semanaPct} gradient="from-blue-400 to-sky-500" />
            <p className="text-[10px] font-semibold text-rose-500">
              Horas rechazadas: {fmt1(semanaRej)}h
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-50 p-3.5">
          <CardLabel label="Este mes" color="bg-violet-400" />
          <div className="mt-2">
            <div className="text-[26px] leading-none font-black font-mono text-slate-900">
              {fmt1(mes)}
              <span className="text-xs font-bold text-slate-400 ml-0.5">h</span>
            </div>
            <div className="text-[10px] font-semibold text-slate-500 mt-1 flex items-center gap-1 flex-wrap">
              <span>Reportadas</span>
              <span className="text-slate-300">·</span>
              <Video className="w-3 h-3 text-blue-400" />
              <span>{monthlyVideos} videos</span>
              <span className="text-slate-300">·</span>
              <span>{monthlySessions} sesiones</span>
            </div>
          </div>
          <div className="mt-3 space-y-1.5">
            <div className="flex items-center justify-between text-[9px] font-bold text-slate-400">
              <span>Meta: {monthlyGoal.toFixed(0)}h</span>
              <span>{Math.round(mesPct)}%</span>
            </div>
            <MiniBar value={mesPct} gradient="from-violet-400 to-indigo-500" />
            <p className="text-[10px] font-semibold text-rose-500">
              Rechazadas: {fmt1(mesRej)}h{" "}
              <span className="text-slate-400 font-bold">
                (Neto: {fmt1(mesNeto)}h)
              </span>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
