import { useEffect, useState } from "react";
import { X, Clock, CheckCircle2, User, Mail, Phone, Wallet, Shield, AlertTriangle } from "lucide-react";
import { supabase } from "../lib/supabaseClient";

interface AgentProfileModalProps {
  agentName: string;
  agentEmail?: string | null;
  onClose: () => void;
}

interface ProfileData {
  equipo: Record<string, any> | null;
  recruit: Record<string, any> | null;
  checkins: Array<Record<string, any>>;
  aliases: Array<Record<string, any>>;
}

function formatTimeVe(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("es-VE", {
      timeZone: "America/Caracas",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return "—";
  }
}

export function AgentProfileModal({ agentName, agentEmail, onClose }: AgentProfileModalProps) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<ProfileData>({
    equipo: null,
    recruit: null,
    checkins: [],
    aliases: [],
  });

  useEffect(() => {
    let alive = true;
    setLoading(true);
    (async () => {
      const [eqRes, recRes, chkRes, alRes] = await Promise.all([
        supabase
          .from("equipo_empowerlink")
          .select("*")
          .ilike("nombre", agentName)
          .order("origen", { ascending: false })
          .limit(1),
        agentEmail
          ? supabase.from("recruits").select("*").ilike("email", agentEmail).limit(1)
          : supabase.from("recruits").select("*").ilike("full_name", agentName).limit(1),
        supabase
          .from("app_daily_checkins")
          .select("*")
          .ilike("podio_agent", agentName)
          .order("fecha", { ascending: false })
          .limit(7),
        supabase
          .from("eod_agent_aliases")
          .select("*")
          .ilike("podio_agent", agentName)
          .limit(10),
      ]);
      if (!alive) return;
      setData({
        equipo: eqRes.data?.[0] || null,
        recruit: recRes.data?.[0] || null,
        checkins: chkRes.data || [],
        aliases: alRes.data || [],
      });
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [agentName, agentEmail]);

  const eq = data.equipo;
  const rec = data.recruit;
  const latest = data.checkins[0] || null;
  const allEmails = Array.from(
    new Set(
      [
        agentEmail,
        eq?.email,
        eq?.correo_institucional,
        rec?.email,
        ...data.aliases.map((a) => a.minute_email),
      ]
        .map((e) => String(e || "").trim().toLowerCase())
        .filter(Boolean),
    ),
  );
  const email = allEmails[0] || "—";
  const whatsapp = eq?.whatsapp || rec?.whatsapp || "—";
  const waDigits = String(whatsapp).replace(/\D/g, "");
  const binance = eq?.binance_id || "—";
  const cedula = rec?.id_number || "—";
  const estado = eq?.estado || (eq?.inactivados ? "inactivo" : "activo");
  const nivel = eq?.nivel || "—";
  const supervisor = eq?.supervisor || "—";
  const headmount = eq?.tiene_headmount ? "Sí" : "No";
  const referredBy = rec?.referred_by || eq?.fuente || "—";
  const startDateRaw = rec?.created_at || eq?.created_at || null;
  const startDate = startDateRaw
    ? new Intl.DateTimeFormat("es-VE", {
        timeZone: "America/Caracas",
        year: "numeric",
        month: "short",
        day: "numeric",
      }).format(new Date(startDateRaw))
    : "—";
  const location = [rec?.estado, rec?.municipio].filter(Boolean).join(" · ") || "—";
  const device = rec?.phone_model || rec?.detected_device_model || "—";
  const approvedHours = eq?.horas_aprobadas ?? "—";
  const rejectedHours = eq?.no_aprobadas ?? "—";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Perfil de ${agentName}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white dark:bg-white dark:text-slate-900">
                <User className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <h3 className="truncate text-sm font-bold text-slate-900 dark:text-white">
                  {agentName}
                </h3>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{email}</p>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="max-h-[75vh] space-y-4 overflow-y-auto px-5 py-4 text-xs">
          {loading ? (
            <div className="py-10 text-center text-slate-400">Cargando perfil…</div>
          ) : (
            <>
              {/* Quick pills */}
              <div className="flex flex-wrap gap-1.5">
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold capitalize text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  {estado}
                </span>
                <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold capitalize text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                  Nivel: {nivel}
                </span>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  HM: {headmount}
                </span>
              </div>

              {/* Core info grid */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    <Shield className="h-3 w-3" /> Supervisor
                  </div>
                  <div className="truncate font-semibold text-slate-900 dark:text-slate-100">
                    {supervisor}
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    <Wallet className="h-3 w-3" /> Binance ID
                  </div>
                  <div className="truncate font-semibold text-slate-900 dark:text-slate-100">
                    {binance}
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    <Phone className="h-3 w-3" /> Celular / WhatsApp
                  </div>
                  {waDigits ? (
                    <a
                      href={`https://wa.me/${waDigits}`}
                      target="_blank"
                      rel="noreferrer"
                      className="block truncate font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
                    >
                      {whatsapp}
                    </a>
                  ) : (
                    <div className="truncate font-semibold text-slate-900 dark:text-slate-100">—</div>
                  )}
                </div>
                <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    <User className="h-3 w-3" /> Cédula
                  </div>
                  <div className="truncate font-semibold text-slate-900 dark:text-slate-100">
                    {cedula}
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    <User className="h-3 w-3" /> Referido por
                  </div>
                  <div className="truncate font-semibold text-slate-900 dark:text-slate-100">
                    {referredBy}
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    <Clock className="h-3 w-3" /> Inició el
                  </div>
                  <div className="truncate font-semibold text-slate-900 dark:text-slate-100">
                    {startDate}
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    Ubicación
                  </div>
                  <div className="truncate font-semibold text-slate-900 dark:text-slate-100">
                    {location}
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    Equipo / Dispositivo
                  </div>
                  <div className="truncate font-semibold text-slate-900 dark:text-slate-100">
                    {device}
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    Horas aprob.
                  </div>
                  <div className="truncate font-semibold text-emerald-700 dark:text-emerald-400">
                    {approvedHours}
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    Horas no aprob.
                  </div>
                  <div className="truncate font-semibold text-rose-600 dark:text-rose-400">
                    {rejectedHours}
                  </div>
                </div>
              </div>

              {/* Latest check-in */}
              {latest && (
                <div className="rounded-2xl border border-emerald-100 bg-emerald-50/50 p-3 dark:border-emerald-900/40 dark:bg-emerald-950/20">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                      Última asistencia ({latest.fecha})
                    </span>
                    {latest.status === "active" ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700">
                        <Clock className="h-3 w-3" /> En turno
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-700">
                        <CheckCircle2 className="h-3 w-3" /> Cerrado
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[12px] font-semibold text-slate-800 dark:text-slate-100">
                    <span>{formatTimeVe(latest.login_at)} – {formatTimeVe(latest.logout_at)}</span>
                    <span>
                      {latest.actual_hours != null ? `${Number(latest.actual_hours).toFixed(1)}h` : "—"} / {Number(latest.projected_hours || 0).toFixed(1)}h
                    </span>
                  </div>
                  {latest.note && (
                    <p className="mt-1.5 flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300">
                      <AlertTriangle className="h-3 w-3 text-amber-500" /> {latest.note}
                    </p>
                  )}
                </div>
              )}

              {/* All emails */}
              {allEmails.length > 0 && (
                <div>
                  <div className="mb-1.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                    <Mail className="h-3 w-3" /> Correos ({allEmails.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {allEmails.map((em) => (
                      <span
                        key={em}
                        className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      >
                        {em}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
