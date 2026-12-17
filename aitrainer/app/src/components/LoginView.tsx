import { useState } from "react";
import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, Mail, Moon, ShieldCheck, Sun } from "lucide-react";
import type { Theme } from "../hooks/useTheme";

interface LoginViewProps {
  onLogin: (email: string, password: string, remember: boolean) => Promise<void>;
  error: string | null;
  loading: boolean;
  theme: Theme;
  onToggleTheme: () => void;
}

export function BrandLogo({ size = 48 }: { size?: number }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div
        className="flex items-center justify-center rounded-2xl font-extrabold text-white"
        style={{
          width: size,
          height: size,
          background: "var(--grad)",
          boxShadow: "var(--glow)",
          fontSize: Math.max(12, Math.round(size * 0.34)),
        }}
      >
        ByP
      </div>
    );
  }
  return (
    <div
      className="flex items-center justify-center overflow-hidden rounded-2xl bg-white p-1.5 shadow-lg ring-1 ring-black/5"
      style={{ width: size, height: size }}
    >
      <img
        src="/aitrainer/app/logo.png"
        alt="ByP Solutions"
        className="h-full w-full object-contain"
        onError={() => setFailed(true)}
      />
    </div>
  );
}

export function LoginView({ onLogin, error, loading, theme, onToggleTheme }: LoginViewProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password || loading) return;
    await onLogin(email.trim(), password, remember);
  };

  return (
    <main className="relative z-10 flex min-h-[100dvh] flex-col items-center justify-center px-5 py-10">
      <button
        type="button"
        onClick={onToggleTheme}
        className="icon-btn fixed right-4 top-4"
        aria-label={theme === "dark" ? "Cambiar a tema claro" : "Cambiar a tema oscuro"}
      >
        {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>

      <div className="rise w-full max-w-[410px]">
        <div className="mb-7 flex flex-col items-center text-center">
          <div className="mb-4">
            <BrandLogo size={64} />
          </div>
          <span className="chip rose mb-3">aiTrainer · Finanzas</span>
          <h1
            className="text-[30px] font-extrabold tracking-tight"
            style={{ color: "var(--text)", letterSpacing: "-0.025em" }}
          >
            Bienvenido
          </h1>
          <p className="mt-1.5 text-sm" style={{ color: "var(--text-2)" }}>
            Inicia sesión con tu cuenta de{" "}
            <span className="grad-text font-semibold">Minute</span>
          </p>
        </div>

        <section className="glass p-6 sm:p-8">
          {error && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-[13px]"
              style={{
                background: "rgba(244, 63, 94, 0.1)",
                borderColor: "rgba(244, 63, 94, 0.3)",
                color: "var(--accent-2)",
              }}
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="minute-email" className="field-label">
                Correo de Minute
              </label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute left-3.5 top-1/2 h-[17px] w-[17px] -translate-y-1/2"
                  style={{ color: "var(--text-3)" }}
                />
                <input
                  id="minute-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="field-input"
                  placeholder="tu@correo.com"
                  required
                  disabled={loading}
                />
              </div>
            </div>

            <div>
              <label htmlFor="minute-password" className="field-label">
                Contraseña
              </label>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3.5 top-1/2 h-[17px] w-[17px] -translate-y-1/2"
                  style={{ color: "var(--text-3)" }}
                />
                <input
                  id="minute-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="field-input pr-11"
                  placeholder="••••••••"
                  required
                  disabled={loading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg border-0 bg-transparent transition hover:opacity-80"
                  style={{ color: "var(--text-3)" }}
                  aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                >
                  {showPassword ? <EyeOff className="h-[17px] w-[17px]" /> : <Eye className="h-[17px] w-[17px]" />}
                </button>
              </div>
            </div>

            <label
              className="flex cursor-pointer select-none items-center gap-2.5 pt-1 text-[13px]"
              style={{ color: "var(--text-2)" }}
            >
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="h-4 w-4 rounded accent-[#f43f5e]"
              />
              Mantener sesión iniciada
            </label>

            <div className="pt-2">
              <button type="submit" disabled={loading} className="btn-primary">
                {loading ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                    Validando con Minute...
                  </>
                ) : (
                  <>
                    Iniciar sesión
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </form>
        </section>

        <p
          className="mt-5 flex items-center justify-center gap-1.5 text-center text-xs"
          style={{ color: "var(--text-3)" }}
        >
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          Tus horas se validan con Minute y Supabase (TTAI) sin guardar tu contraseña.
        </p>
      </div>
    </main>
  );
}
