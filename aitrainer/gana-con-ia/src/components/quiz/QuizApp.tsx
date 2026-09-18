"use client";

import { SECTORS, TOTAL_ACTIVITIES, getSector, type SectorId } from "@/lib/catalog";
import {
  HOUR_OPTIONS,
  MOTIVATIONS,
  PAYMENT_METHODS,
  SECTOR_REVEAL,
  SITUATION_REVEALS,
  WORKER_OPTIONS,
  formatUsd,
  type MotivationId,
  type PaymentMethodId,
} from "@/lib/quiz-content";
import type { FailReason, Situation } from "@/lib/scoring";
import { scoreLead } from "@/lib/scoring";
import { persistLead } from "@/lib/lead-submit";
import { readReferrer } from "@/lib/referrer";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Ban,
  Building2,
  CalendarRange,
  Check,
  Clock3,
  EyeOff,
  Hand,
  Lock,
  Mail,
  MapPin,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  UserRound,
  Users,
  Video,
  Wallet,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

// Static export lives under /aitrainer/gana-con-ia — prefix raw asset URLs.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

type Step =
  | "landing"
  | "situation"
  | "revealSituation"
  | "sector"
  | "revealSector"
  | "activities"
  | "volume"
  | "voluntary"
  | "privacy"
  | "contact"
  | "analyzing"
  | "result";

type ResultPayload = {
  qualified: boolean;
  fitScore: number;
  failReason: FailReason;
  ownerName: string;
  businessName: string;
  sector: string;
  estimatedHours: number;
  estimatedRevenue: number;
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
  "Revisando compatibilidad de sector y actividades",
  "Calculando volumen mensual y estimación de pago",
  "Validando compromiso de voluntariedad",
  "Confirmando autenticidad y protocolo de privacidad",
];

// La URL es un store externo: se suscribe a los cambios de historial para que
// el valor del reclutador (?r=) siga siendo el vigente si la URL cambia.
function subscribeToLocation(onStoreChange: () => void) {
  window.addEventListener("popstate", onStoreChange);
  window.addEventListener("hashchange", onStoreChange);
  return () => {
    window.removeEventListener("popstate", onStoreChange);
    window.removeEventListener("hashchange", onStoreChange);
  };
}

export function QuizApp() {
  const [step, setStep] = useState<Step>("landing");
  const [situation, setSituation] = useState<Situation | null>(null);
  const [sector, setSector] = useState<SectorId | null>(null);
  const [activities, setActivities] = useState<string[]>([]);
  const [workerCount, setWorkerCount] = useState<(typeof WORKER_OPTIONS)[number]>(3);
  const [hoursPerWorker, setHoursPerWorker] = useState<(typeof HOUR_OPTIONS)[number]>(80);
  const [voluntary, setVoluntary] = useState<boolean | null>(null);
  const [authenticity, setAuthenticity] = useState<boolean | null>(null);
  const [ownerName, setOwnerName] = useState("");
  const [email, setEmail] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [rif, setRif] = useState("");
  const [address, setAddress] = useState("");
  const [motivation, setMotivation] = useState<MotivationId | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ResultPayload | null>(null);
  const [analyzeTick, setAnalyzeTick] = useState(0);
  const [selectedFlash, setSelectedFlash] = useState<string | null>(null);
  // Código del reclutador que llega en la URL (?r=, ?reclutador= o ?referrer=).
  // Se lee como store externo (la URL), así el HTML prerenderizado no cambia
  // y no hay desajuste de hidratación en el export estático.
  const referrer = useSyncExternalStore(
    subscribeToLocation,
    () => readReferrer(window.location.search),
    () => null,
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId | null>(null);
  const [binanceId, setBinanceId] = useState("");
  const [erc20Wallet, setErc20Wallet] = useState("");

  const estimatedHours = workerCount * hoursPerWorker;
  const estimatedRevenue = estimatedHours * 3;
  const hasVolume = estimatedHours >= 100;
  const sectorInfo = getSector(sector);

  useEffect(() => {
    if (step !== "analyzing") return;
    const timers = [700, 1400, 2100, 2800].map((ms, index) =>
      window.setTimeout(() => setAnalyzeTick(index + 1), ms),
    );
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [step]);

  const progressIndex = useMemo(() => {
    if (step === "revealSituation") return 0;
    if (step === "revealSector") return 1;
    const idx = QUESTION_STEPS.indexOf(step);
    return idx;
  }, [step]);

  const progress =
    step === "analyzing" || step === "result"
      ? 1
      : progressIndex >= 0
        ? (progressIndex + 1) / QUESTION_STEPS.length
        : 0;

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

  function buildPago(): Record<string, string> {
    if (paymentMethod === "binance") {
      return { method: "binance", binanceId: binanceId.trim() };
    }
    if (paymentMethod === "erc20") {
      return { method: "erc20", wallet: erc20Wallet.trim() };
    }
    return {};
  }

  async function submitLead() {
    if (ownerName.trim().length < 3) {
      setError("Escribe el nombre completo del propietario.");
      return;
    }
    if (businessName.trim().length < 2) {
      setError("Escribe el nombre comercial del negocio.");
      return;
    }
    if (rif.trim().length < 5) {
      setError("Ingresa el RIF comercial.");
      return;
    }
    if (address.trim().length < 8) {
      setError("Ingresa la dirección del negocio.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Ingresa un correo electrónico válido.");
      return;
    }
    if (!motivation) {
      setError("Selecciona qué te motiva a postular.");
      return;
    }
    if (!paymentMethod) {
      setError("Selecciona cómo prefieres recibir el pago.");
      return;
    }
    if (paymentMethod === "binance" && binanceId.trim().length < 4) {
      setError("Ingresa tu Binance ID.");
      return;
    }
    if (
      paymentMethod === "erc20" &&
      !/^0x[a-fA-F0-9]{40}$/.test(erc20Wallet.trim())
    ) {
      setError("Ingresa una wallet ERC20 (USDT) válida: 0x + 40 caracteres.");
      return;
    }
    if (!situation || !sector || voluntary === null || authenticity === null) {
      setError("Completa todas las preguntas para continuar.");
      return;
    }

    setSubmitting(true);
    setError("");
    setAnalyzeTick(0);
    setStep("analyzing");

    // Scoring runs client-side: this app is exported as a static site
    // (Cloudflare Pages) with no server API available.
    const estimatedHours = Math.round(workerCount * hoursPerWorker);
    const estimatedRevenue = estimatedHours * 3;

    const score = scoreLead({
      situation: situation as Situation,
      sector,
      activities,
      estimatedHours,
      guaranteesVoluntary: voluntary === true,
      guaranteesAuthenticity: authenticity === true,
    });

    // Best-effort persistence of the lead into Supabase. If it fails
    // (e.g. RLS policy not applied yet), we still show the result so the
    // quiz funnel is never blocked.
    void persistLead({
      ownerName: ownerName.trim(),
      email: email.trim(),
      businessName: businessName.trim(),
      rif: rif.trim(),
      address: address.trim(),
      motivation,
      situation,
      sector,
      activities,
      workerCount,
      hoursPerWorker,
      estimatedHours,
      estimatedRevenue,
      hasVolume: score.hasVolume,
      guaranteesVoluntary: voluntary === true,
      guaranteesAuthenticity: authenticity === true,
      fitScore: score.fitScore,
      qualified: score.qualified,
      status: score.status,
      failReason: score.failReason,
      referrer,
      pago: buildPago(),
    }).catch((err) => console.warn("[gana-con-ia] lead persist failed:", err));

    window.setTimeout(() => {
      const sectorInfo = getSector(sector);
      setResult({
        qualified: score.qualified,
        fitScore: score.fitScore,
        failReason: score.failReason,
        ownerName: ownerName.trim(),
        businessName: businessName.trim(),
        sector: sectorInfo?.name ?? sector,
        estimatedHours,
        estimatedRevenue,
      });
      setStep("result");
      setSubmitting(false);
    }, 3400);
  }

  function back() {
    const map: Partial<Record<Step, Step>> = {
      situation: "landing",
      revealSituation: "situation",
      sector: "revealSituation",
      revealSector: "sector",
      activities: "revealSector",
      volume: "activities",
      voluntary: "volume",
      privacy: "voluntary",
      contact: "privacy",
    };
    const prev = map[step];
    if (prev) goNext(prev);
  }

  const showProgress = step !== "landing" && step !== "result" && step !== "analyzing";

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-24 -top-24 h-80 w-80 rounded-full bg-[#b9e3f2] blur-3xl" />
        <div className="absolute right-[-80px] top-32 h-96 w-96 rounded-full bg-[#cfeaf4] blur-3xl" />
        <div className="absolute bottom-[-80px] left-1/3 h-72 w-72 rounded-full bg-[#d7f0e8] blur-3xl" />
        <div className="grain absolute inset-0 opacity-30 mix-blend-multiply" />
      </div>

      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5">
        <img src="https://bypsolutionsbpo.com/img/logo.png" alt="ByP Solutions" className="h-10 w-auto sm:h-12" />
        {showProgress ? (
          <div className="flex items-center gap-2 rounded-full bg-white/70 px-3 py-1.5 text-xs font-medium text-[#3d6d82] shadow-sm ring-1 ring-[#c5e4ef]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Evaluación de compatibilidad
          </div>
        ) : (
          <p className="hidden text-sm text-[#4f7c8f] sm:block">Entrena la IA del futuro</p>
        )}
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
                Paso {Math.min(progressIndex + 1, QUESTION_STEPS.length)} de {QUESTION_STEPS.length}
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

        {step === "landing" && <Landing onStart={() => goNext("situation")} />}

        {step === "situation" && (
          <SituationStep
            selected={situation}
            flash={selectedFlash}
            onPick={(value) =>
              pickAndAdvance(value, () => setSituation(value), "revealSituation")
            }
          />
        )}

        {step === "revealSituation" && situation && (
          <RevealStep
            content={SITUATION_REVEALS[situation]}
            onContinue={() => goNext("sector")}
            basePath={basePath}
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
                "revealSector",
              )
            }
          />
        )}

        {step === "revealSector" && (
          <RevealStep
            content={{
              ...SECTOR_REVEAL,
              title: sectorInfo
                ? `${sectorInfo.emoji} ${sectorInfo.name} puede ser compatible si las tareas son reales.`
                : SECTOR_REVEAL.title,
            }}
            onContinue={() => goNext("activities")}
            basePath={basePath}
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
            workerCount={workerCount}
            hoursPerWorker={hoursPerWorker}
            estimatedHours={estimatedHours}
            estimatedRevenue={estimatedRevenue}
            hasVolume={hasVolume}
            onWorkers={setWorkerCount}
            onHours={setHoursPerWorker}
            onContinue={() => goNext("voluntary")}
          />
        )}

        {step === "voluntary" && (
          <VoluntaryStep
            selected={voluntary}
            flash={selectedFlash}
            onPick={(value) =>
              pickAndAdvance(String(value), () => setVoluntary(value), "privacy")
            }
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
            email={email}
            businessName={businessName}
            rif={rif}
            address={address}
            motivation={motivation}
            estimatedHours={estimatedHours}
            estimatedRevenue={estimatedRevenue}
            error={error}
            submitting={submitting}
            onName={setOwnerName}
            onEmail={setEmail}
            onBusiness={setBusinessName}
            onRif={setRif}
            onAddress={setAddress}
            onMotivation={setMotivation}
            referrer={referrer}
            paymentMethod={paymentMethod}
            binanceId={binanceId}
            erc20Wallet={erc20Wallet}
            onPaymentMethod={setPaymentMethod}
            onBinanceId={setBinanceId}
            onErc20Wallet={setErc20Wallet}
            onSubmit={submitLead}
          />
        )}

        {step === "analyzing" && <AnalyzingStep tick={analyzeTick} />}

        {step === "result" && result && (
          <ResultStep
            result={result}
            onReset={() => {
              setStep("landing");
              setSituation(null);
              setSector(null);
              setActivities([]);
              setWorkerCount(3);
              setHoursPerWorker(80);
              setVoluntary(null);
              setAuthenticity(null);
              setOwnerName("");
              setEmail("");
              setBusinessName("");
              setRif("");
              setAddress("");
              setMotivation(null);
              setPaymentMethod(null);
              setBinanceId("");
              setErc20Wallet("");
              setResult(null);
              setError("");
            }}
          />
        )}
      </main>
    </div>
  );
}

function Landing({ onStart }: { onStart: () => void }) {
  return (
    <section className="grid items-center gap-8 lg:grid-cols-[1.05fr_0.95fr]">
      <div className="rise">
        <span className="inline-flex items-center gap-2 rounded-full bg-white/80 px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-[#3d7a93] ring-1 ring-[#c5e4ef]">
          <Sparkles className="h-3.5 w-3.5" />
          Programa de Entrenamiento de IA
        </span>
        <h1 className="mt-5 text-[clamp(2.05rem,5vw,3.4rem)] font-semibold leading-[1.08] tracking-tight text-[#14313e]">
          Convierta parte del trabajo real de su empresa en nuevos ingresos.
        </h1>
        <p className="mt-5 max-w-xl text-base leading-relaxed text-[#3d5f6e] sm:text-lg">
          Su equipo ya realiza tareas valiosas todos los días. Determinadas actividades pueden grabarse
          para contribuir al desarrollo de inteligencia artificial y generar{" "}
          <strong className="font-semibold text-[#1a4254]">$3 USD por cada hora aprobada</strong> para su empresa.
        </p>

        <div className="mt-6 grid max-w-lg grid-cols-3 gap-3">
          {[
            { k: "$3 USD", v: "por hora aprobada" },
            { k: "Sin inversión", v: "equipos en comodato" },
            { k: String(TOTAL_ACTIVITIES), v: "actividades compatibles" },
          ].map((item) => (
            <div key={item.k} className="rounded-2xl bg-white/70 px-3 py-3 text-center ring-1 ring-[#cfe6ef]">
              <p className="text-lg font-semibold text-[#1a4254]">{item.k}</p>
              <p className="mt-1 text-[11px] leading-tight text-[#5a7c8c]">{item.v}</p>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={onStart}
          className="mt-8 inline-flex items-center gap-2 rounded-full bg-[#1a4254] px-6 py-3.5 text-sm font-semibold text-white shadow-[0_16px_30px_rgba(26,66,84,0.28)] transition hover:bg-[#14313e]"
        >
          Quiero evaluar si mi empresa califica
          <ArrowRight className="h-4 w-4" />
        </button>
        <p className="mt-3 text-sm text-[#5a7c8c]">
          Evaluación breve. Sin inversión inicial. Participación voluntaria de los trabajadores.
        </p>
      </div>

      <div className="rise-delay relative">
        <div className="overflow-hidden rounded-[28px] shadow-[0_30px_60px_rgba(20,70,90,0.18)] ring-1 ring-white/70">
          <video
            src={`${basePath}/images/jobs.mp4`}
            className="h-[420px] w-full object-cover"
            autoPlay
            loop
            muted
            playsInline
          />
        </div>
        <div className="absolute -bottom-5 left-5 right-5 rounded-2xl bg-white/90 p-4 shadow-lg ring-1 ring-[#cfe6ef] backdrop-blur">
          <p className="text-sm font-semibold text-[#1a4254]">
            Solo integramos empresas honestas, con trabajo real.
          </p>
          <p className="mt-1 text-sm text-[#4f7c8f]">
            Sin cambiar la operación. Sin presionar al personal. Con reglas por escrito.
          </p>
        </div>
      </div>
    </section>
  );
}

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

function RevealStep({
  content,
  onContinue,
  basePath,
}: {
  content: { kicker: string; title: string; body: string; points: string[]; video?: string };
  onContinue: () => void;
  basePath: string;
}) {
  return (
    <ScreenShell kicker={content.kicker} title={content.title} body={content.body}>
      {content.video ? (
        <div className="mt-6 overflow-hidden rounded-[28px] shadow-[0_30px_60px_rgba(20,70,90,0.18)] ring-1 ring-white/70">
          <video
            src={`${basePath}${content.video}`}
            className="h-[420px] w-full object-cover"
            autoPlay
            loop
            muted
            playsInline
          />
        </div>
      ) : null}
      <ul className="mt-6 space-y-3">
        {content.points.map((point) => (
          <li
            key={point}
            className="flex items-start gap-3 rounded-2xl bg-[#eaf6fb] px-4 py-3 text-sm leading-relaxed text-[#1a4254]"
          >
            <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#4f9dbb]" />
            {point}
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={onContinue}
        className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#1a4254] px-5 py-3 text-sm font-semibold text-white hover:bg-[#14313e]"
      >
        Continuar la evaluación
        <ArrowRight className="h-4 w-4" />
      </button>
    </ScreenShell>
  );
}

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
      kicker="Entienda su operación"
      title="Su fábrica o negocio produce algo más que servicios diarios: produce datos operativos."
      body="La industria de inteligencia artificial paga por grabaciones reales de trabajo manual. Antes de revelar cómo, necesitamos entender su operación."
    >
      <p className="mb-3 text-sm font-medium text-[#1a4254]">
        ¿Qué situación describe mejor su operación actual?
      </p>
      <div className="space-y-3">
        <ChoiceButton
          active={selected === "idle" || flash === "idle"}
          onClick={() => onPick("idle")}
        >
          Tenemos tiempos muertos: pagamos salarios y alquiler sin mucha actividad.
        </ChoiceButton>
        <ChoiceButton
          active={selected === "saturated" || flash === "saturated"}
          onClick={() => onPick("saturated")}
        >
          Estamos saturados de trabajo, pero buscamos nuevas líneas de ingreso.
        </ChoiceButton>
        <ChoiceButton
          active={selected === "unsure" || flash === "unsure"}
          onClick={() => onPick("unsure")}
        >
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
      kicker="$3 USD por hora · se pagan a la empresa"
      title="Evaluamos si las actividades de su sector son compatibles con un proyecto activo."
      body="El pago llega al propietario. Usted decide cómo compensar a los trabajadores que participen de forma voluntaria."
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
              <span className="mt-0.5 block text-xs text-[#5a7c8c]">{item.short}</span>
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
      kicker={`${emoji} Tareas en ${sectorName}`}
      title="Si su empresa ya hace una o varias de estas actividades, puede ser compatible."
      body="Marque las rutinas que su equipo ya realiza. No hay que inventar nada: se graba el trabajo real, de principio a fin."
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
      <button
        type="button"
        onClick={onContinue}
        className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#1a4254] px-5 py-3 text-sm font-semibold text-white hover:bg-[#14313e]"
      >
        {selected.length > 0
          ? `Continuar con ${selected.length} actividad${selected.length === 1 ? "" : "es"}`
          : "Ninguna de estas · continuar"}
        <ArrowRight className="h-4 w-4" />
      </button>
    </ScreenShell>
  );
}

function VolumeStep({
  workerCount,
  hoursPerWorker,
  estimatedHours,
  estimatedRevenue,
  hasVolume,
  onWorkers,
  onHours,
  onContinue,
}: {
  workerCount: number;
  hoursPerWorker: number;
  estimatedHours: number;
  estimatedRevenue: number;
  hasVolume: boolean;
  onWorkers: (value: (typeof WORKER_OPTIONS)[number]) => void;
  onHours: (value: (typeof HOUR_OPTIONS)[number]) => void;
  onContinue: () => void;
}) {
  return (
    <ScreenShell
      kicker="Volumen mensual"
      title="¿Cuánto trabajo real ocurre en su empresa cada mes?"
      body="Para que el programa sea viable necesitamos al menos 100 horas mensuales de tareas rutinarias entre todo el equipo. Con una sola persona también funciona: 100 horas aprobadas = $300 USD, suficiente para cubrir parte del alquiler."
    >
      <p className="mb-2 text-sm font-medium text-[#1a4254]">
        ¿Cuántas personas realizan estas tareas de forma rutinaria?
      </p>
      <div className="mb-6 flex flex-wrap gap-2">
        {WORKER_OPTIONS.map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => onWorkers(value)}
            className={`min-w-[52px] rounded-full px-4 py-2 text-sm font-semibold ${
              workerCount === value
                ? "bg-[#1a4254] text-white"
                : "bg-white text-[#1a4254] ring-1 ring-[#d7e7ee] hover:ring-[#9fd0e2]"
            }`}
          >
            {value}
          </button>
        ))}
      </div>

      <p className="mb-2 text-sm font-medium text-[#1a4254]">
        ¿Cuántas horas al mes dedica cada persona a estas tareas?
      </p>
      <div className="mb-6 flex flex-wrap gap-2">
        {HOUR_OPTIONS.map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => onHours(value)}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${
              hoursPerWorker === value
                ? "bg-[#1a4254] text-white"
                : "bg-white text-[#1a4254] ring-1 ring-[#d7e7ee] hover:ring-[#9fd0e2]"
            }`}
          >
            {value} h
          </button>
        ))}
      </div>

      <div className="rounded-2xl bg-[#eaf6fb] p-5 ring-1 ring-[#cfe6ef]">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4f9dbb]">
          Estimación para su empresa
        </p>
        <p className="mt-2 text-3xl font-semibold text-[#14313e]">
          {formatUsd(estimatedRevenue)}
          <span className="text-base font-medium text-[#4f7c8f]"> / mes</span>
        </p>
        <p className="mt-2 text-sm text-[#3d5f6e]">
          {workerCount} {workerCount === 1 ? "persona" : "personas"} × {hoursPerWorker} h ={" "}
          {estimatedHours} horas al mes × $3 USD
        </p>
        <p
          className={`mt-3 text-sm font-semibold ${hasVolume ? "text-[#1f7a5c]" : "text-[#9a5b2c]"}`}
        >
          {hasVolume
            ? "Supera el mínimo de 100 h/mes"
            : "Por debajo del mínimo de 100 h/mes"}
        </p>
        <p className="mt-2 text-xs leading-relaxed text-[#5a7c8c]">
          Monto bruto si todas las horas se aprueban. El resultado real depende del número de
          participantes, las horas generadas y la aprobación final del material.
        </p>
      </div>

      <p className="mt-4 text-sm leading-relaxed text-[#4a6d7c]">
        Estas horas ya ocurren en su operación cada mes. Sin documentar, no generan ningún ingreso adicional.
      </p>

      <button
        type="button"
        onClick={onContinue}
        className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#1a4254] px-5 py-3 text-sm font-semibold text-white hover:bg-[#14313e]"
      >
        Continuar
        <ArrowRight className="h-4 w-4" />
      </button>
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
      <div className="mb-5 overflow-hidden rounded-2xl">
        <video
          src={`${basePath}/images/voluntario.mp4`}
          className="h-40 w-full object-cover"
          autoPlay
          loop
          muted
          playsInline
        />
      </div>
      <div className="mb-5 space-y-2 rounded-2xl bg-[#eaf6fb] p-4 text-sm text-[#3d6d82]">
        <p className="flex items-start gap-2">
          <Users className="mt-0.5 h-4 w-4 shrink-0 text-[#4f9dbb]" />
          Participar, no participar o dejar de hacerlo según las condiciones establecidas.
        </p>
        <p className="flex items-start gap-2">
          <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-[#4f9dbb]" />
          Recibir la compensación que usted acuerde con quienes participen.
        </p>
        <p className="flex items-start gap-2">
          <Ban className="mt-0.5 h-4 w-4 shrink-0 text-[#c07848]" />
          Prohibido: obligar, presionar, sancionar o usar la participación para ascensos, permanencia o medidas disciplinarias.
        </p>
      </div>
      <p className="mb-3 text-sm font-medium text-[#1a4254]">
        ¿Se compromete a que la participación sea voluntaria y separada de la evaluación laboral de su personal?
      </p>
      <div className="space-y-3">
        <ChoiceButton
          active={selected === true || flash === "true"}
          onClick={() => onPick(true)}
          hint="Este compromiso queda por escrito en el acuerdo de integración."
        >
          Sí, me comprometo. Nadie será obligado a participar.
        </ChoiceButton>
        <ChoiceButton
          active={selected === false || flash === "false"}
          onClick={() => onPick(false)}
        >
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
            src={`${basePath}/images/hands-privacy.jpg`}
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
            Nunca: rostros, datos personales o financieros, contraseñas, documentos, contratos ni zonas privadas.
          </p>
          <p className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#4f9dbb]" />
            Se define por escrito antes de la primera hora. Si algo se cuela, se elimina.
          </p>
        </div>
      </div>
      <p className="mb-3 text-sm font-medium text-[#1a4254]">
        ¿Garantiza que las tareas grabadas serán reales y útiles para su empresa, respetando las reglas de privacidad acordadas por escrito?
      </p>
      <div className="space-y-3">
        <ChoiceButton
          active={selected === true || flash === "true"}
          onClick={() => onPick(true)}
        >
          Sí, garantizo autenticidad y privacidad.
        </ChoiceButton>
        <ChoiceButton
          active={selected === false || flash === "false"}
          onClick={() => onPick(false)}
        >
          No, prefiero no participar.
        </ChoiceButton>
      </div>
    </ScreenShell>
  );
}

function ContactStep({
  ownerName,
  email,
  businessName,
  rif,
  address,
  motivation,
  estimatedHours,
  estimatedRevenue,
  error,
  submitting,
  referrer,
  paymentMethod,
  binanceId,
  erc20Wallet,
  onName,
  onEmail,
  onBusiness,
  onRif,
  onAddress,
  onMotivation,
  onPaymentMethod,
  onBinanceId,
  onErc20Wallet,
  onSubmit,
}: {
  ownerName: string;
  email: string;
  businessName: string;
  rif: string;
  address: string;
  motivation: MotivationId | null;
  estimatedHours: number;
  estimatedRevenue: number;
  error: string;
  submitting: boolean;
  onName: (value: string) => void;
  onEmail: (value: string) => void;
  onBusiness: (value: string) => void;
  onRif: (value: string) => void;
  onAddress: (value: string) => void;
  onMotivation: (value: MotivationId) => void;
  referrer: string | null;
  paymentMethod: PaymentMethodId | null;
  binanceId: string;
  erc20Wallet: string;
  onPaymentMethod: (value: PaymentMethodId) => void;
  onBinanceId: (value: string) => void;
  onErc20Wallet: (value: string) => void;
  onSubmit: () => void;
}) {
  return (
    <ScreenShell
      kicker="Evaluación final"
      title="Si su empresa es compatible, así funciona el programa."
      body="Solo integramos empresas que cumplen los criterios de volumen, voluntariedad, autenticidad y privacidad. Ingrese sus datos para correr la evaluación de compatibilidad."
    >
      {/*
        Campo oculto: código del reclutador que llega en la URL de la campaña.
        Ejemplos: ?r=r003 · ?reclutador=r003 · ?referrer=r003
        Se guarda en la columna `referrer` de public.leads_empresas_ia.
      */}
      <input type="hidden" name="reclutador" value={referrer ?? ""} />
      <input type="hidden" name="referrer" value={referrer ?? ""} />

      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        {[
          {
            icon: CalendarRange,
            title: "Ciclo mensual",
            text: "Se graba del 1 al 30. Se paga del 3 al 8 del mes siguiente.",
          },
          {
            icon: Wallet,
            title: "Pago en USDT",
            text: "Por las horas aprobadas, al propietario del negocio, vía Binance o wallet ERC20.",
          },
          {
            icon: Video,
            title: "Equipos en comodato",
            text: "Según disponibilidad y proyecto, mediante contrato privado. Sin inversión inicial.",
          },
          {
            icon: ShieldCheck,
            title: "Contrato de 6 meses",
            text: "Con posibilidad de renovación.",
          },
        ].map((item) => (
          <div key={item.title} className="rounded-2xl bg-[#eaf6fb] p-4">
            <item.icon className="h-4 w-4 text-[#4f9dbb]" />
            <p className="mt-2 text-sm font-semibold text-[#1a4254]">{item.title}</p>
            <p className="mt-1 text-xs leading-relaxed text-[#4f7c8f]">{item.text}</p>
          </div>
        ))}
      </div>

      <div className="mb-6 rounded-2xl bg-white p-4 ring-1 ring-[#cfe6ef]">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4f9dbb]">
          Estimación para su empresa
        </p>
        <p className="mt-1 text-lg font-semibold text-[#14313e]">
          {estimatedHours} h/mes ≈ {formatUsd(estimatedRevenue)}/mes
        </p>
        <p className="text-xs text-[#5a7c8c]">bruto, si se aprueban</p>
      </div>

      <div className="space-y-4">
        <Field label="Nombre completo del propietario">
          <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7aa3b4]" />
          <input
            value={ownerName}
            onChange={(e) => onName(e.target.value)}
            className="w-full rounded-2xl border border-[#d7e7ee] bg-white py-3 pl-10 pr-4 text-sm outline-none ring-[#b7dff0] focus:ring-2"
            placeholder="Ej: Juan Carlos Pérez"
          />
        </Field>

        <Field label="Nombre comercial del negocio">
          <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7aa3b4]" />
          <input
            value={businessName}
            onChange={(e) => onBusiness(e.target.value)}
            className="w-full rounded-2xl border border-[#d7e7ee] bg-white py-3 pl-10 pr-4 text-sm outline-none ring-[#b7dff0] focus:ring-2"
            placeholder="Ej: Panadería El Sol"
          />
        </Field>

        <Field label="RIF comercial">
          <input
            value={rif}
            onChange={(e) => onRif(e.target.value)}
            className="w-full rounded-2xl border border-[#d7e7ee] bg-white px-4 py-3 text-sm outline-none ring-[#b7dff0] focus:ring-2"
            placeholder="J-12345678-9"
          />
        </Field>

        <label className="block text-sm font-medium text-[#1a4254]">
          Dirección del negocio
          <span className="relative mt-1.5 block">
            <MapPin className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#7aa3b4]" />
            <textarea
              value={address}
              onChange={(e) => onAddress(e.target.value)}
              rows={2}
              className="w-full resize-none rounded-2xl border border-[#d7e7ee] bg-white py-3 pl-10 pr-4 text-sm outline-none ring-[#b7dff0] focus:ring-2"
              placeholder="Ej: Av. Principal, Edif. Comercial, Local 3, Caracas"
            />
          </span>
        </label>

        <Field label="Correo electrónico">
          <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7aa3b4]" />
          <input
            type="email"
            value={email}
            onChange={(e) => onEmail(e.target.value)}
            className="w-full rounded-2xl border border-[#d7e7ee] bg-white py-3 pl-10 pr-4 text-sm outline-none ring-[#b7dff0] focus:ring-2"
            placeholder="laura@suempresa.com"
          />
        </Field>

        <div>
          <p className="mb-2 text-sm font-medium text-[#1a4254]">
            ¿Qué te motiva a postular con nosotros?
          </p>
          <div className="space-y-2">
            {MOTIVATIONS.map((item) => (
              <ChoiceButton
                key={item.id}
                active={motivation === item.id}
                onClick={() => onMotivation(item.id)}
              >
                {item.label}
              </ChoiceButton>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-medium text-[#1a4254]">
            ¿Cómo prefieres recibir el pago de las horas aprobadas?
          </p>
          <div className="space-y-2">
            {PAYMENT_METHODS.map((item) => (
              <ChoiceButton
                key={item.id}
                active={paymentMethod === item.id}
                hint={item.hint}
                onClick={() => onPaymentMethod(item.id)}
              >
                {item.label}
              </ChoiceButton>
            ))}
          </div>
        </div>

        {paymentMethod === "binance" ? (
          <Field label="Binance ID">
            <Wallet className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7aa3b4]" />
            <input
              value={binanceId}
              onChange={(e) => onBinanceId(e.target.value)}
              className="w-full rounded-2xl border border-[#d7e7ee] bg-white py-3 pl-10 pr-4 text-sm outline-none ring-[#b7dff0] focus:ring-2"
              placeholder="Ej: 43803038"
            />
          </Field>
        ) : null}

        {paymentMethod === "erc20" ? (
          <Field label="Wallet ERC20 (USDT)">
            <Wallet className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7aa3b4]" />
            <input
              value={erc20Wallet}
              onChange={(e) => onErc20Wallet(e.target.value)}
              className="w-full rounded-2xl border border-[#d7e7ee] bg-white py-3 pl-10 pr-4 font-mono text-sm outline-none ring-[#b7dff0] focus:ring-2"
              placeholder="0x..."
            />
          </Field>
        ) : null}
      </div>

      {error ? <p className="mt-3 text-sm text-[#b4532a]">{error}</p> : null}

      <button
        type="button"
        onClick={onSubmit}
        disabled={submitting}
        className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#1a4254] px-5 py-3.5 text-sm font-semibold text-white hover:bg-[#14313e] disabled:opacity-60"
      >
        Verificar mi calificación ahora
        <BadgeCheck className="h-4 w-4" />
      </button>
      <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-[#5a7c8c]">
        <Lock className="h-3.5 w-3.5" />
        Usamos sus datos únicamente para la evaluación y el contacto de integración.
      </p>
    </ScreenShell>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm font-medium text-[#1a4254]">
      {label}
      <span className="relative mt-1.5 block">{children}</span>
    </label>
  );
}

function AnalyzingStep({ tick }: { tick: number }) {
  return (
    <section className="rise mx-auto max-w-lg">
      <article className="quiz-card rounded-[28px] p-8 text-center">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-[#eaf6fb] ring-1 ring-[#c5e4ef]">
          <div className="analyzing-ring h-10 w-10 rounded-full border-2 border-[#cfe6ef] border-t-[#4f9dbb]" />
        </div>
        <h2 className="mt-5 text-2xl font-semibold text-[#14313e]">
          Corriendo evaluación de compatibilidad
        </h2>
        <p className="mt-2 text-sm text-[#4f7c8f]">
          Contrastamos volumen, voluntariedad, autenticidad y sector con los proyectos activos.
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

function ResultStep({
  result,
  onReset,
}: {
  result: ResultPayload;
  onReset: () => void;
}) {
  if (result.qualified) {
    return (
      <section className="rise mx-auto max-w-2xl">
        <article className="quiz-card overflow-hidden rounded-[28px]">
          <video
            src={`${basePath}/images/thankyou.mp4`}
            className="h-48 w-full object-contain"
            controls
            preload="metadata"
            playsInline
          />
          <div className="p-6 sm:p-8">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e1f6ee] px-3 py-1 text-xs font-semibold text-[#1f7a5c]">
              <BadgeCheck className="h-3.5 w-3.5" />
              Fit {result.fitScore}% · Compatible con el programa
            </span>
            <h2 className="mt-4 text-2xl font-semibold leading-tight text-[#14313e] sm:text-3xl">
              {result.ownerName}, {result.businessName} califica.
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-[#3d5f6e]">
              Su operación en <strong>{result.sector}</strong> cumple volumen, voluntariedad, autenticidad
              y privacidad. Estimación: {result.estimatedHours} h/mes ≈ {formatUsd(result.estimatedRevenue)}
              /mes brutos si las horas se aprueban.
            </p>
            <p className="mt-3 text-[15px] leading-relaxed text-[#3d5f6e]">
              Revise su correo: le enviaremos el catálogo de actividades y el enlace para agendar la
              llamada de integración, donde el protocolo queda por escrito.
            </p>
            <button
              type="button"
              onClick={onReset}
              className="mt-6 text-sm font-medium text-[#4f7c8f] underline-offset-2 hover:underline"
            >
              Verificar otra operación
            </button>
          </div>
        </article>
      </section>
    );
  }

  const waitCopy =
    result.failReason === "voluntary"
      ? "El programa exige participación voluntaria, separada de la evaluación laboral. Sin ese compromiso no podemos integrar a su empresa."
      : result.failReason === "auth"
        ? "Solo aceptamos trabajo real, con privacidad estricta y sin fingir actividades."
        : result.failReason === "activities"
          ? "No identificamos actividades de nuestro catálogo en su operación actual. Le contactaremos si se abren proyectos compatibles."
          : "El volumen estimado no alcanza las 100 horas mensuales recomendadas para el programa. Le mantendremos en contacto si se abren proyectos para operaciones de menor escala.";

  return (
    <section className="rise mx-auto max-w-2xl">
      <article className="quiz-card overflow-hidden rounded-[28px]">
        <img
          src={`${basePath}/images/waitlist.jpg`}
          alt="Operación en lista de contacto"
          className="h-48 w-full object-cover"
        />
        <div className="p-6 sm:p-8">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fff6ee] px-3 py-1 text-xs font-semibold text-[#9a5b2c]">
            <TriangleAlert className="h-3.5 w-3.5" />
            Fit {result.fitScore}% · Lista de contacto
          </span>
          <h2 className="mt-4 text-2xl font-semibold leading-tight text-[#14313e] sm:text-3xl">
            Gracias por su interés, {result.ownerName}.
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-[#3d5f6e]">{waitCopy}</p>
          <p className="mt-3 text-[15px] leading-relaxed text-[#3d5f6e]">
            Guardamos los datos de {result.businessName} para contactarle si su perfil encaja con un
            proyecto futuro.
          </p>
          <button
            type="button"
            onClick={onReset}
            className="mt-6 text-sm font-medium text-[#4f7c8f] underline-offset-2 hover:underline"
          >
            Volver al inicio
          </button>
        </div>
      </article>
    </section>
  );
}
