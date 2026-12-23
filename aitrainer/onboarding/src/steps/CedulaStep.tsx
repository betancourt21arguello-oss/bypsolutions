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
  const [nombre, setNombre] = useState(draft.nombre);
  const [loading, setLoading] = useState(false);
  const [lookupDone, setLookupDone] = useState(false);
  const [lookupError, setLookupError] = useState(false);
  const [touched, setTouched] = useState(false);

  const digits = cedula.replace(/\D/g, "").slice(0, 8);
  const cedulaOk = digits.length >= 6;
  const nombreOk = nombre.trim().length >= 3;

  async function consultar() {
    setTouched(true);
    if (!cedulaOk) return;
    setLoading(true);
    setLookupError(false);
    setLookupDone(false);
    try {
      if (sandbox) {
        await new Promise((r) => setTimeout(r, 450));
        const found = demoName(digits);
        setNombre(found);
        patch({ nombre: found, nacionalidad, cedula: digits });
        setLookupDone(true);
      } else {
        const { validateCedulaVE } = await import("../../../apply/cedulaVE");
        const res = await validateCedulaVE(nacionalidad, digits);
        if (res.success && res.data) {
          const found = res.data.fullName || nombre;
          setNombre(found);
          patch({ nombre: found, nacionalidad, cedula: digits });
          setLookupDone(true);
        } else {
          setLookupError(true);
        }
      }
    } catch {
      setLookupError(true);
    } finally {
      setLoading(false);
    }
  }

  function continuar() {
    setTouched(true);
    if (!cedulaOk || !nombreOk) return;
    patch({ nombre: nombre.trim(), nacionalidad, cedula: digits });
    onNext();
  }

  return (
    <div className="ob-step">
      <div className="ob-step-head">
        <span className="ob-step-icon"><IdCard size={20} aria-hidden /></span>
        <div>
          <h1>Cédula de identidad</h1>
          <p>Consultamos tu nombre en el padrón para agilizar el registro.</p>
        </div>
      </div>

      <div className="ob-grid-2 ob-grid-2--cedula">
        <label className="ob-field">
          <span className="ob-label">Nacionalidad</span>
          <select
            className="ob-input"
            value={nacionalidad}
            aria-label="Nacionalidad: V venezolano, E extranjero"
            onChange={(e) => {
              const v = e.target.value as "V" | "E";
              setNacionalidad(v);
              setLookupDone(false);
              setLookupError(false);
              patch({ nacionalidad: v });
            }}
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
            onChange={(e) => {
              setCedula(e.target.value.replace(/\D/g, "").slice(0, 8));
              setLookupDone(false);
              setLookupError(false);
            }}
            inputMode="numeric"
            autoComplete="off"
            placeholder="12345678"
          />
        </label>
      </div>

      <button
        type="button"
        className="btn-secondary"
        onClick={consultar}
        disabled={loading || !cedulaOk}
      >
        {loading ? <Loader2 size={16} className="spin" aria-hidden /> : null}
        {loading ? "Consultando padrón…" : "Consultar cédula"}
      </button>

      {touched && !cedulaOk && (
        <p className="ob-inline-error">Escribe entre 6 y 8 dígitos.</p>
      )}

      {lookupDone && (
        <p className="ob-inline-ok">Datos encontrados en el padrón. Verifica que tu nombre sea correcto.</p>
      )}

      {lookupError && (
        <p className="ob-inline-warn">
          No encontramos tu cédula en el padrón. Escribe tu nombre completo y continúa.
        </p>
      )}

      <label className="ob-field">
        <span className="ob-label">Nombre completo</span>
        <input
          className="ob-input"
          value={nombre}
          onChange={(e) => {
            setNombre(e.target.value);
            patch({ nombre: e.target.value });
          }}
          autoComplete="name"
          placeholder="Nombres y apellidos"
          maxLength={120}
        />
      </label>

      {touched && !nombreOk && (
        <p className="ob-inline-error">Escribe tu nombre completo.</p>
      )}

      <div className="ob-actions">
        <button type="button" className="btn-primary" onClick={continuar} disabled={!cedulaOk || !nombreOk}>
          Continuar <ArrowRight size={18} aria-hidden />
        </button>
      </div>
    </div>
  );
}
