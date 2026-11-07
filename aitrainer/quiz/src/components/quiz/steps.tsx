"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import type { ActivityDef, CategoryDef } from "@/lib/activities";
import type { PhoneChoice } from "@/lib/device-check";
import type { WeekPlan } from "@/lib/schedule";
import { calcEarnings, formatMinutes, RATE_TIERS } from "@/lib/schedule";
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
        <br />
        <br />
        La meta innegociable del proyecto:{" "}
        <strong className="text-sky-600">
          100 horas aprobadas al mes para asegurar tu Salario Base
        </strong>
        . (Y si quieres maximizar, apunta a 160 h/mes para activar los bonos y ganar $450 o más).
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

export function HeadmountStep({
  onYes,
  onNo,
  onOwn,
  exitLabel,
  rethinkMessage,
  onExit,
  onReconsider,
  showRethink,
}: {
  onYes: () => void;
  onNo: () => void;
  onOwn: () => void;
  exitLabel: string;
  rethinkMessage: ReactNode;
  onExit: () => void;
  onReconsider: () => void;
  showRethink: boolean;
}) {
  return (
    <StepShell
      title="Te entregamos el headmount"
      subtitle="Te entregamos el headmount 100% gratis: grabas en primera persona con el celular montado en él. Si ya tienes tu propio headmount, también puedes continuar."
    >
      <StepVideo
        src="https://pub-71544807e7b74f1e9b0511c42bf56e31.r2.dev/entrena-la-ia-hoy/usetheheadmount.mp4"
        poster={`${basePath}/images/head-mount.jpg`}
        label="Cómo se usa el headmount"
        className="aspect-video w-full rounded-2xl border border-slate-200 bg-slate-100 object-cover"
      />

      {/* Reglas fusionadas (antes pasos 5 + 11 + 12) */}
      <div className="mt-5 space-y-2">
        {[
          {
            emoji: "🎬",
            text: "El headmount se usa durante toda la sesión de grabación.",
          },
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

      <p className="mt-5 text-base font-semibold text-slate-900">
        ¿Aceptas las reglas y quieres recibir tu headmount?
      </p>
      {showRethink ? (
        <div className="mt-4">
          <Rethink
            message={rethinkMessage}
            onContinue={onReconsider}
            onExit={onExit}
            exitLabel={exitLabel}
          />
        </div>
      ) : (
        <div className="mt-4 grid gap-3">
          <Option onClick={onYes}>
            ✅ Sí, acepto las reglas y quiero recibir mi headmount
          </Option>
          <Option onClick={onOwn}>
            <span className="mr-2">😎</span> Ya tengo mi propio headmount
          </Option>
          <Option danger onClick={onNo}>
            ❌ No, ahora mismo no puedo
          </Option>
        </div>
      )}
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

/* -------------------- Paso 10 · Entrega del headmount ------------------------- */

const DELIVERY_OPTIONS = [
  {
    value: "zoom",
    emoji: "🚚",
    title: "Envío a oficina Zoom (cobro en destino)",
    detail:
      "Lo enviamos a la oficina Zoom más cercana con cobro en destino. Te reembolsamos ese monto con el pago de tu primera mensualidad.",
  },
  {
    value: "presencial",
    emoji: "🏢",
    title: "Recogerlo físicamente en Caracas o Maracay",
    detail: "Coordinas con nuestro equipo y pasas a retirarlo sin costo de envío.",
  },
  {
    value: "gratis",
    emoji: "🎁",
    title: "Envío sin costo + recogida al recibirlo",
    detail:
      "Si no puedes pagar el cobro en destino, lo enviamos sin costo y te comprometes a buscarlo y empezar desde que lo recibas.",
  },
  {
    value: "propio",
    emoji: "📱",
    title: "Tengo ya mi headmount propio",
    detail: "Ya cuento con el soporte de cabeza y no necesito que me envíen uno.",
  },
];

export function DeliveryStep({ value, onPick }: { value: string; onPick: (v: string) => void }) {
  return (
    <StepShell
      title="¿Cómo prefieres recibir tu headmount?"
      subtitle="El headmount es 100% gratis, pero hay que coordinar la entrega. Podemos entregarlo físicamente en Maracay o Caracas, o enviarlo sin costo a cualquier oficina de Zoom."
    >
      <div className="space-y-3">
        {DELIVERY_OPTIONS.map((o) => (
          <button
            key={o.value}
            onClick={() => onPick(o.value)}
            className={`flex w-full items-start gap-4 rounded-2xl border px-5 py-4 text-left transition ${
              value === o.value
                ? "border-sky-400 bg-sky-50 ring-2 ring-sky-200"
                : "border-slate-200 bg-white hover:border-sky-300 hover:bg-sky-50"
            }`}
          >
            <span className="text-2xl">{o.emoji}</span>
            <span>
              <span className="block font-bold text-slate-900">{o.title}</span>
              <span className="mt-1 block text-sm text-slate-500">{o.detail}</span>
            </span>
          </button>
        ))}
      </div>
    </StepShell>
  );
}

/* ---------------- Paso 5 · El compromiso real (160 h/mes) --------------------- */

const COMMIT_METRICS = [
  { big: "100 h/mes", small: "horas aprobadas", sub: "$250 base" },
  { big: "$450+", small: "USDT al mes", sub: "100 h × $250 + extra" },
  { big: "4–8 h/día", small: "según tus días", sub: "ej: 4.5 h × 6 días" },
];

export function CommitmentStep({
  onYes,
  onNo,
  showRethink,
  rethinkMessage,
  onReconsider,
  onExit,
  exitLabel,
  rethinkContinueLabel,
}: {
  onYes: () => void;
  onNo: () => void;
  showRethink: boolean;
  rethinkMessage: ReactNode;
  onReconsider: () => void;
  onExit: () => void;
  exitLabel: string;
  rethinkContinueLabel?: string;
}) {
  return (
    <StepShell
      title="El compromiso real: 100 horas al mes"
      subtitle={
        "No es un trabajo de \"un ratito al día\". Para llegar a la tarifa de $3.33/h extra necesitas 100 horas aprobadas al mes. El mínimo del proyecto son 100 h/mes: si haces menos de 100 h se te pagan a $2/h porque estás por debajo del mínimo. Eso equivale a 4 a 8 horas diarias según los días que elijas. Sé honesto contigo antes de seguir."
      }
    >
      <StepVideo
        src="https://pub-71544807e7b74f1e9b0511c42bf56e31.r2.dev/entrena-la-ia-hoy/tasks.mp4"
        poster={`${basePath}/images/hero-hands.jpg`}
        label="Ejemplos de tareas del hogar"
        className="aspect-video w-full rounded-2xl border border-slate-200 bg-slate-100 object-cover"
      />

      {/* Bloque visual (3 cifras) */}
      <div className="mt-5 grid grid-cols-3 gap-2 md:gap-3">
        {COMMIT_METRICS.map((m) => (
          <div
            key={m.big}
            className="rounded-2xl border border-sky-200 bg-sky-50 px-2 py-4 text-center"
          >
            <p className="text-base font-bold leading-tight text-slate-900 md:text-lg">
              {m.big}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold leading-tight text-slate-500">
              {m.small}
            </p>
            <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-sky-600">
              {m.sub}
            </p>
          </div>
        ))}
      </div>

      <p className="mt-5 text-base font-semibold text-slate-900">
        ¿Puedes sostener 4.5+ horas diarias, 6 días a la semana?
      </p>
      {showRethink ? (
        <div className="mt-4">
          <Rethink
            message={rethinkMessage}
            onContinue={onReconsider}
            onExit={onExit}
            exitLabel={exitLabel}
            continueLabel={rethinkContinueLabel}
          />
        </div>
      ) : (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <Option onClick={onYes}>
            ✅ Sí, puedo sostener 6+ horas diarias, 6 días a la semana
          </Option>
          <Option danger onClick={onNo}>
            ❌ No puedo dedicar ese tiempo
          </Option>
        </div>
      )}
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

  const earnings = calcEarnings(dailyHours, days.length);

  /* Recalibración: minutos/día que faltan para alcanzar una meta mensual.
     Mensual = horas/día × días/semana × 4.33 semanas. */
  const minsTo = (target: number) =>
    Math.ceil(((target - earnings.monthlyHours) / (Math.max(1, days.length) * 4.33)) * 60);

  return (
    <StepShell
      title="Diseña tu jornada"
      subtitle="Mueve los controles y mira en tiempo real cuánto ganarías cada mes. El mínimo para asegurar tu Salario Base son 100 h/mes; de ahí en adelante, cada hora extra suma $3.33/h. Sé honesto contigo mismo: un plan realista se cumple. Recuerda: para alcanzar la Tarifa Máxima necesitas 160 h/mes; eso se logra con 6.5 h/día, 6 días a la semana. ⚠️ Aviso: este cálculo es una estimación basada en horas aprobadas por la IA. Tu ingreso final depende de la cantidad de minutos efectivamente aprobados."
    >
      {/* ---------- Calculadora en vivo ---------- */}
      <div className="overflow-hidden rounded-3xl border border-sky-200 bg-gradient-to-br from-sky-50 to-blue-50">
        <div className="p-6 text-center">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-sky-600">
            Tu ingreso estimado
          </p>
          <p className="mt-2 text-5xl font-bold tracking-tight text-slate-900 tabular-nums">
            ${earnings.salary}
            <span className="ml-1 text-xl font-bold text-sky-600">USDT</span>
          </p>
          <p className="mt-1 text-sm text-slate-500">al mes, pagados por Binance</p>

          <div className="mt-4 flex items-center justify-center gap-2 text-sm">
            <span className="rounded-lg bg-white px-3 py-1.5 font-bold text-slate-700 shadow-sm">
              {earnings.monthlyHours} h/mes
            </span>
            <span className="text-slate-400">×</span>
            <span className="rounded-lg bg-white px-3 py-1.5 font-bold text-sky-600 shadow-sm">
              {earnings.rateLabel}
            </span>
            <span className="text-slate-400">=</span>
            <span className="rounded-lg bg-sky-500 px-3 py-1.5 font-bold text-white shadow-sm">
              ${earnings.salary}
            </span>
          </div>
        </div>

        {/* Escalera de niveles */}
        <div className="grid grid-cols-3 gap-px bg-sky-200">
          {RATE_TIERS.map((tier, i) => {
            const active = i === earnings.tierIndex;
            return (
              <div
                key={tier.key}
                className={`p-3 text-center transition ${
                  active ? "bg-sky-500 text-white" : "bg-white/80 text-slate-500"
                }`}
              >
                <p className="text-lg leading-none">{tier.emoji}</p>
                <p
                  className={`mt-1 text-base font-bold ${active ? "text-white" : "text-slate-700"}`}
                >
                  {tier.payment}
                </p>
                <p
                  className={`text-[10px] font-semibold leading-tight ${
                    active ? "text-sky-100" : "text-slate-400"
                  }`}
                >
                  {tier.range}
                </p>
                {active && (
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-white">
                    ● Tu nivel
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {/* Mensaje motivador del siguiente nivel */}
        {earnings.next ? (
          <div className="border-t border-sky-200 bg-white/70 p-4">
            <div className="mb-2 flex items-center justify-between text-xs font-bold">
              <span className={earnings.belowMinimum ? "text-amber-600" : "text-sky-700"}>
                {earnings.belowMinimum
                  ? `⚠️ Te faltan ${earnings.next.extraHours} h para el mínimo del proyecto`
                  : `🚀 A ${earnings.next.extraHours} h del siguiente nivel`}
              </span>
              <span className="text-slate-400">
                {earnings.monthlyHours} / {earnings.next.targetHours} h
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-200">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  earnings.belowMinimum
                    ? "bg-gradient-to-r from-amber-400 to-amber-500"
                    : "bg-gradient-to-r from-sky-400 to-blue-500"
                }`}
                style={{ width: `${Math.max(4, earnings.progressToNext)}%` }}
              />
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-600">
              💡 Con solo{" "}
              <strong className="text-slate-900">
                {earnings.next.extraHoursPerDay} min más al día
              </strong>{" "}
              llegas a <strong>{earnings.next.targetHours} h/mes</strong> y tu tarifa sube a{" "}
          <strong className="text-sky-600">
            {earnings.next.targetRate.toFixed(2)}/h extra para TODAS tus horas
          </strong>
              . Eso son{" "}
              <strong className="text-sky-600">+${earnings.next.gain} USDT</strong> extra al mes →{" "}
              <strong>${earnings.next.targetSalary}</strong>.
            </p>
          </div>
        ) : (
          <div className="border-t border-sky-200 bg-white/70 p-4 text-xs leading-relaxed text-slate-600">
            👑 <strong className="text-slate-900">¡Nivel Élite alcanzado!</strong> Estás en la
            Tarifa Máxima de <strong className="text-sky-600">$450+</strong>. Este es el perfil
            que más valoramos: entrega prioritaria del headmount y acompañamiento directo de un
            supervisor.
          </div>
        )}
      </div>

      {/* ---------- Avisos de recalibración (<160 h / <100 h) ---------- */}
          {earnings.monthlyHours < 100 ? (
        <div className="mt-4 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm leading-relaxed text-rose-800">
          🚩 Con esta jornada llegas a <strong>{earnings.monthlyHours} h/mes</strong>: estás por
          debajo del mínimo del proyecto y tu tarifa sería de <strong>$2/h</strong>. Para alcanzar
          el mínimo de <strong>100 h/mes</strong> y asegurar tu Salario Base de <strong>$250</strong>, te faltan{" "}
          <strong>{Math.max(1, minsTo(100))} min al día</strong>.
        </div>
      ) : earnings.monthlyHours < 160 ? (
        <div className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm leading-relaxed text-amber-800">
          ⚠️ Con esta jornada llegas a <strong>{earnings.monthlyHours} h/mes</strong> y no alcanzas
          la Tarifa Máxima de <strong>$450+</strong>. Te faltan{" "}
          <strong>{Math.max(1, minsTo(160))} min al día</strong> para llegar a 160 h/mes.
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
          min={4.5}
          max={8}
          step={0.1}
          value={dailyHours}
          onChange={(e) => onChange(Number(e.target.value), days)}
          className="mt-4 w-full accent-sky-500"
        />
        <div className="mt-1 flex justify-between text-xs text-slate-400">
          <span>4.5 h</span>
          <span className="font-semibold text-sky-600">4.6 h (meta: 120 h/mes)</span>
          <span>8 h</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {[4.6, 6.5, 8].map((h) => (
            <button
              key={h}
              onClick={() => onChange(h, days)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                dailyHours === h
                  ? "border-sky-400 bg-sky-100 text-sky-700"
                  : "border-slate-200 bg-white text-slate-500 hover:border-slate-300"
              }`}
            >
              {h === 4.6 ? "4.6 h · meta 120 h/mes" : h === 6.5 ? "6.5 h · meta 160 h/mes" : `${h} h/día`}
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
        📊 Tu semana: <strong className="text-slate-700">{earnings.weeklyHours} h</strong> ·
        Cálculo mensual sobre 4.33 semanas · Solo cuentan las horas aprobadas por la IA
      </p>
    </StepShell>
  );
}

/* ------------------------- Paso 9 · Actividades ------------------------------- */

export function ActivitiesStep({
  selected,
  onToggle,
  onToggleCategory,
  activities,
  categories,
  loading,
  error,
  onRetry,
}: {
  selected: number[];
  onToggle: (id: number) => void;
  onToggleCategory: (cat: string, ids: number[]) => void;
  activities: ActivityDef[];
  categories: CategoryDef[];
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
}) {
  const [query, setQuery] = useState("");
  const categoryMeta = useMemo(
    () => new Map(categories.map((c) => [c.key, c])),
    [categories],
  );
  const byCategory = useMemo(() => {
    const q = query.trim().toLowerCase();
    const map = new Map<string, ActivityDef[]>();
    for (const c of categories) map.set(c.key, []);
    for (const a of activities) {
      if (q && !a.name.toLowerCase().includes(q)) continue;
      if (!map.has(a.category)) map.set(a.category, []);
      map.get(a.category)!.push(a);
    }
    return map;
  }, [activities, categories, query]);

  return (
    <StepShell
      title="¿Qué actividades puedes hacer normalmente?"
      subtitle="Marca todo lo que podrías grabar de verdad en tu casa. Con esto armamos tu rotación semanal para que nunca repitas lo mismo dos días seguidos."
    >
      <div className="mb-4 rounded-2xl border border-sky-200 bg-sky-50 p-4 text-xs leading-relaxed text-slate-600">
        🎬 <strong className="text-slate-900">Cómo se graba cada tarea:</strong> un clip de{" "}
        <strong>20–30 minutos</strong> por actividad (una tarea = un clip). Mientras más
        actividades marques, más variada será tu semana y más fácil será sostener el ritmo sin
        aburrirte.
      </div>
      {error && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900">
          <span>
            ⚠️ No pudimos cargar la lista de tareas en vivo desde el rank. Estás viendo el catálogo
            local.
          </span>
          {onRetry && (
            <button
              onClick={onRetry}
              className="ml-auto rounded-lg bg-amber-300 px-3 py-1.5 text-[11px] font-bold text-amber-900 transition hover:bg-amber-400"
            >
              Reintentar
            </button>
          )}
        </div>
      )}
      <div className="mb-4 flex items-center justify-between gap-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="🔍 Buscar actividad…"
          className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 placeholder-slate-400 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
        />
        <span className="whitespace-nowrap rounded-xl bg-sky-100 px-3 py-2 text-sm font-bold text-sky-700">
          {selected.length} ✓
        </span>
      </div>
      {loading && activities.length === 0 ? (
        <div className="space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-10 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
      ) : (
        <div className="max-h-[420px] space-y-4 overflow-y-auto pr-1">
          {[...byCategory.entries()].map(([key, acts]) => {
            if (acts.length === 0) return null;
            const cat = categoryMeta.get(key) ?? { key, label: key, emoji: "🎬" };
            const allIn = acts.every((a) => selected.includes(a.id));
            return (
              <div key={key}>
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    {cat.emoji} {cat.label}
                  </p>
                  <button
                    onClick={() => onToggleCategory(cat.key, acts.map((a) => a.id))}
                    className="text-xs font-bold text-sky-600 hover:underline"
                  >
                    {allIn ? "Quitar todas" : "Todas"}
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {acts.map((a) => {
                    const on = selected.includes(a.id);
                    return (
                      <button
                        key={a.id}
                        onClick={() => onToggle(a.id)}
                        className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                          on
                            ? "border-sky-400 bg-sky-100 text-sky-700"
                            : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                        }`}
                      >
                        {a.emoji} {a.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {selected.length > 0 && selected.length < 4 && (
        <p className="mt-3 text-xs font-semibold text-amber-600">
          ⚠️ Selecciona al menos 4 actividades para una semana con buena variedad.
        </p>
      )}
    </StepShell>
  );
}

/* ------------------------- Paso 10 · Meta y salario --------------------------- */

export function SalaryStep({
  plan,
  onYes,
  onNo,
}: {
  plan: WeekPlan;
  onYes: () => void;
  onNo: () => void;
}) {
  return (
    <StepShell
      title="Tu meta personal está calculada"
      subtitle="Esto es lo que ganarías cada mes con tu jornada. Antes de continuar, entiende bien cómo funciona tu pago."
    >
      <div className="rounded-3xl border border-sky-200 bg-gradient-to-br from-sky-50 to-blue-50 p-6 text-center">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-sky-600">
          Tu meta mensual
        </p>
        <p className="mt-2 text-5xl font-bold tracking-tight text-slate-900 tabular-nums">
          ${plan.salary.toFixed(0)}
          <span className="ml-1 text-xl font-bold text-sky-600">USDT</span>
        </p>
      <p className="mt-3 text-sm text-slate-600">
        <strong className="text-slate-900">{plan.monthlyHours} horas aprobadas</strong> ·{" "}
        <strong className="text-sky-600">{plan.rateLabel}</strong>
      </p>
      </div>

      {plan.suggestion ? (
        <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-800">
          💰 <strong>Estás cerca del siguiente nivel:</strong> con{" "}
          <strong>{plan.suggestion.extraHours} horas más al mes</strong> (
          {Math.ceil(plan.suggestion.extraHours / Math.max(1, plan.weeklyHours / 7))} min extra al
          día) llegarías a <strong>{plan.suggestion.targetHours} h</strong> y cobrarías{" "}
          <strong>${plan.suggestion.targetRate.toFixed(2)}/h por TODAS tus horas del mes</strong>,
          no solo por las nuevas. 🔥
        </div>
      ) : (
        <div className="mt-4 rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-800">
          👑 <strong>¡Nivel Élite!</strong> Estás en la Tarifa Máxima de <strong>$450+</strong>.
          Este perfil tiene prioridad en la entrega del headmount y acompañamiento directo de un
          supervisor.
        </div>
      )}

      {/* Educación: cómo funciona el pago */}
      <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-5">
        <p className="text-sm font-bold text-slate-900">📚 Cómo funciona tu pago, en 4 puntos</p>
        <div className="mt-3 space-y-2 text-xs leading-relaxed text-slate-600">
          {[
            {
              e: "📅",
              t: "El ciclo va del día 1 al último día del mes. Cobras los primeros 7 días del mes siguiente.",
            },
            {
              e: "🤖",
              t: "Solo cuentan los minutos aprobados por la IA. Un video mal encuadrado o sin manos visibles no suma.",
            },
            {
              e: "📈",
              t: "La tarifa que alcances aplica de forma retroactiva a todas tus horas del mes.",
            },
            {
              e: "💳",
              t: "El pago llega en USDT por Binance, directo del cliente a tu wallet.",
            },
          ].map((i) => (
            <div key={i.t} className="flex items-start gap-2">
              <span className="text-base">{i.e}</span>
              <span>{i.t}</span>
            </div>
          ))}
        </div>
      </div>

      <p className="mt-5 text-base font-semibold text-slate-900">
        ¿Confirmas que tienes la capacidad, intención y compromiso de cumplir con esas horas
        mensualmente?
      </p>
      <div className="mt-4 space-y-3">
        <Option active onClick={onYes}>
          ✅ Sí, puedo hacer al menos esas horas. Posiblemente incluso más
        </Option>
        <Option danger onClick={onNo}>
          ❌ No, no voy a poder cumplir con esa carga de horas mensuales
        </Option>
      </div>
    </StepShell>
  );
}

/* ----------------------- Pasos 12-13 · Reglas y privacidad -------------------- */

export function RulesStep({
  step,
  total,
  title,
  subtitle,
  onYes,
  onNo,
  showRethink,
  rethinkMessage,
  onReconsider,
  onExit,
  exitLabel,
  bullets,
}: {
  step?: number;
  total?: number;
  title: string;
  subtitle: string;
  onYes: () => void;
  onNo: () => void;
  showRethink: boolean;
  rethinkMessage: ReactNode;
  onReconsider: () => void;
  onExit: () => void;
  exitLabel: string;
  bullets: { emoji: string; text: string }[];
}) {
  return (
    <StepShell step={step} total={total} title={title} subtitle={subtitle}>
      <div className="space-y-2">
        {bullets.map((b) => (
          <div
            key={b.text}
            className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700"
          >
            <span className="text-xl">{b.emoji}</span>
            <span>{b.text}</span>
          </div>
        ))}
      </div>
      {showRethink ? (
        <div className="mt-4">
          <Rethink
            message={rethinkMessage}
            onContinue={onReconsider}
            onExit={onExit}
            exitLabel={exitLabel}
          />
        </div>
      ) : (
        <div className="mt-5 grid gap-3 md:grid-cols-2">
          <Option onClick={onYes}>✅ Sí, lo entiendo y lo acepto</Option>
          <Option danger onClick={onNo}>
            ❌ No
          </Option>
        </div>
      )}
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

/** Normaliza el número venezolano al formato internacional +58XXXXXXXXXX */
function normalizeWhatsapp(raw: string): string | null {
  let d = raw.replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  if (d.startsWith("0")) d = d.slice(1); // 0412… → 412…
  if (!d.startsWith("58")) d = `58${d}`;
  // 58 + 10 dígitos locales = 12 dígitos
  if (!/^58[0-9]{10}$/.test(d)) return null;
  return `+${d}`;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function LeadFormStep({
  plan,
  onSubmit,
}: {
  plan: WeekPlan;
  onSubmit: (contact: LeadContact) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [email, setEmail] = useState("");
  const [idLetter, setIdLetter] = useState("V"); // V = venezolana, E = extranjera
  const [cedula, setCedula] = useState(""); // solo dígitos, 6-8
  const [error, setError] = useState<string | null>(null);
  const [duplicateFields, setDuplicateFields] = useState<DuplicateField[]>([]);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setError(null);
    setDuplicateFields([]);
    if (name.trim().length < 2) {
      setError("Escribe tu nombre completo.");
      return;
    }
    const normalized = normalizeWhatsapp(whatsapp);
    if (!normalized) {
      setError("Escribe un número de WhatsApp válido (ej: 412 123 4567).");
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) {
      setError("Escribe un correo electrónico válido (ej: nombre@gmail.com).");
      return;
    }
    const cedulaDigits = cedula.replace(/\D/g, "");
    if (cedulaDigits.length < 6 || cedulaDigits.length > 8) {
      setError("Escribe tu cédula con 6 a 8 números, sin puntos (ej: 12123123).");
      return;
    }
    const idNumber = `${idLetter}${cedulaDigits}`;
    setLoading(true);
    try {
      await onSubmit({
        name: name.trim(),
        whatsapp: normalized,
        email: cleanEmail,
        idNumber,
      });
    } catch (err) {
      if (err instanceof DuplicateLeadError) {
        setDuplicateFields(err.fields);
      } else {
        setError("No pudimos guardar tu preselección. Intenta de nuevo.");
      }
      setLoading(false);
    }
  };

  return (
    <StepShell
      title="Último paso: tus datos de contacto"
      subtitle={`Con ${formatMinutes((plan.monthlyHours * 60) / 4.33)} a la semana, tu meta es de $${plan.salary.toFixed(0)} USDT/mes. Recibe tu plan semanal personalizado y la validación de tu equipo por WhatsApp.`}
    >
      <div className="space-y-4">
        <div>
          <label className="mb-2 block text-sm font-bold text-slate-700">
            Nombre completo *
          </label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="María Pérez"
            className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-800 placeholder-slate-400 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
          />
        </div>
        <div>
          <label className="mb-2 block text-sm font-bold text-slate-700">
            Número de WhatsApp *
          </label>
          <div
            className={`flex items-center rounded-xl border bg-white focus-within:border-sky-400 focus-within:ring-2 focus-within:ring-sky-100 ${
              duplicateFields.includes("whatsapp")
                ? "border-rose-300 ring-2 ring-rose-100"
                : "border-slate-200"
            }`}
          >
            <span className="border-r border-slate-200 px-4 py-3 text-sm font-bold text-slate-500">
              🇻🇪 +58
            </span>
            <input
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="412 123 4567"
              inputMode="tel"
              autoComplete="tel-national"
              className="w-full bg-transparent px-4 py-3 text-slate-800 placeholder-slate-400 outline-none"
            />
          </div>
          {duplicateFields.includes("whatsapp") && (
            <p className="mt-1.5 text-xs font-bold text-rose-600">
              Este número de WhatsApp ya está registrado.
            </p>
          )}
          <p className="mt-1.5 text-xs text-slate-400">
            Por aquí te contacta tu supervisor para validar tu equipo y coordinar el headmount.
          </p>
        </div>
        <div>
          <label className="mb-2 block text-sm font-bold text-slate-700">
            Correo electrónico *
          </label>
          <div
            className={`flex items-center rounded-xl border bg-white focus-within:border-sky-400 focus-within:ring-2 focus-within:ring-sky-100 ${
              duplicateFields.includes("email")
                ? "border-rose-300 ring-2 ring-rose-100"
                : "border-slate-200"
            }`}
          >
            <span className="border-r border-slate-200 px-4 py-3 text-sm font-bold text-slate-500">
              ✉️
            </span>
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nombre@gmail.com"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              className="w-full bg-transparent px-4 py-3 text-slate-800 placeholder-slate-400 outline-none"
            />
          </div>
          {duplicateFields.includes("email") && (
            <p className="mt-1.5 text-xs font-bold text-rose-600">
              Este correo electrónico ya está registrado.
            </p>
          )}
          <p className="mt-1.5 text-xs text-slate-400">
            Te enviamos tu plan semanal en PDF y las credenciales de la app Minute Data.
          </p>
        </div>
        <div>
          <label className="mb-2 block text-sm font-bold text-slate-700">
            Cédula de identidad *
          </label>
          <div
            className={`flex items-stretch overflow-hidden rounded-xl border bg-white focus-within:border-sky-400 focus-within:ring-2 focus-within:ring-sky-100 ${
              duplicateFields.includes("idNumber")
                ? "border-rose-300 ring-2 ring-rose-100"
                : "border-slate-200"
            }`}
          >
            <span className="flex items-center">
              <select
                value={idLetter}
                onChange={(e) => setIdLetter(e.target.value)}
                aria-label="Letra de la cédula (V = venezolana, E = extranjera)"
                className="cursor-pointer border-none bg-transparent px-3 py-3 text-sm font-bold text-slate-600 outline-none focus:ring-0"
              >
                <option value="V">V</option>
                <option value="E">E</option>
              </select>
            </span>
            <span className="flex items-center border-l border-slate-200 px-2 text-sm font-bold text-slate-400">
              -
            </span>
            <input
              value={cedula}
              onChange={(e) => setCedula(e.target.value.replace(/\D/g, "").slice(0, 8))}
              placeholder="12123123"
              inputMode="numeric"
              autoComplete="on"
              className="w-full bg-transparent px-4 py-3 text-slate-800 placeholder-slate-400 outline-none"
            />
          </div>
          {duplicateFields.includes("idNumber") && (
            <p className="mt-1.5 text-xs font-bold text-rose-600">
              Esta cédula ya está registrada.
            </p>
          )}
          <p className="mt-1.5 text-xs text-slate-400">
            La usamos para validar tu identidad al confirmar tu equipo. Formato:{" "}
            <strong className="text-slate-500">{idLetter}12123123</strong> (6 a 8 números, sin
            puntos).
          </p>
        </div>
        {duplicateFields.length > 0 && (
          <div
            role="alert"
            aria-live="polite"
            className="rounded-2xl border border-rose-200 bg-rose-50 p-4"
          >
            <p className="text-sm font-bold text-rose-700">
              No podemos enviar tu preselección: ya existe un registro con estos datos
            </p>
            <ul className="mt-2 space-y-2 text-sm leading-relaxed text-rose-700">
              {duplicateFields.map((field) => (
                <li key={field}>
                  <strong className="font-bold">{DUPLICATE_FIELD_LABEL[field]}:</strong>{" "}
                  {DUPLICATE_FIELD_MESSAGE[field]}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs font-medium text-rose-600">
              Corrige el dato marcado en rojo. Si ya completaste el quiz y necesitas retomarlo,
              escríbenos por WhatsApp indicando tu nombre y cédula.
            </p>
          </div>
        )}
        {error && (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600">
            {error}
          </p>
        )}
        <PrimaryButton onClick={submit} disabled={loading}>
          {loading ? "Generando tu plan semanal… ⏳" : "Enviar preselección y ver mi plan 🚀"}
        </PrimaryButton>
        <p className="text-center text-xs text-slate-400">
          🔒 Tus datos solo se usan para validar tu aplicación. Sin spam, sin letra pequeña.
        </p>
      </div>
    </StepShell>
  );
}
