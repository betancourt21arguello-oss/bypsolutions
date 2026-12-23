import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, ExternalLink, Loader2, RefreshCw, ShieldCheck, TriangleAlert } from "lucide-react";
import type { API, InviteResult, LeadDraft } from "../flow/types";

interface Props {
  draft: LeadDraft;
  api: API;
  leadToken: string;
  setLeadToken: (t: string) => void;
  sandbox: boolean;
  onDone: () => void;
  onBack: () => void;
}

const FM_DONE_KEY = "byp_sandbox_fm_done_";

// ============================================================
// CIERRE DEL POPUP — VERSIÓN BLOQUEADA (popup-perfecto-v1)
// Mismo flujo que el portal /aitrainer/vincular/ (App.tsx):
//   1. window.open síncrono dentro del clic.
//   2. fieldmotion-onboarding-start → navegar el popup a invite_url.
//   3. Polling de fieldmotion-onboarding-status cada 1400 ms.
//   4. En cuanto invited === 0 (o "0") se cierra el popup, sin esperar nada más.
// La creación del lead (onboarding-start) corre en paralelo y NUNCA bloquea
// ni retrasa el popup. Ver AGENTS.md y scripts/check-popup-lock.mjs.
// ============================================================

export default function PopupStep({ draft, api, leadToken, setLeadToken, sandbox, onDone, onBack }: Props) {
  const [busy, setBusy] = useState(false);
  const [polling, setPolling] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [invite, setInvite] = useState<InviteResult | null>(null);
  const [statusText, setStatusText] = useState("");
  const [errorLocal, setErrorLocal] = useState("");
  const [checkingNow, setCheckingNow] = useState(false);
  const [verified, setVerified] = useState(false);
  const [continuing, setContinuing] = useState(false);

  const popupRef = useRef<Window | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const cancelledRef = useRef(false);
  const doneRef = useRef(false);
  const inviteRef = useRef<InviteResult | null>(null);
  const leadTokenRef = useRef(leadToken);
  const leadPromiseRef = useRef<Promise<string> | null>(null);
  const onDoneRef = useRef(onDone);

  useEffect(() => { leadTokenRef.current = leadToken; }, [leadToken]);
  useEffect(() => { onDoneRef.current = onDone; }, [onDone]);

  const stopPolling = useCallback(() => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = undefined;
    }
  }, []);

  const closePopup = useCallback(() => {
    try {
      if (popupRef.current && !popupRef.current.closed) popupRef.current.close();
    } catch { /* ignore */ }
    popupRef.current = null;
  }, []);

  // Crea el lead (onboarding-start) una sola vez; en paralelo al popup.
  const ensureLead = useCallback((): Promise<string> => {
    if (leadTokenRef.current) return Promise.resolve(leadTokenRef.current);
    if (!leadPromiseRef.current) {
      leadPromiseRef.current = api.start({ ...draft, paso: "popup" })
        .then((started) => {
          leadTokenRef.current = started.token;
          setLeadToken(started.token);
          return started.token;
        })
        .catch((e) => {
          leadPromiseRef.current = null;
          throw e;
        });
    }
    return leadPromiseRef.current;
  }, [api, draft, setLeadToken]);

  const continueAfterVerified = useCallback(async () => {
    setContinuing(true);
    setErrorLocal("");
    try {
      await ensureLead();
      if (cancelledRef.current) return;
      onDoneRef.current();
    } catch (e) {
      if (cancelledRef.current) return;
      setErrorLocal(e instanceof Error && e.message ? e.message : "No pudimos guardar tu solicitud. Pulsa “Continuar” para reintentar.");
    } finally {
      if (!cancelledRef.current) setContinuing(false);
    }
  }, [ensureLead]);

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    stopPolling();
    setPolling(false);
    setVerified(true);
    closePopup(); // El popup se cierra solo en cuanto Field Motion devuelve invited === 0.
    void continueAfterVerified();
  }, [closePopup, continueAfterVerified, stopPolling]);

  const checkOnce = useCallback(async (): Promise<boolean> => {
    const inv = inviteRef.current;
    if (!inv) return false;
    try {
      const s = await api.fieldmotionStatus(inv.statusToken, inv.externalId);
      if (s.invitationComplete) {
        finish();
        return true;
      }
      setStatusText(`Estado: ${s.estado || "pendiente"}`);
      return false;
    } catch {
      setStatusText("Reintentando verificación…");
      return false;
    }
  }, [api, finish]);

  const poll = useCallback(async () => {
    if (cancelledRef.current || doneRef.current) return;
    const ok = await checkOnce();
    if (ok || cancelledRef.current || doneRef.current) return;
    timerRef.current = window.setTimeout(() => { void poll(); }, 1400);
  }, [checkOnce]);

  useEffect(() => {
    cancelledRef.current = false;
    return () => {
      cancelledRef.current = true;
      stopPolling();
      try {
        if (popupRef.current && !popupRef.current.closed) popupRef.current.close();
      } catch { /* ignore */ }
    };
  }, [stopPolling]);

  function writePopup(popup: Window, html: string) {
    try {
      popup.document.open();
      popup.document.write(html);
      popup.document.close();
    } catch { /* popup could already be navigating */ }
  }

  async function abrir() {
    setErrorLocal("");
    setBlocked(false);
    setBusy(true);
    stopPolling();

    const popup = window.open(
      "about:blank",
      "byp_verificacion",
      "popup=yes,width=520,height=760,resizable=yes,scrollbars=yes"
    );
    popupRef.current = popup;
    if (popup) {
      writePopup(popup, `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BYP · Verificación</title><style>html,body{margin:0;height:100%;font-family:system-ui;background:#0b1020;color:#f4f6fb}.w{height:100%;display:grid;place-items:center;text-align:center;padding:24px}.b{font-weight:800;letter-spacing:.12em;color:#8fe3cf;font-size:13px}.s{margin-top:14px;font-size:18px;font-weight:700}.m{margin-top:8px;color:#a9b4cc;font-size:14px;line-height:1.5}.d{margin:18px auto 0;width:34px;height:34px;border-radius:999px;border:3px solid rgba(255,255,255,.15);border-top-color:#9f8cff;animation:s 1s linear infinite}@keyframes s{to{transform:rotate(360deg)}}</style></head><body><main class="w"><div><div class="b">BYP SOLUTIONS</div><div class="s">Preparando tu verificación…</div><div class="m">Esta ventana continuará automáticamente.</div><div class="d"></div></div></main></body></html>`);
    } else {
      setBlocked(true);
    }

    // El lead se crea en paralelo: no retrasa ni bloquea la verificación.
    ensureLead().catch(() => { /* se reintenta al completar la verificación */ });

    try {
      const inv = await api.fieldmotionStart(draft.nombre, draft.email.trim().toLowerCase());
      if (!inv.externalId || !inv.statusToken) throw new Error("No pudimos iniciar la verificación. Intenta de nuevo.");
      inviteRef.current = inv;
      setInvite(inv);
      setPolling(true);
      setStatusText("Esperando confirmación…");

      if (sandbox) {
        writePopup(popup ?? window, `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BYP · Verificación (sandbox)</title><style>html,body{margin:0;height:100%;font-family:system-ui;background:#0b1020;color:#f4f6fb}.w{height:100%;display:grid;place-items:center;text-align:center;padding:24px}.b{font-weight:800;letter-spacing:.12em;color:#8fe3cf;font-size:13px}.s{margin-top:14px;font-size:20px;font-weight:800}.m{margin-top:10px;color:#a9b4cc;font-size:14px;line-height:1.6}.tag{display:inline-block;margin-top:16px;padding:6px 12px;border-radius:999px;background:rgba(159,140,255,.18);color:#c9bcff;font-size:12px;font-weight:700;letter-spacing:.04em}.d{margin:20px auto 0;width:36px;height:36px;border-radius:999px;border:3px solid rgba(255,255,255,.15);border-top-color:#9f8cff;animation:s 1s linear infinite}@keyframes s{to{transform:rotate(360deg)}}</style></head><body><main class="w"><div><div class="b">BYP SOLUTIONS</div><div class="s">Verificación simulada</div><div class="m">Entorno de pruebas: no se envían datos reales.<br>Esta ventana se cerrará automáticamente al completar.</div><div class="tag">SANDBOX</div><div class="d"></div></div></main></body></html>`);
        window.setTimeout(() => {
          try { localStorage.setItem(FM_DONE_KEY + inv.externalId, "1"); } catch { /* ignore */ }
        }, 1700);
      } else if (inv.inviteUrl && popupRef.current) {
        try { popupRef.current.location.replace(inv.inviteUrl); }
        catch { popupRef.current.location.href = inv.inviteUrl; }
      }

      void poll();
    } catch (e) {
      setPolling(false);
      stopPolling();
      closePopup();
      setErrorLocal(e instanceof Error ? e.message : "No pudimos abrir la verificación.");
    } finally {
      setBusy(false);
    }
  }

  async function comprobarAhora() {
    if (checkingNow) return;
    setCheckingNow(true);
    try {
      const ok = await checkOnce();
      if (!ok && !doneRef.current) {
        if (!timerRef.current) timerRef.current = window.setTimeout(() => { void poll(); }, 900);
      }
    } finally {
      setCheckingNow(false);
    }
  }

  return (
    <div className="ob-step">
      <div className="ob-step-head">
        <span className="ob-step-icon"><ShieldCheck size={20} aria-hidden /></span>
        <div>
          <h1>Verificación de cuenta</h1>
          <p>Verifica tu identidad en la plataforma de registro para continuar.</p>
        </div>
      </div>

      {invite && polling && !errorLocal && (
        <div className="popup-status" aria-live="polite">
          <span className="popup-status-icon"><Loader2 size={18} className="spin" aria-hidden /></span>
          <div>
            <strong>Esperando confirmación…</strong>
            <small>Si cierras la ventana, esta página seguirá comprobando tu estado.</small>
          </div>
        </div>
      )}

      {verified && (
        <div className="ob-banner ob-banner--ok" aria-live="polite">
          {continuing ? <Loader2 size={18} className="spin" aria-hidden /> : <CheckCircle2 size={18} aria-hidden />} Verificación completada.
        </div>
      )}

      {errorLocal && (
        <div className="ob-banner ob-banner--danger" role="alert">
          <TriangleAlert size={18} aria-hidden /> <span>{errorLocal}</span>
        </div>
      )}

      {blocked && (
        <div className="ob-banner ob-banner--warn" role="alert">
          <TriangleAlert size={18} aria-hidden />
          <span>
            Tu navegador bloqueó la ventana. Permite las ventanas emergentes y pulsa “Reintentar”.
            {invite?.inviteUrl && (
              <> También puedes <a href={invite.inviteUrl} target="_blank" rel="noopener noreferrer">abrir la verificación aquí</a>.</>
            )}
          </span>
        </div>
      )}

      <div className="ob-actions ob-actions--split">
        <button type="button" className="btn-ghost" onClick={onBack} disabled={busy || verified}>
          <ArrowLeft size={16} aria-hidden /> Volver
        </button>
        {verified ? (
          <button type="button" className="btn-primary" onClick={() => { void continueAfterVerified(); }} disabled={continuing}>
            {continuing ? <Loader2 size={16} className="spin" aria-hidden /> : <CheckCircle2 size={16} aria-hidden />}
            {continuing ? "Continuando…" : "Continuar"}
          </button>
        ) : (
          <button type="button" className="btn-primary" onClick={abrir} disabled={busy}>
            {busy ? <Loader2 size={16} className="spin" aria-hidden /> : <ExternalLink size={16} aria-hidden />}
            {busy ? "Abriendo…" : invite ? "Reintentar verificación" : "Abrir verificación de cuenta"}
          </button>
        )}
      </div>

      {invite && polling && !verified && (
        <button type="button" className="btn-secondary" onClick={comprobarAhora} disabled={checkingNow}>
          {checkingNow ? <Loader2 size={16} className="spin" aria-hidden /> : <RefreshCw size={16} aria-hidden />}
          Comprobar ahora
        </button>
      )}

      <p className="ob-hint">
        Nunca te pediremos tu contraseña en la ventana de verificación. Al completarla, esta ventana se cerrará sola.
      </p>
    </div>
  );
}
