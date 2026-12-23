import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, Check, Eye, EyeOff, KeyRound, Loader2, LogIn, RefreshCw, Sparkles } from "lucide-react";
import type { API, LeadDraft, MinuteResult } from "../flow/types";

interface Props {
  draft: LeadDraft;
  password: string;
  leadToken: string;
  api: API;
  onDone: (result: { email: string; password: string }) => void;
  onBack: () => void;
}

const started = new Set<string>();

const STAGES = [
  "Verificando tu cuenta",
  "Creando tu cuenta",
  "Preparando tus accesos",
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function CreandoStep({ draft, password, leadToken, api, onDone, onBack }: Props) {
  const [progress, setProgress] = useState(8);
  const [stage, setStage] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const [running, setRunning] = useState(false);
  // Cuenta de Minute ya existente: se inicia sesión y se agrega la organización a esa cuenta.
  const [existing, setExisting] = useState(false);
  const [loginPass, setLoginPass] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [resetMsg, setResetMsg] = useState("");
  const cancelledRef = useRef(false);
  const mountedRef = useRef(true);

  const finish = useCallback(async (result: { email: string; password: string }) => {
    setStage(2);
    setProgress(96);
    await sleep(520);
    if (cancelledRef.current) return;
    setProgress(100);
    await sleep(380);
    if (cancelledRef.current) return;
    onDone(result);
  }, [onDone]);

  const run = useCallback(async () => {
    if (!leadToken) {
      setErrorMsg("No encontramos tu sesión. Vuelve al paso anterior e inténtalo de nuevo.");
      return;
    }
    if (!password || password.length < 8) {
      setErrorMsg("Falta tu contraseña. Vuelve a tus datos para definirla.");
      return;
    }
    const key = `${leadToken}:${password}`;
    if (started.has(key)) return;
    started.add(key);
    setErrorMsg("");
    setExisting(false);
    setRunning(true);
    setStage(0);
    setProgress(12);

    try {
      await sleep(450);
      if (cancelledRef.current) return;
      setStage(1);
      setProgress(42);

      await sleep(500);
      if (cancelledRef.current) return;
      setProgress(68);

      const res: MinuteResult = await api.minuteCreate(leadToken, draft.email, password, draft.entorno);
      if (cancelledRef.current) return;

      if (!res?.ok) {
        started.delete(key);
        setRunning(false);
        if (res?.status === "already_exists") {
          setExisting(true);
          return;
        }
        setErrorMsg(res?.error || "No pudimos crear tu cuenta. Intenta de nuevo.");
        return;
      }

      await finish({ email: res.email || draft.email, password: res.password || password });
    } catch (e) {
      started.delete(key);
      if (mountedRef.current) {
        setErrorMsg(e instanceof Error ? e.message : "No pudimos crear tu cuenta. Intenta de nuevo.");
        setRunning(false);
      }
    }
  }, [api, draft.email, draft.entorno, finish, leadToken, password]);

  useEffect(() => {
    mountedRef.current = true;
    cancelledRef.current = false;
    void run();
    return () => {
      mountedRef.current = false;
      cancelledRef.current = true;
    };
  }, [run]);

  function retry() {
    const key = `${leadToken}:${password}`;
    started.delete(key);
    void run();
  }

  async function login(e: FormEvent) {
    e.preventDefault();
    if (loginBusy) return;
    if (loginPass.length < 6) {
      setLoginError("Escribe la clave que usas para entrar a Minute.");
      return;
    }
    setLoginBusy(true);
    setLoginError("");
    try {
      const res = await api.minuteLogin(leadToken, draft.email, loginPass, draft.entorno);
      if (cancelledRef.current) return;
      if (!res?.ok) {
        setLoginError(res?.error || "No pudimos iniciar sesión en Minute. Intenta de nuevo.");
        return;
      }
      setExisting(false);
      setRunning(true);
      await finish({ email: res.email || draft.email, password: res.password || loginPass });
    } catch (err) {
      if (mountedRef.current) setLoginError(err instanceof Error ? err.message : "No pudimos iniciar sesión en Minute. Intenta de nuevo.");
    } finally {
      if (mountedRef.current) setLoginBusy(false);
    }
  }

  async function resetPassword() {
    if (resetBusy) return;
    setResetBusy(true);
    setResetMsg("");
    try {
      await api.minuteResetPassword(leadToken, draft.email);
      if (mountedRef.current) setResetMsg(`Te enviamos un correo a ${draft.email} para restablecer tu clave de Minute. Crea la nueva clave y vuelve aquí para iniciar sesión.`);
    } catch {
      if (mountedRef.current) setResetMsg("No pudimos enviar el correo ahora. Intenta de nuevo en unos minutos.");
    } finally {
      if (mountedRef.current) setResetBusy(false);
    }
  }

  const hasPrereqs = !!leadToken && password.length >= 8;

  if (existing) {
    return (
      <div className="ob-step ob-step--loader">
        <div className="loader-card loader-card--login">
          <div className="loader-orb" aria-hidden>
            <KeyRound size={28} />
          </div>
          <h1 className="loader-title">Ya tienes cuenta en Minute</h1>
          <p className="loader-sub">
            Inicia sesión con la clave que ya usabas en Minute y agregaremos la organización de BYP a esa misma cuenta.
          </p>

          <form className="loader-login" onSubmit={login} noValidate>
            <label className="loader-login-field">
              <span>Correo</span>
              <input className="ob-input" type="email" value={draft.email} readOnly autoComplete="username" />
            </label>
            <label className="loader-login-field">
              <span>Clave de Minute</span>
              <div className="ob-input-wrap">
                <input
                  className="ob-input ob-input--with-icon"
                  type={showPass ? "text" : "password"}
                  value={loginPass}
                  onChange={(e) => { setLoginPass(e.target.value); setLoginError(""); }}
                  autoComplete="current-password"
                  placeholder="La clave que ya tenías"
                  maxLength={128}
                  autoFocus
                  aria-invalid={loginError ? true : undefined}
                />
                <button
                  type="button"
                  className="ob-input-icon"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label={showPass ? "Ocultar clave" : "Mostrar clave"}
                >
                  {showPass ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
                </button>
              </div>
            </label>

            {loginError && <p className="loader-login-error" role="alert">{loginError}</p>}

            <button type="submit" className="btn-primary" disabled={loginBusy || !loginPass}>
              {loginBusy
                ? <><Loader2 size={17} className="spin" aria-hidden /> Iniciando sesión…</>
                : <><LogIn size={17} aria-hidden /> Iniciar sesión y agregar organización</>}
            </button>

            <button type="button" className="loader-login-link" onClick={resetPassword} disabled={resetBusy}>
              {resetBusy ? "Enviando correo…" : "¿Olvidaste tu clave? Restablécela"}
            </button>
            {resetMsg && <p className="loader-login-note" role="status">{resetMsg}</p>}
          </form>

          <button type="button" className="btn-light btn-light--ghost" onClick={onBack}>
            <ArrowLeft size={15} aria-hidden /> Volver a mis datos
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="ob-step ob-step--loader">
      <div className="loader-card">
        <div className="loader-orb" aria-hidden>
          <span className="loader-ring" />
          <Sparkles size={26} />
        </div>
        <h1 className="loader-title">Estamos configurando tu cuenta</h1>
        <p className="loader-sub">Esto toma solo unos segundos. No cierres esta ventana.</p>

        <div className="loader-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-label="Progreso de configuración">
          <span style={{ width: `${progress}%` }} />
        </div>

        <ul className="loader-stages">
          {STAGES.map((label, i) => {
            const done = i < stage || progress === 100;
            const active = i === stage && !done && running;
            return (
              <li key={label} className={`loader-stage ${done ? "is-done" : active ? "is-active" : ""}`}>
                <span className="loader-stage-icon">
                  {done ? <Check size={14} aria-hidden /> : active ? <Loader2 size={14} className="spin" aria-hidden /> : <span className="dot" />}
                </span>
                <span>{label}</span>
              </li>
            );
          })}
        </ul>

        {errorMsg && (
          <div className="loader-error" role="alert">
            <p>{errorMsg}</p>
            <div className="loader-error-actions">
              {hasPrereqs && (
                <button type="button" className="btn-light" onClick={retry} disabled={running}>
                  <RefreshCw size={15} aria-hidden /> Reintentar
                </button>
              )}
              <button type="button" className="btn-light btn-light--ghost" onClick={onBack}>
                <ArrowLeft size={15} aria-hidden /> Volver a mis datos
              </button>
            </div>
          </div>
        )}

        {!hasPrereqs && !errorMsg && (
          <button type="button" className="btn-light btn-light--ghost" onClick={onBack}>
            <ArrowLeft size={15} aria-hidden /> Volver a mis datos
          </button>
        )}
      </div>
    </div>
  );
}
