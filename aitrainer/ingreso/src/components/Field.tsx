import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";

const BASE_INPUT =
  "w-full rounded-xl border-[1.5px] bg-white px-3.5 py-2.5 text-[15px] text-[#1a2b5e] outline-none transition placeholder:text-slate-300 focus:ring-4 disabled:bg-slate-50";

interface FieldProps {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}

/** Etiqueta + control + mensaje de error/hint (patrón único para todo el form). */
export function Field({ label, htmlFor, error, hint, required, children }: FieldProps) {
  return (
    <div>
      <label
        htmlFor={htmlFor}
        className="mb-1.5 block text-[12px] font-bold uppercase tracking-[0.08em] text-[#1a2b5e]"
      >
        {label}
        {required ? <span className="text-[#d4a017]"> *</span> : null}
      </label>
      {children}
      {error ? (
        <p className="mt-1 text-[11px] font-semibold text-red-600">{error}</p>
      ) : hint ? (
        <p className="mt-1 text-[11px] text-slate-400">{hint}</p>
      ) : null}
    </div>
  );
}

type TextInputProps = InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean };

export function TextInput({ invalid, className, ...rest }: TextInputProps) {
  return (
    <input
      {...rest}
      aria-invalid={invalid || undefined}
      className={`${BASE_INPUT} ${
        invalid
          ? "border-red-300 focus:border-red-400 focus:ring-red-100"
          : "border-slate-200 focus:border-[#d4a017] focus:ring-[#d4a017]/10"
      } ${className || ""}`}
    />
  );
}

type TextAreaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean };

export function TextArea({ invalid, className, ...rest }: TextAreaProps) {
  return (
    <textarea
      {...rest}
      aria-invalid={invalid || undefined}
      className={`${BASE_INPUT} resize-y ${
        invalid
          ? "border-red-300 focus:border-red-400 focus:ring-red-100"
          : "border-slate-200 focus:border-[#d4a017] focus:ring-[#d4a017]/10"
      } ${className || ""}`}
    />
  );
}

interface InlineInputProps {
  id?: string;
  label: string;
  value: string;
  placeholder: string;
  invalid?: boolean;
  onChange?: (value: string) => void;
  readOnly?: boolean;
}

/**
 * Valor dentro del párrafo de la oferta (Nombre, Cargo, Salario...).
 * Cuando readOnly es true, se renderiza como texto plano con la misma
 * apariencia (negrita + subrayado dorado punteado) pero sin poder editarse.
 * En ese caso onChange no se usa.
 */
export function InlineInput({
  id,
  label,
  value,
  placeholder,
  invalid,
  onChange,
  readOnly,
}: InlineInputProps) {
  if (readOnly) {
    return (
      <span
        id={id}
        aria-label={label}
        aria-invalid={invalid || undefined}
        data-invalid={invalid ? "true" : undefined}
        className="oferta-inline"
      >
        {value || placeholder}
      </span>
    );
  }

  const width = Math.min(Math.max(value.length, placeholder.length) + 2, 46);
  return (
    <input
      id={id}
      type="text"
      value={value}
      placeholder={placeholder}
      aria-label={label}
      aria-invalid={invalid || undefined}
      data-invalid={invalid ? "true" : undefined}
      onChange={(e) => onChange?.(e.target.value)}
      className="oferta-inline"
      style={{ width: `${width}ch` }}
    />
  );
}