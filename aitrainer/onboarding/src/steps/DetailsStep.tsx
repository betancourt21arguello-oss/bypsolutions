import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, Lock, Phone, UserRound, X } from "lucide-react";
import type { LeadDraft, Referrer } from "../flow/types";
import ReferrerField from "../components/ReferrerField";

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

export const REQUISITOS_CLAVE = [
  { id: "largo", texto: "Mínimo 8 caracteres", cumple: (p: string) => p.length >= 8 },
  { id: "mayuscula", texto: "Una letra mayúscula (A-Z)", cumple: (p: string) => /[A-Z]/.test(p) },
  { id: "minuscula", texto: "Una letra minúscula (a-z)", cumple: (p: string) => /[a-z]/.test(p) },
  { id: "numero", texto: "Un número (0-9)", cumple: (p: string) => /\d/.test(p) },
  { id: "sin_espacios", texto: "Sin espacios", cumple: (p: string) => !/\s/.test(p) },
];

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
  const requisitos = REQUISITOS_CLAVE.map((r) => ({ ...r, ok: r.cumple(password) }));
  const claveOk = requisitos.every((r) => r.ok);
  const faltan = requisitos.filter((r) => !r.ok).map((r) => r.texto.toLowerCase());
  const matchOk = password.length > 0 && password === confirm;
  const puedeContinuar = phoneOk && fechaOk && claveOk && matchOk;

  function continuar() {
    setTouched(true);
    if (!puedeContinuar) return;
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

      <ReferrerField value={referido} onChange={setReferido} referrers={referrers} />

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
            aria-invalid={password.length > 0 && !claveOk}
            aria-describedby="requisitos-clave"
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

      <ul id="requisitos-clave" className="ob-requisitos" aria-label="Requisitos de la contraseña">
        {requisitos.map((r) => (
          <li key={r.id} className={r.ok ? "is-ok" : "is-pendiente"}>
            {r.ok ? <Check size={16} aria-hidden /> : <X size={16} aria-hidden />}
            <span>{r.texto}</span>
          </li>
        ))}
      </ul>

      {!claveOk && (
        <p className="ob-inline-error" role="alert">
          {password.length === 0
            ? "Define una contraseña que cumpla los requisitos de arriba."
            : `Tu contraseña todavía no cumple: falta ${faltan.join(", ")}.`}
        </p>
      )}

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
          aria-invalid={confirm.length > 0 && !matchOk}
        />
      </label>

      {confirm.length > 0 && !matchOk && (
        <p className="ob-inline-error" role="alert">Las contraseñas no coinciden todavía.</p>
      )}
      {claveOk && matchOk && <p className="ob-inline-ok">Contraseña lista. No la compartas con nadie.</p>}

      <div className="ob-actions ob-actions--split">
        <button type="button" className="btn-ghost" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden /> Volver
        </button>
        <button type="button" className="btn-primary" onClick={continuar} disabled={!puedeContinuar}>
          Continuar <ArrowRight size={18} aria-hidden />
        </button>
      </div>
    </div>
  );
}
