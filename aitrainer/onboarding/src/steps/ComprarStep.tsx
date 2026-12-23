import { useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, ExternalLink, Loader2, PackageOpen, ShoppingCart, TriangleAlert } from "lucide-react";
import type { API, LeadDraft } from "../flow/types";

interface Props {
  draft: LeadDraft;
  patch: (p: Partial<LeadDraft>) => void;
  api: API;
  sandbox: boolean;
  onVerified: () => void;
  onBack: () => void;
}

const ML_URL =
  "https://articulo.mercadolibre.com.ve/MLV-1036389314-soporte-para-la-cabeza-headmount-arnes-para-celular-ajustable-y-comodo-_JM?searchVariation=209013145153#polycard_client=search-desktop&tracking_id=ebe0adc8-ea6e-4812-8c40-74e5fe2cee41&type=item&searchVariation=209013145153&search_layout=grid&position=2&be_origin=backend&overlay_label=not_apply&overlay_label_capability=not_apply&sid=search";

const ORDER_RE = /^MLV-\d{6,}$/i;

export default function ComprarStep({ draft, patch, api, sandbox, onVerified, onBack }: Props) {
  const [order, setOrder] = useState(draft.headmountOrder || "");
  const [verified, setVerified] = useState(Boolean(draft.orderVerified && draft.headmountOrder));
  const [busy, setBusy] = useState(false);
  const [errorLocal, setErrorLocal] = useState("");
  const [opened, setOpened] = useState(false);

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
      popup.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mercado Libre · Sandbox</title><style>html,body{margin:0;height:100%;font-family:system-ui;background:#fff159;color:#2b2b2b}.w{height:100%;display:grid;place-items:center;text-align:center;padding:24px}.card{background:#fff;border-radius:18px;padding:26px;max-width:340px;box-shadow:0 12px 40px rgba(0,0,0,.12)}h1{font-size:20px;margin:12px 0 6px}p{color:#555;font-size:14px;line-height:1.5}.tag{display:inline-block;margin-top:8px;background:#fff1b8;border-radius:999px;padding:5px 10px;font-size:11px;font-weight:700;letter-spacing:.04em}button{margin-top:18px;background:#3483fa;color:#fff;border:0;border-radius:10px;padding:12px 18px;font-weight:700;font-size:14px;cursor:pointer}</style></head><body><main class="w"><div class="card"><strong>Mercado Libre</strong><h1>Soporte para la cabeza (headmount)</h1><p>Compra simulada en entorno sandbox. No se realiza ningún pago real.</p><div class="tag">SANDBOX</div><br><button onclick="window.close()">Cerrar y volver</button></div></main></body></html>`);
      popup.document.close();
    } else {
      try { popup.location.replace(ML_URL); } catch { popup.location.href = ML_URL; }
    }
    setOpened(true);
  }

  async function verificar() {
    setErrorLocal("");
    const value = order.trim().toUpperCase();
    if (!ORDER_RE.test(value)) {
      setErrorLocal("Escribe el número de orden de Mercado Libre. Ejemplo: MLV-1036389314");
      return;
    }
    setBusy(true);
    try {
      const res = await api.verifyOrder(value, draft.email);
      if (!res.verified) {
        setErrorLocal(res.reason || "No pudimos verificar tu orden. Revisa el número e intenta de nuevo.");
        return;
      }
      patch({ headmountOrder: value, headmountPaid: true, orderVerified: true });
      setOrder(value);
      setVerified(true);
    } catch (e) {
      setErrorLocal(e instanceof Error ? e.message : "No pudimos verificar tu orden.");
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
          <p>Compra el soporte en Mercado Libre y luego verifica tu orden aquí.</p>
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
      <a className="ob-link" href={ML_URL} target="_blank" rel="noopener noreferrer">
        ¿No se abrió? Abrir el enlace en una pestaña nueva
      </a>

      {opened && (
        <p className="ob-hint">
          Cuando termines tu compra, vuelve a esta pestaña y escribe tu número de orden.
        </p>
      )}

      <div className="ob-divider" />

      <label className="ob-field">
        <span className="ob-label">Número de orden de Mercado Libre</span>
        <input
          className="ob-input"
          value={order}
          onChange={(e) => { setOrder(e.target.value); setVerified(false); setErrorLocal(""); }}
          placeholder="MLV-1036389314"
          autoCapitalize="characters"
          maxLength={40}
        />
      </label>
      <p className="ob-hint">Lo encuentras en tu correo de compra o en Mercado Libre → Mis compras.</p>

      {errorLocal && (
        <div className="ob-banner ob-banner--danger" role="alert">
          <TriangleAlert size={18} aria-hidden /> <span>{errorLocal}</span>
        </div>
      )}

      {verified ? (
        <>
          <div className="ob-banner ob-banner--ok"><CheckCircle2 size={18} aria-hidden /> Orden verificada correctamente.</div>
          <div className="ob-actions">
            <button type="button" className="btn-primary" onClick={onVerified}>
              Aplicar a comodato <ArrowRight size={18} aria-hidden />
            </button>
          </div>
        </>
      ) : (
        <button type="button" className="btn-secondary" onClick={verificar} disabled={busy || !order.trim()}>
          {busy ? <Loader2 size={16} className="spin" aria-hidden /> : <CheckCircle2 size={16} aria-hidden />}
          {busy ? "Verificando orden…" : "Ya hice mi compra"}
        </button>
      )}

      <div className="ob-actions ob-actions--split">
        <button type="button" className="btn-ghost" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden /> Volver
        </button>
        <span />
      </div>
    </div>
  );
}
