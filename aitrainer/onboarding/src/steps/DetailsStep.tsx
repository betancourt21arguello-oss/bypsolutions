import { useState } from "react";
import { ArrowLeft, ArrowRight, Eye, EyeOff, Lock, Phone, UserRound } from "lucide-react";
import type { LeadDraft, Referrer } from "../flow/types";

interface Props {
  draft: LeadDraft;
  patch: (p: Partial<LeadDraft>) => void;
  password: string;
  setPassword: (v: string) => void;
  confirm: string;
  setConfirm: (v: string) => void;
  referrers: Referrer[];
  onNext: () => void;
  onBack: () => void;
}

function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function maxBirthDate(): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 18);
  return isoDate(d);
}

function esMayorDeEdad(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, day] = value.split("-").map(Number);
  const birth = new Date(y, m - 1, day);
  const limit = new Date();
  limit.setFullYear(limit.getFullYear() - 18);
  return birth <= limit;
}

export default function DetailsStep({
  draft, patch, password, setPassword, confirm, setConfirm, referrers, onNext, onBack,
}: Props) {
  const [telefono, setTelefono] = useState(draft.telefono);
  const [fecha, setFecha] = useState(draft.fechaNacimiento);
  const [referido, setReferido] = useState(draft.referidoPor);
  const [show, setShow] = useState(false);
  const [touched, setTouched] = useState(false);

  const phoneOk = telefono.replace(/\D/g, "").length >= 7;
  const fechaOk = esMayorDeEdad(fecha);
  const passOk = password.length >= 8;
  const matchOk = password.length > 0 && password === confirm;

  function continuar() {
    setTouched(true);
    if (!phoneOk || !fechaOk || !passOk || !matchOk) return;
    patch({ telefono: telefono.trim(), fechaNacimiento: fecha, referidoPor: referido });
    onNext();
  }

  return (
    <div className="ob-step">
      <div className="ob-step-head">
        <span className="ob-step-icon"><UserRound size={20} aria-hidden /></span>
        <div>
          <h1>Tus datos</h1>
          <p>Completa la información para crear tu cuenta.</p>
        </div>
      </div>

      <label className="ob-field">
        <span className="ob-label"><Phone size={14} aria-hidden /> Teléfono de contacto</span>
        <input
          className="ob-input"
          value={telefono}
          onChange={(e) => setTelefono(e.target.value)}
          inputMode="tel"
          autoComplete="tel"
          placeholder="+58 412 000 0000"
          maxLength={28}
        />
      </label>
      {touched && !phoneOk && <p className="ob-inline-error">Escribe un teléfono válido.</p>}

      <label className="ob-field">
        <span className="ob-label">Fecha de nacimiento</span>
        <input
          className="ob-input"
          type="date"
          value={fecha}
          onChange={(e) => setFecha(e.target.value)}
          max={maxBirthDate()}
          min="1940-01-01"
        />
      </label>
      {touched && !fechaOk && (
        <p className="ob-inline-error">Debes ser mayor de 18 años para continuar.</p>
      )}

      <label className="ob-field">
        <span className="ob-label">¿Quién te refirió? <em>(opcional)</em></span>
        <select className="ob-input" value={referido} onChange={(e) => setReferido(e.target.value)}>
          <option value="">Ninguno</option>
          {referrers.map((r) => (
            <option key={r.email} value={r.email}>{r.nombre}</option>
          ))}
        </select>
      </label>
      {referido && (
        <p className="ob-hint">
          Referido por: {referrers.find((r) => r.email === referido)?.email || referido}
        </p>
      )}

      <div className="ob-divider" />

      <div className="ob-step-head ob-step-head--small">
        <span className="ob-step-icon"><Lock size={18} aria-hidden /></span>
        <div>
          <h2>Define tu contraseña</h2>
          <p>La usarás para ingresar a la app cuando termines el registro.</p>
        </div>
      </div>

      <label className="ob-field">
        <span className="ob-label">Contraseña</span>
        <div className="ob-input-wrap">
          <input
            className="ob-input ob-input--with-icon"
            type={show ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            placeholder="Mínimo 8 caracteres"
            maxLength={72}
          />
          <button
            type="button"
            className="ob-input-icon"
            onClick={() => setShow((v) => !v)}
            aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"}
          >
            {show ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
          </button>
        </div>
      </label>

      <label className="ob-field">
        <span className="ob-label">Confirma tu contraseña</span>
        <input
          className="ob-input"
          type={show ? "text" : "password"}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          autoComplete="new-password"
          placeholder="Repite la contraseña"
          maxLength={72}
        />
      </label>

      {touched && !passOk && <p className="ob-inline-error">La contraseña debe tener al menos 8 caracteres.</p>}
      {touched && passOk && !matchOk && <p className="ob-inline-error">Las contraseñas no coinciden.</p>}
      {passOk && matchOk && <p className="ob-inline-ok">Contraseña lista. No la compartas con nadie.</p>}

      <div className="ob-actions ob-actions--split">
        <button type="button" className="btn-ghost" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden /> Volver
        </button>
        <button type="button" className="btn-primary" onClick={continuar} disabled={!phoneOk || !fechaOk || !passOk || !matchOk}>
          Continuar <ArrowRight size={18} aria-hidden />
        </button>
      </div>
    </div>
  );
}
