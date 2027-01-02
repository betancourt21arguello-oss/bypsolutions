import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  ListChecks,
  Moon,
  RefreshCw,
  Sun,
  User,
  Video,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import { ShiftCard } from "./components/ShiftCard";
import type { ActiveTab, AppSession, DashboardData, PeriodTab } from "./types";
import {
  ApiError,
  clearStoredSession,
  fetchDashboard,
  loadCachedDashboard,
  loadStoredSession,
  loginWithMinute,
  saveCachedDashboard,
  saveStoredSession,
} from "./api";
import { formatHours, formatMonthLabel, formatVeDateTime } from "./format";
import { pendingSyncHours } from "../../shared/hoursSummary";
import { useTheme } from "./hooks/useTheme";
import { usePWAInstall } from "./hooks/usePWAInstall";
import { BrandLogo, LoginView } from "./components/LoginView";
import { BalanceHero } from "./components/BalanceHero";
import { ValidationCard } from "./components/ValidationCard";
import { ActivityChart } from "./components/ActivityChart";
import { BreakdownCard } from "./components/BreakdownCard";
import { SessionsView } from "./components/SessionsView";
import { ProfileView } from "./components/ProfileView";
import { InstallModal } from "./components/InstallModal";
import { ContratoBloqueado, useContrato } from "./components/ContratoSection";

function LoadingShell() {
  return (
    <div className="space-y-4">
      <div className="skeleton h-52 w-full rounded-3xl" />
      <div className="grid grid-cols-2 gap-3">
        <div className="skeleton h-28 rounded-2xl" />
        <div className="skeleton h-28 rounded-2xl" />
        <div className="skeleton h-28 rounded-2xl" />
        <div className="skeleton h-28 rounded-2xl" />
      </div>
      <div className="skeleton h-40 w-full rounded-2xl" />
    </div>
  );
}

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const { canInstallBanner, hasNativePrompt, isInstalled, isIOS, promptInstall } = usePWAInstall();

  const [session, setSession] = useState<AppSession | null>(() => loadStoredSession()?.session ?? null);
  const [persist, setPersist] = useState<boolean>(() => loadStoredSession()?.persist ?? true);
  const [data, setData] = useState<DashboardData | null>(() => {
    const stored = loadStoredSession();
    return stored ? loadCachedDashboard<DashboardData>(stored.session.email) : null;
  });

  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const [tab, setTab] = useState<ActiveTab>("inicio");
  const [period, setPeriod] = useState<PeriodTab>("month");
  const [selectedMonth, setSelectedMonth] = useState<string | undefined>(undefined);
  const [dismissInstall, setDismissInstall] = useState(false);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);

  // Contrato del agente: la app se muestra bloqueada hasta firmar (Inicia).
  const contrato = useContrato(session ?? null);

  const handleLogout = useCallback(() => {
    clearStoredSession();
    setSession(null);
    setData(null);
    setSelectedMonth(undefined);
    setTab("inicio");
    setPeriod("month");
    setBannerError(null);
  }, []);

  const refreshData = useCallback(
    async (activeSession: AppSession, month?: string, shouldPersist = persist) => {
      setRefreshing(true);
      setBannerError(null);
      try {
        const res = await fetchDashboard(activeSession, month);
        setSession(res.session);
        setData(res.data);
        setSelectedMonth(res.data.month);
        if (!res.data.is_current_month) setPeriod("month");
        saveStoredSession(res.session, shouldPersist);
        saveCachedDashboard(res.session.email, res.data, shouldPersist);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          handleLogout();
          setLoginError(err.message);
          return;
        }
        setBannerError(err instanceof Error ? err.message : "No pudimos actualizar los datos.");
      } finally {
        setRefreshing(false);
      }
    },
    [handleLogout, persist],
  );

  // Hidrata datos frescos al abrir la PWA con sesion guardada.
  useEffect(() => {
    const stored = loadStoredSession();
    if (stored) {
      void refreshData(stored.session, undefined, stored.persist);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogin = async (email: string, password: string, remember: boolean) => {
    setLoginLoading(true);
    setLoginError(null);
    try {
      const res = await loginWithMinute(email, password);
      setPersist(remember);
      setSession(res.session);
      setData(res.data);
      setSelectedMonth(res.data.month);
      setPeriod("month");
      setTab("inicio");
      saveStoredSession(res.session, remember);
      saveCachedDashboard(res.session.email, res.data, remember);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : "Error al iniciar sesión.");
    } finally {
      setLoginLoading(false);
    }
  };

  const handleChangeMonth = (nextMonth: string) => {
    if (!session || refreshing || nextMonth === selectedMonth) return;
    setSelectedMonth(nextMonth);
    void refreshData(session, nextMonth);
  };

  const handleRequestInstall = async () => {
    if (hasNativePrompt) {
      const ok = await promptInstall();
      if (!ok) setInstallGuideOpen(true);
    } else {
      setInstallGuideOpen(true);
    }
  };

  if (!session) {
    return (
      <>
        <div className="aurora" aria-hidden="true" />
        <LoginView
          onLogin={handleLogin}
          error={loginError}
          loading={loginLoading}
          theme={theme}
          onToggleTheme={toggleTheme}
        />
      </>
    );
  }

  if (session && contrato.estado.cargado && contrato.estado.bloqueado) {
    return (
      <>
        <div className="aurora" aria-hidden="true" />
        <ContratoBloqueado
          session={session}
          estado={contrato.estado}
          onRefrescar={contrato.refrescar}
          onLogout={handleLogout}
        />
      </>
    );
  }

  const effectivePeriod: PeriodTab = data?.is_current_month ? period : "month";
  const minuteBucket =
    effectivePeriod === "day"
      ? data?.minute.day ?? data?.minute.month
      : effectivePeriod === "week"
      ? data?.minute.week ?? data?.minute.month
      : data?.minute.month;

  const ttaiBucket =
    effectivePeriod === "day"
      ? data?.ttai.day
      : effectivePeriod === "week"
      ? data?.ttai.week
      : data?.ttai.month;

  const recordedHours = minuteBucket?.recorded_hours ?? 0;
  const monthlyValidation = effectivePeriod === "month" ? data?.validation : undefined;
  const approvedHours = monthlyValidation?.ttai_approved_hours ?? ttaiBucket?.approved_hours ?? 0;
  const rejectedHours = minuteBucket?.rejected_hours ?? 0;
  const syncHours = monthlyValidation?.minute_ok
    ? pendingSyncHours(
        monthlyValidation.minute_approved_hours,
        monthlyValidation.ttai_approved_hours,
        monthlyValidation.tolerance_hours,
      )
    : 0;
  const pendingHours = Math.max(minuteBucket?.pending_hours ?? 0, ttaiBucket?.pending_hours ?? 0) + syncHours;

  const months = data?.available_months ?? [];
  const monthIdx = selectedMonth ? months.indexOf(selectedMonth) : 0;
  const canPrevMonth = monthIdx >= 0 && monthIdx < months.length - 1;
  const canNextMonth = monthIdx > 0;

  return (
    <>
      <div className="aurora" aria-hidden="true" />

      <div className="relative z-10 mx-auto flex min-h-[100dvh] w-full max-w-[540px] flex-col px-4 pb-28 pt-4 sm:px-5 sm:pt-6">
        {/* Header compacto PWA */}
        <header className="mb-4 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <BrandLogo size={40} />
            <div className="min-w-0">
              <h1
                className="truncate text-[19px] font-medium leading-tight tracking-tight"
                style={{ color: "var(--text)" }}
              >
                Hola <strong className="font-extrabold">{data?.user.first_name ?? "..."}</strong>
              </h1>
              <p className="truncate text-xs" style={{ color: "var(--text-2)" }}>
                {data?.user.full_name ?? session.email}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => void refreshData(session, selectedMonth)}
              disabled={refreshing}
              className="icon-btn"
              aria-label="Actualizar datos"
              title="Actualizar"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="icon-btn"
              aria-label={theme === "dark" ? "Tema claro" : "Tema oscuro"}
              title={theme === "dark" ? "Tema claro" : "Tema oscuro"}
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Banner instalacion PWA */}
        {canInstallBanner && !dismissInstall && (
          <div className="glass mb-4 flex items-center gap-3 p-3">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
              style={{ background: "var(--grad)" }}
            >
              <Download className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1 text-xs">
              <p className="font-bold" style={{ color: "var(--text)" }}>
                Instala aiTrainer App
              </p>
              <p className="truncate" style={{ color: "var(--text-2)" }}>
                Acceso directo desde tu pantalla de inicio
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleRequestInstall()}
              className="rounded-xl border-0 px-3 py-1.5 text-xs font-bold text-white"
              style={{ background: "var(--grad)" }}
            >
              Instalar
            </button>
            <button
              type="button"
              onClick={() => setDismissInstall(true)}
              className="flex h-7 w-7 items-center justify-center rounded-lg border-0 bg-transparent"
              style={{ color: "var(--text-3)" }}
              aria-label="Cerrar"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {bannerError && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2.5 rounded-2xl border px-3.5 py-3 text-xs"
            style={{
              background: "rgba(251, 191, 36, 0.1)",
              borderColor: "rgba(251, 191, 36, 0.3)",
              color: "var(--amber)",
            }}
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="flex-1">{bannerError}</span>
          </div>
        )}

        <main className="flex-1">
          {!data ? (
            <LoadingShell />
          ) : tab === "inicio" ? (
            <div className="space-y-4">
              {session && (
                <ShiftCard
                  session={session}
                  firstName={data.user.first_name || "Agente"}
                  todayHours={
                    (data.minute.day?.recorded_hours ?? 0) > 0
                      ? data.minute.day!.recorded_hours
                      : (data.ttai.day?.approved_hours ?? 0) + (data.ttai.day?.pending_hours ?? 0)
                  }
                />
              )}
              {/* Selector de mes + timestamp */}
              <div className="flex items-center justify-between gap-2">
                <div
                  className="inline-flex items-center gap-1 rounded-full border p-1"
                  style={{ background: "var(--surface)", borderColor: "var(--border)" }}
                >
                  <button
                    type="button"
                    onClick={() => canPrevMonth && handleChangeMonth(months[monthIdx + 1])}
                    disabled={!canPrevMonth || refreshing}
                    className="flex h-7 w-7 items-center justify-center rounded-full border-0 bg-transparent disabled:opacity-30"
                    style={{ color: "var(--text-2)" }}
                    aria-label="Mes anterior"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <select
                    value={data.month}
                    onChange={(e) => handleChangeMonth(e.target.value)}
                    disabled={refreshing}
                    aria-label="Seleccionar mes"
                    className="cursor-pointer appearance-none border-0 bg-transparent px-1.5 text-xs font-bold outline-none"
                    style={{ color: "var(--text)" }}
                  >
                    {months.map((m) => (
                      <option
                        key={m}
                        value={m}
                        style={{ background: "var(--surface-solid)", color: "var(--text)" }}
                      >
                        {formatMonthLabel(m)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => canNextMonth && handleChangeMonth(months[monthIdx - 1])}
                    disabled={!canNextMonth || refreshing}
                    className="flex h-7 w-7 items-center justify-center rounded-full border-0 bg-transparent disabled:opacity-30"
                    style={{ color: "var(--text-2)" }}
                    aria-label="Mes siguiente"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <span className="text-[11px]" style={{ color: "var(--text-3)" }}>
                  {refreshing ? "Actualizando..." : formatVeDateTime(data.generated_at)}
                </span>
              </div>

              {/* Hero Monto a cobrar */}
              <BalanceHero data={data} />

              {/* Selector Mes / Semana / Hoy */}
              {data.is_current_month && (
                <div
                  className="grid grid-cols-3 gap-1 rounded-2xl border p-1"
                  style={{ background: "var(--surface)", borderColor: "var(--border)" }}
                  role="tablist"
                  aria-label="Período de horas"
                >
                  {(
                    [
                      { id: "month", label: "Este mes" },
                      { id: "week", label: "Semana" },
                      { id: "day", label: "Hoy" },
                    ] as { id: PeriodTab; label: string }[]
                  ).map((p) => {
                    const active = effectivePeriod === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setPeriod(p.id)}
                        className="rounded-xl border-0 py-2 text-xs font-semibold transition"
                        style={
                          active
                            ? {
                                background: "var(--surface-2)",
                                color: "var(--text)",
                                boxShadow: "inset 0 0 0 1px var(--border-strong)",
                              }
                            : {
                                background: "transparent",
                                color: "var(--text-3)",
                              }
                        }
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Grid 2x2 KPIs */}
              <section className="grid grid-cols-2 gap-3" aria-label="Resumen de horas">
                <article className="glass p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold" style={{ color: "var(--text-2)" }}>
                      Llevas grabado
                    </span>
                    <Video className="h-4 w-4" style={{ color: "var(--blue)" }} />
                  </div>
                  <p
                    className="mt-2 text-2xl font-extrabold tabular-nums tracking-tight"
                    style={{ color: "var(--text)" }}
                  >
                    {data.minute.ok ? formatHours(recordedHours) : "—"}
                  </p>
                  <p className="mt-1 text-[11px]" style={{ color: "var(--text-3)" }}>
                    {data.minute.ok
                      ? `${minuteBucket?.sessions ?? 0} ses. · ${minuteBucket?.videos ?? 0} videos`
                      : "Sin conexión"}
                  </p>
                </article>

                <article className="glass p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold" style={{ color: "var(--text-2)" }}>
                      Aprobado
                    </span>
                    <CheckCircle2 className="h-4 w-4" style={{ color: "var(--green)" }} />
                  </div>
                  <p
                    className="mt-2 text-2xl font-extrabold tabular-nums tracking-tight"
                    style={{ color: "var(--green)" }}
                  >
                    {formatHours(approvedHours)}
                  </p>
                  <p className="mt-1 text-[11px] tabular-nums" style={{ color: "var(--text-3)" }}>
                    {effectivePeriod === "month" && data.finance.manual_hours > 0
                      ? `+${formatHours(data.finance.manual_hours)} manual = ${formatHours(data.finance.payable_hours)}`
                      : monthlyValidation
                      ? "Registros aprobados"
                      : `${ttaiBucket?.approved_sessions ?? 0} sesiones registradas`}
                  </p>
                </article>

                <article className="glass p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold" style={{ color: "var(--text-2)" }}>
                      Rechazado
                    </span>
                    <XCircle className="h-4 w-4" style={{ color: "var(--accent-2)" }} />
                  </div>
                  <p
                    className="mt-2 text-2xl font-extrabold tabular-nums tracking-tight"
                    style={{ color: rejectedHours > 0 ? "var(--accent-2)" : "var(--text)" }}
                  >
                    {data.minute.ok ? formatHours(rejectedHours) : "—"}
                  </p>
                  <p className="mt-1 text-[11px]" style={{ color: "var(--text-3)" }}>
                    {data.minute.ok
                      ? `${minuteBucket?.rejected_sessions ?? 0} sesiones`
                      : "Sin datos disponibles"}
                  </p>
                </article>

                <article className="glass p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold" style={{ color: "var(--text-2)" }}>
                      En revisión
                    </span>
                    <Clock3 className="h-4 w-4" style={{ color: "var(--amber)" }} />
                  </div>
                  <p
                    className="mt-2 text-2xl font-extrabold tabular-nums tracking-tight"
                    style={{ color: pendingHours > 0 ? "var(--amber)" : "var(--text)" }}
                  >
                    {syncHours > 0 ? "+" : ""}{formatHours(pendingHours)}
                  </p>
                  <p className="mt-1 text-[11px]" style={{ color: "var(--text-3)" }}>
                    {syncHours > 0 ? "Pendientes de QA y de sincronización" : "Pendientes de QA"}
                  </p>
                </article>
              </section>

              {/* Validacion Minute <-> Supabase */}
              <ValidationCard validation={data.validation} />

              {/* Grafica diaria */}
              <ActivityChart
                points={data.minute.daily_history}
                isCurrentMonth={data.is_current_month}
                sourceLabel="Actividad"
              />

              {/* Desglose de ingresos */}
              <BreakdownCard finance={data.finance} />
            </div>
          ) : tab === "sesiones" ? (
            <SessionsView data={data} />
          ) : (
            <ProfileView
              user={data.user}
              session={session}
              contrato={contrato.estado}
              onRefrescarContrato={contrato.refrescar}
              onSession={setSession}
              theme={theme}
              onToggleTheme={toggleTheme}
              onLogout={handleLogout}
              isInstalled={isInstalled}
              onRequestInstall={() => void handleRequestInstall()}
            />
          )}
        </main>
      </div>

      {/* Bottom navigation bar PWA */}
      <nav className="bottom-nav" aria-label="Navegación principal">
        {(
          [
            { id: "inicio", label: "Inicio", Icon: Wallet },
            { id: "sesiones", label: "Sesiones", Icon: ListChecks },
            { id: "perfil", label: "Perfil", Icon: User },
          ] as { id: ActiveTab; label: string; Icon: typeof Wallet }[]
        ).map(({ id, label, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              aria-current={active ? "page" : undefined}
              className="flex flex-col items-center justify-center gap-1 rounded-2xl border-0 py-2 text-[11px] font-semibold transition"
              style={
                active
                  ? {
                      background: "var(--grad)",
                      color: "#fff",
                    }
                  : {
                      background: "transparent",
                      color: "var(--text-3)",
                    }
              }
            >
              <Icon className="h-[18px] w-[18px]" />
              {label}
            </button>
          );
        })}
      </nav>

      <InstallModal
        open={installGuideOpen}
        isIOS={isIOS}
        onClose={() => setInstallGuideOpen(false)}
      />
    </>
  );
}
