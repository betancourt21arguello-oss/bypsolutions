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

const APP_STORE = "https://apps.apple.com/ve/app/minute-data/id6760918280";
const PLAY_STORE = "https://play.google.com/store/apps/details?id=com.bakerdata.minute&hl=es_VE";

export default function RevisionStep({ draft, minuto, api, leadToken, onModify }: Props) {
  const [phase, setPhase] = useState<Phase>("submitting");
  const [errorLocal, setErrorLocal] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [copied, setCopied] = useState<"email" | "pass" | null>(null);
  const mountedRef = useRef(true);

  const esPropio = draft.headmountChoice === "propio";
  const esComodato = draft.headmountChoice === "comodato";
  const yaActivado = draft.headmountChoice === "comprar" && Boolean(draft.headmountPaid);
  const email = minuto?.email || draft.email;
  const password = minuto?.password || "";
  const submitKey = `${leadToken}:${draft.headmountChoice || "propio"}:${draft.contratoHash || ""}`;

  const enviar = useCallback(async () => {
    if (yaActivado) {
      setPhase("done");
      return;
    }
    if (!leadToken) {
      setPhase("error");
      setErrorLocal("No encontramos tu sesión. Vuelve a los datos para reintentar.");
      return;
    }
    if (submitted.has(submitKey)) {
      setPhase("done");
      return;
    }
    setPhase("submitting");
    setErrorLocal("");
    try {
      await api.submit(draft, leadToken);
      submitted.add(submitKey);
      if (mountedRef.current) setPhase("done");
    } catch (e) {
      if (mountedRef.current) {
        setPhase("error");
        setErrorLocal(e instanceof Error ? e.message : "No pudimos enviar tu solicitud.");
      }
    }
  }, [api, draft, leadToken, submitKey, yaActivado]);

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
          <span>{esComodato ? "Enviando tu solicitud…" : "Finalizando tu registro…"}</span>
        </div>
      )}

      {phase === "error" && (
        <>
          <div className="ob-banner ob-banner--danger" role="alert">
            <ShieldCheck size={18} aria-hidden /> <span>{errorLocal}</span>
          </div>
          <div className="ob-actions ob-actions--split">
            <button type="button" className="btn-ghost" onClick={onModify}>← Modificar</button>
            <button type="button" className="btn-primary" onClick={() => { submitted.delete(submitKey); void enviar(); }}>
              <RefreshCw size={16} aria-hidden /> Reintentar
            </button>
          </div>
        </>
      )}

      {phase === "done" && (
        <>
          <div className="ob-done">
            <span className="ob-done-icon">
              {esComodato ? <Clock size={30} aria-hidden /> : <CheckCircle2 size={30} aria-hidden />}
            </span>
            {esComodato ? (
              <>
                <h1>Solicitud recibida</h1>
                <p>Un reclutador te estará contactando en máximo 48 horas hábiles desde ahora, te contactará por WhatsApp.</p>
              </>
            ) : (
              <>
                <h1>{yaActivado || esPropio ? "¡Cuenta activada!" : "¡Registro completo!"}</h1>
                <p>Ya puedes empezar a grabar. Descarga Minute e inicia sesión con tus accesos.</p>
              </>
            )}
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

          {!esComodato && (
            <div className="app-links">
              <span className="ob-label"><Download size={14} aria-hidden /> Descarga Minute</span>
              <div className="app-links-row">
                <a className="btn-secondary" href={PLAY_STORE} target="_blank" rel="noopener noreferrer">Android · Google Play</a>
                <a className="btn-secondary" href={APP_STORE} target="_blank" rel="noopener noreferrer">iOS · App Store</a>
              </div>
            </div>
          )}

          <div className="summary-card">
            <div className="summary-row"><span>Entorno</span><strong>{draft.entorno === "comercial" ? "Comercial" : "Residencial"}</strong></div>
            <div className="summary-row">
              <span>Headmount</span>
              <strong>{esPropio ? "Propio" : esComodato ? "Comodato" : "Activado con código"}</strong>
            </div>
            {draft.office && (
              <div className="summary-row">
                <span><MapPin size={14} aria-hidden /> Oficina</span>
                <strong>{draft.office.oficina}</strong>
              </div>
            )}
          </div>

          {!esComodato && !yaActivado && (
            <button type="button" className="btn-ghost" onClick={onModify}>← Volver a la decisión del headmount</button>
          )}
        </>
      )}
    </div>
  );
}
