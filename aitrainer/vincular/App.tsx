import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  ExternalLink,
  KeyRound,
  Loader2,
  Mail,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import {
  SANDBOX,
  fieldmotionStart,
  fieldmotionStatus,
  minuteCreateResidential,
  minuteLinkExistingResidential,
  nombreDesdeEmail,
  type InviteResult,
} from "./api";
import { I18N } from "./strings";

const LOGO = "https://bypsolutionsbpo.com/img/logo.png";

const PAGE_BACKGROUND =
  "radial-gradient(1200px 650px at 85% -10%, rgba(183, 156, 255, 0.32), transparent 62%), radial-gradient(900px 520px at 0% 15%, rgba(154, 215, 229, 0.30), transparent 62%), radial-gradient(900px 700px at 50% 120%, rgba(255, 215, 186, 0.28), transparent 60%), linear-gradient(180deg, #fbfdff 0%, #f7fbff 52%, #fffaf6 100%)";

type Phase = "idle" | "verifying" | "creating" | "login" | "done" | "error";

interface DoneState {
  email: string;
  password?: string;
  alreadyExists: boolean;
}

const LOADING_POPUP_HTML = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ByP · Verificación</title><style>html,body{margin:0;height:100%;font-family:system-ui;background:#0b1020;color:#f4f6fb}.w{height:100%;display:grid;place-items:center;text-align:center;padding:24px}.b{font-weight:800;letter-spacing:.12em;color:#8fe3cf;font-size:13px}.s{margin-top:14px;font-size:18px;font-weight:700}.m{margin-top:8px;color:#a9b4cc;font-size:14px;line-height:1.5}.d{margin:18px auto 0;width:34px;height:34px;border-radius:999px;border:3px solid rgba(255,255,255,.15);border-top-color:#9f8cff;animation:s 1s linear infinite}@keyframes s{to{transform:rotate(360deg)}}</style></head><body><main class="w"><div><div class="b">BYP SOLUTIONS</div><div class="s">Preparando tu verificación…</div><div class="m">Esta ventana continuará automáticamente.</div><div class="d"></div></div></main></body></html>`;

const SANDBOX_POPUP_HTML = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ByP · Verificación (sandbox)</title><style>html,body{margin:0;height:100%;font-family:system-ui;background:#0b1020;color:#f4f6fb}.w{height:100%;display:grid;place-items:center;text-align:center;padding:24px}.b{font-weight:800;letter-spacing:.12em;color:#8fe3cf;font-size:13px}.s{margin-top:14px;font-size:20px;font-weight:800}.m{margin-top:10px;color:#a9b4cc;font-size:14px;line-height:1.6}.tag{display:inline-block;margin-top:16px;padding:6px 12px;border-radius:999px;background:rgba(159,140,255,.18);color:#c9bcff;font-size:12px;font-weight:700;letter-spacing:.04em}.d{margin:20px auto 0;width:36px;height:36px;border-radius:999px;border:3px solid rgba(255,255,255,.15);border-top-color:#9f8cff;animation:s 1s linear infinite}@keyframes s{to{transform:rotate(360deg)}}</style></head><body><main class="w"><div><div class="b">BYP SOLUTIONS</div><div class="s">Verificación simulada</div><div class="m">Entorno de pruebas: no se envían datos reales.<br>Esta ventana se cerrará automáticamente al completar.</div><div class="tag">SANDBOX</div><div class="d"></div></div></main></body></html>`;

/**
 * Correo prellenado desde la app del agente: /aitrainer/vincular/?email=correo.
 * El enlace de "Firmar contrato" ya sabe quién es, así que la persona solo tiene
 * que tocar «Vincular». Si el parámetro no es un correo válido, se ignora.
 */
function emailDesdeUrl(): string {
  if (typeof window === "undefined") return "";
  const crudo = (new URLSearchParams(window.location.search).get("email") || "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(crudo) ? crudo : "";
}

export default function VincularApp() {
  const [email, setEmail] = useState(emailDesdeUrl);
  const [phase, setPhase] = useState<Phase>("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [inviteUrl, setInviteUrl] = useState<string | undefined>(undefined);
  const [done, setDone] = useState<DoneState | null>(null);
  const [copied, setCopied] = useState(false);
  const [loginPass, setLoginPass] = useState("");
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const popupRef = useRef<Window | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const cancelledRef = useRef(false);
  const verifiedRef = useRef(false);
  const inviteRef = useRef<InviteResult | null>(null);
  const sandboxDoneRef = useRef(false);
  const emailRef = useRef("");

  const busy = phase === "verifying" || phase === "creating";
  const normalizedEmail = email.trim().toLowerCase();

  const stopPolling = useCallback(() => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = undefined;
    }
  }, []);

  const closePopup = useCallback(() => {
    try {
      if (popupRef.current && !popupRef.current.closed) popupRef.current.close();
    } catch {
      /* ignore */
    }
    popupRef.current = null;
  }, []);

  useEffect(() => {
    cancelledRef.current = false;
    return () => {
      cancelledRef.current = true;
      stopPolling();
      closePopup();
    };
  }, [closePopup, stopPolling]);

  const runMinute = useCallback(async () => {
    const targetEmail = emailRef.current;
    setPhase("creating");
    setErrorMsg(null);
    try {
      const res = await minuteCreateResidential(targetEmail);
      if (cancelledRef.current) return;

      if (res.ok && res.status === "created") {
        setDone({ email: res.email || targetEmail, password: res.password, alreadyExists: false });
        setPhase("done");
        return;
      }
      if (res.status === "already_exists") {
        setLoginPass("");
        setLoginError(null);
        setPhase("login");
        return;
      }
      setErrorMsg(I18N.errorGeneric);
      setPhase("error");
    } catch (e) {
      console.error("minute-account-create (vincular) failed:", e);
      if (!cancelledRef.current) {
        setErrorMsg(I18N.errorGeneric);
        setPhase("error");
      }
    }
  }, []);

  const onVerified = useCallback(() => {
    if (verifiedRef.current) return;
    verifiedRef.current = true;
    stopPolling();
    closePopup(); // El popup se cierra solo al completar el registro.
    void runMinute();
  }, [closePopup, runMinute, stopPolling]);

  const checkOnce = useCallback(async (): Promise<boolean> => {
    const inv = inviteRef.current;
    if (!inv) return false;
    try {
      const s = await fieldmotionStatus(
        inv.statusToken,
        inv.externalId,
        SANDBOX ? () => sandboxDoneRef.current : undefined
      );
      if (s.invitationComplete) {
        onVerified();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [onVerified]);

  const poll = useCallback(async () => {
    if (cancelledRef.current || verifiedRef.current) return;
    const ok = await checkOnce();
    if (ok || cancelledRef.current || verifiedRef.current) return;
    timerRef.current = window.setTimeout(() => {
      void poll();
    }, 1400);
  }, [checkOnce]);

  function writePopup(popup: Window, html: string) {
    try {
      popup.document.open();
      popup.document.write(html);
      popup.document.close();
    } catch {
      /* popup could already be navigating */
    }
  }

  const startVerification = useCallback(
    async (targetEmail: string) => {
      setErrorMsg(null);
      setBlocked(false);
      setInviteUrl(undefined);
      setPhase("verifying");
      verifiedRef.current = false;
      sandboxDoneRef.current = false;
      inviteRef.current = null;
      emailRef.current = targetEmail;
      stopPolling();

      // El popup se abre primero y de forma síncrona (si no, el navegador lo bloquea por salir del clic).
      const popup = window.open(
        "about:blank",
        "byp_verificacion",
        "popup=yes,width=520,height=760,resizable=yes,scrollbars=yes"
      );
      popupRef.current = popup;
      if (popup) {
        writePopup(popup, SANDBOX ? SANDBOX_POPUP_HTML : LOADING_POPUP_HTML);
      } else {
        setBlocked(true);
      }

      try {
        const inv = await fieldmotionStart(nombreDesdeEmail(targetEmail), targetEmail);
        if (cancelledRef.current) return;
        if (!inv.externalId || !inv.statusToken) {
          throw new Error(I18N.errorGeneric);
        }
        inviteRef.current = inv;
        setInviteUrl(inv.inviteUrl);

        if (SANDBOX) {
          window.setTimeout(() => {
            sandboxDoneRef.current = true;
          }, 1700);
        } else if (inv.inviteUrl && popupRef.current) {
          try {
            popupRef.current.location.replace(inv.inviteUrl);
          } catch {
            popupRef.current.location.href = inv.inviteUrl;
          }
        } else if (inv.inviteUrl && !popupRef.current) {
          setBlocked(true);
        }

        void poll();
      } catch (e) {
        if (cancelledRef.current) return;
        closePopup();
        setErrorMsg(e instanceof Error && e.message ? e.message : I18N.errorGeneric);
        setPhase("error");
      }
    },
    [closePopup, poll, stopPolling]
  );

  const onSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (busy) return;
      setErrorMsg(null);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        setErrorMsg(I18N.emailInvalid);
        return;
      }
      // No await antes de abrir el popup: debe salir del gesto del clic.
      void startVerification(normalizedEmail);
    },
    [busy, normalizedEmail, startVerification]
  );

  const onLoginSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (loginBusy) return;
      if (loginPass.length < 6) {
        setLoginError("Escribe la clave que usas para entrar a Minute.");
        return;
      }
      setLoginBusy(true);
      setLoginError(null);
      try {
        const res = await minuteLinkExistingResidential(emailRef.current, loginPass);
        if (cancelledRef.current) return;
        if (res.ok && res.status === "joined") {
          setLoginPass("");
          setDone({ email: res.email || emailRef.current, alreadyExists: true });
          setPhase("done");
          return;
        }
        setLoginError(res.error || I18N.errorGeneric);
      } catch (err) {
        console.error("minute-account-create (direct-login) failed:", err);
        if (!cancelledRef.current) setLoginError(I18N.errorGeneric);
      } finally {
        if (!cancelledRef.current) setLoginBusy(false);
      }
    },
    [loginBusy, loginPass]
  );

  const reset = useCallback(() => {
    stopPolling();
    closePopup();
    verifiedRef.current = false;
    inviteRef.current = null;
    setEmail("");
    setErrorMsg(null);
    setBlocked(false);
    setInviteUrl(undefined);
    setDone(null);
    setCopied(false);
    setLoginPass("");
    setLoginError(null);
    setPhase("idle");
  }, [closePopup, stopPolling]);

  const copyPassword = useCallback(async () => {
    if (!done?.password) return;
    try {
      await navigator.clipboard.writeText(done.password);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* sin permiso de portapapeles: la contraseña queda seleccionable */
    }
  }, [done]);

  if (phase === "login") {
    return (
      <div className="min-h-screen flex items-center justify-center p-4" style={{ background: PAGE_BACKGROUND }}>
        <div className="glass-strong p-8 max-w-md w-full fade-in">
          <div className="flex items-center gap-3 mb-6">
            <KeyRound className="w-6 h-6 text-violet-400" aria-hidden />
            <span className="font-bold text-lg text-[#172033] grad-text">{I18N.brand}</span>
          </div>

          <h1 className="text-xl font-bold text-[#172033] mb-2">{I18N.loginTitle}</h1>
          <p className="text-zinc-600 mb-6">{I18N.loginSubtitle}</p>

          <div className="mb-6 p-4 rounded-xl bg-emerald-400/10 border border-emerald-400/20 text-left">
            <p className="label block mb-1">{I18N.emailSummaryLabel}</p>
            <p className="font-semibold text-[#172033] break-all">{emailRef.current}</p>
          </div>

          {loginError && (
            <div className="mb-6 p-4 rounded-xl bg-rose-400/10 border border-rose-400/20 text-rose-600 text-sm" role="alert">
              {loginError}
            </div>
          )}

          <form onSubmit={onLoginSubmit} noValidate>
            <label className="label block mb-2" htmlFor="vincular-login-pass">
              {I18N.loginPassLabel}
            </label>
            <div className="relative">
              <input
                id="vincular-login-pass"
                className="field"
                style={{ paddingRight: 44 }}
                type={showLoginPass ? "text" : "password"}
                autoComplete="current-password"
                placeholder={I18N.loginPassPh}
                value={loginPass}
                onChange={(e) => setLoginPass(e.target.value)}
                disabled={loginBusy}
                aria-invalid={Boolean(loginError)}
              />
              <button
                type="button"
                onClick={() => setShowLoginPass((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400"
                aria-label={showLoginPass ? "Ocultar clave" : "Mostrar clave"}
              >
                {showLoginPass ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
              </button>
            </div>

            <button
              type="submit"
              disabled={loginBusy}
              className="btn btn-primary w-full justify-center mt-6 disabled:opacity-60"
            >
              {loginBusy ? <Loader2 size={16} className="spin" aria-hidden /> : <KeyRound size={16} aria-hidden />}
              {loginBusy ? I18N.loginBusy : I18N.loginCta}
            </button>
          </form>

          <button type="button" onClick={reset} disabled={loginBusy} className="btn btn-ghost w-full justify-center mt-3">
            {I18N.loginCancel}
          </button>
        </div>
      </div>
    );
  }

  if (phase === "done" && done) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4" style={{ background: PAGE_BACKGROUND }}>
        <div className="glass-strong p-8 max-w-md w-full text-center fade-in">
          <CheckCircle2 className="mx-auto w-12 h-12 text-emerald-500 mb-4" aria-hidden />
          <h1 className="text-2xl font-bold text-[#172033] mb-2">{I18N.successTitle}</h1>
          <p className="text-zinc-600 mb-6">
            {done.alreadyExists ? I18N.successLinkedMsg : I18N.successMsg}
          </p>

          <div className="mb-4 p-4 rounded-xl bg-emerald-400/10 border border-emerald-400/20 text-left">
            <p className="label block mb-1">{I18N.emailSummaryLabel}</p>
            <p className="font-semibold text-[#172033] break-all">{done.email}</p>
          </div>

          {done.password && (
            <div className="mb-6 p-4 rounded-xl bg-emerald-400/10 border border-emerald-400/20 text-left">
              <p className="label block mb-1">{I18N.passwordSummaryLabel}</p>
              <div className="flex items-center gap-2">
                <p className="font-semibold text-[#172033] mono break-all flex-1">{done.password}</p>
                <button
                  type="button"
                  onClick={copyPassword}
                  className="btn btn-ghost !px-2.5 !py-1.5 text-xs shrink-0"
                  aria-label={copied ? I18N.successTitle : "Copiar contraseña"}
                >
                  {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
                  {copied ? "Copiado" : "Copiar"}
                </button>
              </div>
              <p className="mt-2 text-xs text-zinc-500">{I18N.passwordNote}</p>
            </div>
          )}

          <p className="mb-6 text-sm text-zinc-600 text-left">{I18N.restartHint}</p>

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
          {SANDBOX && <span className="chip ml-auto">{I18N.sandboxBadge}</span>}
        </div>

        <h1 className="text-xl font-bold text-[#172033] mb-2">{I18N.title}</h1>
        <p className="text-zinc-600 mb-8">{I18N.subtitle}</p>

        {errorMsg && (
          <div className="mb-6 p-4 rounded-xl bg-rose-400/10 border border-rose-400/20 text-rose-600 text-sm" role="alert">
            {errorMsg}
          </div>
        )}

        {blocked && phase !== "error" && (
          <div className="mb-6 p-4 rounded-xl bg-amber-400/10 border border-amber-400/25 text-amber-700 text-sm flex gap-2" role="alert">
            <TriangleAlert size={18} aria-hidden className="shrink-0 mt-0.5" />
            <span>
              {I18N.popupBlocked}
              {inviteUrl && (
                <>
                  {" "}
                  <a href={inviteUrl} target="_blank" rel="noopener noreferrer" className="underline font-semibold">
                    {I18N.openInTab}
                  </a>
                  .
                </>
              )}
            </span>
          </div>
        )}

        {phase === "verifying" && (
          <div className="mb-6 p-4 rounded-xl bg-violet-400/10 border border-violet-400/20 text-sm flex gap-3" aria-live="polite">
            <Loader2 size={18} className="spin shrink-0 mt-0.5 text-violet-500" aria-hidden />
            <div>
              <p className="font-semibold text-[#172033]">{I18N.waiting}</p>
              <p className="text-zinc-500 mt-1">{I18N.waitingHint}</p>
              {inviteUrl && !SANDBOX && (
                <p className="mt-2">
                  <a
                    href={inviteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline font-semibold text-violet-700 inline-flex items-center gap-1"
                  >
                    <ExternalLink size={14} aria-hidden /> {I18N.openInTab}
                  </a>
                </p>
              )}
            </div>
          </div>
        )}

        {phase === "creating" && (
          <div className="mb-6 p-4 rounded-xl bg-violet-400/10 border border-violet-400/20 text-sm flex gap-3" aria-live="polite">
            <Loader2 size={18} className="spin shrink-0 mt-0.5 text-violet-500" aria-hidden />
            <p className="font-semibold text-[#172033]">{I18N.creatingMinute}</p>
          </div>
        )}

        <form onSubmit={onSubmit} noValidate>
          <div>
            <label className="label block mb-2" htmlFor="vincular-email">
              {I18N.emailLabel}
            </label>
            <div className="relative">
              <Mail
                size={16}
                aria-hidden
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
              />
              <input
                id="vincular-email"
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
                aria-invalid={Boolean(errorMsg)}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="btn btn-primary w-full justify-center mt-6 disabled:opacity-60"
          >
            {busy ? <Loader2 size={16} className="spin" aria-hidden /> : <ExternalLink size={16} aria-hidden />}
            {phase === "creating"
              ? I18N.creatingMinute
              : phase === "verifying"
                ? I18N.waiting
                : phase === "error" && verifiedRef.current
                  ? I18N.retryMinute
                  : I18N.cta}
          </button>
        </form>

        {SANDBOX && (
          <p className="mt-6 text-xs text-zinc-500 text-center">{I18N.sandboxNote}</p>
        )}
      </div>
    </div>
  );
}
