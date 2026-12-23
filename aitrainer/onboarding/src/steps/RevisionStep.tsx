import { useCallback, useEffect, useRef, useState } from "react";
import { Check, CheckCircle2, Clock, Copy, Download, Eye, EyeOff, Loader2, MapPin, RefreshCw, ShieldCheck, Smartphone } from "lucide-react";
import type { API, LeadDraft } from "../flow/types";

interface Props {
  draft: LeadDraft;
  minuto: { email?: string; password?: string } | null;
  api: API;
  leadToken: string;
  onModify: () => void;
}

type Phase = "submitting" | "done" | "error";

const submitted = new Set<string>();

const APP_STORE = "https://www.apple.com/app-store/";
const PLAY_STORE = "https://play.google.com/store/search?q=minute&c=apps";

export default function RevisionStep({ draft, minuto, api, leadToken, onModify }: Props) {
  const [phase, setPhase] = useState<Phase>("submitting");
  const [errorLocal, setErrorLocal] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [copied, setCopied] = useState<"email" | "pass" | null>(null);
  const mountedRef = useRef(true);

  const esPropio = draft.headmountChoice === "propio";
  const email = minuto?.email || draft.email;
  const password = minuto?.password || "";

  const enviar = useCallback(async () => {
    if (!leadToken) {
      setPhase("error");
      setErrorLocal("No encontramos tu sesión. Vuelve a los datos para reintentar.");
      return;
    }
    const key = `${leadToken}:${draft.headmountChoice || "propio"}`;
    if (submitted.has(key)) {
      setPhase("done");
      return;
    }
    setPhase("submitting");
    setErrorLocal("");
    try {
      await api.submit(draft, leadToken);
      submitted.add(key);
      if (mountedRef.current) setPhase("done");
    } catch (e) {
      if (mountedRef.current) {
        setPhase("error");
        setErrorLocal(e instanceof Error ? e.message : "No pudimos enviar tu solicitud.");
      }
    }
  }, [api, draft, leadToken]);

  useEffect(() => {
    mountedRef.current = true;
    void enviar();
    return () => { mountedRef.current = false; };
  }, [enviar]);

  async function copiar(text: string, which: "email" | "pass") {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(which);
      window.setTimeout(() => setCopied(null), 1600);
    } catch { /* clipboard puede estar bloqueado */ }
  }

  return (
    <div className="ob-step">
      {phase === "submitting" && (
        <div className="ob-banner ob-banner--info">
          <Loader2 size={18} className="spin" aria-hidden />
          <span>{esPropio ? "Finalizando tu registro…" : "Enviando tu solicitud…"}</span>
        </div>
      )}

      {phase === "error" && (
        <>
          <div className="ob-banner ob-banner--danger" role="alert">
            <ShieldCheck size={18} aria-hidden /> <span>{errorLocal}</span>
          </div>
          <div className="ob-actions ob-actions--split">
            <button type="button" className="btn-ghost" onClick={onModify}>← Modificar</button>
            <button type="button" className="btn-primary" onClick={() => { submitted.delete(`${leadToken}:${draft.headmountChoice || "propio"}`); void enviar(); }}>
              <RefreshCw size={16} aria-hidden /> Reintentar
            </button>
          </div>
        </>
      )}

      {phase === "done" && (
        <>
          <div className="ob-done">
            <span className="ob-done-icon">
              {esPropio ? <CheckCircle2 size={30} aria-hidden /> : <Clock size={30} aria-hidden />}
            </span>
            <h1>{esPropio ? "¡Registro completo!" : "Tu solicitud está en revisión"}</h1>
            <p>
              {esPropio
                ? "Tu cuenta ya está lista. Descarga la app e inicia sesión con los accesos de abajo."
                : "Un supervisor revisará tus datos y aprobará el envío de tu headmount. Te avisaremos cuando esté listo."}
            </p>
          </div>

          <div className="cred-card">
            <div className="cred-card-head">
              <span className="cred-icon"><Smartphone size={18} aria-hidden /></span>
              <div>
                <strong>Tus accesos</strong>
                <small>Guárdalos en un lugar seguro. Solo tú puedes ver esta contraseña.</small>
              </div>
            </div>

            <div className="cred-row">
              <div>
                <span className="cred-label">Correo</span>
                <code>{email}</code>
              </div>
              <button type="button" className="cred-copy" onClick={() => copiar(email, "email")} aria-label="Copiar correo">
                {copied === "email" ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
              </button>
            </div>

            <div className="cred-row">
              <div>
                <span className="cred-label">Contraseña</span>
                <code>{password ? (showPass ? password : "•".repeat(Math.min(password.length, 14))) : "—"}</code>
              </div>
              <div className="cred-actions">
                {password && (
                  <button type="button" className="cred-copy" onClick={() => setShowPass((v) => !v)} aria-label={showPass ? "Ocultar contraseña" : "Mostrar contraseña"}>
                    {showPass ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
                  </button>
                )}
                {password && (
                  <button type="button" className="cred-copy" onClick={() => copiar(password, "pass")} aria-label="Copiar contraseña">
                    {copied === "pass" ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="app-links">
            <span className="ob-label"><Download size={14} aria-hidden /> Descarga la app e inicia sesión</span>
            <div className="app-links-row">
              <a className="btn-secondary" href={APP_STORE} target="_blank" rel="noopener noreferrer">App Store</a>
              <a className="btn-secondary" href={PLAY_STORE} target="_blank" rel="noopener noreferrer">Google Play</a>
            </div>
          </div>

          <div className="summary-card">
            <div className="summary-row"><span>Entorno</span><strong>{draft.entorno === "comercial" ? "Comercial" : "Residencial"}</strong></div>
            <div className="summary-row"><span>Headmount</span><strong>{esPropio ? "Propio" : draft.headmountChoice === "comodato" ? "Comodato" : "Compra verificada"}</strong></div>
            {draft.office && (
              <div className="summary-row">
                <span><MapPin size={14} aria-hidden /> Oficina</span>
                <strong>{draft.office.oficina}</strong>
              </div>
            )}
            {draft.headmountOrder && (
              <div className="summary-row"><span>Orden</span><strong>{draft.headmountOrder}</strong></div>
            )}
          </div>

          <button type="button" className="btn-ghost" onClick={onModify}>← Volver a la decisión del headmount</button>
        </>
      )}
    </div>
  );
}
