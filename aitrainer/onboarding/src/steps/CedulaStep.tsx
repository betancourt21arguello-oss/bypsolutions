import { useState } from "react";
import { ArrowRight, IdCard, Loader2 } from "lucide-react";
import type { LeadDraft } from "../flow/types";

interface Props {
  draft: LeadDraft;
  patch: (p: Partial<LeadDraft>) => void;
  onNext: () => void;
  sandbox: boolean;
}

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

export default function CedulaStep({ draft, patch, onNext, sandbox }: Props) {
  const [nacionalidad, setNacionalidad] = useState<"V" | "E">(draft.nacionalidad);
  const [cedula, setCedula] = useState(draft.cedula);
  const [loading, setLoading] = useState(false);
  const [touched, setTouched] = useState(false);

  const digits = cedula.replace(/\D/g, "").slice(0, 8);
  const cedulaOk = digits.length >= 6;

  async function verificar() {
    setTouched(true);
    if (!cedulaOk) return;
    setLoading(true);
    try {
      if (sandbox) {
        await new Promise((r) => setTimeout(r, 450));
        patch({ nombre: demoName(digits), nombreDesdePadron: true, nacionalidad, cedula: digits });
      } else {
        const { validateCedulaVE, fullNameFromCedulaVE } = await import("../../../apply/cedulaVE");
        const res = await validateCedulaVE(nacionalidad, digits);
        const nombre = res.success && res.data ? fullNameFromCedulaVE(res.data) : "";
        patch({
          nombre,
          nombreDesdePadron: Boolean(nombre),
          nacionalidad,
          cedula: digits,
        });
      }
      onNext();
    } catch {
      patch({ nombre: "", nombreDesdePadron: false, nacionalidad, cedula: digits });
      onNext();
    } finally {
      setLoading(false);
    }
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

      <div className="ob-actions">
        <button type="button" className="btn-primary" onClick={verificar} disabled={loading || !cedulaOk}>
          {loading ? <Loader2 size={16} className="spin" aria-hidden /> : null}
          {loading ? "Verificando cédula…" : <>Verificar cédula <ArrowRight size={18} aria-hidden /></>}
        </button>
      </div>
    </div>
  );
}
