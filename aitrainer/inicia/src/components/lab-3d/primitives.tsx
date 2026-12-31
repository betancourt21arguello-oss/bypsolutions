import type { ReactNode } from "react";

/** Tarjeta de paso: la escena y la pregunta son una sola pieza integrada. */
export function PanelShell({
  step,
  title,
  subtitle,
  children,
  scene,
  sceneLabel,
  accent,
}: {
  step: string;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  /** Escena (3D, video o SVG) integrada en la parte superior de la tarjeta. */
  scene?: ReactNode;
  sceneLabel?: string;
  accent?: string;
}) {
  return (
    <section className="card paso-entrada overflow-hidden">
      {scene && (
        <div className="relative h-[196px] w-full border-b border-[var(--borde-suave)] bg-[linear-gradient(180deg,#f8fbff_0%,#e9f1fa_100%)] sm:h-[240px]">
          {scene}
          {sceneLabel && (
            <span className="absolute left-3 top-3 rounded-full border border-[var(--borde)] bg-white/90 px-2.5 py-1 text-[0.68rem] font-medium text-[var(--tinta-suave)] backdrop-blur-sm">
              {sceneLabel}
            </span>
          )}
        </div>
      )}
      {/* La escena permanece montada; solo el contenido entra con una transición suave. */}
      <div key={step} className="paso-entrada p-5 sm:p-6">
        <p className="font-mono-ui text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--tinta-tenue)]">
          {step}
        </p>
        {title && (
          <h2 className="mt-1.5 text-[1.35rem] font-semibold leading-snug tracking-[-0.01em] text-[var(--tinta)] sm:text-[1.55rem]">
            {title}
          </h2>
        )}
        {subtitle && (
          <p className="mt-2 text-[0.93rem] leading-relaxed text-[var(--tinta-suave)]">{subtitle}</p>
        )}
        <div className="mt-5 space-y-4" style={accent ? { ["--acento" as string]: accent } : undefined}>
          {children}
        </div>
      </div>
    </section>
  );
}

export function ChoiceButton({
  selected,
  label,
  detail,
  onClick,
  disabled,
  dotColor,
  multi,
  badge,
  compact,
}: {
  selected: boolean;
  label: string;
  detail?: string;
  onClick: () => void;
  disabled?: boolean;
  dotColor?: string;
  multi?: boolean;
  badge?: string;
  /** Variante más compacta para grillas de dos columnas en móvil (evita que textos largos toquen el radio). */
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      className={compact ? "choice choice-compact" : "choice"}
      aria-pressed={selected}
      disabled={disabled}
      data-active={selected}
      onClick={onClick}
    >
      <span className="min-w-0 flex-1 pr-1">
        {badge && (
          <span className="mb-1.5 inline-flex items-center gap-1 rounded-full border border-[#efce93] bg-[#fcf1de] px-2 py-0.5 text-[0.66rem] font-semibold uppercase tracking-[0.08em] text-[#8a5206]">
            {badge}
          </span>
        )}
        <span
          className={`block break-words font-medium leading-snug text-[var(--tinta)] ${
            compact ? "text-[0.83rem] sm:text-[0.9rem]" : "text-[0.98rem]"
          }`}
        >
          {label}
        </span>
        {detail && <span className="mt-0.5 block text-[0.82rem] leading-relaxed text-[var(--tinta-suave)]">{detail}</span>}
      </span>
      {multi ? (
        <span
          aria-hidden="true"
          className={`flex shrink-0 items-center justify-center rounded-md border text-[13px] font-semibold ${
            compact ? "h-5 w-5" : "h-6 w-6"
          } ${
            selected ? "border-[var(--azul)] bg-[var(--azul)] text-white" : "border-[var(--borde)] bg-white text-transparent"
          }`}
        >
          ✓
        </span>
      ) : (
        <span
          aria-hidden="true"
          className={`flex shrink-0 items-center justify-center rounded-full border-2 ${
            compact ? "h-5 w-5" : "h-6 w-6"
          } ${
            selected ? "border-[var(--azul)]" : "border-[var(--borde)]"
          }`}
        >
          {selected && (
            <span
              className={compact ? "h-2.5 w-2.5 rounded-full" : "h-3 w-3 rounded-full"}
              style={{ background: dotColor ?? "var(--azul)" }}
            />
          )}
        </span>
      )}
    </button>
  );
}

export function PrimaryButton({
  children,
  onClick,
  disabled,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button type="button" className="btn-primary" onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

export function GhostButton({
  children,
  onClick,
  disabled,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button type="button" className="btn-ghost" onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

/** Barra de acción inferior fija: mantiene el CTA siempre al alcance del pulgar. */
export function ActionBar({ children }: { children: ReactNode }) {
  return <div className="action-bar">{children}</div>;
}

export function ProgressDots({ total, current, label }: { total: number; current: number; label?: string }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[11px] font-medium text-[var(--tinta-tenue)]">
        <span>
          {current + 1} de {total}
        </span>
        {label && <span className="truncate pl-2">{label}</span>}
      </div>
      <div className="flex gap-1" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={current + 1} aria-label={label ?? "Progreso"}>
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className={`h-1 flex-1 rounded-full transition-colors ${
              i <= current ? "bg-[var(--azul)]" : "bg-[var(--borde)]"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

export function Note({
  children,
  tone = "info",
  live = false,
}: {
  children: ReactNode;
  tone?: "info" | "success" | "warn" | "error";
  live?: boolean;
}) {
  const map = {
    info: "bg-[var(--azul-suave)] border-[var(--azul-borde)] text-[#2c5578]",
    success: "bg-[#e8f6f0] border-[#b9dfcd] text-[#0f6b51]",
    warn: "bg-[#fdf4e3] border-[#eed6a8] text-[#8a5a09]",
    error: "bg-[#fdeef1] border-[#efc3cd] text-[#98324c]",
  }[tone];
  return (
    <div
      {...(live ? { role: "status", "aria-live": "polite" as const } : {})}
      className={`rounded-xl border px-3.5 py-2.5 text-[0.86rem] leading-relaxed ${map}`}
    >
      {children}
    </div>
  );
}

export function Field({
  id,
  label,
  value,
  onChange,
  placeholder,
  inputMode,
  autoComplete,
  maxLength,
  max,
  hint,
  type = "text",
  readOnly = false,
  disabled = false,
  required = false,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  inputMode?: "text" | "tel" | "email" | "numeric";
  autoComplete?: string;
  maxLength?: number;
  max?: string;
  hint?: string;
  type?: "text" | "email" | "password" | "date" | "tel";
  readOnly?: boolean;
  disabled?: boolean;
  required?: boolean;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-[0.85rem] font-medium text-[var(--tinta-suave)]">
        {label}
      </label>
      <input
        id={id}
        className="field mt-1.5"
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        inputMode={inputMode}
        autoComplete={autoComplete}
        maxLength={maxLength}
        max={max}
        readOnly={readOnly}
        disabled={disabled || readOnly}
        required={required}
        aria-readonly={readOnly || undefined}
      />
      {hint && <p className="mt-1 text-[0.76rem] text-[var(--tinta-tenue)]">{hint}</p>}
    </div>
  );
}

export function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="card-soft px-3.5 py-3">
      <p className="font-mono-ui text-[10px] uppercase tracking-[0.1em] text-[var(--tinta-tenue)]">{label}</p>
      <p className="mt-1 text-[1.05rem] font-semibold" style={{ color: tone ?? "var(--tinta)" }}>
        {value}
      </p>
    </div>
  );
}
