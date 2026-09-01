"use client";

import { SECTORS, TOTAL_ACTIVITIES, getSector, type SectorId } from "@/lib/catalog";
import { getCycleInfo, type CycleInfo } from "@/lib/cycle";
import {
  MIN_MONTHLY_HOURS,
  RATE_USD,
  formatNumber,
  type Criteria,
  type FailReason,
  type Situation,
} from "@/lib/scoring";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Building2,
  CalendarDays,
  Check,
  CircleAlert,
  Clock3,
  EyeOff,
  FileText,
  Hand,
  HeartHandshake,
  IdCard,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquareText,
  Minus,
  Plus,
  ShieldCheck,
  Smartphone,
  UserRound,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

type Step =
  | "landing"
  | "situation"
  | "sector"
  | "activities"
  | "volume"
  | "voluntary"
  | "privacy"
  | "contact"
  | "analyzing"
  | "result";

type ResultPayload = {
  id: number;
  qualified: boolean;
  fitScore: number;
  failReason: FailReason;
  criteria: Criteria;
  totalHours: number;
  estimatedMonthlyUsd: number;
  ownerName: string;
  email: string;
  sector: string;
};

const QUESTION_STEPS: Step[] = [
  "situation",
  "sector",
  "activities",
  "volume",
  "voluntary",
  "privacy",
  "contact",
];

const ANALYZE_ITEMS = [
  "Compatibilidad de sus actividades con proyectos activos",
  "Volumen mensual de horas rutinarias",
  "Compromiso de participación voluntaria",
  "Autenticidad y protocolo de privacidad",
];

const WORKER_PRESETS = [1, 3, 5, 10, 20];
const HOUR_PRESETS = [20, 40, 80, 120, 160];

export function QuizApp() {
  const [step, setStep] = useState<Step>("landing");
  const [situation, setSituation] = useState<Situation | null>(null);
  const [sector, setSector] = useState<SectorId | null>(null);
  const [activities, setActivities] = useState<string[]>([]);
  const [workers, setWorkers] = useState(3);
  const [hoursPerWorker, setHoursPerWorker] = useState(80);
  const [voluntary, setVoluntary] = useState<boolean | null>(null);
  const [authenticity, setAuthenticity] = useState<boolean | null>(null);
  const [ownerName, setOwnerName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [rif, setRif] = useState("");
  const [businessAddress, setBusinessAddress] = useState("");
  const [motivation, setMotivation] = useState("");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function handleMotivationChange(value: string) {
    if (value.length <= 500) {
      setMotivation(value);
    }
  }
  const [error, setError] = useState("");
  const [result, setResult] = useState<ResultPayload | null>(null);
  const [analyzeTick, setAnalyzeTick] = useState(0);
  const [selectedFlash, setSelectedFlash] = useState<string | null>(null);
  const [cycle, setCycle] = useState<CycleInfo | null>(null);

  useEffect(() => {
    setCycle(getCycleInfo(new Date()));
  }, []);

  useEffect(() => {
    if (step !== "analyzing") return;
    setAnalyzeTick(0);
    const timers = [700, 1400, 2100, 2800].map((ms, index) =>
      window.setTimeout(() => setAnalyzeTick(index + 1), ms),
    );
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [step]);

  const stepIndex = QUESTION_STEPS.indexOf(step);
  const progress =
    stepIndex >= 0
      ? (stepIndex + 1) / QUESTION_STEPS.length
      : step === "analyzing" || step === "result"
        ? 1
        : 0;

  const sectorInfo = getSector(sector);
  const totalHours = workers * hoursPerWorker;
  const estimate = totalHours * RATE_USD;

  function goNext(next: Step) {
    setError("");
    setStep(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function pickAndAdvance(value: string, apply: () => void, next: Step) {
    setSelectedFlash(value);
    apply();
    window.setTimeout(() => {
      setSelectedFlash(null);
      goNext(next);
    }, 280);
  }

  function toggleActivity(id: string) {
    setActivities((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  async function submitLead() {
    if (ownerName.trim().length < 2) {
      setError("Escriba el nombre completo del propietario.");
      return;
    }
    if (businessName.trim().length < 2) {
      setError("Escriba el nombre comercial del negocio.");
      return;
    }
    if (rif.trim().length < 2) {
      setError("Escriba el RIF comercial del negocio.");
      return;
    }
    if (businessAddress.trim().length < 5) {
      setError("Escriba la dirección del negocio.");
      return;
    }
    if (motivation.trim().length < 10) {
      setError("Cuéntenos qué le motiva a postular con nosotros (mínimo 10 caracteres).");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Ingrese un correo electrónico válido.");
      return;
    }
    if (!situation || !sector || voluntary === null || authenticity === null) {
      setError("Complete todas las preguntas para continuar.");
      return;
    }

    setSubmitting(true);
    setError("");
    setStep("analyzing");

    try {
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerName: ownerName.trim(),
          businessName: businessName.trim(),
          rif: rif.trim(),
          businessAddress: businessAddress.trim(),
          motivation: motivation.trim(),
          email: email.trim(),
          situation,
          sector,
          activities,
          workers,
          hoursPerWorker,
          voluntaryCommitment: voluntary,
          guaranteesAuthenticity: authenticity,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "No pudimos completar la evaluación.");
      }
      window.setTimeout(() => {
        setResult({
          id: data.id,
          qualified: data.qualified,
          fitScore: data.fitScore,
          failReason: data.failReason,
          criteria: data.criteria,
          totalHours: data.totalHours,
          estimatedMonthlyUsd: data.estimatedMonthlyUsd,
          ownerName: data.ownerName,
          email: data.email,
          sector: data.sector,
        });
        setStep("result");
        setSubmitting(false);
      }, 3400);
    } catch (err) {
      setSubmitting(false);
      setStep("contact");
      setError(err instanceof Error ? err.message : "Intente de nuevo en un momento.");
    }
  }

  function back() {
    const map: Partial<Record<Step, Step>> = {
      situation: "landing",
      sector: "situation",
      activities: "sector",
      volume: "activities",
      voluntary: "volume",
      privacy: "voluntary",
      contact: "privacy",
    };
    const prev = map[step];
    if (prev) goNext(prev);
  }

  function reset() {
    setStep("landing");
    setSituation(null);
    setSector(null);
    setActivities([]);
    setWorkers(3);
    setHoursPerWorker(80);
    setVoluntary(null);
    setAuthenticity(null);
    setOwnerName("");
    setBusinessName("");
    setRif("");
    setBusinessAddress("");
    setMotivation("");
    setEmail("");
    setResult(null);
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const showProgress = stepIndex >= 0;

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-24 -top-24 h-80 w-80 rounded-full bg-[#b9e3f2] blur-3xl" />
        <div className="absolute right-[-80px] top-32 h-96 w-96 rounded-full bg-[#cfeaf4] blur-3xl" />
        <div className="absolute bottom-[-80px] left-1/3 h-72 w-72 rounded-full bg-[#d7f0e8] blur-3xl" />
        <div className="grain absolute inset-0 opacity-30 mix-blend-multiply" />
      </div>

      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5">
        <img src="/brand/logo.png" alt="ByP Solutions" className="h-10 w-auto sm:h-12" />
        <div className="flex items-center gap-2 rounded-full bg-white/70 px-3 py-1.5 text-xs font-medium text-[#3d6d82] shadow-sm ring-1 ring-[#c5e4ef]">
          <ShieldCheck className="h-3.5 w-3.5" />
          Programa con evaluación previa
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-5xl px-4 pb-16">
        {showProgress && (
          <div className="mx-auto mb-6 max-w-2xl">
            <div className="mb-2 flex items-center justify-between text-xs font-medium text-[#4f7c8f]">
              <button
                type="button"
                onClick={back}
                className="inline-flex items-center gap-1 text-[#3d6d82] hover:text-[#14313e]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Atrás
              </button>
              <span>
                Paso {stepIndex + 1} de {QUESTION_STEPS.length}
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/70 ring-1 ring-[#cfe6ef]">
              <div
                className="progress-fill h-full rounded-full bg-gradient-to-r from-[#7ec8dc] to-[#4f9dbb]"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            </div>
          </div>
        )}

        {step === "landing" && <Landing cycle={cycle} onStart={() => goNext("situation")} />}

        {step === "situation" && (
          <SituationStep
            selected={situation}
            flash={selectedFlash}
            onPick={(value) => pickAndAdvance(value, () => setSituation(value), "sector")}
          />
        )}

        {step === "sector" && (
          <SectorStep
            selected={sector}
            flash={selectedFlash}
            onPick={(value) =>
              pickAndAdvance(
                value,
                () => {
                  setSector(value);
                  setActivities([]);
                },
                "activities",
              )
            }
          />
        )}

        {step === "activities" && sectorInfo && (
          <ActivitiesStep
            sectorName={sectorInfo.name}
            emoji={sectorInfo.emoji}
            items={sectorInfo.activities}
            selected={activities}
            onToggle={toggleActivity}
            onContinue={() => goNext("volume")}
          />
        )}

        {step === "volume" && (
          <VolumeStep
            workers={workers}
            hours={hoursPerWorker}
            onWorkers={setWorkers}
            onHours={setHoursPerWorker}
            onContinue={() => goNext("voluntary")}
          />
        )}

        {step === "voluntary" && (
          <VoluntaryStep
            selected={voluntary}
            flash={selectedFlash}
            onPick={(value) => pickAndAdvance(String(value), () => setVoluntary(value), "privacy")}
          />
        )}

        {step === "privacy" && (
          <PrivacyStep
            selected={authenticity}
            flash={selectedFlash}
            onPick={(value) =>
              pickAndAdvance(String(value), () => setAuthenticity(value), "contact")
            }
          />
        )}

        {step === "contact" && (
          <ContactStep
            ownerName={ownerName}
            businessName={businessName}
            rif={rif}
            businessAddress={businessAddress}
            motivation={motivation}
            email={email}
            totalHours={totalHours}
            estimate={estimate}
            cycle={cycle}
            error={error}
            submitting={submitting}
            onName={setOwnerName}
            onBusinessName={setBusinessName}
            onRif={setRif}
            onBusinessAddress={setBusinessAddress}
            onMotivation={handleMotivationChange}
            onEmail={setEmail}
            onSubmit={submitLead}
          />
        )}

        {step === "analyzing" && <AnalyzingStep tick={analyzeTick} />}

        {step === "result" && result && (
          <ResultStep result={result} cycle={cycle} onReset={reset} />
        )}
      </main>
    </div>
  );
}

/* ----------------------------- Landing ----------------------------- */

function Landing({ cycle, onStart }: { cycle: CycleInfo | null; onStart: () => void }) {
  return (
    <section className="grid items-center gap-8 lg:grid-cols-[1.05fr_0.95fr]">
      <div className="rise">
        <span className="inline-flex items-center gap-2 rounded-full bg-white/80 px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-[#3d7a93] ring-1 ring-[#c5e4ef]">
          <ShieldCheck className="h-3.5 w-3.5" />
          Solo para empresas que aceptan reglas claras
        </span>
        <h1 className="mt-5 text-[clamp(2.05rem,5vw,3.4rem)] font-semibold leading-[1.08] tracking-tight text-[#14313e]">
          Convierta parte del trabajo real de su empresa en nuevos ingresos.
        </h1>
        <p className="mt-5 max-w-xl text-base leading-relaxed text-[#3d5f6e] sm:text-lg">
          Su equipo ya realiza tareas valiosas todos los días. Determinadas actividades pueden
          grabarse para entrenar sistemas de Inteligencia Artificial. Su empresa recibe{" "}
          <strong className="font-semibold text-[#1a4254]">$3 USD por cada hora grabada y aprobada</strong>.
        </p>

        <ul className="mt-6 grid max-w-lg gap-2 text-sm text-[#2f5566]">
          {[
            "Sin cambiar su operación.",
            "Sin inversión inicial en dispositivos.",
            "Con participación voluntaria de sus trabajadores.",
          ].map((item) => (
            <li key={item} className="flex items-center gap-2">
              <span className="grid h-5 w-5 place-items-center rounded-full bg-[#dff0f7] text-[#2f7a99]">
                <Check className="h-3 w-3" />
              </span>
              {item}
            </li>
          ))}
        </ul>

        <button
          type="button"
          onClick={onStart}
          className="mt-8 inline-flex items-center gap-2 rounded-full bg-[#1a4254] px-6 py-3.5 text-sm font-semibold text-white shadow-[0_16px_30px_rgba(26,66,84,0.28)] transition hover:bg-[#14313e]"
        >
          Quiero evaluar si mi empresa califica
          <ArrowRight className="h-4 w-4" />
        </button>
        <p className="mt-3 text-sm text-[#5a7c8c]">
          Menos de 2 minutos · Evaluamos cada solicitud · No todas las empresas son aceptadas.
        </p>

        <div className="mt-8 rounded-2xl bg-white/70 p-4 ring-1 ring-[#cfe6ef]">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4f9dbb]">
            Nuestras tres reglas de admisión
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {[
              { icon: HeartHandshake, title: "Participación voluntaria", text: "Nadie puede ser obligado a grabar." },
              { icon: Hand, title: "Trabajo real", text: "Rutinas reales, sin actuaciones." },
              { icon: EyeOff, title: "Privacidad estricta", text: "Manos y área de trabajo. Nunca rostros ni datos." },
            ].map((rule) => (
              <div key={rule.title} className="flex gap-2">
                <rule.icon className="mt-0.5 h-4 w-4 shrink-0 text-[#4f9dbb]" />
                <div>
                  <p className="text-sm font-semibold text-[#1a4254]">{rule.title}</p>
                  <p className="text-xs leading-relaxed text-[#5a7c8c]">{rule.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <CycleStrip cycle={cycle} />
      </div>

      <div className="rise-delay relative">
        <div className="overflow-hidden rounded-[28px] shadow-[0_30px_60px_rgba(20,70,90,0.18)] ring-1 ring-white/70">
          <img
            src="/images/hero-hands.jpg"
            alt="Manos trabajando en una rutina real de producción"
            className="h-[420px] w-full object-cover"
          />
        </div>
        <div className="absolute -bottom-5 left-5 right-5 rounded-2xl bg-white/90 p-4 shadow-lg ring-1 ring-[#cfe6ef] backdrop-blur">
          <p className="text-sm font-semibold text-[#1a4254]">
            La IA del futuro aprenderá a hacer estas tareas de alguien.
          </p>
          <p className="mt-1 text-sm text-[#4f7c8f]">
            Puede ser del trabajo real de su equipo. {TOTAL_ACTIVITIES} actividades en 13 sectores ya
            tienen demanda.
          </p>
        </div>
      </div>
    </section>
  );
}

function CycleStrip({ cycle, compact }: { cycle: CycleInfo | null; compact?: boolean }) {
  if (!cycle) return null;
  return (
    <div
      className={`flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl bg-[#eaf6fb] px-4 text-xs text-[#3d6d82] ring-1 ring-[#c5e4ef] ${
        compact ? "mt-4 py-2.5" : "mt-4 py-3"
      }`}
    >
      <span className="inline-flex items-center gap-1.5 font-semibold text-[#1a4254]">
        <CalendarDays className="h-3.5 w-3.5 text-[#4f9dbb]" />
        Ciclo actual: 1–{cycle.currentLastDay} de {cycle.currentMonth}
      </span>
      <span>Pago de horas aprobadas: 3–8 de {cycle.payMonth}</span>
      <span>
        Próximo ciclo: {cycle.nextStartLabel} · en {cycle.daysToNextCycle}{" "}
        {cycle.daysToNextCycle === 1 ? "día" : "días"}
      </span>
    </div>
  );
}

/* --------------------------- Shared pieces -------------------------- */

function ScreenShell({
  kicker,
  title,
  body,
  children,
}: {
  kicker: string;
  title: string;
  body: string;
  children: ReactNode;
}) {
  return (
    <section className="rise mx-auto max-w-2xl">
      <article className="quiz-card rounded-[28px] p-6 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#4f9dbb]">{kicker}</p>
        <h2 className="mt-3 text-[1.65rem] font-semibold leading-tight text-[#14313e] sm:text-3xl">
          {title}
        </h2>
        <p className="mt-3 text-[15px] leading-relaxed text-[#4a6d7c]">{body}</p>
        <div className="mt-6">{children}</div>
      </article>
    </section>
  );
}

function ChoiceButton({
  active,
  onClick,
  children,
  hint,
}: {
  active?: boolean;
  onClick: () => void;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`choice flex w-full items-start gap-3 rounded-2xl border px-4 py-4 text-left ${
        active
          ? "border-[#6eb6d0] bg-[#eaf6fb] ring-2 ring-[#b7dff0]"
          : "border-[#d7e7ee] bg-white hover:border-[#9fd0e2]"
      }`}
    >
      <span
        className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border ${
          active ? "border-[#4f9dbb] bg-[#4f9dbb] text-white" : "border-[#c5dbe4] bg-white"
        }`}
      >
        {active ? <Check className="h-3 w-3" /> : null}
      </span>
      <span>
        <span className="block text-sm font-semibold text-[#1a4254]">{children}</span>
        {hint ? <span className="mt-1 block text-xs leading-relaxed text-[#5a7c8c]">{hint}</span> : null}
      </span>
    </button>
  );
}

function PrimaryButton({
  onClick,
  children,
  disabled,
}: {
  onClick: () => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#1a4254] px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-[#14313e] disabled:opacity-60"
    >
      {children}
    </button>
  );
}

/* ------------------------------ Steps ------------------------------ */

function SituationStep({
  selected,
  flash,
  onPick,
}: {
  selected: Situation | null;
  flash: string | null;
  onPick: (value: Situation) => void;
}) {
  return (
    <ScreenShell
      kicker="Su operación"
      title="Su empresa produce más que servicios: produce conocimiento operativo."
      body="Los sistemas de Inteligencia Artificial del futuro aprenderán a hacer estas tareas de alguien. Puede ser de su equipo. Antes de explicarle cómo se paga, necesitamos entender su situación."
    >
      <p className="mb-3 text-sm font-medium text-[#1a4254]">
        ¿Qué situación describe mejor su operación actual?
      </p>
      <div className="space-y-3">
        <ChoiceButton active={selected === "idle" || flash === "idle"} onClick={() => onPick("idle")}>
          Tenemos tiempos muertos: pagamos salarios y alquiler sin mucha actividad.
        </ChoiceButton>
        <ChoiceButton
          active={selected === "saturated" || flash === "saturated"}
          onClick={() => onPick("saturated")}
        >
          Estamos saturados de trabajo, pero buscamos nuevas líneas de ingreso.
        </ChoiceButton>
        <ChoiceButton active={selected === "unsure" || flash === "unsure"} onClick={() => onPick("unsure")}>
          No estoy seguro, pero me intriga.
        </ChoiceButton>
      </div>
    </ScreenShell>
  );
}

function SectorStep({
  selected,
  flash,
  onPick,
}: {
  selected: SectorId | null;
  flash: string | null;
  onPick: (value: SectorId) => void;
}) {
  return (
    <ScreenShell
      kicker="$3 USD por hora aprobada"
      title="El pago se entrega al propietario del negocio."
      body="Por cada hora grabada y aprobada, su empresa recibe $3 USD. Usted decide cómo compensar a quienes participan: las mismas tareas de siempre, con una nueva motivación para su equipo."
    >
      <p className="mb-3 text-sm font-medium text-[#1a4254]">¿A qué sector pertenece su negocio?</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {SECTORS.map((item) => {
          const active = selected === item.id || flash === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onPick(item.id)}
              className={`choice rounded-2xl border px-4 py-3 text-left ${
                active
                  ? "border-[#6eb6d0] bg-[#eaf6fb] ring-2 ring-[#b7dff0]"
                  : "border-[#d7e7ee] bg-white hover:border-[#9fd0e2]"
              }`}
            >
              <span className="block text-sm font-semibold text-[#1a4254]">
                {item.emoji} {item.name}
              </span>
              <span className="mt-0.5 block text-xs text-[#5a7c8c]">
                {item.short} · {item.activities.length}{" "}
                {item.activities.length === 1 ? "actividad" : "actividades"}
              </span>
            </button>
          );
        })}
      </div>
    </ScreenShell>
  );
}

function ActivitiesStep({
  sectorName,
  emoji,
  items,
  selected,
  onToggle,
  onContinue,
}: {
  sectorName: string;
  emoji: string;
  items: { id: string; name: string; description: string }[];
  selected: string[];
  onToggle: (id: string) => void;
  onContinue: () => void;
}) {
  return (
    <ScreenShell
      kicker={`${emoji} Compatibilidad con proyectos activos`}
      title="Revisamos si sus actividades son compatibles."
      body={`Estas son las tareas de ${sectorName} que hoy tienen demanda. Marque las que su equipo ya realiza. No hay que inventar nada: se graba el trabajo que ya existe.`}
    >
      <p className="mb-3 text-sm font-medium text-[#1a4254]">
        ¿Cuáles de estas actividades ya ocurren en su operación?
      </p>
      <div className="max-h-[360px] space-y-2 overflow-y-auto pr-1">
        {items.map((item) => {
          const active = selected.includes(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onToggle(item.id)}
              className={`choice flex w-full items-start gap-3 rounded-2xl border px-4 py-3 text-left ${
                active
                  ? "border-[#6eb6d0] bg-[#eaf6fb] ring-2 ring-[#b7dff0]"
                  : "border-[#d7e7ee] bg-white hover:border-[#9fd0e2]"
              }`}
            >
              <span
                className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border ${
                  active ? "border-[#4f9dbb] bg-[#4f9dbb] text-white" : "border-[#c5dbe4] bg-white"
                }`}
              >
                {active ? <Check className="h-3 w-3" /> : null}
              </span>
              <span>
                <span className="block text-sm font-semibold text-[#1a4254]">{item.name}</span>
                <span className="mt-1 block text-xs leading-relaxed text-[#5a7c8c]">
                  {item.description}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-4 flex items-start gap-2 rounded-2xl bg-[#eaf6fb] px-4 py-3 text-xs text-[#3d6d82]">
        <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#4f9dbb]" />
        Antes de comenzar se define por escrito qué se graba, dónde y bajo qué condiciones. Nada empieza
        sin reglas previamente establecidas.
      </p>
      <div className="mt-5">
        <PrimaryButton onClick={onContinue}>
          {selected.length > 0
            ? `Continuar con ${selected.length} actividad${selected.length === 1 ? "" : "es"}`
            : "Ninguna de estas · continuar"}
          <ArrowRight className="h-4 w-4" />
        </PrimaryButton>
      </div>
    </ScreenShell>
  );
}

function Stepper({
  value,
  min,
  max,
  step = 1,
  suffix,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (value: number) => void;
}) {
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  return (
    <div className="inline-flex items-center rounded-full bg-white ring-1 ring-[#d7e7ee]">
      <button
        type="button"
        aria-label="Disminuir"
        onClick={() => onChange(clamp(value - step))}
        className="grid h-11 w-11 place-items-center rounded-full text-[#1a4254] hover:bg-[#eaf6fb]"
      >
        <Minus className="h-4 w-4" />
      </button>
      <span className="min-w-[4.5rem] text-center text-lg font-semibold text-[#14313e]">
        {value}
        {suffix ? <span className="ml-0.5 text-sm font-normal text-[#5a7c8c]">{suffix}</span> : null}
      </span>
      <button
        type="button"
        aria-label="Aumentar"
        onClick={() => onChange(clamp(value + step))}
        className="grid h-11 w-11 place-items-center rounded-full text-[#1a4254] hover:bg-[#eaf6fb]"
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

function Chips({
  options,
  value,
  suffix,
  onPick,
}: {
  options: number[];
  value: number;
  suffix?: string;
  onPick: (value: number) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((option) => {
        const active = option === value;
        return (
          <button
            key={option}
            type="button"
            onClick={() => onPick(option)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition ${
              active
                ? "bg-[#1a4254] text-white ring-[#1a4254]"
                : "bg-white text-[#3d6d82] ring-[#d7e7ee] hover:ring-[#9fd0e2]"
            }`}
          >
            {option}
            {suffix ?? ""}
          </button>
        );
      })}
    </div>
  );
}

function VolumeStep({
  workers,
  hours,
  onWorkers,
  onHours,
  onContinue,
}: {
  workers: number;
  hours: number;
  onWorkers: (value: number) => void;
  onHours: (value: number) => void;
  onContinue: () => void;
}) {
  const total = workers * hours;
  const estimate = total * RATE_USD;
  const meetsMinimum = total >= MIN_MONTHLY_HOURS;

  return (
    <ScreenShell
      kicker="Volumen mensual"
      title="¿Cuánto trabajo real ocurre en su empresa cada mes?"
      body={`Para que el programa sea viable necesitamos al menos ${MIN_MONTHLY_HOURS} horas mensuales de tareas rutinarias entre todo el equipo. Con una sola persona también funciona: ${MIN_MONTHLY_HOURS} horas aprobadas = $${MIN_MONTHLY_HOURS * RATE_USD} USD, suficiente para cubrir parte del alquiler.`}
    >
      <div className="space-y-5">
        <div>
          <p className="text-sm font-medium text-[#1a4254]">
            ¿Cuántas personas realizan estas tareas de forma rutinaria?
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <Stepper value={workers} min={1} max={500} onChange={onWorkers} />
            <Chips options={WORKER_PRESETS} value={workers} onPick={onWorkers} />
          </div>
        </div>

        <div>
          <p className="text-sm font-medium text-[#1a4254]">
            ¿Cuántas horas al mes dedica cada persona a estas tareas?
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <Stepper value={hours} min={10} max={240} step={10} suffix="h" onChange={onHours} />
            <Chips options={HOUR_PRESETS} value={hours} suffix=" h" onPick={onHours} />
          </div>
        </div>

        <div className="rounded-2xl bg-[#1a4254] p-5 text-white shadow-[0_18px_40px_rgba(26,66,84,0.25)]">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/60">
            Estimación para su empresa
          </p>
          <p className="mt-1 text-3xl font-semibold">
            ${formatNumber(estimate)} USD
            <span className="ml-1 text-base font-normal text-white/70">/ mes</span>
          </p>
          <p className="mt-1 text-sm text-white/80">
            {workers} {workers === 1 ? "persona" : "personas"} × {hours} h = {formatNumber(total)} horas
            al mes × ${RATE_USD} USD
          </p>
          <p
            className={`mt-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
              meetsMinimum ? "bg-[#2f9b78]/25 text-[#bff0dc]" : "bg-[#e4a06f]/25 text-[#ffd9bd]"
            }`}
          >
            {meetsMinimum ? <Check className="h-3.5 w-3.5" /> : <CircleAlert className="h-3.5 w-3.5" />}
            {meetsMinimum
              ? `Supera el mínimo de ${MIN_MONTHLY_HOURS} h/mes`
              : `Faltan ${MIN_MONTHLY_HOURS - total} h para el mínimo de ${MIN_MONTHLY_HOURS} h/mes`}
          </p>
          <p className="mt-3 text-[11px] leading-relaxed text-white/55">
            Monto bruto si todas las horas se aprueban. El resultado real depende del número de
            participantes, las horas generadas y la aprobación final del material.
          </p>
        </div>

        <p className="text-sm leading-relaxed text-[#4a6d7c]">
          Estas horas ya ocurren en su operación cada mes. Sin documentar, no generan ningún ingreso
          adicional.
        </p>

        <PrimaryButton onClick={onContinue}>
          Continuar
          <ArrowRight className="h-4 w-4" />
        </PrimaryButton>
      </div>
    </ScreenShell>
  );
}

function VoluntaryStep({
  selected,
  flash,
  onPick,
}: {
  selected: boolean | null;
  flash: string | null;
  onPick: (value: boolean) => void;
}) {
  return (
    <ScreenShell
      kicker="Regla fundamental · Filtro de confianza"
      title="Esta es la regla que más empresas no pueden cumplir."
      body="La participación de los trabajadores debe ser voluntaria. Nadie puede ser obligado, presionado, sancionado ni evaluado laboralmente por participar o no. La recolección de datos es independiente de la evaluación laboral ordinaria."
    >
      <div className="mb-5 grid gap-3 sm:grid-cols-[1.1fr_0.9fr]">
        <div className="overflow-hidden rounded-2xl">
          <img
            src="/images/head-mount.jpg"
            alt="Trabajador grabando en primera persona con soporte manos libres"
            className="h-40 w-full object-cover"
          />
        </div>
        <div className="space-y-2 rounded-2xl bg-[#eaf6fb] p-4 text-xs text-[#3d6d82]">
          <p className="flex items-start gap-2">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2f9b78]" />
            Participar, no participar o dejar de hacerlo según las condiciones establecidas.
          </p>
          <p className="flex items-start gap-2">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2f9b78]" />
            Recibir la compensación que usted acuerde con quienes participen.
          </p>
          <p className="flex items-start gap-2">
            <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-[#c07848]" />
            Prohibido: obligar, presionar, sancionar o usar la participación para ascensos, permanencia o
            medidas disciplinarias.
          </p>
        </div>
      </div>
      <p className="mb-3 text-sm font-medium text-[#1a4254]">
        ¿Se compromete a que la participación sea voluntaria y separada de la evaluación laboral de su
        personal?
      </p>
      <div className="space-y-3">
        <ChoiceButton
          active={selected === true || flash === "true"}
          onClick={() => onPick(true)}
          hint="Este compromiso queda por escrito en el acuerdo de integración."
        >
          Sí, me comprometo. Nadie será obligado a participar.
        </ChoiceButton>
        <ChoiceButton active={selected === false || flash === "false"} onClick={() => onPick(false)}>
          No puedo garantizarlo.
        </ChoiceButton>
      </div>
    </ScreenShell>
  );
}

function PrivacyStep({
  selected,
  flash,
  onPick,
}: {
  selected: boolean | null;
  flash: string | null;
  onPick: (value: boolean) => void;
}) {
  return (
    <ScreenShell
      kicker="Trabajo real · Privacidad estricta"
      title="Solo se graban las manos, las herramientas y el área autorizada."
      body="Nunca rostros de clientes, pantallas con datos, documentos ni áreas privadas. Y solo cuentan las horas reales: no buscamos actuaciones. Cada grabación pasa por validación antes de aprobarse y pagarse."
    >
      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        <div className="overflow-hidden rounded-2xl">
          <img
            src="/images/hands-privacy.jpg"
            alt="Encuadre de manos y mesa de trabajo"
            className="h-36 w-full object-cover"
          />
        </div>
        <div className="space-y-2 rounded-2xl bg-[#eaf6fb] p-4 text-xs text-[#3d6d82]">
          <p className="flex items-start gap-2">
            <Hand className="mt-0.5 h-4 w-4 shrink-0 text-[#4f9dbb]" />
            Sí: manos, herramientas, materiales, el área autorizada y la secuencia completa de la tarea.
          </p>
          <p className="flex items-start gap-2">
            <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-[#c07848]" />
            Nunca: rostros, datos personales o financieros, contraseñas, documentos, contratos ni zonas
            privadas.
          </p>
          <p className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#4f9dbb]" />
            Se define por escrito antes de la primera hora. Si algo se cuela, se elimina.
          </p>
        </div>
      </div>
      <p className="mb-3 text-sm font-medium text-[#1a4254]">
        ¿Garantiza que las tareas grabadas serán reales y útiles para su empresa, respetando las reglas
        de privacidad acordadas por escrito?
      </p>
      <div className="space-y-3">
        <ChoiceButton active={selected === true || flash === "true"} onClick={() => onPick(true)}>
          Sí, garantizo autenticidad y privacidad.
        </ChoiceButton>
        <ChoiceButton active={selected === false || flash === "false"} onClick={() => onPick(false)}>
          No, prefiero no participar.
        </ChoiceButton>
      </div>
    </ScreenShell>
  );
}

function ContactStep({
  ownerName,
  businessName,
  rif,
  businessAddress,
  motivation,
  email,
  totalHours,
  estimate,
  cycle,
  error,
  submitting,
  onName,
  onBusinessName,
  onRif,
  onBusinessAddress,
  onMotivation,
  onEmail,
  onSubmit,
}: {
  ownerName: string;
  businessName: string;
  rif: string;
  businessAddress: string;
  motivation: string;
  email: string;
  totalHours: number;
  estimate: number;
  cycle: CycleInfo | null;
  error: string;
  submitting: boolean;
  onName: (value: string) => void;
  onBusinessName: (value: string) => void;
  onRif: (value: string) => void;
  onBusinessAddress: (value: string) => void;
  onMotivation: (value: string) => void;
  onEmail: (value: string) => void;
  onSubmit: () => void;
}) {
  const program = [
    {
      icon: CalendarDays,
      title: "Ciclo mensual",
      text: cycle
        ? `Se graba del 1 al ${cycle.currentLastDay}. Se paga del 3 al 8 del mes siguiente.`
        : "Se graba del 1 al 30. Se paga del 3 al 8 del mes siguiente.",
    },
    { icon: Wallet, title: "Pago por Binance", text: "Por las horas aprobadas, al propietario del negocio." },
    {
      icon: Smartphone,
      title: "Equipos en comodato",
      text: "Según disponibilidad y proyecto, mediante contrato privado. Sin inversión inicial.",
    },
    { icon: FileText, title: "Contrato de 6 meses", text: "Con posibilidad de renovación." },
  ];

  return (
    <ScreenShell
      kicker="Formulario de postulación"
      title="Cuéntenos sobre su empresa y su motivación."
      body="Complete los datos solicitados para correr la evaluación de compatibilidad. Revisamos cada solicitud manualmente."
    >
      <div className="grid gap-2 sm:grid-cols-2">
        {program.map((item) => (
          <div key={item.title} className="flex gap-3 rounded-2xl bg-[#eaf6fb] px-4 py-3">
            <item.icon className="mt-0.5 h-4 w-4 shrink-0 text-[#4f9dbb]" />
            <div>
              <p className="text-sm font-semibold text-[#1a4254]">{item.title}</p>
              <p className="text-xs leading-relaxed text-[#5a7c8c]">{item.text}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 flex items-center justify-between rounded-2xl bg-white px-4 py-3 ring-1 ring-[#d7e7ee]">
        <div>
          <p className="text-xs text-[#5a7c8c]">Estimación para su empresa</p>
          <p className="text-sm font-semibold text-[#1a4254]">
            {formatNumber(totalHours)} h/mes ≈ ${formatNumber(estimate)} USD/mes
          </p>
        </div>
        <span className="text-[11px] text-[#7aa3b4]">bruto, si se aprueban</span>
      </div>

      <div className="mt-6 space-y-4">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4f9dbb]">
          Datos del propietario y del negocio
        </p>

        <label className="block text-sm font-medium text-[#1a4254]">
          Nombre completo del propietario
          <span className="relative mt-1.5 block">
            <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7aa3b4]" />
            <input
              value={ownerName}
              onChange={(e) => onName(e.target.value)}
              className="w-full rounded-2xl border border-[#d7e7ee] bg-white py-3 pl-10 pr-4 text-sm outline-none ring-[#b7dff0] focus:ring-2"
              placeholder="Ej. Juan Carlos Pérez"
              autoComplete="name"
            />
          </span>
        </label>

        <label className="block text-sm font-medium text-[#1a4254]">
          Nombre comercial del negocio
          <span className="relative mt-1.5 block">
            <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7aa3b4]" />
            <input
              value={businessName}
              onChange={(e) => onBusinessName(e.target.value)}
              className="w-full rounded-2xl border border-[#d7e7ee] bg-white py-3 pl-10 pr-4 text-sm outline-none ring-[#b7dff0] focus:ring-2"
              placeholder="Ej. Panadería El Sol"
              autoComplete="organization"
            />
          </span>
        </label>

        <label className="block text-sm font-medium text-[#1a4254]">
          RIF comercial
          <span className="relative mt-1.5 block">
            <IdCard className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7aa3b4]" />
            <input
              value={rif}
              onChange={(e) => onRif(e.target.value)}
              className="w-full rounded-2xl border border-[#d7e7ee] bg-white py-3 pl-10 pr-4 text-sm uppercase outline-none ring-[#b7dff0] focus:ring-2"
              placeholder="Ej. J-12345678-9"
              autoComplete="off"
            />
          </span>
        </label>

        <label className="block text-sm font-medium text-[#1a4254]">
          Dirección del negocio
          <span className="relative mt-1.5 block">
            <MapPin className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#7aa3b4]" />
            <textarea
              value={businessAddress}
              onChange={(e) => onBusinessAddress(e.target.value)}
              rows={2}
              className="w-full rounded-2xl border border-[#d7e7ee] bg-white py-3 pl-10 pr-4 text-sm outline-none ring-[#b7dff0] focus:ring-2"
              placeholder="Ej. Av. Principal, Edif. Comercial, Local 3, Caracas"
              autoComplete="street-address"
            />
          </span>
        </label>

        <label className="block text-sm font-medium text-[#1a4254]">
          ¿Qué te motiva a postular con nosotros?
          <span className="relative mt-1.5 block">
            <MessageSquareText className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#7aa3b4]" />
            <textarea
              value={motivation}
              onChange={(e) => onMotivation(e.target.value)}
              rows={4}
              className="w-full rounded-2xl border border-[#d7e7ee] bg-white py-3 pl-10 pr-4 text-sm outline-none ring-[#b7dff0] focus:ring-2"
              placeholder="Cuéntenos brevemente qué le interesa del programa y por qué considera que su empresa es una buena candidata."
            />
          </span>
          <span className="mt-1 block text-[11px] text-[#7aa3b4]">
            {motivation.trim().length}/500 caracteres
          </span>
        </label>

        <label className="block text-sm font-medium text-[#1a4254]">
          Correo electrónico
          <span className="relative mt-1.5 block">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7aa3b4]" />
            <input
              type="email"
              value={email}
              onChange={(e) => onEmail(e.target.value)}
              className="w-full rounded-2xl border border-[#d7e7ee] bg-white py-3 pl-10 pr-4 text-sm outline-none ring-[#b7dff0] focus:ring-2"
              placeholder="laura@suempresa.com"
              autoComplete="email"
            />
          </span>
        </label>
      </div>

      {error ? <p className="mt-4 text-sm text-[#b4532a]">{error}</p> : null}

      <div className="mt-6">
        <PrimaryButton onClick={onSubmit} disabled={submitting}>
          Enviar mi postulación
          <BadgeCheck className="h-4 w-4" />
        </PrimaryButton>
      </div>
      <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-[#5a7c8c]">
        <Lock className="h-3.5 w-3.5" />
        Usamos sus datos únicamente para la evaluación y el contacto de integración.
      </p>
    </ScreenShell>
  );
}

function AnalyzingStep({ tick }: { tick: number }) {
  return (
    <section className="rise mx-auto max-w-lg">
      <article className="quiz-card rounded-[28px] p-8 text-center">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-[#eaf6fb] ring-1 ring-[#c5e4ef]">
          <div className="analyzing-ring h-10 w-10 rounded-full border-2 border-[#cfe6ef] border-t-[#4f9dbb]" />
        </div>
        <h2 className="mt-5 text-2xl font-semibold text-[#14313e]">Evaluando compatibilidad</h2>
        <p className="mt-2 text-sm text-[#4f7c8f]">
          Contrastamos sus respuestas con los criterios del programa.
        </p>
        <ul className="mt-6 space-y-3 text-left">
          {ANALYZE_ITEMS.map((item, index) => {
            const done = tick > index;
            return (
              <li
                key={item}
                className={`flex items-center gap-3 rounded-2xl px-3 py-2 text-sm ${
                  done ? "bg-[#eaf6fb] text-[#1a4254]" : "text-[#7aa3b4]"
                }`}
              >
                <span
                  className={`grid h-5 w-5 place-items-center rounded-full ${
                    done ? "bg-[#4f9dbb] text-white" : "bg-white ring-1 ring-[#cfe6ef]"
                  }`}
                >
                  {done ? <Check className="h-3 w-3" /> : <Clock3 className="h-3 w-3" />}
                </span>
                {item}
              </li>
            );
          })}
        </ul>
      </article>
    </section>
  );
}

/* ------------------------------ Result ------------------------------ */

const CRITERIA_LABELS: { key: keyof Criteria; label: string }[] = [
  { key: "activities", label: "Actividades compatibles con proyectos activos" },
  { key: "volume", label: `Volumen mínimo de ${MIN_MONTHLY_HOURS} horas mensuales` },
  { key: "voluntary", label: "Compromiso de participación voluntaria" },
  { key: "authenticity", label: "Autenticidad y protocolo de privacidad" },
];

const DAY_OPTIONS = [
  { id: "lunes", label: "Lun" },
  { id: "martes", label: "Mar" },
  { id: "miercoles", label: "Mié" },
  { id: "jueves", label: "Jue" },
  { id: "viernes", label: "Vie" },
];

const WINDOW_OPTIONS = [
  { id: "manana", label: "Mañana · 9:00–12:00" },
  { id: "tarde", label: "Tarde · 14:00–18:00" },
];

function CriteriaList({ criteria }: { criteria: Criteria }) {
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {CRITERIA_LABELS.map((item) => {
        const ok = criteria[item.key];
        return (
          <li
            key={item.key}
            className={`flex items-start gap-2 rounded-2xl px-3 py-2.5 text-xs font-medium ${
              ok ? "bg-[#e1f6ee] text-[#1f7a5c]" : "bg-[#fff1e8] text-[#9a5b2c]"
            }`}
          >
            <span
              className={`mt-px grid h-4 w-4 shrink-0 place-items-center rounded-full ${
                ok ? "bg-[#2f9b78] text-white" : "bg-[#e4a06f] text-white"
              }`}
            >
              {ok ? <Check className="h-2.5 w-2.5" /> : <CircleAlert className="h-2.5 w-2.5" />}
            </span>
            {item.label}
          </li>
        );
      })}
    </ul>
  );
}

function ResultStep({
  result,
  cycle,
  onReset,
}: {
  result: ResultPayload;
  cycle: CycleInfo | null;
  onReset: () => void;
}) {
  const [callDay, setCallDay] = useState<string | null>(null);
  const [callWindow, setCallWindow] = useState<string | null>(null);
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [scheduled, setScheduled] = useState(false);
  const [scheduleError, setScheduleError] = useState("");

  async function schedule() {
    if (!callDay || !callWindow) {
      setScheduleError("Elija un día y un horario para la llamada.");
      return;
    }
    setSaving(true);
    setScheduleError("");
    try {
      const response = await fetch("/api/leads/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: result.id, callDay, callWindow, phone }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No pudimos registrar la llamada.");
      setScheduled(true);
    } catch (err) {
      setScheduleError(err instanceof Error ? err.message : "Intente de nuevo.");
    } finally {
      setSaving(false);
    }
  }

  if (result.qualified) {
    return (
      <section className="rise mx-auto max-w-2xl">
        <article className="quiz-card overflow-hidden rounded-[28px]">
          <img
            src="/images/qualify-success.jpg"
            alt="Equipos listos para integración"
            className="h-48 w-full object-cover"
          />
          <div className="p-6 sm:p-8">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e1f6ee] px-3 py-1 text-xs font-semibold text-[#1f7a5c]">
              <BadgeCheck className="h-3.5 w-3.5" />
              Índice de compatibilidad {result.fitScore}% · Empresa compatible
            </span>
            <h2 className="mt-4 text-2xl font-semibold leading-tight text-[#14313e] sm:text-3xl">
              ¡Felicidades, {result.ownerName}!
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-[#3d5f6e]">
              Su operación en el sector <strong>{result.sector}</strong> es compatible con el programa.
              Cumple con el volumen de horas y con las reglas de confianza que exigimos: participación
              voluntaria, trabajo real y privacidad estricta. Pocas empresas llegan hasta aquí.
            </p>

            <div className="mt-5">
              <CriteriaList criteria={result.criteria} />
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl bg-[#1a4254] p-4 text-white">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/60">
                  Su estimación mensual
                </p>
                <p className="mt-1 text-2xl font-semibold">${formatNumber(result.estimatedMonthlyUsd)} USD</p>
                <p className="text-xs text-white/70">
                  {formatNumber(result.totalHours)} horas aprobadas × ${RATE_USD} USD · monto bruto
                </p>
              </div>
              <div className="rounded-2xl bg-[#eaf6fb] p-4 text-xs text-[#3d6d82]">
                <p className="flex items-start gap-2">
                  <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#4f9dbb]" />
                  Elegible para equipos en comodato, según disponibilidad y proyecto, mediante contrato
                  privado.
                </p>
                {cycle ? (
                  <p className="mt-2 flex items-start gap-2">
                    <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-[#4f9dbb]" />
                    Próximo ciclo de grabación: 1–{cycle.nextLastDay} de {cycle.nextMonth}. Pago: 3–8 de{" "}
                    {cycle.nextPayMonth}.
                  </p>
                ) : null}
              </div>
            </div>

            <div className="mt-6 rounded-2xl border border-[#d7e7ee] bg-white p-5">
              {scheduled ? (
                <div className="flex items-start gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#e1f6ee] text-[#1f7a5c]">
                    <Check className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[#1a4254]">Llamada de integración solicitada.</p>
                    <p className="mt-1 text-sm leading-relaxed text-[#4a6d7c]">
                      Le escribiremos a <strong>{result.email}</strong> para confirmar la hora exacta y
                      enviarle el catálogo de actividades aprobadas. En esa llamada definiremos su
                      protocolo por escrito.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-sm font-semibold text-[#1a4254]">
                    Siguiente paso: reserve su llamada de integración
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#5a7c8c]">
                    En esa llamada definimos qué se graba, dónde, bajo qué condiciones, y el esquema de
                    equipos. Nada empieza sin ese protocolo por escrito.
                  </p>

                  <p className="mt-4 text-xs font-medium text-[#1a4254]">Día preferido</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {DAY_OPTIONS.map((day) => (
                      <button
                        key={day.id}
                        type="button"
                        onClick={() => setCallDay(day.id)}
                        className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition ${
                          callDay === day.id
                            ? "bg-[#1a4254] text-white ring-[#1a4254]"
                            : "bg-white text-[#3d6d82] ring-[#d7e7ee] hover:ring-[#9fd0e2]"
                        }`}
                      >
                        {day.label}
                      </button>
                    ))}
                  </div>

                  <p className="mt-3 text-xs font-medium text-[#1a4254]">Horario</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {WINDOW_OPTIONS.map((slot) => (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => setCallWindow(slot.id)}
                        className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition ${
                          callWindow === slot.id
                            ? "bg-[#1a4254] text-white ring-[#1a4254]"
                            : "bg-white text-[#3d6d82] ring-[#d7e7ee] hover:ring-[#9fd0e2]"
                        }`}
                      >
                        {slot.label}
                      </button>
                    ))}
                  </div>

                  <label className="mt-3 block text-xs font-medium text-[#1a4254]">
                    WhatsApp (opcional)
                    <span className="relative mt-1.5 block">
                      <MessageCircle className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7aa3b4]" />
                      <input
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full rounded-2xl border border-[#d7e7ee] bg-white py-2.5 pl-10 pr-4 text-sm outline-none ring-[#b7dff0] focus:ring-2"
                        placeholder="+57 300 000 0000"
                        autoComplete="tel"
                      />
                    </span>
                  </label>

                  {scheduleError ? <p className="mt-2 text-xs text-[#b4532a]">{scheduleError}</p> : null}

                  <div className="mt-4">
                    <PrimaryButton onClick={schedule} disabled={saving}>
                      {saving ? "Registrando…" : "Reservar mi llamada de integración"}
                      <ArrowRight className="h-4 w-4" />
                    </PrimaryButton>
                  </div>
                </>
              )}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm">
              <Link
                href="/catalogo"
                className="inline-flex items-center gap-1 font-medium text-[#2f7a99] hover:underline"
              >
                Ver catálogo completo de actividades
                <ArrowUpRight className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={onReset}
                className="font-medium text-[#4f7c8f] underline-offset-2 hover:underline"
              >
                Evaluar otra operación
              </button>
            </div>
          </div>
        </article>
      </section>
    );
  }

  const copy = waitlistCopy(result);

  return (
    <section className="rise mx-auto max-w-2xl">
      <article className="quiz-card overflow-hidden rounded-[28px]">
        <img src="/images/waitlist.jpg" alt="Operación en lista de espera" className="h-48 w-full object-cover" />
        <div className="p-6 sm:p-8">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fff6ee] px-3 py-1 text-xs font-semibold text-[#9a5b2c]">
            <CircleAlert className="h-3.5 w-3.5" />
            Índice de compatibilidad {result.fitScore}% · {copy.badge}
          </span>
          <h2 className="mt-4 text-2xl font-semibold leading-tight text-[#14313e] sm:text-3xl">
            Gracias por su interés, {result.ownerName}.
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-[#3d5f6e]">{copy.main}</p>
          <p className="mt-3 text-[15px] leading-relaxed text-[#3d5f6e]">{copy.secondary}</p>

          <div className="mt-5">
            <CriteriaList criteria={result.criteria} />
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-sm">
            <Link
              href="/catalogo"
              className="inline-flex items-center gap-1 font-medium text-[#2f7a99] hover:underline"
            >
              Ver catálogo de actividades
              <ArrowUpRight className="h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={onReset}
              className="font-medium text-[#4f7c8f] underline-offset-2 hover:underline"
            >
              Volver a evaluar
            </button>
          </div>
        </div>
      </article>
    </section>
  );
}

function waitlistCopy(result: ResultPayload) {
  switch (result.failReason) {
    case "voluntary":
      return {
        badge: "No compatible por ahora",
        main:
          "El programa exige que la participación de los trabajadores sea voluntaria y quede separada de la evaluación laboral. Sin ese compromiso no podemos avanzar, aunque el resto de su perfil sea sólido.",
        secondary:
          "Si más adelante su empresa puede garantizar esta regla, será bienvenida a evaluar de nuevo. Registramos su interés.",
      };
    case "auth":
      return {
        badge: "No compatible por ahora",
        main:
          "El programa solo acepta rutinas reales y un protocolo de privacidad estricto. Sin esa garantía no es posible integrar su operación.",
        secondary:
          "Si en el futuro decide participar bajo estas condiciones, puede volver a evaluar su empresa. Registramos su interés.",
      };
    case "activities":
      return {
        badge: "Lista de espera",
        main:
          "No identificamos actividades de su operación compatibles con los proyectos de recolección activos en este momento.",
        secondary:
          "Lo añadimos a nuestra lista de espera prioritaria: cuando se abran nuevas fichas de actividad en su sector, le avisaremos para volver a evaluar.",
      };
    default:
      return {
        badge: "Lista de espera prioritaria",
        main: `Basado en sus respuestas, su volumen actual (${formatNumber(result.totalHours)} horas al mes) no alcanza el mínimo de ${MIN_MONTHLY_HOURS} horas aprobadas mensuales que hace viable el programa y el equipo en comodato.`,
        secondary:
          "Lo hemos añadido a nuestra lista de espera prioritaria en caso de que abramos un programa para operaciones de menor escala. Si más personas de su equipo realizan estas tareas, puede volver a evaluar en cualquier momento.",
      };
  }
}
