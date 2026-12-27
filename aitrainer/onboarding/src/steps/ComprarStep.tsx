import { useCallback, useEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, ExternalLink, Loader2, PackageOpen, ShoppingCart, TriangleAlert } from "lucide-react";
import type { API, LeadDraft } from "../flow/types";

interface Props {
  draft: LeadDraft;
  api: API;
  leadToken: string;
  sandbox: boolean;
  onVerified: () => void;
  onComodato: () => void;
  onBack: () => void;
  /** Registro reanudado en este paso: el codigo se ingresa sin volver a abrir Mercado Libre. */
  yaCompro?: boolean;
}

const ML_URL =
  "https://articulo.mercadolibre.com.ve/MLV-1036389314-soporte-para-la-cabeza-headmount-arnes-para-celular-ajustable-y-comodo-_JM?searchVariation=209013145153#polycard_client=search-desktop&tracking_id=ebe0adc8-ea6e-4812-8c40-74e5fe2cee41&type=item&searchVariation=209013145153&search_layout=grid&position=2&be_origin=backend&overlay_label=not_apply&overlay_label_capability=not_apply&sid=search";

const SANDBOX_ML_HTML = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mercado Libre · Sandbox</title><style>html,body{margin:0;height:100%;font-family:system-ui;background:#fff159;color:#2b2b2b}.w{height:100%;display:grid;place-items:center;text-align:center;padding:24px}.card{background:#fff;border-radius:18px;padding:26px;max-width:340px;box-shadow:0 12px 40px rgba(0,0,0,.12)}h1{font-size:20px;margin:12px 0 6px}p{color:#555;font-size:14px;line-height:1.5}.tag{display:inline-block;margin-top:10px;background:#fff1b8;border-radius:999px;padding:5px 10px;font-size:11px;font-weight:700;letter-spacing:.04em}button{margin-top:18px;background:#3483fa;color:#fff;border:0;border-radius:10px;padding:12px 18px;font-weight:700;font-size:14px;cursor:pointer}</style></head><body><main class="w"><div class="card"><strong>Mercado Libre</strong><h1>Soporte para la cabeza (headmount)</h1><p>Vista simulada en entorno sandbox. No se realiza ningún pago real.</p><div class="tag">SANDBOX</div><br><button onclick="window.close()">Cerrar y volver</button></div></main></body></html>`;

const CODE_RE = /^[0-9A-F]{4}-[0-9A-F]{4}$/;

function formatCodigo(raw: string): string {
  const limpio = raw.toUpperCase().replace(/[^0-9A-F]/g, "").slice(0, 8);
  return limpio.length > 4 ? `${limpio.slice(0, 4)}-${limpio.slice(4)}` : limpio;
}

const CODIGO_ERRORS: Record<string, string> = {
  codigo_invalido: "Ese código no es válido o ya fue usado. Revisa el código impreso en tu headmount.",
  demasiados_intentos: "Demasiados intentos fallidos. Contacta a tu supervisor.",
  cuenta_no_creada: "Primero debes crear tu cuenta de Minute.",
  solicitud_en_proceso: "Tu solicitud de comodato ya está en revisión.",
  token_invalido: "No encontramos tu sesión. Vuelve a los datos para reintentar.",
};

export default function ComprarStep({ api, leadToken, sandbox, onVerified, onComodato, onBack, yaCompro }: Props) {
  const [codigo, setCodigo] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorLocal, setErrorLocal] = useState("");
  const [opened, setOpened] = useState(false);
  const [mlClosed, setMlClosed] = useState(false);
  const mostrarCodigo = mlClosed || Boolean(yaCompro);

  const popupRef = useRef<Window | null>(null);
  const pollRef = useRef<number | undefined>(undefined);
  const fallbackTabRef = useRef(false);
  const leftPageRef = useRef(false);

  const stopTracking = useCallback(() => {
    if (pollRef.current !== undefined) {
      window.clearInterval(pollRef.current);
      pollRef.current = undefined;
    }
  }, []);

  const markClosed = useCallback(() => {
    stopTracking();
    popupRef.current = null;
    fallbackTabRef.current = false;
    leftPageRef.current = false;
    setMlClosed(true);
  }, [stopTracking]);

  const checkPopupClosed = useCallback(() => {
    const win = popupRef.current;
    if (!win) return false;
    try {
      if (win.closed && document.visibilityState === "visible") {
        markClosed();
        return true;
      }
    } catch {
      /* ignore cross-origin access quirks */
    }
    return false;
  }, [markClosed]);

  const startTrackingPopup = useCallback((win: Window) => {
    stopTracking();
    popupRef.current = win;
    fallbackTabRef.current = false;
    leftPageRef.current = false;
    setOpened(true);
    setMlClosed(false);
    pollRef.current = window.setInterval(() => {
      checkPopupClosed();
    }, 400);
  }, [checkPopupClosed, stopTracking]);

  useEffect(() => {
    const onLeave = () => {
      if (fallbackTabRef.current) leftPageRef.current = true;
    };
    const onReturn = () => {
      if (document.visibilityState === "hidden") {
        onLeave();
        return;
      }
      if (popupRef.current) {
        checkPopupClosed();
      } else if (fallbackTabRef.current && leftPageRef.current) {
        markClosed();
      }
    };

    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    window.addEventListener("blur", onLeave);
    return () => {
      stopTracking();
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
      window.removeEventListener("blur", onLeave);
    };
  }, [checkPopupClosed, markClosed, stopTracking]);

  function abrirCompra() {
    setErrorLocal("");
    const popup = window.open(
      "about:blank",
      "byp_mercadolibre",
      "popup=yes,width=560,height=780,resizable=yes,scrollbars=yes"
    );
    if (!popup) {
      setErrorLocal("Tu navegador bloqueó la ventana. Permite las ventanas emergentes o usa el enlace de abajo.");
      return;
    }
    if (sandbox) {
      try {
        popup.document.open();
        popup.document.write(SANDBOX_ML_HTML);
        popup.document.close();
      } catch { /* ignore */ }
    } else {
      try { popup.location.replace(ML_URL); } catch { popup.location.href = ML_URL; }
    }
    startTrackingPopup(popup);
  }

  function abrirEnPestana(e: MouseEvent<HTMLAnchorElement>) {
    setErrorLocal("");
    const tab = window.open(sandbox ? "about:blank" : ML_URL, "byp_mercadolibre_tab");
    if (tab) {
      e.preventDefault();
      if (sandbox) {
        try {
          tab.document.open();
          tab.document.write(SANDBOX_ML_HTML);
          tab.document.close();
        } catch { /* ignore */ }
      }
      startTrackingPopup(tab);
      return;
    }
    stopTracking();
    popupRef.current = null;
    fallbackTabRef.current = true;
    leftPageRef.current = false;
    setOpened(true);
    setMlClosed(false);
  }

  async function activar() {
    setErrorLocal("");
    if (!CODE_RE.test(codigo)) {
      setErrorLocal("Escribe el código completo de 8 caracteres.");
      return;
    }
    setBusy(true);
    try {
      const res = await api.activarHeadmount(leadToken, codigo);
      if (!res.ok) {
        setErrorLocal(CODIGO_ERRORS[res.reason] || "No pudimos activar tu headmount. Intenta de nuevo.");
        return;
      }
      stopTracking();
      onVerified();
    } catch (e) {
      setErrorLocal(e instanceof Error ? e.message : "No pudimos activar tu headmount. Intenta de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ob-step">
      <div className="ob-step-head">
        <span className="ob-step-icon"><PackageOpen size={20} aria-hidden /></span>
        <div>
          <h1>Adquiere tu headmount</h1>
          <p>Compra el soporte en Mercado Libre. Cuando lo recibas, ingresa el código impreso para activar tu cuenta.</p>
        </div>
      </div>

      <div className="offer-card">
        <div className="offer-row">
          <strong>Pagas hoy</strong>
          <span>$20 BCV</span>
        </div>
        <div className="offer-row offer-row--ok">
          <strong>Recuperas</strong>
          <span>$20 USDt</span>
        </div>
        <p className="offer-note">
          Si compras el headmount como parte de este flujo de registro y logras tus primeras 51 horas de producción,
          se te reembolsa el valor del headmount ($20) en USDt junto con tu cobro, en la fecha de pago correspondiente.
          Pagas $20 BCV, recuperas $20 USDt al cumplir 51 horas en tu primer mes.
        </p>
      </div>

      <button type="button" className="btn-primary" onClick={abrirCompra}>
        <ShoppingCart size={18} aria-hidden /> Comprar headmount en Mercado Libre <ExternalLink size={15} aria-hidden />
      </button>
      <a
        className="ob-link"
        href={ML_URL}
        target="_blank"
        rel="noopener noreferrer"
        onClick={abrirEnPestana}
      >
        ¿No se abrió? Abrir el enlace en una pestaña nueva
      </a>

      {opened && !mlClosed && (
        <p className="ob-hint">
          Cuando termines tu compra en Mercado Libre, cierra esa ventana para continuar.
        </p>
      )}

      {mostrarCodigo && (
        <>
          <div className="ob-divider" />

          <label className="ob-field">
            <span className="ob-label">Ingresa el código indicado en el headmount que recibiste</span>
            <input
              className="ob-input"
              value={codigo}
              onChange={(e) => { setCodigo(formatCodigo(e.target.value)); setErrorLocal(""); }}
              placeholder="XXXX-XXXX"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={9}
              disabled={busy}
            />
          </label>

          {errorLocal && (
            <div className="ob-banner ob-banner--danger" role="alert">
              <TriangleAlert size={18} aria-hidden /> <span>{errorLocal}</span>
            </div>
          )}

          <button type="button" className="btn-secondary" onClick={activar} disabled={busy || !CODE_RE.test(codigo)}>
            {busy ? <Loader2 size={16} className="spin" aria-hidden /> : <CheckCircle2 size={16} aria-hidden />}
            {busy ? "Verificando código…" : "Verificar código"}
          </button>

          <div className="comodato-fallback">
            <p className="ob-hint">¿No pudiste completar la compra en Mercado Libre?</p>
            <button type="button" className="btn-secondary" onClick={onComodato} disabled={busy}>
              Aplicar a comodato <ArrowRight size={16} aria-hidden />
            </button>
          </div>
        </>
      )}

      {!mostrarCodigo && errorLocal && (
        <div className="ob-banner ob-banner--danger" role="alert">
          <TriangleAlert size={18} aria-hidden /> <span>{errorLocal}</span>
        </div>
      )}

      <div className="ob-actions ob-actions--split">
        <button type="button" className="btn-ghost" onClick={onBack} disabled={busy}>
          <ArrowLeft size={16} aria-hidden /> Volver
        </button>
        <span />
      </div>
    </div>
  );
}
