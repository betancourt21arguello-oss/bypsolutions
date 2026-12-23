import { useState } from "react";
import { ArrowLeft, ArrowRight, Mail } from "lucide-react";
import type { LeadDraft } from "../flow/types";

interface Props {
  draft: LeadDraft;
  patch: (p: Partial<LeadDraft>) => void;
  onNext: () => void;
  onBack: () => void;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function EmailStep({ draft, patch, onNext, onBack }: Props) {
  const [nombre, setNombre] = useState(draft.nombre);
  const [email, setEmail] = useState(draft.email);
  const [touched, setTouched] = useState(false);
  const bloqueado = Boolean(draft.nombreDesdePadron);
  const nombreOk = nombre.trim().length >= 3;
  const valid = EMAIL_RE.test(email.trim());

  function continuar() {
    setTouched(true);
    if (!valid || !nombreOk) return;
    const e = email.trim().toLowerCase();
    patch({ nombre: nombre.trim(), email: e });
    onNext();
  }

  return (
    <div className="ob-step">
      <div className="ob-step-head">
        <span className="ob-step-icon"><Mail size={20} aria-hidden /></span>
        <div>
          <h1>Confirma tus datos</h1>
          <p>Revisa tu nombre y escribe el correo que usarás para acceder a la app de Minute.</p>
        </div>
      </div>

      <label className="ob-field">
        <span className="ob-label">Nombre completo</span>
        <input
          className="ob-input"
          value={nombre}
          readOnly={bloqueado}
          disabled={bloqueado}
          onChange={(e) => setNombre(e.target.value)}
          autoComplete="name"
          placeholder="Nombres y apellidos"
          maxLength={120}
          style={bloqueado ? { opacity: 0.8 } : undefined}
        />
      </label>
      {bloqueado ? (
        <p className="ob-hint">Tomamos este nombre de tu cédula.</p>
      ) : (
        <>
          <p className="ob-hint">No encontramos tu cédula en el padrón. Escribe tu nombre completo.</p>
          {touched && !nombreOk && <p className="ob-inline-error">Escribe tu nombre completo.</p>}
        </>
      )}

      <label className="ob-field">
        <span className="ob-label">Correo electrónico</span>
        <input
          className="ob-input"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onBlur={() => setTouched(true)}
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="tucorreo@ejemplo.com"
          maxLength={254}
        />
      </label>

      {touched && !valid && (
        <p className="ob-inline-error">Escribe un correo válido, por ejemplo nombre@correo.com</p>
      )}

      <p className="ob-hint">
        Usa el mismo correo que podrás revisar, porque recibirás un enlace de verificación.
      </p>

      <div className="ob-actions ob-actions--split">
        <button type="button" className="btn-ghost" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden /> Volver
        </button>
        <button type="button" className="btn-primary" onClick={continuar} disabled={!valid || !nombreOk}>
          Continuar <ArrowRight size={18} aria-hidden />
        </button>
      </div>
    </div>
  );
}
