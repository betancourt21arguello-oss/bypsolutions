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
  const [email, setEmail] = useState(draft.email);
  const [touched, setTouched] = useState(false);
  const valid = EMAIL_RE.test(email.trim());

  function continuar() {
    setTouched(true);
    if (!valid) return;
    const e = email.trim().toLowerCase();
    patch({ email: e });
    onNext();
  }

  return (
    <div className="ob-step">
      <div className="ob-step-head">
        <span className="ob-step-icon"><Mail size={20} aria-hidden /></span>
        <div>
          <h1>Correo electrónico</h1>
          <p>Será tu usuario para acceder a la app de Minute.</p>
        </div>
      </div>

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
        <button type="button" className="btn-primary" onClick={continuar} disabled={!valid}>
          Continuar <ArrowRight size={18} aria-hidden />
        </button>
      </div>
    </div>
  );
}
