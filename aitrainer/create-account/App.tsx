import { useCallback, useState } from "react";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { createMinuteAccount } from "./supabaseClient";
import { I18N } from "./strings";

const LOGO = "https://bypsolutionsbpo.com/img/logo.png";

const PAGE_BACKGROUND =
  "radial-gradient(1200px 650px at 85% -10%, rgba(183, 156, 255, 0.32), transparent 62%), radial-gradient(900px 520px at 0% 15%, rgba(154, 215, 229, 0.30), transparent 62%), radial-gradient(900px 700px at 50% 120%, rgba(255, 215, 186, 0.28), transparent 60%), linear-gradient(180deg, #fbfdff 0%, #f7fbff 52%, #fffaf6 100%)";

export default function CreateAccountApp() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [code, setCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [createdEmail, setCreatedEmail] = useState<string | null>(null);

  const normalizedEmail = email.trim().toLowerCase();
  const normalizedCode = code.trim().toUpperCase();

  const reset = useCallback(() => {
    setEmail("");
    setPassword("");
    setPasswordConfirm("");
    setCode("");
    setError(null);
    setCreatedEmail(null);
  }, []);

  const onSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (busy) return;
      setError(null);

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        setError(I18N.emailInvalid);
        return;
      }
      if (password.length < 8) {
        setError(I18N.passwordTooShort);
        return;
      }
      if (password !== passwordConfirm) {
        setError(I18N.passwordMismatch);
        return;
      }
      if (!normalizedCode) {
        setError(I18N.codeRequired);
        return;
      }

      setBusy(true);
      try {
        const result = await createMinuteAccount({
          email: normalizedEmail,
          password,
          code: normalizedCode,
        });

        if (result.ok && result.status === "created") {
          setCreatedEmail(result.email || normalizedEmail);
          return;
        }

        if (result.status === "already_exists") {
          setError(result.error || I18N.alreadyExists);
          return;
        }

        if (result.reason === "invalid_code") {
          setError(I18N.codeInvalid);
          return;
        }

        // Errores de validación devueltos por la función (400 con mensaje propio).
        if (result.httpStatus === 400 && result.error) {
          setError(result.error);
          return;
        }

        setError(I18N.errorGeneric);
      } catch (err) {
        console.error("minute-account-create (direct) failed:", err);
        setError(I18N.errorGeneric);
      } finally {
        setBusy(false);
      }
    },
    [busy, normalizedEmail, normalizedCode, password, passwordConfirm]
  );

  if (createdEmail) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4" style={{ background: PAGE_BACKGROUND }}>
        <div className="glass-strong p-8 max-w-md w-full text-center fade-in">
          <CheckCircle2 className="mx-auto w-12 h-12 text-emerald-500 mb-4" aria-hidden />
          <h1 className="text-2xl font-bold text-[#172033] mb-2">{I18N.successTitle}</h1>
          <p className="text-zinc-600 mb-6">{I18N.successMsg}</p>

          <div className="mb-6 p-4 rounded-xl bg-emerald-400/10 border border-emerald-400/20 text-left">
            <p className="label block mb-1">{I18N.emailSummaryLabel}</p>
            <p className="font-semibold text-[#172033] break-all">{createdEmail}</p>
          </div>

          <p className="text-sm text-zinc-500 mb-6">{I18N.successNote}</p>

          <button type="button" onClick={reset} className="btn btn-primary w-full justify-center">
            {I18N.createAnother}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ background: PAGE_BACKGROUND }}>
      <div className="glass-strong p-8 max-w-md w-full fade-in">
        <div className="flex items-center gap-3 mb-6">
          <img
            src={LOGO}
            alt=""
            className="h-9 w-auto"
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
          />
          <ShieldCheck className="w-6 h-6 text-violet-400" aria-hidden />
          <span className="font-bold text-lg text-[#172033] grad-text">{I18N.brand}</span>
        </div>

        <h1 className="text-xl font-bold text-[#172033] mb-2">{I18N.title}</h1>
        <p className="text-zinc-600 mb-8">{I18N.subtitle}</p>

        {error && (
          <div className="mb-6 p-4 rounded-xl bg-rose-400/10 border border-rose-400/20 text-rose-600 text-sm" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={onSubmit} noValidate>
          <div className="space-y-4">
            <div>
              <label className="label block mb-2" htmlFor="create-account-email">
                {I18N.emailLabel}
              </label>
              <div className="relative">
                <Mail
                  size={16}
                  aria-hidden
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
                />
                <input
                  id="create-account-email"
                  className="field"
                  style={{ paddingLeft: 38 }}
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder={I18N.emailPh}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={busy}
                  aria-invalid={Boolean(error)}
                />
              </div>
            </div>

            <div>
              <label className="label block mb-2" htmlFor="create-account-password">
                {I18N.passwordLabel}
              </label>
              <div className="relative">
                <KeyRound
                  size={16}
                  aria-hidden
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
                />
                <input
                  id="create-account-password"
                  className="field"
                  style={{ paddingLeft: 38, paddingRight: 44 }}
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder={I18N.passwordPh}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={busy}
                />
                <button
                  type="button"
                  className="btn btn-ghost absolute right-1.5 top-1/2 -translate-y-1/2 !px-2 !py-1.5"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? I18N.hidePassword : I18N.showPassword}
                  title={showPassword ? I18N.hidePassword : I18N.showPassword}
                >
                  {showPassword ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
                </button>
              </div>
            </div>

            <div>
              <label className="label block mb-2" htmlFor="create-account-password-confirm">
                {I18N.passwordConfirmLabel}
              </label>
              <input
                id="create-account-password-confirm"
                className="field"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder={I18N.passwordPh}
                value={passwordConfirm}
                onChange={(e) => setPasswordConfirm(e.target.value)}
                disabled={busy}
              />
            </div>

            <div>
              <label className="label block mb-2" htmlFor="create-account-code">
                {I18N.codeLabel}
              </label>
              <div className="relative">
                <Building2
                  size={16}
                  aria-hidden
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
                />
                <input
                  id="create-account-code"
                  className="field mono"
                  style={{ paddingLeft: 38, textTransform: "uppercase" }}
                  type="text"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  placeholder={I18N.codePh}
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  disabled={busy}
                />
              </div>
              <p className="mt-1.5 text-xs text-zinc-500">{I18N.codeHint}</p>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="btn btn-primary w-full justify-center mt-6 disabled:opacity-60"
          >
            {busy ? I18N.creating : I18N.createAccount}
            {!busy && <ArrowRight size={16} aria-hidden />}
          </button>
        </form>
      </div>
    </div>
  );
}
