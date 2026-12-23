import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Loader2, Smartphone, TriangleAlert } from "lucide-react";
import type { Equipo, LeadDraft, Verificacion } from "../flow/types";

interface Props {
  draft: LeadDraft;
  patch: (p: Partial<LeadDraft>) => void;
  onNext: () => void;
  onBack: () => void;
  sandbox: boolean;
}

const OPTIONS: Array<{ id: Equipo; label: string; sub: string }> = [
  { id: "iphone", label: "iPhone", sub: "iPhone 12 o superior" },
  { id: "samsung", label: "Galaxy", sub: "Samsung Galaxy S21+" },
  { id: "pixel", label: "Pixel", sub: "Google Pixel 6+" },
];

const LABEL: Record<Equipo, string> = {
  iphone: "iPhone",
  samsung: "Samsung Galaxy",
  pixel: "Google Pixel",
};

export default function DeviceStep({ draft, patch, onNext, onBack, sandbox }: Props) {
  const [chosen, setChosen] = useState<Equipo | null>(null);
  const [verificacion, setVerificacion] = useState<Verificacion>(draft.equipoVerificacion);
  const [detalle, setDetalle] = useState("");
  const [hint, setHint] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [checking, setChecking] = useState(false);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (sandbox) {
      setHint("Sandbox: selecciona un dispositivo para simular la verificación.");
      return;
    }
    let alive = true;
    (async () => {
      try {
        const mod = await import("../../../apply/device-check");
        const det = await mod.detectEquipo();
        if (!alive) return;
        if (det.plataforma === "otro" || det.plataforma === "iphone_escritorio") {
          setHint("Estás desde un computador. Continúa desde tu celular compatible.");
        } else {
          setHint(mod.pistaEquipo(det));
        }
      } catch { /* ocultar pista */ }
    })();
    return () => { alive = false; };
  }, [sandbox]);

  async function elegir(e: Equipo) {
    setTouched(true);
    setChosen(e);
    setDetalle("");
    setBlocked(false);
    setChecking(true);
    try {
      if (sandbox) {
        await new Promise((r) => setTimeout(r, 250));
        setVerificacion("verificado");
        setDetalle(`Simulado: ${LABEL[e]} compatible`);
        patch({ equipo: e, equipoVerificacion: "verificado" });
      } else {
        const mod = await import("../../../apply/device-check");
        const det = await mod.detectEquipo();
        const v = mod.verificarSeleccion(e, det);
        setVerificacion(v.verificacion);
        setDetalle(v.detalle);
        const isBlocked = v.veredicto === "bloqueo";
        setBlocked(isBlocked);
        if (isBlocked) setDetalle(mod.mensajeBloqueo(e, v));
        patch({ equipo: e, equipoVerificacion: v.verificacion });
      }
    } catch {
      setVerificacion("bloqueado");
      setBlocked(true);
      setDetalle("No pudimos verificar tu dispositivo. Intenta de nuevo.");
    } finally {
      setChecking(false);
    }
  }

  const puedeSeguir = !!chosen && verificacion !== "bloqueado" && !blocked;

  return (
    <div className="ob-step">
      <div className="ob-step-head">
        <span className="ob-step-icon"><Smartphone size={20} aria-hidden /></span>
        <div>
          <h1>Verificación de dispositivo</h1>
          <p>Necesitamos confirmar que tu teléfono es compatible con la app.</p>
        </div>
      </div>

      {hint && <div className="ob-banner ob-banner--info">{hint}</div>}

      <div className="device-grid" role="radiogroup" aria-label="Selecciona tu dispositivo">
        {OPTIONS.map((o) => {
          const active = chosen === o.id;
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={active}
              className={`device-card ${active ? "is-active" : ""}`}
              onClick={() => elegir(o.id)}
              disabled={checking}
            >
              <span className="device-card-icon"><Smartphone size={22} aria-hidden /></span>
              <strong>{o.label}</strong>
              <small>{o.sub}</small>
              {active && verificacion === "verificado" && (
                <span className="device-badge"><Check size={12} aria-hidden /> Verificado</span>
              )}
            </button>
          );
        })}
      </div>

      {checking && (
        <p className="ob-inline-muted"><Loader2 size={14} className="spin" aria-hidden /> Verificando dispositivo…</p>
      )}

      {touched && !chosen && !checking && (
        <p className="ob-inline-error">Selecciona el tipo de dispositivo que usarás.</p>
      )}

      {blocked && (
        <div className="ob-banner ob-banner--danger" role="alert">
          <TriangleAlert size={18} aria-hidden />
          <span>{detalle || "Ese dispositivo no cumple el requisito mínimo."}</span>
        </div>
      )}

      {!blocked && detalle && chosen && (
        <p className="ob-inline-ok">{detalle}</p>
      )}

      <div className="ob-actions ob-actions--split">
        <button type="button" className="btn-ghost" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden /> Volver
        </button>
        <button type="button" className="btn-primary" onClick={() => { setTouched(true); if (puedeSeguir) onNext(); }} disabled={!puedeSeguir}>
          Continuar <ArrowRight size={18} aria-hidden />
        </button>
      </div>
    </div>
  );
}
