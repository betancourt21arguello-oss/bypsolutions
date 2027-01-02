import {
  BadgeCheck,
  Building2,
  Download,
  LogOut,
  Mail,
  Moon,
  Phone,
  Sun,
  Wallet,
} from "lucide-react";
import type { DashboardData, AppSession } from "../types";
import type { Theme } from "../hooks/useTheme";
import { formatUsd, initialsFrom } from "../format";
import { PaymentSection } from "./PaymentSection";
import { ContratoSection, type ContratoEstado } from "./ContratoSection";

interface ProfileViewProps {
  user: DashboardData["user"];
  session: AppSession;
  contrato: ContratoEstado;
  onRefrescarContrato: () => void;
  onSession: (session: AppSession) => void;
  theme: Theme;
  onToggleTheme: () => void;
  onLogout: () => void;
  isInstalled: boolean;
  onRequestInstall: () => void;
}

export function ProfileView({
  user,
  session,
  contrato,
  onRefrescarContrato,
  onSession,
  theme,
  onToggleTheme,
  onLogout,
  isInstalled,
  onRequestInstall,
}: ProfileViewProps) {
  return (
    <div className="rise space-y-4">
      <section className="glass flex flex-col items-center p-6 text-center">
        <div
          className="flex h-18 w-18 items-center justify-center rounded-full text-xl font-extrabold text-white"
          style={{
            background: "var(--grad)",
            boxShadow: "var(--glow)",
          }}
        >
          {initialsFrom(user.full_name)}
        </div>
        <h2 className="mt-3.5 text-lg font-bold" style={{ color: "var(--text)" }}>
          {user.full_name}
        </h2>
        <p className="mt-0.5 text-xs break-all" style={{ color: "var(--text-2)" }}>
          {user.email}
        </p>
        <span className={`chip mt-3 ${user.has_alias ? "green" : ""}`}>
          <BadgeCheck className="h-3.5 w-3.5" />
          {user.has_alias ? "Identidad verificada en ByP" : "Cuenta Minute activa"}
        </span>
</section>

      <PaymentSection session={session} onSession={onSession} />

      <ContratoSection session={session} estado={contrato} onRefrescar={onRefrescarContrato} />

      <section className="glass divide-y divide-[var(--border)] p-2">
        <div className="flex items-center gap-3 p-3">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
            style={{ background: "rgba(96,165,250,0.14)", color: "var(--blue)" }}
          >
            <Wallet className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium" style={{ color: "var(--text-3)" }}>
              Tarifa principal
            </p>
            <p className="text-sm font-semibold" style={{ color: "var(--text)" }}>
              {user.primary_rate_label === "Tarifa no disponible" ? "—" : `${formatUsd(user.primary_rate_usd)}/h`}
            </p>
          </div>
        </div>

        {user.empresa && (
          <div className="flex items-center gap-3 p-3" style={{ borderColor: "var(--border)" }}>
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
              style={{ background: "var(--surface-2)", color: "var(--text-2)" }}
            >
              <Building2 className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-medium" style={{ color: "var(--text-3)" }}>
                Empresa
              </p>
              <p className="text-sm font-semibold" style={{ color: "var(--text)" }}>
                {user.empresa}
              </p>
            </div>
          </div>
        )}

        {user.telefono && (
          <div className="flex items-center gap-3 p-3" style={{ borderColor: "var(--border)" }}>
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
              style={{ background: "var(--surface-2)", color: "var(--text-2)" }}
            >
              <Phone className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-medium" style={{ color: "var(--text-3)" }}>
                Teléfono
              </p>
              <p className="text-sm font-semibold tabular-nums" style={{ color: "var(--text)" }}>
                {user.telefono}
              </p>
            </div>
          </div>
        )}

        <div className="flex items-start gap-3 p-3" style={{ borderColor: "var(--border)" }}>
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
            style={{ background: "var(--surface-2)", color: "var(--text-2)" }}
          >
            <Mail className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium" style={{ color: "var(--text-3)" }}>
              Correos vinculados
            </p>
            <ul className="mt-1 space-y-0.5 text-xs" style={{ color: "var(--text-2)" }}>
              {user.linked_emails.map((em) => (
                <li key={em} className="break-all">
                  {em}
                  {em === user.email && (
                    <span className="ml-1.5 text-[10px] font-semibold" style={{ color: "var(--green)" }}>
                      (activo)
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="glass divide-y divide-[var(--border)] p-2">
        <button
          type="button"
          onClick={onToggleTheme}
          className="flex w-full items-center justify-between rounded-xl border-0 bg-transparent p-3 text-left transition hover:opacity-85"
        >
          <span className="flex items-center gap-3 text-sm font-semibold" style={{ color: "var(--text)" }}>
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            Apariencia
          </span>
          <span className="chip">{theme === "dark" ? "Oscuro" : "Claro"}</span>
        </button>

        {!isInstalled && (
          <button
            type="button"
            onClick={onRequestInstall}
            className="flex w-full items-center justify-between rounded-xl border-0 bg-transparent p-3 text-left transition hover:opacity-85"
            style={{ borderColor: "var(--border)" }}
          >
            <span className="flex items-center gap-3 text-sm font-semibold" style={{ color: "var(--text)" }}>
              <Download className="h-4 w-4" />
              Instalar como app
            </span>
            <span className="chip rose">PWA</span>
          </button>
        )}
      </section>

      <button
        type="button"
        onClick={onLogout}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border px-4 py-3.5 text-sm font-semibold transition hover:opacity-90"
        style={{
          background: "rgba(244,63,94,0.09)",
          borderColor: "rgba(244,63,94,0.28)",
          color: "var(--accent-2)",
        }}
      >
        <LogOut className="h-4 w-4" />
        Cerrar sesión
      </button>
    </div>
  );
}
