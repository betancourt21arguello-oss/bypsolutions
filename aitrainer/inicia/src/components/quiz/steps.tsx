"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import type { ActivityDef, CategoryDef } from "@/lib/activities";
import type { PhoneChoice } from "@/lib/device-check";
import type { WeekPlan } from "@/lib/schedule";
import { formatMinutes } from "@/lib/schedule";
import { LEVEL_LABELS, payFor, rateFor, WEEKS_PER_MONTH, monthlyFromWeekly } from "@/lib/tiers";
import { HERO_VIDEO } from "@/lib/media";
import type { MinuteExperienceCheck } from "@/lib/supabase-client";
import {
  DuplicateLeadError,
  DUPLICATE_FIELD_LABEL,
  DUPLICATE_FIELD_MESSAGE,
  type DuplicateField,
} from "@/lib/lead-errors";

/** Total de pasos del quiz (referencia; el progreso real lo da el contexto). */
export const TOTAL_STEPS = 13;

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/**
 * Video remoto (R2) con degradación elegante: si la red falla o el host no
 * responde, se muestra el poster local en lugar de un reproductor roto.
 */
function StepVideo({
  src,
  poster,
  className,
  label,
}: {
  src: string;
  poster: string;
  className: string;
  label?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return <img src={poster} alt={label ?? ""} className={className} />;
  }

  return (
    <video
      src={src}
      poster={poster}
      autoPlay
      muted
      loop
      playsInline
      preload="metadata"
      aria-label={label}
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

/* ------------------------------ Progreso ------------------------------- */

interface StepProgress {
  step: number;
  total: number;
}

const StepProgressContext = createContext<StepProgress | null>(null);

export function StepProgressProvider({
  step,
  total,
  children,
}: StepProgress & { children: ReactNode }) {
  return (
    <StepProgressContext.Provider value={{ step, total }}>
      {children}
    </StepProgressContext.Provider>
  );
}

export function useStepProgress(): StepProgress {
  return useContext(StepProgressContext) ?? { step: 1, total: TOTAL_STEPS };
}

/* ---------------------------------- UI base ---------------------------------- */

export function StepShell({
  step,
  total,
  title,
  subtitle,
  children,
}: {
  step?: number;
  total?: number;
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const progress = useStepProgress();
  const currentStep = progress.step || step || 1;
  const currentTotal = progress.total || total || TOTAL_STEPS;
  const pct = Math.round((currentStep / currentTotal) * 100);
  return (
    <div className="animate-step mx-auto w-full max-w-2xl">
      <div className="mb-6">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
          <span>
            Paso {currentStep} de {currentTotal}
          </span>
          <span className="text-sky-600">{pct}% completado</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-400 to-blue-500 transition-all duration-700"
            style={{ width: `${Math.max(4, pct)}%` }}
          />
        </div>
      </div>

      <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm md:p-10">
        <h2 className="text-2xl font-bold leading-tight tracking-tight text-slate-900 md:text-3xl">
          {title}
        </h2>
        {subtitle && (
          <p className="mt-3 text-base leading-relaxed text-slate-600">{subtitle}</p>
        )}
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}

export function Option({
  active,
  onClick,
  children,
  danger,
}: {
  active?: boolean;
  onClick: () => void;
  children: ReactNode;
  danger?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full rounded-2xl border px-5 py-4 text-left font-semibold transition ${
        active
          ? danger
            ? "border-rose-400 bg-rose-50 text-rose-700 ring-2 ring-rose-200"
            : "border-sky-400 bg-sky-50 text-sky-700 ring-2 ring-sky-200"
          : danger
            ? "border-slate-200 bg-white text-slate-700 hover:border-rose-300 hover:bg-rose-50"
            : "border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50"
      }`}
    >
      {children}
    </button>
  );
}

export function PrimaryButton({
  onClick,
  disabled,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="w-full rounded-2xl bg-gradient-to-r from-sky-500 to-blue-500 px-6 py-4 text-base font-bold text-white shadow-lg shadow-sky-500/25 transition hover:from-sky-600 hover:to-blue-600 hover:shadow-sky-500/35 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:from-sky-500 disabled:hover:to-blue-500"
    >
      {children}
    </button>
  );
}

/* --------------------------- Reconsideración suave --------------------------- */

function Rethink({
  message,
  onContinue,
  onExit,
  exitLabel,
  continueLabel,
}: {
  message: ReactNode;
  onContinue: () => void;
  onExit: () => void;
  exitLabel: string;
  continueLabel?: string;
}) {
  return (
    <div className="animate-step rounded-2xl border border-sky-200 bg-sky-50 p-5">
      <div className="flex gap-3">
        <span className="text-2xl">🤝</span>
        <div className="flex-1">
          <p className="text-sm leading-relaxed text-slate-700">{message}</p>
          <div className="mt-4 grid gap-3">
            <button
              onClick={onContinue}
              className="rounded-xl bg-gradient-to-r from-sky-500 to-blue-500 px-5 py-3 text-sm font-bold text-white shadow-md shadow-sky-500/25 transition hover:from-sky-600 hover:to-blue-600"
            >
              {continueLabel ?? "¡Sí! Puedo comprometerme — continuar →"}
            </button>
            <button
              onClick={onExit}
              className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-500 transition hover:bg-slate-50"
            >
              {exitLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ Paso 1 · Teléfono ---------------------------- */

const PHONES: Array<{ value: PhoneChoice; label: string; emoji: string }> = [
  { value: "iphone", label: "Sí, tengo un iPhone 12 o superior", emoji: "🍏" },
  { value: "samsung", label: "Sí, tengo un Samsung S21 o superior", emoji: "🤖" },
  { value: "pixel", label: "Sí, tengo un Google Pixel 6 o superior", emoji: "📸" },
];

export function PhoneStep({
  value,
  onPick,
  onNoAplica,
  hint,
  pending,
}: {
  value: string;
  onPick: (v: PhoneChoice) => void;
  onNoAplica: () => void;
  /** Pista del equipo detectado ("Parece que estás en un iPhone…"). */
  hint?: string | null;
  /** true mientras se verifica el equipo real (filtro estricto). */
  pending?: boolean;
}) {
  return (
    <StepShell
      title="¿Tienes un teléfono compatible?"
      subtitle="Tu celular es tu cámara de trabajo: se monta en el headmount y graba todo en primera persona. El sistema validará tu modelo automáticamente."
    >
      {hint && (
        <p className="mb-4 flex items-start gap-2 rounded-xl bg-sky-50 px-4 py-2.5 text-xs font-semibold text-sky-700">
          <span aria-hidden>🔎</span>
          <span>{hint}</span>
        </p>
      )}

      {/* Aviso del filtro estricto: es parte del truco de validación (el equipo real manda). */}
      <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-[13px] leading-relaxed text-amber-900">
        <strong className="font-bold">Importante:</strong> haz este registro desde el celular con el
        que vas a grabar. Vamos a verificar que coincida: si eliges un modelo distinto al del equipo
        desde el que estás entrando, no podrás continuar.
      </div>

      <div className={`space-y-3 ${pending ? "pointer-events-none opacity-50" : ""}`}>
        {PHONES.map((p) => (
          <Option key={p.value} active={value === p.value} onClick={() => onPick(p.value)}>
            <span className="mr-2">{p.emoji}</span> {p.label}
          </Option>
        ))}
        <Option danger active={value === "none"} onClick={onNoAplica}>
          ❌ No, no tengo un equipo compatible
        </Option>
      </div>

      <p className="mt-4 text-center text-xs text-slate-400">
        {pending
          ? "⏳ Verificando tu equipo…"
          : "ⓘ Si tu teléfono es más reciente que estos modelos, también aplica."}
      </p>
    </StepShell>
  );
}

/* ------------------------------- Paso 2 · POV -------------------------------- */

export function PovStep({ onNext }: { onNext: () => void }) {
  return (
    <StepShell
      title="La cámara ve lo que tú ves"
      subtitle="Así es como los robots aprenden a moverse por el mundo real — y así es como tú generas ingresos desde casa grabando tareas rutinarias."
    >
      <div className="overflow-hidden rounded-2xl border border-slate-200">
        <StepVideo
          src={HERO_VIDEO}
          poster={`${basePath}/images/hero-hands.jpg`}
          label="Persona grabando en primera persona"
          className="h-52 w-full object-cover md:h-64"
        />
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
        {[
          { emoji: "🎥", label: "Headmount a 45°, manos libres" },
          { emoji: "📐", label: "1080p · 30 FPS · horizontal" },
          { emoji: "🔒", label: "Privacidad: ningún rostro visible" },
          { emoji: "✂️", label: "Una tarea = un solo clip" },
        ].map((f) => (
          <div
            key={f.label}
            className="flex items-center gap-2 rounded-xl bg-sky-50 p-3 text-slate-700"
          >
            <span className="text-xl">{f.emoji}</span>
            <span className="text-xs font-semibold">{f.label}</span>
          </div>
        ))}
      </div>
      <p className="mt-5 text-sm leading-relaxed text-slate-600">
        No grabas tu rutina diaria de forma aleatoria. Cada día la app publica una lista de
        actividades permitidas (limpieza, mantenimiento, etc.) y tú armas una rutina nueva con ellas
        para sostenerla entre <strong className="text-slate-900">4 y 7 horas diarias</strong>.
      </p>
      <div className="mt-6">
        <PrimaryButton onClick={onNext}>¡Entendido, quiero esto! 🎯</PrimaryButton>
      </div>
    </StepShell>
  );
}

/* --------------------------- Paso 3 y 4 · País / Fibra ------------------------ */

export function YesNoStep({
  step,
  total,
  title,
  subtitle,
  yesLabel = "Sí",
  noLabel = "No",
  onYes,
  onNo,
  icon,
}: {
  step?: number;
  total?: number;
  title: string;
  subtitle?: string;
  yesLabel?: string;
  noLabel?: string;
  onYes: () => void;
  onNo: () => void;
  icon?: string;
}) {
  return (
    <StepShell step={step} total={total} title={title} subtitle={subtitle}>
      <div className="grid gap-3 md:grid-cols-2">
        <Option onClick={onYes}>
          <span className="mr-2">{icon ?? "✅"}</span> {yesLabel}
        </Option>
        <Option danger onClick={onNo}>
          ❌ {noLabel}
        </Option>
      </div>
    </StepShell>
  );
}

/* ------------------------- Paso 7 · Headmount (video) ------------------------- */

export type HeadmountChoice = "comodato" | "compra" | "propio";

export function HeadmountStep({ onPick }: { onPick: (choice: HeadmountChoice) => void }) {
  return (
    <StepShell
      title="Te entregamos el headmount"
      subtitle="Te entregamos el headmount 100% gratis: grabas en primera persona con el celular montado en él. Si ya tienes tu propio headmount, también puedes continuar. O puedes comprarlo con nosotros."
    >
      <StepVideo
        src="https://pub-71544807e7b74f1e9b0511c42bf56e31.r2.dev/entrena-la-ia-hoy/usetheheadmount.mp4"
        poster={`${basePath}/images/head-mount.jpg`}
        label="Cómo se usa el headmount"
        className="aspect-video w-full rounded-2xl border border-slate-200 bg-slate-100 object-cover"
      />

      <div className="mt-5 space-y-2">
        {[
          { emoji: "🎬", text: "El headmount se usa durante toda la sesión de grabación." },
          {
            emoji: "🤖",
            text: "Solo se compensan los minutos aprobados por la IA (encuadre, luz, estabilidad y tarea correcta).",
          },
          {
            emoji: "🎭",
            text: "Ningún rostro en los videos: ni el tuyo, ni reflejos, ni fotos de personas.",
          },
        ].map((b) => (
          <div
            key={b.text}
            className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700"
          >
            <span className="text-xl">{b.emoji}</span>
            <span>{b.text}</span>
          </div>
        ))}
      </div>

      <p className="mt-5 text-base font-semibold text-slate-900">¿Cómo quieres recibir tu headmount?</p>
      <div className="mt-4 grid gap-3">
        <Option onClick={() => onPick("comodato")}>
          🎁 Aplicar a comodato (headmount gratis, bajo contrato de comodato)
        </Option>
        <Option onClick={() => onPick("compra")}>
          🛒 Comprar el headmount (costo $20, al llegar a 51 horas te reembolsamos $20 USDT junto con
          tu pago)
        </Option>
        <Option onClick={() => onPick("propio")}>
          <span className="mr-2">😎</span> Ya tengo mi propio headmount
        </Option>
      </div>
    </StepShell>
  );
}

/* ------------------- Paso 7a · Contrato de comodato ------------------------- */

export function ContractStep({
  onAccept,
  onBuy,
  onOwn,
}: {
  onAccept: (signature: string) => void;
  onBuy: () => void;
  onOwn: () => void;
}) {
  const [committed, setCommitted] = useState(false);
  const [signature, setSignature] = useState("");
  const canSign = committed && signature.trim().length >= 3;

  return (
    <StepShell
      title="Contrato de comodato"
      subtitle="Lee el contrato, confirma tu compromiso y firma para continuar con el headmount en comodato."
    >
      {/* Placeholder: el PDF del contrato se agrega en una fase posterior. */}
      <div className="flex aspect-[4/3] w-full flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
        <span className="text-4xl">📄</span>
        <p className="mt-3 text-sm font-semibold text-slate-700">Contrato de comodato · Entrenadores</p>
        <p className="mt-1 text-xs text-slate-500">[PDF pendiente de agregar]</p>
      </div>

      <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <input
          type="checkbox"
          checked={committed}
          onChange={(e) => setCommitted(e.target.checked)}
          className="mt-1 h-5 w-5 accent-sky-500"
        />
        <span className="text-sm font-semibold text-slate-800">
          Me comprometo a grabar mínimo 50 horas mensuales
        </span>
      </label>

      <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
        <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Firma (escribe tu nombre completo)
        </label>
        <input
          type="text"
          value={signature}
          onChange={(e) => setSignature(e.target.value)}
          placeholder="Nombre y apellido"
          className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-base text-slate-900 outline-none focus:border-sky-400"
        />
      </div>

      <div className="mt-5 grid gap-3">
        <Option active={canSign} onClick={() => canSign && onAccept(signature.trim())}>
          ✅ Acepto las condiciones
        </Option>
        <Option onClick={onBuy}>
          🛒 Prefiero comprar el headmount (valor $20, se te reembolsa $20 USDT al llegar a 51 horas)
        </Option>
        <Option onClick={onOwn}>😎 Ya tengo mi headmount propio</Option>
      </div>
      {!canSign ? (
        <p className="mt-3 text-center text-xs text-slate-400">
          Marca la casilla y escribe tu firma para aceptar el contrato.
        </p>
      ) : null}
    </StepShell>
  );
}

/* ------------------- Paso 8 · Disponibilidad inmediata ------------------------ */

const AVAILABILITY_OPTIONS = [
  { value: "immediate", emoji: "🚀", label: "Sí, puedo empezar de inmediato", points: 10 },
  {
    value: "soon",
    emoji: "📅",
    label: "Sí, pero necesito 1-2 semanas para organizarme",
    points: 5,
  },
  { value: "unsure", emoji: "⏳", label: "Todavía no sé cuándo", points: 0 },
];

export function AvailabilityStep({
  availability,
  impediment,
  onPick,
  onImpediment,
}: {
  availability: string;
  impediment: boolean | null;
  onPick: (v: string, points: number) => void;
  onImpediment: (v: boolean) => void;
}) {
  return (
    <StepShell
      title="Disponibilidad inmediata"
      subtitle="Dos preguntas cortas para priorizar la entrega de tu headmount. Sé honesto: esto no te descarta, solo ordena la lista de espera."
    >
      <p className="text-base font-semibold text-slate-900">
        ¿Puedes empezar esta misma semana si te entregamos el headmount?
      </p>
      <div className="mt-3 space-y-3">
        {AVAILABILITY_OPTIONS.map((o) => (
          <Option
            key={o.value}
            active={availability === o.value}
            onClick={() => onPick(o.value, o.points)}
          >
            <span className="mr-2">{o.emoji}</span> {o.label}
          </Option>
        ))}
      </div>

      <p className="mt-6 text-base font-semibold text-slate-900">
        ¿Hay algo que te impida cumplir 100 horas al mes?
      </p>
      <p className="mt-1 text-sm text-slate-500">
        (viaje prolongado, otra jornada completa, estudios de tiempo completo)
      </p>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <Option danger active={impediment === true} onClick={() => onImpediment(true)}>
          🚩 Sí, tengo un impedimento
        </Option>
        <Option active={impediment === false} onClick={() => onImpediment(false)}>
          ✅ No, nada me lo impide
        </Option>
      </div>
    </StepShell>
  );
}

/* ---------------- Paso 5 · El compromiso real (160 h/mes) --------------------- */

const COMMIT_METRICS = [
  { big: "$2 → $4", small: "USDT por hora aprobada", sub: "según nivel y horas" },
  { big: "101+ h", small: "tramo de tarifa máxima", sub: "todas tus horas suben" },
  { big: "4–8 h/día", small: "según tus días", sub: "ej: 4.5 h × 6 días" },
];

export type CommitmentBand = "under50" | "50to80" | "100plus";

const COMMITMENT_OPTIONS: { value: CommitmentBand; emoji: string; label: string; detail: string }[] = [
  { value: "under50", emoji: "🌱", label: "Menos de 50 horas al mes", detail: "Tarifa de $2/h" },
  { value: "50to80", emoji: "⚡", label: "Entre 50 y 80 horas al mes", detail: "Tarifa de $2.50/h (Pro)" },
  { value: "100plus", emoji: "🚀", label: "100 horas o más", detail: "Tarifa de $3 a $4/h según tu nivel" },
];

export function CommitmentStep({
  onPick,
}: {
  onPick: (band: CommitmentBand) => void;
}) {
  return (
    <StepShell
      title="El compromiso real: 100 horas al mes"
      subtitle="No es un trabajo de “un ratito al día”. Se requiere constancia y rutina. Los tops agentes hacen hasta 140 horas al mes. Entre más produces, mejor es tu tarifa."
    >
      <StepVideo
        src="https://pub-71544807e7b74f1e9b0511c42bf56e31.r2.dev/entrena-la-ia-hoy/tasks.mp4"
        poster={`${basePath}/images/hero-hands.jpg`}
        label="Ejemplos de tareas del hogar"
        className="aspect-video w-full rounded-2xl border border-slate-200 bg-slate-100 object-cover"
      />

      <div className="mt-5 grid grid-cols-3 gap-2 md:gap-3">
        {COMMIT_METRICS.map((m) => (
          <div
            key={m.big}
            className="rounded-2xl border border-sky-200 bg-sky-50 px-2 py-4 text-center"
          >
            <p className="text-base font-bold leading-tight text-slate-900 md:text-lg">{m.big}</p>
            <p className="mt-0.5 text-[11px] font-semibold leading-tight text-slate-500">{m.small}</p>
            <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-sky-600">{m.sub}</p>
          </div>
        ))}
      </div>

      <p className="mt-5 text-base font-semibold text-slate-900">
        ¿Cuántas horas aprobadas al mes puedes hacer?
      </p>
      <div className="mt-4 grid gap-3">
        {COMMITMENT_OPTIONS.map((o) => (
          <Option key={o.value} onClick={() => onPick(o.value)}>
            <span className="mr-2">{o.emoji}</span> {o.label}
            <span className="ml-2 text-xs font-semibold text-slate-400">· {o.detail}</span>
          </Option>
        ))}
      </div>
    </StepShell>
  );
}

/* ------------------------- Paso 6 · Horas y días ------------------------------ */

const DAY_OPTIONS = [
  { value: 1, short: "Lun", label: "Lunes" },
  { value: 2, short: "Mar", label: "Martes" },
  { value: 3, short: "Mié", label: "Miércoles" },
  { value: 4, short: "Jue", label: "Jueves" },
  { value: 5, short: "Vie", label: "Viernes" },
  { value: 6, short: "Sáb", label: "Sábado" },
  { value: 0, short: "Dom", label: "Domingo" },
];

export function HoursStep({
  dailyHours,
  days,
  onChange,
}: {
  dailyHours: number;
  days: number[];
  onChange: (hours: number, days: number[]) => void;
}) {
  const toggleDay = (d: number) => {
    if (days.includes(d)) {
      if (days.length > 1) onChange(dailyHours, days.filter((x) => x !== d));
    } else {
      onChange(dailyHours, [...days, d]);
    }
  };

  const weeklyHours = Math.round(dailyHours * days.length * 10) / 10;
  const monthlyHours = monthlyFromWeekly(weeklyHours);
  const nextTarget = [81, 101].find((t) => t > monthlyHours) ?? null;
  const minsTo = (target: number) =>
    Math.max(1, Math.ceil(((target - monthlyHours) / (Math.max(1, days.length) * WEEKS_PER_MONTH)) * 60));

  return (
    <StepShell title="Diseña tu jornada">
      {/* ---------- Calculadora en vivo ---------- */}
      <div className="overflow-hidden rounded-3xl border border-sky-200 bg-gradient-to-br from-sky-50 to-blue-50">
        <div className="p-6 text-center">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-sky-600">
            Tu ingreso estimado al mes
          </p>
          <p className="mt-2 text-sm text-slate-500">
            <strong className="text-slate-800">{monthlyHours} h/mes</strong> aprobadas · pagado en USDT
          </p>
        </div>

        <div className="grid grid-cols-3 gap-px bg-sky-200">
          {(["operador", "pro", "elite"] as const).map((level) => (
            <div key={level} className="bg-white/80 p-3 text-center">
              <p className="text-xs font-bold text-slate-700">{LEVEL_LABELS[level]}</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
                ${Math.round(payFor(level, monthlyHours))}
              </p>
              <p className="text-[10px] font-semibold text-slate-500">
                ${rateFor(level, monthlyHours).toFixed(2)}/h
              </p>
            </div>
          ))}
        </div>

        {nextTarget ? (
          <div className="border-t border-sky-200 bg-white/70 p-4 text-xs leading-relaxed text-slate-600">
            🚀 Con <strong className="text-slate-900">{minsTo(nextTarget)} min más al día</strong>{" "}
            llegas a <strong>{nextTarget} h/mes</strong> y en Operador tu tarifa sube a{" "}
            <strong className="text-sky-600">${rateFor("operador", nextTarget).toFixed(2)}/h</strong>{" "}
            para todas tus horas.
          </div>
        ) : (
          <div className="border-t border-sky-200 bg-white/70 p-4 text-xs leading-relaxed text-slate-600">
            👑 Con esta jornada estás en el tramo de <strong className="text-slate-900">101 h+</strong>:
            la tarifa más alta de cada nivel aplica a todas tus horas.
          </div>
        )}
      </div>

      {monthlyHours <= 50 ? (
        <div className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm leading-relaxed text-amber-800">
          ⚠️ Con esta jornada llegas a <strong>{monthlyHours} h/mes</strong>: tramo de 1–50 h, con
          tarifa de <strong>$2/h</strong>. Para subir de tramo, aumenta tus horas diarias o tus días.
        </div>
      ) : null}

      {/* ---------- Horas por día ---------- */}
      <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <label className="text-sm font-bold text-slate-700">⏰ Horas de grabación por día</label>
          <span className="rounded-xl bg-sky-100 px-3 py-1 text-lg font-bold text-sky-700 tabular-nums">
            {dailyHours} h
          </span>
        </div>
        <input
          type="range"
          min={1}
          max={8}
          step={0.1}
          value={dailyHours}
          onChange={(e) => onChange(Number(e.target.value), days)}
          className="mt-4 w-full accent-sky-500"
        />
        <div className="mt-1 flex justify-between text-xs text-slate-400">
          <span>1 h</span>
          <span>8 h</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {[2, 4, 6.5].map((h) => (
            <button
              key={h}
              onClick={() => onChange(h, days)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                dailyHours === h
                  ? "border-sky-400 bg-sky-100 text-sky-700"
                  : "border-slate-200 bg-white text-slate-500 hover:border-slate-300"
              }`}
            >
              {h} h/día
            </button>
          ))}
        </div>
      </div>

      {/* ---------- Días de la semana ---------- */}
      <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <label className="text-sm font-bold text-slate-700">📆 ¿Qué días puedes trabajar?</label>
          <span className="rounded-xl bg-slate-100 px-3 py-1 text-sm font-bold text-slate-600">
            {days.length} días
          </span>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {DAY_OPTIONS.map((d) => (
            <button
              key={d.value}
              onClick={() => toggleDay(d.value)}
              className={`rounded-xl border px-4 py-2 text-sm font-bold transition ${
                days.includes(d.value)
                  ? "border-sky-400 bg-sky-100 text-sky-700"
                  : "border-slate-200 bg-white text-slate-500 hover:border-slate-300"
              }`}
            >
              {d.short}
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-slate-500">
          👑 Deja <strong className="text-slate-700">1 día libre real</strong> a la semana (Domingo
          recomendado): descansar es parte del sistema y evita que abandones al mes.
        </p>
      </div>

      <p className="mt-4 rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-500">
        📊 Tu semana: <strong className="text-slate-700">{weeklyHours} h</strong> · Cálculo mensual
        sobre 4.33 semanas · Solo cuentan las horas aprobadas por la IA
      </p>
    </StepShell>
  );
}

/* ---------------- Paso · Experiencia en Minute y comparativa ----------------- */

function checkStatusCopy(check: MinuteExperienceCheck | null): {
  tone: "ok" | "warn";
  text: string;
} | null {
  if (!check || check.status === "not_attempted") return null;
  if (check.status === "verified") {
    return {
      tone: "ok",
      text: "Validamos tu experiencia contra nuestros registros. Tu perfil pasa como Tier 2 verificado.",
    };
  }
  if (check.status === "found_code_mismatch") {
    return {
      tone: "warn",
      text: "Encontramos tu correo, pero el código de organización no coincide. Un supervisor lo revisará manualmente.",
    };
  }
  if (check.status === "not_found") {
    return {
      tone: "warn",
      text: "No pudimos validar automáticamente. Puedes continuar; un supervisor lo revisará manualmente.",
    };
  }
  return {
    tone: "warn",
    text: "La validación no está disponible ahora. Puedes continuar; un supervisor lo revisará manualmente.",
  };
}

export function ExperienceStep({
  experience,
  minuteEmail,
  minuteCode,
  minuteCheck,
  proofRequired,
  validating,
  onPickExperience,
  onEmail,
  onCode,
  onValidate,
  onNext,
}: {
  experience: boolean | null;
  minuteEmail: string;
  minuteCode: string;
  minuteCheck: MinuteExperienceCheck | null;
  proofRequired: boolean;
  validating: boolean;
  onPickExperience: (value: boolean) => void;
  onEmail: (value: string) => void;
  onCode: (value: string) => void;
  onValidate: () => void;
  onNext: () => void;
}) {
  const status = checkStatusCopy(minuteCheck);
  const needsProof = experience === true && proofRequired;
  const canContinue =
    experience === false ||
    (experience === true &&
      (!needsProof || (minuteEmail.trim().length > 0 && minuteCode.trim().length > 0)));

  return (
    <StepShell
      title="Tu experiencia en Minute"
      subtitle="Hay varias empresas wave3 que ofrecen trabajos parecidos. Trabajar con nosotros, que somos un BPO, tiene ventajas y también algunas contras. Los dos modelos son válidos; al final depende de tus objetivos."
    >
      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sm text-slate-700">
          <p className="font-bold text-sky-700">🏢 BPO (nosotros)</p>
          <ul className="mt-2 space-y-1.5 text-xs leading-relaxed">
            <li>• Estructura y supervisores con atención humana y personalizada.</li>
            <li>• Un equipo que aboga por ti y por tus pagos.</li>
            <li>• Información detallada de tu productividad.</li>
            <li>• Comunidad, bonos, premios y concursos.</li>
            <li>• Apoyo con el headmount y otros recursos.</li>
          </ul>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
          <p className="font-bold text-slate-800">🧑‍💻 Wave3 independiente</p>
          <ul className="mt-2 space-y-1.5 text-xs leading-relaxed">
            <li>• Más autonomía y menos intermediarios.</li>
            <li>• Sin la estructura, el respaldo de pagos, la supervisión personalizada ni el apoyo logístico de un BPO.</li>
          </ul>
        </div>
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900">
          <p className="text-sm font-bold">Tier 1 · Academia</p>
          <ul className="mt-2 space-y-1">
            <li>• Cliente que te enseña desde cero.</li>
            <li>• $2/h.</li>
            <li>• Si cumples la meta de 100 h, todas tus horas se pagan a $2.5/h.</li>
            <li>• Después de las 100 h, cada hora extra se paga a $3.33/h.</li>
          </ul>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs leading-relaxed text-emerald-900">
          <p className="text-sm font-bold">Tier 2 · Cliente exigente</p>
          <ul className="mt-2 space-y-1">
            <li>• Requiere experiencia y conocer las prácticas que causan rechazo de videos.</li>
            <li>• $3.5/h si cumples el mínimo de 81 h/mes.</li>
          </ul>
        </div>
      </div>

      <p className="mt-6 text-base font-semibold text-slate-900">
        ¿Ya tienes experiencia usando la app de Minute para grabar?
      </p>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <Option active={experience === true} onClick={() => onPickExperience(true)}>
          🎬 Sí, ya grabé con Minute
        </Option>
        <Option danger active={experience === false} onClick={() => onPickExperience(false)}>
          🌱 No, sería mi primera vez
        </Option>
      </div>

      {experience === true && (
        <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-xs font-semibold text-slate-500">
            Con estos datos intentamos validar tu experiencia contra nuestros registros. No pedimos
            tu contraseña.
          </p>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-slate-700">
                Correo con el que grabaste en Minute
              </span>
              <input
                value={minuteEmail}
                onChange={(e) => onEmail(e.target.value)}
                type="email"
                inputMode="email"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="nombre@gmail.com"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 placeholder-slate-400 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-slate-700">
                Código de organización con el que grabaste
              </span>
              <input
                value={minuteCode}
                onChange={(e) => onCode(e.target.value)}
                type="text"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="Ej: BYP-EMPOWERLINK"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 placeholder-slate-400 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
              />
            </label>
          </div>

          <button
            onClick={onValidate}
            disabled={validating || !minuteEmail.trim() || !minuteCode.trim()}
            className="mt-3 rounded-xl border border-sky-300 bg-white px-4 py-2 text-xs font-bold text-sky-700 transition hover:bg-sky-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {validating ? "Validando… ⏳" : "Validar con nuestros registros"}
          </button>

          {status && (
            <div
              className={`mt-3 rounded-xl border p-3 text-xs leading-relaxed ${
                status.tone === "ok"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-amber-200 bg-amber-50 text-amber-800"
              }`}
            >
              {status.text}
              {minuteCheck?.found && (
                <div className="mt-2 grid grid-cols-2 gap-1 font-semibold sm:grid-cols-4">
                  <span>Minutos: {minuteCheck.minutes ?? 0}</span>
                  <span>Videos: {minuteCheck.videos ?? 0}</span>
                  <span>Rechazados: {minuteCheck.rejected ?? 0}</span>
                  <span>Código: {minuteCode || "—"}</span>
                </div>
              )}
              {!proofRequired && minuteCheck?.status !== "verified" && (
                <p className="mt-1 text-[11px] opacity-80">
                  En esta variante puedes continuar sin validar: el supervisor lo revisará.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      <div className="mt-5">
        <PrimaryButton onClick={onNext} disabled={!canContinue}>
          {!canContinue
            ? needsProof
              ? "Responde y completa correo y código para continuar"
              : "Elige una opción para continuar"
            : "Continuar →"}
        </PrimaryButton>
      </div>
    </StepShell>
  );
}

/* ---------------- Paso · Motivación y exclusividad -------------------------- */

export function MotivationStep({
  motivation,
  exclusivity,
  onMotivation,
  onExclusivity,
  onNext,
}: {
  motivation: string;
  exclusivity: boolean;
  onMotivation: (value: string) => void;
  onExclusivity: (value: boolean) => void;
  onNext: () => void;
}) {
  const length = motivation.trim().length;
  const valid = length >= 20 && length <= 500 && exclusivity;

  return (
    <StepShell
      title="Antes de terminar"
      subtitle="Queremos conocerte un poco más y dejar claro un punto importante del proyecto."
    >
      <label className="block">
        <span className="text-base font-semibold text-slate-900">
          ¿Por qué quieres grabar con nosotros?
        </span>
        <textarea
          value={motivation}
          onChange={(e) => onMotivation(e.target.value.slice(0, 500))}
          rows={4}
          placeholder="Cuéntanos qué te motiva y cómo planeas sostener tu jornada."
          className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 placeholder-slate-400 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
        />
      </label>
      <p
        className={`mt-1 text-right text-xs ${
          length > 0 && length < 20 ? "text-amber-600" : "text-slate-400"
        }`}
      >
        {length}/500 {length > 0 && length < 20 ? "· mínimo 20 caracteres" : ""}
      </p>

      <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-700">
        <input
          type="checkbox"
          checked={exclusivity}
          onChange={(e) => onExclusivity(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-sky-500"
        />
        <span>
          Entiendo que no puedo grabar para dos empresas simultáneamente y que hacerlo es motivo de
          baneo y posible pérdida de horas.
        </span>
      </label>

      <div className="mt-5">
        <PrimaryButton onClick={onNext} disabled={!valid}>
          {valid ? "Continuar a mis datos →" : "Completa tu respuesta y acepta la exclusividad"}
        </PrimaryButton>
      </div>
    </StepShell>
  );
}

/* -------- Paso · Datos del lead (antes Paso 14) ---------------------------- */

export interface LeadContact {
  name: string;
  whatsapp: string;
  email: string;
  idNumber: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
