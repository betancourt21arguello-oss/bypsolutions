import { useState } from "react";
import { ArrowLeft, ArrowRight, IdCard, Loader2 } from "lucide-react";
import type { API, LeadDraft } from "../flow/types";

interface Props {
  draft: LeadDraft;
  patch: (p: Partial<LeadDraft>) => void;
  onNext: () => void;
  onResume: (token: string) => Promise<void>;
  api: API;
  sandbox: boolean;
}

const MSG_FINAL = "Tu solicitud ya fue enviada. Un reclutador te contactará por WhatsApp. Si necesitas ayuda, contacta a ByP.";

function demoName(cedula: string): string {
  const n = cedula.replace(/\D/g, "");
  const idx = Number(n.slice(-1) || "0") % 4;
  const names = [
    "María Alejandra González Pérez",
    "Carlos Eduardo Ramírez Torres",
    "Daniela Sofía Mendoza Rojas",
    "José Luis Hernández Mora",
  ];
  return names[idx];
}

export default function CedulaStep({ draft, patch, onNext, onResume, api, sandbox }: Props) {
  const [nacionalidad, setNacionalidad] = useState<"V" | "E">(draft.nacionalidad);
  const [cedula, setCedula] = useState(draft.cedula);
  const [loading, setLoading] = useState(false);
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState("");
  const [etapa, setEtapa] = useState<"cedula" | "correo">("cedula");
  const [correo, setCorreo] = useState("");

  const digits = cedula.replace(/\D/g, "").slice(0, 8);
  const cedulaOk = digits.length >= 6;

  async function verificar() {
    setTouched(true);
    setError("");
    if (!cedulaOk) return;
    setLoading(true);
    try {
      const estado = await api.estadoCedula(digits).catch(() => null);
      if (estado === "finalizado") {
        setError(MSG_FINAL);
        return;
      }
      if (estado === "en_progreso") {
        setEtapa("correo");
        return;
      }

      if (sandbox) {
        await new Promise((r) => setTimeout(r, 450));
        patch({ nombre: demoName(digits), nombreDesdePadron: true, nacionalidad, cedula: digits });
      } else {
        const { validateCedulaVE, fullNameFromCedulaVE } = await import("../../../apply/cedulaVE");
        const res = await validateCedulaVE(nacionalidad, digits);
        const nombre = res.success && res.data ? fullNameFromCedulaVE(res.data) : "";
        patch({ nombre, nombreDesdePadron: Boolean(nombre), nacionalidad, cedula: digits });
      }
      onNext();
    } catch {
      patch({ nombre: "", nombreDesdePadron: false, nacionalidad, cedula: digits });
      onNext();
    } finally {
      setLoading(false);
    }
  }

  async function reanudar() {
    setError("");
    const email = correo.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      setError("Escribe el correo que usaste al empezar tu registro.");
      return;
    }
    setLoading(true);
    try {
      const res = await api.buscarProgreso(digits, email);
      await onResume(res.token);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos reanudar tu registro. Intenta nuevamente.");
    } finally {
      setLoading(false);
    }
  }

  if (etapa === "correo") {
    return (
      <div className="ob-step">
        <div className="ob-step-head">
          <span className="ob-step-icon"><IdCard size={20} aria-hidden /></span>
          <div>
            <h1>Ya empezaste tu registro</h1>
            <p>Escribe el correo que usaste al empezar para continuar donde lo dejaste.</p>
          </div>
        </div>

        <label className="ob-field">
          <span className="ob-label">Correo electrónico</span>
          <input
            className="ob-input"
            type="email"
            value={correo}
            onChange={(e) => setCorreo(e.target.value)}
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="tucorreo@ejemplo.com"
            maxLength={254}
            disabled={loading}
          />
        </label>

        {error && (
          <div className="ob-banner ob-banner--danger" role="alert">
            <span>{error}</span>
          </div>
        )}

        <div className="ob-actions ob-actions--split">
          <button type="button" className="btn-ghost" onClick={() => { setEtapa("cedula"); setError(""); }} disabled={loading}>
            <ArrowLeft size={16} aria-hidden /> Otra cédula
          </button>
          <button type="button" className="btn-primary" onClick={reanudar} disabled={loading || !correo.trim()}>
            {loading ? <Loader2 size={16} className="spin" aria-hidden /> : null}
            {loading ? "Buscando tu registro…" : <>Continuar mi registro <ArrowRight size={18} aria-hidden /></>}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="ob-step">
      <div className="ob-step-head">
        <span className="ob-step-icon"><IdCard size={20} aria-hidden /></span>
        <div>
          <h1>Cédula de identidad</h1>
          <p>Verificamos tu cédula en el padrón para agilizar el registro.</p>
        </div>
      </div>

      <div className="ob-grid-2 ob-grid-2--cedula">
        <label className="ob-field">
          <span className="ob-label">Nacionalidad</span>
          <select
            className="ob-input"
            value={nacionalidad}
            aria-label="Nacionalidad: V venezolano, E extranjero"
            onChange={(e) => setNacionalidad(e.target.value as "V" | "E")}
          >
            <option value="V">V</option>
            <option value="E">E</option>
          </select>
        </label>

        <label className="ob-field">
          <span className="ob-label">Número de cédula</span>
          <input
            className="ob-input"
            value={cedula}
            onChange={(e) => setCedula(e.target.value.replace(/\D/g, "").slice(0, 8))}
            inputMode="numeric"
            autoComplete="off"
            placeholder="12345678"
          />
        </label>
      </div>

      {touched && !cedulaOk && (
        <p className="ob-inline-error">Escribe entre 6 y 8 dígitos.</p>
      )}

      {error && (
        <div className="ob-banner ob-banner--danger" role="alert">
          <span>{error}</span>
        </div>
      )}

      <div className="ob-actions">
        <button type="button" className="btn-primary" onClick={verificar} disabled={loading || !cedulaOk}>
          {loading ? <Loader2 size={16} className="spin" aria-hidden /> : null}
          {loading ? "Verificando cédula…" : <>Verificar cédula <ArrowRight size={18} aria-hidden /></>}
        </button>
      </div>
    </div>
  );
}
