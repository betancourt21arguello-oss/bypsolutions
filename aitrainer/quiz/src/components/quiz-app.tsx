"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import NoAplica from "@/components/quiz/no-aplica";
import ScheduleView from "@/components/quiz/schedule-view";
import {
  ActivitiesStep,
  AvailabilityStep,
  CommitmentStep,
  DeliveryStep,
  HeadmountStep,
  HoursStep,
  LeadFormStep,
  PhoneStep,
  PovStep,
  PrimaryButton,
  TOTAL_STEPS,
  YesNoStep,
  type LeadContact,
} from "@/components/quiz/steps";
import { ACTIVITIES, CATEGORIES, type ActivityDef, type CategoryDef } from "@/lib/activities";
import { fetchRankActivities, type RankCatalogResult } from "@/lib/rank-tasks";
import {
  construirRegistro,
  detectEquipo,
  pistaEquipo,
  verificarSeleccion,
  type DeviceDetection,
  type EquipoVerificacion,
  type EquipoVeredicto,
  type PhoneChoice,
} from "@/lib/device-check";
import { DeviceBlocked, DeviceChecking } from "@/components/quiz/device-guard";
import { DAY_LABELS, generatePlan, WEEK_ORDER, type WeekPlan } from "@/lib/schedule";
import {
  checkMinuteEmailClient,
  insertAitrainerLeadClient,
  insertHeadmountPropioRow,
  type AitrainerClientRow,
} from "@/lib/supabase-client";
import { trackCustomPixel, trackPixel } from "@/lib/meta-pixel";

type Screen = "landing" | "quiz" | "noaplica" | "success";

/**
 * Filtro estricto del paso 1: el celular desde el que entra el usuario tiene que concordar
 * con el modelo que declaró (misma validación del validador de EmpowerLink, en el cliente).
 */
type Guard =
  | { kind: "idle" }
  | { kind: "checking"; declarado: PhoneChoice }
  | { kind: "blocked"; declarado: PhoneChoice; det: DeviceDetection; veredicto: EquipoVeredicto };

interface Answers {
  phone: string;
  /** Confirmaciones explícitas → columnas confirmo_* en Supabase */
  venezuela: boolean | null;
  fiber: boolean | null;
  /** Paso 5 · compromiso real: puede sostener 6+ h (o empezar por el mínimo) */
  commitment: boolean | null;
  headmount: boolean | null;
  quality: boolean | null; // solo minutos aprobados (paso 7 fusionado)
  noFaces: boolean | null; // cero rostros (paso 7 fusionado)
  delivery: string;
  /** Paso 10 · ¿ya tiene su propio headmount? */
  headmountPropio: boolean | null;
  /** Paso 8 · Disponibilidad inmediata: immediate | soon | unsure */
  availability: string;
  /** Paso 8 · ¿algo te impide cumplir 160 h/mes? */
  impediment: boolean | null;
  dailyHours: number;
  days: number[];
  activities: number[];
  /** Verificación del equipo real (mismo truco del validador) → respuestas_quiz */
  equipoVerificacion: EquipoVerificacion | null;
}

/** Duración estándar de cada clip: el punto dulce del proyecto (una tarea = un clip). */
const CLIP_MINUTES = 25;

/** Video real de un agente grabando en POV (reemplaza la foto del hero). */
const HERO_VIDEO =
  "https://pub-71544807e7b74f1e9b0511c42bf56e31.r2.dev/entrena-la-ia-hoy/WhatsApp%20Video%202026-08-21%20at%207.53.48%20AM.mp4";

const DEFAULTS: Answers = {
  phone: "",
  venezuela: null,
  fiber: null,
  commitment: null,
  headmount: null,
  quality: null,
  noFaces: null,
  delivery: "",
  headmountPropio: null,
  availability: "",
  impediment: null,
  dailyHours: 6.5,
  days: [1, 2, 3, 4, 5, 6],
  activities: [],
  equipoVerificacion: null,
};

const STORAGE_KEY = "minute-data-quiz-v2";

// Static export under /aitrainer/quiz → prefix raw links/assets with the basePath.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

function Logo({ className = "h-10" }: { className?: string }) {
  return (
    <img
      src="https://bypsolutionsbpo.com/img/logo.png"
      alt="ByP Solutions"
      className={`${className} w-auto object-contain`}
    />
  );
}

export default function QuizApp() {
  const [screen, setScreen] = useState<Screen>("landing");
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Answers>(DEFAULTS);
  const [rethink, setRethink] = useState(false);
  const [leadName, setLeadName] = useState("");
  /** El correo ya tenía actividad en Minute; se muestra un aviso no bloqueante. */
  const [minuteAccountFound, setMinuteAccountFound] = useState(false);
  /** Estado del filtro estricto del paso 1 (verificación del equipo real). */
  const [guard, setGuard] = useState<Guard>({ kind: "idle" });
  /** Pista del equipo detectado: "Parece que estás en un iPhone…". */
  const [deviceHint, setDeviceHint] = useState<string | null>(null);
  /** Catálogo de actividades en vivo desde el API del rank. */
  const [catalog, setCatalog] = useState<RankCatalogResult | null>(null);
  const [catalogStatus, setCatalogStatus] = useState<"idle" | "loading" | "ready" | "error">(
    "idle",
  );

  const loadCatalog = useCallback(async () => {
    setCatalogStatus("loading");
    try {
      const result = await fetchRankActivities();
      setCatalog(result);
      setCatalogStatus("ready");
    } catch (err) {
      console.warn("[quiz] catálogo del rank no disponible; usando catálogo local:", err);
      setCatalogStatus("error");
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  // Fallback local si el API del rank no responde (el quiz nunca se queda sin tareas).
  const activities: ActivityDef[] = catalog?.activities?.length
    ? catalog.activities
    : ACTIVITIES;
  const categories: CategoryDef[] = catalog?.categories?.length
    ? catalog.categories
    : CATEGORIES;

  // Restaurar progreso guardado
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved?.screen === "quiz" && saved.step > 0) {
        setScreen("quiz");
        // Los saves antiguos (13 pasos) podrían traer índices fuera del nuevo rango (0-10).
        setStep(Math.min(saved.step, 10));
        setAnswers({ ...DEFAULTS, ...(saved.answers ?? {}) });
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (screen === "quiz") {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ screen, step, answers }));
      } catch {
        /* ignore */
      }
    }
  }, [screen, step, answers]);

  // Pista temprana del equipo real, igual que el validador ("Parece que estás en un iPhone…").
  useEffect(() => {
    if (screen !== "quiz" || step !== 0) return;
    let vivo = true;
    detectEquipo(900).then((det) => {
      if (vivo) setDeviceHint(pistaEquipo(det));
    });
    return () => {
      vivo = false;
    };
  }, [screen, step]);

  const plan: WeekPlan | null = useMemo(() => {
    if (!answers.phone) return null;
    return generatePlan({
      activityIds: answers.activities,
      activities,
      avgDuration: CLIP_MINUTES,
      dailyHours: answers.dailyHours || 3,
      days: answers.days.length ? answers.days : [1, 2, 3, 4, 5, 6],
    });
  }, [answers, activities]);

  const update = (patch: Partial<Answers>) => setAnswers((a) => ({ ...a, ...patch }));

  /* ------------------ Paso 1 · filtro estricto de compatibilidad ------------------ */

  /** Cierra el paso 1: guarda la verificación del equipo y avanza al paso 2. */
  const confirmarEquipo = (
    det: DeviceDetection,
    declarado: PhoneChoice,
    veredicto: EquipoVeredicto,
  ) => {
    update({
      phone: declarado,
      equipoVerificacion: construirRegistro(det, declarado, veredicto.verificacion),
    });
    setGuard({ kind: "idle" });
    goNext();
  };

  /**
   * El usuario tocó un modelo: se lee el equipo REAL y se compara con lo declarado.
   * Si no concuerda NO se avanza: se muestra la pantalla de filtro estricto.
   */
  const handlePhonePick = async (declarado: PhoneChoice) => {
    setGuard({ kind: "checking", declarado });
    const det = await detectEquipo();
    const veredicto = verificarSeleccion(declarado, det);

    if (veredicto.veredicto !== "ok") {
      setGuard({ kind: "blocked", declarado, det, veredicto });
      trackCustomPixel("QuizEquipoNoCompatible", {
        declarado,
        motivo: veredicto.motivo ?? "otro_compatible",
        detectado: det.modelo || det.plataforma,
      });
      return;
    }

    confirmarEquipo(det, declarado, veredicto);
  };

  /** "Volver a elegir mi equipo": limpia la selección y regresa al paso 1. */
  const reintentarEquipo = () => {
    setGuard({ kind: "idle" });
    setDeviceHint(null);
    update({ phone: "", equipoVerificacion: null });
    // Se vuelve a insinuar el equipo real para que elija la opción correcta.
    detectEquipo(900).then((d) => setDeviceHint(pistaEquipo(d)));
  };

  const goNext = () => {
    setRethink(false);
    setStep((s) => s + 1);
  };
  const goNoAplica = () => {
    setScreen("noaplica");
  };
  const restart = () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    setAnswers(DEFAULTS);
    setStep(0);
    setRethink(false);
    setGuard({ kind: "idle" });
    setDeviceHint(null);
    setScreen("landing");
  };
  const startQuiz = () => {
    setAnswers(DEFAULTS);
    setStep(0);
    setGuard({ kind: "idle" });
    setDeviceHint(null);
    setScreen("quiz");
    trackPixel("ViewContent", { content_name: "Entrena la IA · Quiz", content_type: "quiz" });
  };

  const handleSubmit = async ({ name, whatsapp, email, idNumber }: LeadContact) => {
    if (!plan) throw new Error("Plan no disponible");

    const days = answers.days.length ? answers.days : [1, 2, 3, 4, 5, 6];
    const diasTexto = WEEK_ORDER.filter((d) => days.includes(d))
      .map((d) => DAY_LABELS[d].label)
      .join(", ");

    // Detección pasiva: ¿este correo ya grabó en Minute? Si falla, se guarda
    // `null` y el lead sigue su curso; nunca se bloquea el quiz por esto.
    const minute = await checkMinuteEmailClient(email);
    setMinuteAccountFound(minute.found === true);

    const respuestasQuiz = {
      telefono: answers.phone || null,
      reside_venezuela: answers.venezuela ?? true,
      fibra_optica: answers.fiber ?? true,
      disponible_con_headmount: answers.headmount ?? true,
      entrega_headmount: answers.delivery || null,
      compromiso_100h: answers.commitment ?? true,
      disponibilidad: answers.availability || null,
      disponibilidad_puntos:
        answers.availability === "immediate" ? 10 : answers.availability === "soon" ? 5 : 0,
      impedimento_100h: answers.impediment,
      horas_dia: answers.dailyHours,
      dias: days,
      dias_texto: diasTexto,
      actividad_ids: answers.activities,
      horas_mes: plan.monthlyHours,
      tarifa_hora: plan.rate,
      salario_estimado: plan.salary,
      confirma_compromiso_horas: answers.commitment ?? true,
      acepta_solo_minutos_aprobados: answers.quality ?? true,
      acepta_cero_rostros: answers.noFaces ?? true,
      // Verificación del equipo real desde el navegador (mismo truco del validador)
      equipo_verificacion: answers.equipoVerificacion ?? null,
      // Paso 10 · si ya tiene su propio headmount
      headmount_propio: answers.headmountPropio ?? false,
      fit_score: plan.score,
      minute_account_found: minute.found,
      minute_account_source: minute.source,
      minute_checked_at: minute.checkedAt,
      fecha_envio: new Date().toISOString(),
    };

    const row: AitrainerClientRow = {
      nombre: name,
      whatsapp,
      email,
      id_number: idNumber.toString().toUpperCase().trim(),
      dispositivo: answers.phone || null,
      // Confirmaciones → confirmo_* (llegar al formulario implica haberlas superado)
      confirmo_venezuela: answers.venezuela ?? true,
      confirmo_fibra: answers.fiber ?? true,
      confirmo_headmount: answers.headmount ?? true,
      confirmo_calidad: answers.quality ?? true,
      confirmo_sin_caras: answers.noFaces ?? true,
      confirmo_compromiso_horas: answers.commitment ?? true,
      fit_score: plan.score,
      entrega_headmount: answers.delivery || null,
      horas_dia: answers.dailyHours,
      dias_semana: JSON.stringify(days),
      dias_por_semana: days.length,
      horas_mes: plan.monthlyHours,
      tarifa_hora: plan.rate,
      salario_estimado: plan.salary,
      duracion_clip_min: CLIP_MINUTES,
      actividades: answers.activities,
      plan_semanal: plan,
      respuestas_quiz: respuestasQuiz,
      // Solo se escriben si la comprobación fue concluyente. Así el quiz sigue
      // guardando el lead aunque la migración de columnas aún no esté aplicada.
      ...(minute.found !== null
        ? {
            minute_account_found: minute.found,
            minute_account_source: minute.source,
            minute_checked_at: minute.checkedAt,
          }
        : {}),
      origen: "quiz-aitrainer",
      created_at: new Date().toISOString(),
    };

    // Inserta DIRECTAMENTE a Supabase desde el navegador (export estático:
    // no hay servidor Next.js, por eso /api/leads devolvía 405).
    const res = await insertAitrainerLeadClient(row);
    if (!res.ok) {
      console.error("[quiz] guardar lead en Supabase:", res.skipped ? res.reason : res.error);
      throw new Error("No pudimos guardar tu preselección. Intenta de nuevo.");
    }

    // Paso 10 · si el candidato ya tiene su propio headmount, registrarlo
    // en la tabla especial (no bloquea si falla).
    if (answers.delivery === "propio") {
      const idNumber = row.id_number ?? "";
      const digitos = idNumber.replace(/\D/g, "");
      const telefono = answers.phone ?? "";
      if (digitos.length >= 6 && telefono) {
        await insertHeadmountPropioRow({
          cedula: idNumber,
          whatsapp: telefono,
          nombre: row.nombre ?? null,
        });
      }
    }

    setLeadName(name);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }

    const completionUrl = new URL(window.location.href);
    completionUrl.searchParams.set("quiz", "completed");
    window.history.replaceState(null, "", completionUrl.toString());

    // ---- Meta Pixel: QuizCompleted + Lead + QuizQualified (custom) ----------
    trackPixel("PageView", {
      content_name: "Entrena la IA · Quiz completado",
      content_type: "quiz",
    });
    trackCustomPixel("QuizCompleted");
    const zonaPrioritaria = answers.delivery === "presencial"; // Caracas / Maracay
    trackPixel("Lead", {
      content_name: "Entrena la IA · Quiz",
      value: 50,
      currency: "USD",
      fit_score: plan.score,
      horas_mes: plan.monthlyHours,
      salario_estimado: plan.salary,
      entrega_headmount: answers.delivery || null,
      zona_prioritaria: zonaPrioritaria,
    });
    if (plan.score >= 80 && zonaPrioritaria && plan.monthlyHours >= 160) {
      trackPixel("QuizQualified", {
        content_name: "Entrena la IA · Quiz",
        score: plan.score,
        zona_prioritaria: true,
        horas_mes: plan.monthlyHours,
        salario_estimado: plan.salary,
      });
    }

    setScreen("success");
  };

  /* ------------------------------- Landing -------------------------------- */
  if (screen === "landing") return <Landing onStart={startQuiz} />;

  /* ------------------------------ No aplica -------------------------------- */
  if (screen === "noaplica")
    return (
      <QuizShell onRestart={restart}>
        <NoAplica onRestart={restart} />
      </QuizShell>
    );

  /* ------------------------------- Success --------------------------------- */
  if (screen === "success" && plan) {
    return (
      <QuizShell onRestart={restart}>
        <ScheduleView plan={plan} name={leadName} minuteAccountFound={minuteAccountFound} />
      </QuizShell>
    );
  }

  /* ------------------------------ Paso actual ------------------------------ */
  const renderStep = () => {
    switch (step) {
      case 0:
        // Filtro estricto: nada avanza si el equipo real no concuerda con lo declarado.
        if (guard.kind === "checking") return <DeviceChecking declarado={guard.declarado} />;
        if (guard.kind === "blocked") {
          return (
            <DeviceBlocked
              declarado={guard.declarado}
              det={guard.det}
              veredicto={guard.veredicto}
              onRetry={reintentarEquipo}
              onExit={goNoAplica}
            />
          );
        }
        return (
          <>
            <PhoneStep
              value={answers.phone}
              hint={deviceHint}
              onPick={handlePhonePick}
              onNoAplica={goNoAplica}
            />
            <p className="mt-4 text-center text-xs text-slate-400">
              ⓘ Tu respuesta no te descarta: solo verificamos compatibilidad técnica con el celular
              desde el que estás entrando.
            </p>
          </>
        );
      case 1:
        return <PovStep onNext={goNext} />;
      case 2:
        return (
          <YesNoStep
            step={3}
            total={TOTAL_STEPS}
            icon="🇻🇪"
            title="¿Resides en Venezuela?"
            subtitle="El envío y la entrega del headmount se coordinan dentro de Venezuela (Caracas, Maracay y oficinas Zoom en todo el país)."
            yesLabel="Sí, vivo en Venezuela"
            noLabel="No, vivo fuera de Venezuela"
            onYes={() => {
              update({ venezuela: true });
              goNext();
            }}
            onNo={() => {
              update({ venezuela: false });
              goNoAplica();
            }}
          />
        );
      case 3:
        return (
          <YesNoStep
            step={4}
            total={TOTAL_STEPS}
            icon="🌐"
            title="¿Tienes internet de fibra óptica estable?"
            subtitle="Cada video puede pesar cientos de MB: necesitas buena velocidad de subida para que tus horas se registren y se aprueben sin problemas."
            yesLabel="Sí, fibra óptica con buena subida"
            noLabel="No, mi conexión es inestable o lenta"
            onYes={() => {
              update({ fiber: true });
              goNext();
            }}
            onNo={() => {
              update({ fiber: false });
              goNoAplica();
            }}
          />
        );
       case 4:
         return (
           <CommitmentStep
             onYes={() => {
               update({ commitment: true });
               goNext();
             }}
             onNo={() => setRethink(true)}
             showRethink={rethink}
             onReconsider={() => {
               update({ commitment: true });
               goNext();
             }}
             onExit={goNoAplica}
             exitLabel="No, salir del proceso"
             rethinkContinueLabel="Sí, puedo empezar por el mínimo y escalar"
             rethinkMessage={
               <>
                 Mucha gente empieza con 4 horas diarias y sube en la segunda semana, cuando ya tiene
                 la rutina armada. El mínimo absoluto del proyecto son 100 horas al mes (unas 4 h
                 diarias, 7 días). ¿Crees que podrías comprometerte con al menos el mínimo y escalar
                 desde ahí?
               </>
             }
           />
         );
      case 5:
        return (
          <>
            <HoursStep
              dailyHours={answers.dailyHours}
              days={answers.days}
              onChange={(h, d) => update({ dailyHours: h, days: d })}
            />
            <div className="mt-4">
              <PrimaryButton onClick={goNext}>Continuar con mi jornada →</PrimaryButton>
            </div>
          </>
        );
      case 6:
        return (
          <HeadmountStep
            onYes={() => {
              update({ headmount: true, quality: true, noFaces: true });
              goNext();
            }}
            onNo={() => setRethink(true)}
            showRethink={rethink}
            onReconsider={() => {
              update({ headmount: true, quality: true, noFaces: true });
              goNext();
            }}
            onExit={goNoAplica}
            exitLabel="No, salir del proceso"
            rethinkMessage={
              <>
                El headmount llega <strong>100% gratis</strong> y no hay presión: tú decides tu
                ritmo. Las reglas existen para que <strong>todo lo que grabas se pague</strong>:
                quienes siguen las pautas aprueban más del 90% de sus minutos y cobran más. ¿Quieres
                continuar?
              </>
            }
          />
        );
      case 7:
        return (
          <>
            <AvailabilityStep
              availability={answers.availability}
              impediment={answers.impediment}
              onPick={(v) => update({ availability: v })}
              onImpediment={(v) => update({ impediment: v })}
            />
            <div className="mt-4">
              <PrimaryButton
                onClick={goNext}
                disabled={!answers.availability || answers.impediment === null}
              >
                {!answers.availability || answers.impediment === null
                  ? "Responde las dos preguntas para continuar"
                  : "Continuar →"}
              </PrimaryButton>
            </div>
          </>
        );
      case 8:
        return (
          <>
            <ActivitiesStep
              selected={answers.activities}
              activities={activities}
              categories={categories}
              loading={catalogStatus === "loading"}
              error={catalogStatus === "error"}
              onRetry={loadCatalog}
              onToggle={(id) => {
                const has = answers.activities.includes(id);
                update({
                  activities: has
                    ? answers.activities.filter((x) => x !== id)
                    : [...answers.activities, id],
                });
              }}
              onToggleCategory={(_cat: string, ids: number[]) => {
                const allIn = ids.every((i) => answers.activities.includes(i));
                const base = answers.activities.filter((i) => !ids.includes(i));
                update({ activities: allIn ? base : [...new Set([...base, ...ids])] });
              }}
            />
            <div className="mt-4">
              <PrimaryButton onClick={goNext} disabled={answers.activities.length < 4}>
                {answers.activities.length < 4
                  ? `Selecciona al menos 4 actividades (${answers.activities.length}/4)`
                  : `¡Listo! Calcular mi salario 💸`}
              </PrimaryButton>
            </div>
          </>
        );
      case 9:
        return (
          <DeliveryStep
            value={answers.delivery}
            onPick={(v) => {
              update({ delivery: v, headmountPropio: v === "propio" });
              goNext();
            }}
          />
        );
      case 10:
        return plan ? <LeadFormStep plan={plan} onSubmit={handleSubmit} /> : null;
      default:
        return null;
    }
  };

  return (
    <QuizShell onRestart={restart}>
      <div className="mx-auto w-full max-w-2xl">{renderStep()}</div>
    </QuizShell>
  );
}

/* --------------------------------- Shell quiz ------------------------------- */

function QuizShell({ children, onRestart }: { children: ReactNode; onRestart: () => void }) {
  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#F5F9FE] text-slate-800">
      <Background />
      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-5">
        <button onClick={onRestart} className="flex items-center gap-3 text-left">
          <Logo className="h-10" />
          <span>
            <span className="block text-sm font-bold leading-none text-slate-900">
              Entrena la IA
            </span>
            <span className="block text-[11px] font-medium text-slate-500">Minute Data</span>
          </span>
        </button>
        <button
          onClick={onRestart}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-500 transition hover:bg-slate-50"
        >
          ↺ Reiniciar
        </button>
      </header>
      <main className="relative z-10 mx-auto w-full max-w-5xl px-4 pb-20 pt-4">{children}</main>
      <footer className="relative z-10 border-t border-slate-200 py-6 text-center text-xs text-slate-400">
        <a href="https://bypsolutionsbpo.com" target="_blank" rel="noopener noreferrer" className="hover:text-slate-600">
          bypsolutionsbpo.com
        </a>{" "}
        ·{" "}
        <a href={`${basePath}/admin`} className="hover:text-slate-600">
          Panel
        </a>
      </footer>
    </div>
  );
}

/* --------------------------------- Landing --------------------------------- */

function Landing({ onStart }: { onStart: () => void }) {
  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#F5F9FE] text-slate-800">
      <Background />
      <div className="relative z-10 mx-auto max-w-6xl px-4 pb-20">
        <header className="flex items-center justify-between py-6">
          <div className="flex items-center gap-3">
            <Logo className="h-10" />
            <span>
              <span className="block text-sm font-bold leading-none text-slate-900">
                Entrena la IA
              </span>
              <span className="block text-[11px] font-medium text-slate-500">Minute Data</span>
            </span>
          </div>
          <a
            href="https://bypsolutionsbpo.com"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 md:block"
          >
            Proyecto oficial ↗
          </a>
        </header>

        <section className="grid items-center gap-10 pt-8 md:grid-cols-2 md:pt-16">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-200 bg-sky-50 px-4 py-1.5 text-xs font-semibold text-sky-700">
              🎥 Proyecto remoto de recolección de datos · Entrenamiento para IA
            </div>
            <h1 className="mt-5 text-4xl font-bold leading-[1.1] tracking-tight text-slate-900 md:text-5xl">
              Asegura un Salario Base de{" "}
              <span className="bg-gradient-to-r from-sky-500 to-blue-600 bg-clip-text text-transparent">
                $250 USDT mensuales
              </span>{" "}
              entrenando a la nueva generación de robots.
            </h1>
            <p className="mt-5 text-lg leading-relaxed text-slate-600">
              Graba tareas rutinarias desde casa en{" "}
              <strong className="text-slate-900">primera persona</strong> con un headmount{" "}
              <strong className="text-sky-600">100% gratis</strong>. Únete a nuestro equipo, cumple
              tu meta de <strong>100 horas mensuales</strong> (unas 4 a 5 horas al día) y construye
              un ingreso remoto estable y escalable.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <button
                onClick={onStart}
                className="rounded-2xl bg-gradient-to-r from-sky-500 to-blue-500 px-8 py-4 text-lg font-bold text-white shadow-lg shadow-sky-500/25 transition hover:from-sky-600 hover:to-blue-600"
              >
                🎯 Inicia cuestionario de pre-selección
              </button>
              <a
                href="#como-funciona"
                className="rounded-2xl border border-slate-200 bg-white px-8 py-4 text-center text-lg font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                ¿Cómo funciona?
              </a>
            </div>
            <div className="mt-8 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              {[
                { v: "$450+", l: "USDT/mes (Jornada Completa)" },
                { v: "$250", l: "USDT (Salario Base Meta)" },
                { v: "$0", l: "Costo del headmount" },
                { v: "4–5 h", l: "Al día (Para lograr tu base)" },
              ].map((s) => (
                <div
                  key={s.l}
                  className="rounded-2xl border border-slate-200 bg-white p-3 text-center shadow-sm"
                >
                  <p className="text-lg font-bold text-sky-600">{s.v}</p>
                  <p className="text-[11px] text-slate-500">{s.l}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="relative">
            <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-slate-100 shadow-xl shadow-sky-200/40">
              <video
                src={HERO_VIDEO}
                autoPlay
                muted
                loop
                playsInline
                preload="metadata"
                aria-label="Agente grabando tareas del hogar en primera persona con el headmount"
                className="h-[420px] w-full object-cover"
              />
              <div className="pointer-events-none absolute left-4 top-4 flex items-center gap-2 rounded-full bg-white/90 px-3 py-1.5 text-[11px] font-bold text-slate-700 shadow-sm backdrop-blur">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-500" />
                </span>
                Grabación real · POV con headmount
              </div>
            </div>
            <div className="absolute -bottom-5 left-6 rounded-2xl border border-slate-200 bg-white/95 px-5 py-3 shadow-lg backdrop-blur">
              <p className="text-xs font-semibold text-slate-400">Meta del proyecto</p>
              <p className="text-sm font-bold text-sky-600">160 h/mes = $450 USDT 🚀</p>
            </div>
          </div>
        </section>

        {/* Cómo funciona */}
        <section id="como-funciona" className="mt-24">
          <h2 className="text-center text-3xl font-bold tracking-tight text-slate-900">
            De tu rutina a tus ingresos en{" "}
            <span className="bg-gradient-to-r from-sky-500 to-blue-600 bg-clip-text text-transparent">
              3 pasos
            </span>
          </h2>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {[
              {
                n: "1",
                emoji: "🧠",
                title: "Haz el quiz (3 min)",
                text: "El sistema califica tu perfil, calcula tus horas posibles y arma tu rutina semanal exacta: qué grabar cada día, a qué hora y por cuánto tiempo.",
              },
              {
                n: "2",
                emoji: "📦",
                title: "Recibe tu headmount gratis",
                text: "Validamos tu equipo por WhatsApp y te enviamos el soporte de cabeza sin costo, o lo retiras en Caracas / Maracay. Tras tus primeras 100 horas, es tuyo.",
              },
              {
                n: "3",
                emoji: "🎬",
                title: "Graba y cobra en USDT",
                text: "Descargas la app Minute Data, grabas tus tareas en primera persona y cobras los primeros 7 días de cada mes por Binance.",
              },
            ].map((s) => (
              <div
                key={s.n}
                className="relative rounded-3xl border border-slate-200 bg-white p-7 shadow-sm"
              >
                <span className="absolute right-6 top-5 text-5xl font-bold text-slate-100">
                  {s.n}
                </span>
                <span className="text-3xl">{s.emoji}</span>
                <h3 className="mt-4 text-lg font-bold text-slate-900">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-500">{s.text}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Tabla de pago */}
        <section className="mt-24 grid gap-6 md:grid-cols-2">
          <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
            <h2 className="text-2xl font-bold text-slate-900">💸 Tu tarifa, según tus horas</h2>
            <p className="mt-2 text-sm text-slate-500">
              Mientras más horas aprobadas en el mes, más vale cada una. La tarifa superior aplica
              a TODAS tus horas del mes.
            </p>
            <div className="mt-6 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-400">
                    <th className="pb-2">Horas aprobadas</th>
                    <th className="pb-2 text-right">Pago</th>
                  </tr>
                </thead>
                <tbody className="text-slate-700">
                  <tr className="border-b border-slate-100">
                    <td className="py-2">&lt; 100 h/mes</td>
                    <td className="py-2 text-right font-semibold text-slate-600">$2.00/h (contingencia)</td>
                  </tr>
                  <tr className="border-b border-slate-100">
                    <td className="py-2">100 h/mes</td>
                    <td className="py-2 text-right font-semibold text-sky-600">$250 USDT (Salario Base)</td>
                  </tr>
                  <tr>
                    <td className="py-2">101–160+ h/mes</td>
                    <td className="py-2 text-right font-semibold text-slate-600">+$3.33/h extra</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="mt-4 text-xs text-slate-400">
              💳 Pago directo del cliente vía Binance (USDT), los primeros 7 días de cada mes.
            </p>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
            <h2 className="text-2xl font-bold text-slate-900">✅ Requisitos para participar</h2>
            <ul className="mt-6 space-y-3 text-sm text-slate-600">
              {[
                "📱 iPhone 12+, Samsung S21+ o Google Pixel 6+",
                "🇻🇪 Residir en Venezuela",
                "🌐 Internet de fibra óptica con buena velocidad de subida",
                "⏳ Mínimo de 100 horas aprobadas al mes (≈ 4 h 20 min al día)",
                "🤲 Honestidad, constancia y capacidad de seguir instrucciones",
                "🎥 Disposición a usar el headmount durante las grabaciones",
              ].map((r) => (
                <li key={r} className="flex items-start gap-2">
                  <span>{r}</span>
                </li>
              ))}
            </ul>
            <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-800">
              ⚠️ Buscamos personas <strong>serias y constantes</strong>. Si te gusta la idea de que
              tus videos entrenen a la próxima generación de robótica doméstica, esta es tu
              oportunidad — pero el compromiso de horas es real.
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="mt-24">
          <h2 className="text-center text-3xl font-bold text-slate-900">Preguntas frecuentes</h2>
          <div className="mx-auto mt-8 max-w-3xl space-y-3">
            {[
              {
                q: "¿Necesito experiencia en Inteligencia Artificial?",
                a: "No. Es una oportunidad entry level: solo necesitas un teléfono compatible, constancia y ganas de aprender. La app y los supervisores están en español.",
              },
              {
                q: "¿El headmount tiene algún costo?",
                a: "Cero. Te lo entregamos gratis (envío o entrega física en Caracas/Maracay). Si el envío es cobro en destino, te reembolsamos ese monto con tu primera mensualidad. Tras 100 horas de grabación, es tuyo para siempre.",
              },
              {
                q: "¿Qué grabo exactamente?",
                a: "Actividades cotidianas de limpieza y mantenimiento del hogar en primera persona: hacer la cama, preparar café, guardar compras, lavar el auto… Hay ~50 tareas disponibles cada día y el quiz te arma la rotación exacta.",
              },
              {
                q: "¿Cómo me pagan?",
                a: "Por Binance, en USDT, los primeros 7 días de cada mes. Las primeras 100 horas aprobadas aseguran $250 USDT; desde la hora 101 se suman $3.33/h extra. Si llegas a 160 h/mes, tu ingreso puede superar los $450 USDT.",
              },
              {
                q: "¿Y si mis videos salen mal?",
                a: "Solo se pagan los minutos aprobados. Por eso el quiz te entrega las reglas de oro (manos visibles, buena luz, una tarea por clip) y un plan semanal que elimina la improvisación.",
              },
            ].map((f) => (
              <details
                key={f.q}
                className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <summary className="cursor-pointer list-none font-bold text-slate-900 marker:hidden">
                  <span className="mr-2 inline-block text-sky-500 transition group-open:rotate-90">
                    ▸
                  </span>
                  {f.q}
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-slate-500">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* CTA final */}
        <section className="mt-24 text-center">
          <div className="mx-auto max-w-3xl rounded-3xl border border-sky-200 bg-gradient-to-b from-sky-50 to-blue-50 p-10 md:p-14">
            <p className="text-4xl">🎥</p>
            <h2 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 md:text-4xl">
              Tus videos entrenan a la próxima generación de robots domésticos
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-slate-600">
              Completa el quiz interactivo, recibe tu rutina semanal personalizada y descubre
              exactamente cuánto podrías ganar cada mes.
            </p>
            <button
              onClick={onStart}
              className="mt-8 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-500 px-10 py-5 text-lg font-bold text-white shadow-lg shadow-sky-500/25 transition hover:from-sky-600 hover:to-blue-600"
            >
              Empezar mi quiz ahora →
            </button>
            <p className="mt-4 text-xs text-slate-400">
              ⏱️ Toma ~3 minutos · 100% gratis · Sin compromiso
            </p>
          </div>
        </section>

        <footer className="mt-20 border-t border-slate-200 pt-8 text-center text-xs text-slate-400">
          <div className="mb-4 flex justify-center">
            <Logo className="h-8" />
          </div>
          <p>
            Proyecto Minute Data ·{" "}
            <a
              href="https://bypsolutionsbpo.com"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-slate-600"
            >
              bypsolutionsbpo.com
            </a>
          </p>
          <p className="mt-2">
            ¿Dudas? Escríbenos por WhatsApp:{" "}
            <a
              href="https://wa.me/584128913842"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-slate-500 hover:text-sky-600"
            >
              +58 412 8913842
            </a>
          </p>
          <p className="mt-2">
            <a href={`${basePath}/admin`} className="hover:text-slate-600">
              Panel de preselección
            </a>
          </p>
        </footer>
      </div>
    </div>
  );
}

/* ------------------------------ Fondo decorativo ----------------------------- */

function Background() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden>
      <div className="absolute inset-0 bg-[#F5F9FE]" />
      <div className="absolute -top-40 left-1/2 h-[500px] w-[800px] -translate-x-1/2 rounded-full bg-sky-200/40 blur-[120px]" />
      <div className="absolute top-1/3 -left-40 h-[400px] w-[400px] rounded-full bg-blue-200/40 blur-[100px]" />
      <div className="absolute bottom-0 -right-40 h-[400px] w-[400px] rounded-full bg-indigo-200/30 blur-[100px]" />
    </div>
  );
}
