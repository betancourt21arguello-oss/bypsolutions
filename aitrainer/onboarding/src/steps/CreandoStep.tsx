import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Loader2, RefreshCw, Sparkles } from "lucide-react";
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

export default function CreandoStep({ draft, password, leadToken, api, onDone, onBack }: Props) {
  const [progress, setProgress] = useState(8);
  const [stage, setStage] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const [running, setRunning] = useState(false);
  const cancelledRef = useRef(false);
  const mountedRef = useRef(true);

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
    setRunning(true);
    setStage(0);
    setProgress(12);

    try {
      await new Promise((r) => setTimeout(r, 450));
      if (cancelledRef.current) return;
      setStage(1);
      setProgress(42);

      await new Promise((r) => setTimeout(r, 500));
      if (cancelledRef.current) return;
      setProgress(68);

      const res: MinuteResult = await api.minuteCreate(leadToken, draft.email, password, draft.entorno);
      if (cancelledRef.current) return;

      if (!res?.ok) {
        started.delete(key);
        setErrorMsg(res?.error || "No pudimos crear tu cuenta. Intenta de nuevo.");
        setRunning(false);
        return;
      }

      setStage(2);
      setProgress(96);
      await new Promise((r) => setTimeout(r, 520));
      if (cancelledRef.current) return;
      setProgress(100);
      await new Promise((r) => setTimeout(r, 380));
      if (cancelledRef.current) return;
      onDone({ email: res.email || draft.email, password: res.password || password });
    } catch (e) {
      started.delete(key);
      if (mountedRef.current) {
        setErrorMsg(e instanceof Error ? e.message : "No pudimos crear tu cuenta. Intenta de nuevo.");
        setRunning(false);
      }
    }
  }, [api, draft.email, draft.entorno, leadToken, onDone, password]);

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

  const hasPrereqs = !!leadToken && password.length >= 8;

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
