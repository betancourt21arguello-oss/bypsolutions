"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import NoAplica from "@/components/quiz/no-aplica";
import {
  AvailabilityStep,
  CommitmentStep,
  ExperienceStep,
  HeadmountStep,
  HoursStep,
  MotivationStep,
  PhoneStep,
  PovStep,
  PrimaryButton,
  StepProgressProvider,
  YesNoStep,
  type CommitmentBand,
  type LeadContact,
} from "@/components/quiz/steps";
import { Background, Logo } from "@/components/inicia/brand";
import { Landing } from "@/components/inicia/landing";
import { ComodatoStep } from "@/components/inicia/comodato-step";
import type { ContratoFirmado } from "@/lib/comodato-contract";
import {
  CedulaStep,
  CompraCodigoStep,
  ComprarStep,
  DetailsStep,
  EmailStep,
  EntornoStep,
} from "@/components/inicia/registro-steps";
import { SuccessStep, type MinuteState, type SuccessMode } from "@/components/inicia/success-step";
import {
  buscarProgreso,
  confirmarCompraHeadmount,
  crearCuentaMinute,
  finalizarRegistro,
  guardarPasoRegistro,
  iniciarRegistro,
  iniciarSesionMinute,
  obtenerRegistro,
  type HeadmountChoice,
  type MinuteFlow,
} from "@/lib/onboarding-api";
import { ACTIVITIES, CATEGORIES, type ActivityDef, type CategoryDef } from "@/lib/activities";
import { fetchRankActivities, RANK_TASKS_URL, type RankCatalogResult } from "@/lib/rank-tasks";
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
  checkMinuteExperienceClient,
  checkQuizDuplicatesClient,
  insertAitrainerLeadClient,
  type AitrainerClientRow,
  type MinuteExperienceCheck,
} from "@/lib/supabase-client";
import { DUPLICATE_FIELD_MESSAGE, DuplicateLeadError, type DuplicateField } from "@/lib/lead-errors";
import {
  leadValueForTier,
  sendCapiEvent,
  trackCustomPixel,
  trackPixel,
} from "@/lib/meta-pixel";
import {
  captureAttribution,
  loadAttribution,
  mergeAttribution,
  type Attribution,
} from "@/lib/attribution";
import {
  DEFAULT_EXPERIMENTS,
  experimentVariant,
  resolveExperiments,
  type ExperimentAssignment,
} from "@/lib/experiments";
import { HERO_VIDEO } from "@/lib/media";

type Screen = "landing" | "quiz" | "noaplica" | "success";

/**
 * Filtro estricto del paso 1: el celular desde el que entra el usuario tiene que concordar
 * con el modelo que declaró (misma validación del validador externo, en el cliente).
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
  commitmentBand: CommitmentBand | null;
  purchaseConfirmed: boolean;
  headmount: boolean | null;
  quality: boolean | null; // solo minutos aprobados (paso 7 fusionado)
  noFaces: boolean | null; // cero rostros (paso 7 fusionado)
  delivery: string;
  /** Paso 10 · ¿ya tiene su propio headmount? */
  headmountPropio: boolean | null;
  contratoComodato: ContratoFirmado | null;
  nacionalidad: "V" | "E";
  cedula: string;
  nombre: string;
  nombreDesdePadron: boolean;
  correo: string;
  whatsapp: string;
  fechaNacimiento: string;
  onbToken: string;
  /** Paso 8 · Disponibilidad inmediata: immediate | soon | unsure */
  availability: string;
  /** Paso 8 · ¿algo te impide cumplir 160 h/mes? */
  impediment: boolean | null;
  dailyHours: number;
  days: number[];
  activities: number[];
  /** Verificación del equipo real (mismo truco del validador) → respuestas_quiz */
  equipoVerificacion: EquipoVerificacion | null;
  /** Experiencia previa en la plataforma de grabación. */
  experience: boolean | null;
  minuteEmail: string;
  minuteCode: string;
  minuteCheck: MinuteExperienceCheck | null;
  motivation: string;
  exclusivity: boolean;
  attribution: Attribution | null;
  experiments: ExperimentAssignment[];
}

type StepKey =
  | "phone"
  | "pov"
  | "venezuela"
  | "fiber"
  | "commitment"
  | "hours"
  | "headmount"
  | "contract"
  | "comprar"
  | "compraCodigo"
  | "availability"
  | "experience"
  | "motivation"
  | "cedula"
  | "email"
  | "details"
  | "entorno";

const BASE_FLOW: StepKey[] = [
  "phone",
  "pov",
  "venezuela",
  "fiber",
  "commitment",
  "hours",
  "cedula",
  "email",
  "headmount",
  "contract",
  "comprar",
  "compraCodigo",
  "availability",
  "experience",
  "motivation",
  "details",
  "entorno",
];

function flowFor(answers: Answers): StepKey[] {
  return BASE_FLOW.filter((key) => {
    if (key === "contract") return answers.delivery === "comodato";
    if (key === "comprar" || key === "compraCodigo") return answers.delivery === "compra";
    if (key === "cedula" || key === "email") return !answers.onbToken;
    return true;
  });
}

/** Duración estándar de cada clip: el punto dulce del proyecto (una tarea = un clip). */
const CLIP_MINUTES = 25;

const DEFAULTS: Answers = {
  phone: "",
  venezuela: null,
  fiber: null,
  commitment: null,
  commitmentBand: null,
  purchaseConfirmed: false,
  headmount: null,
  quality: null,
  noFaces: null,
  delivery: "",
  headmountPropio: null,
  contratoComodato: null,
  nacionalidad: "V",
  cedula: "",
  nombre: "",
  nombreDesdePadron: false,
  correo: "",
  whatsapp: "",
  fechaNacimiento: "",
  onbToken: "",
  availability: "",
  impediment: null,
  dailyHours: 4.6,
  days: [1, 2, 3, 4, 5, 6],
  activities: [],
  equipoVerificacion: null,
  experience: null,
  minuteEmail: "",
  minuteCode: "",
  minuteCheck: null,
  motivation: "",
  exclusivity: false,
  attribution: null,
  experiments: DEFAULT_EXPERIMENTS,
};

const STORAGE_KEY = "minute-data-quiz-v3";
const VALID_STEPS = new Set<StepKey>(BASE_FLOW);

// Static export under /aitrainer/quiz → prefix raw links/assets with the basePath.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";


export default function QuizApp() {
  const [screen, setScreen] = useState<Screen>("landing");
  const minutePasswordRef = useRef("");
  const legacyDoneRef = useRef(false);
  const [entornoError, setEntornoError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [minuteState, setMinuteState] = useState<MinuteState>("idle");
  const [minuteCreds, setMinuteCreds] = useState<{ email: string; password: string } | null>(null);
  const [stepKey, setStepKey] = useState<StepKey>("phone");
  const [answers, setAnswers] = useState<Answers>(DEFAULTS);
  const [rethink, setRethink] = useState(false);
  const [leadName, setLeadName] = useState("");
  /** El correo ya tenía actividad en la plataforma de grabación; se muestra un aviso no bloqueante. */
  const [minuteAccountFound, setMinuteAccountFound] = useState(false);
  /** Validación de experiencia en curso dentro del paso. */
  const [validatingExperience, setValidatingExperience] = useState(false);
  /** Estado del filtro estricto del paso 1 (verificación del equipo real). */
  const [guard, setGuard] = useState<Guard>({ kind: "idle" });
  /** Pista del equipo detectado: "Parece que estás en un iPhone…". */
  const [deviceHint, setDeviceHint] = useState<string | null>(null);
  /** Catálogo de actividades en vivo desde el API del rank. */
  const [catalog, setCatalog] = useState<RankCatalogResult | null>(null);
  const [catalogStatus, setCatalogStatus] = useState<"idle" | "loading" | "ready" | "error">(
    "idle",
  );

  const leadIdRef = useRef<string | null>(null);
  const leadEventIdRef = useRef<string | null>(null);
  const completeEventIdRef = useRef<string | null>(null);
  const completeFiredRef = useRef(false);

  const loadCatalog = useCallback(async () => {
    // Sin endpoint configurado usamos el catálogo local: no hay petición, no hay
    // 502 en consola y el paso de actividades funciona igual.
    if (!RANK_TASKS_URL) {
      setCatalogStatus("idle");
      return;
    }
    setCatalogStatus("loading");
    try {
      const result = await fetchRankActivities();
      setCatalog(result);
      setCatalogStatus("ready");
    } catch {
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

  // Flujo dinámico: si el candidato ya tiene headmount propio no se pide entrega.
  const flow = useMemo(() => flowFor(answers), [answers]);

  // Arranque: atribución, experimentos, progreso guardado y autostart.
  useEffect(() => {
    const search = window.location.search;
    const experiments = resolveExperiments(search);
    const attribution = captureAttribution(search, document.referrer);

    let saved: { screen?: string; stepKey?: string; answers?: Partial<Answers> & { contractSignature?: string } } | null = null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        saved = JSON.parse(raw);
        if (saved?.answers) delete saved.answers.contractSignature;
      }
    } catch {
      saved = null;
    }

    const restoredAnswers: Answers = {
      ...DEFAULTS,
      ...(saved?.answers ?? {}),
      experiments,
      attribution: mergeAttribution(saved?.answers?.attribution ?? null, attribution),
    };

    // Variante hours=160 solo si no hay un progreso guardado que respetar.
    if (!saved && experimentVariant(experiments, "hours") === "160") {
      restoredAnswers.dailyHours = 6.2;
      restoredAnswers.days = [1, 2, 3, 4, 5, 6];
    }

    setAnswers(restoredAnswers);

    const restoredKey =
      saved?.screen === "quiz" && saved.stepKey && VALID_STEPS.has(saved.stepKey as StepKey)
        ? (saved.stepKey as StepKey)
        : null;

    if (restoredKey) {
      const flowGuardado = flowFor(restoredAnswers);
      const needsIdentity = !restoredAnswers.onbToken && BASE_FLOW.indexOf(restoredKey) >= BASE_FLOW.indexOf("headmount");
      const pasoValido = needsIdentity
        ? "cedula"
        : flowGuardado.includes(restoredKey)
          ? restoredKey
          : (BASE_FLOW.slice(BASE_FLOW.indexOf(restoredKey) + 1).find((k) => flowGuardado.includes(k)) ?? flowGuardado[0]);
      setStepKey(pasoValido);
      setScreen("quiz");
      return;
    }

    const autostart = new URLSearchParams(search).get("autostart") === "1";
    if (autostart) {
      setScreen("quiz");
      setStepKey("phone");
      trackPixel("ViewContent", {
        content_name: "Entrena la IA · Quiz",
        content_type: "quiz",
      });
      trackCustomPixel("QuizStarted", {
        experiment_name: experiments[0]?.name,
        experiment_variant: experiments[0]?.variant,
      });
    }
  }, []);

  useEffect(() => {
    if (screen === "quiz") {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ screen, stepKey, answers }),
        );
      } catch {
        /* ignore */
      }
    }
  }, [screen, stepKey, answers]);

  // Pista temprana del equipo real, igual que el validador ("Parece que estás en un iPhone…").
  useEffect(() => {
    if (screen !== "quiz" || stepKey !== "phone") return;
    let vivo = true;
    detectEquipo(900).then((det) => {
      if (vivo) setDeviceHint(pistaEquipo(det));
    });
    return () => {
      vivo = false;
    };
  }, [screen, stepKey]);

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

  const trackStep = (currentKey: StepKey, currentAnswers: Answers) => {
    const currentFlow = flowFor(currentAnswers);
    trackCustomPixel("QuizStep", {
      step_key: currentKey,
      step_number: currentFlow.indexOf(currentKey) + 1,
      total_steps: currentFlow.length,
      experiment_name: currentAnswers.experiments[0]?.name,
      experiment_variant: currentAnswers.experiments[0]?.variant,
    });
  };

  const goNext = (override?: Partial<Answers>) => {
    setRethink(false);
    const current = override ? { ...answers, ...override } : answers;
    const currentFlow = flowFor(current);
    trackStep(stepKey, current);
    const next = BASE_FLOW.slice(BASE_FLOW.indexOf(stepKey) + 1).find((key) =>
      currentFlow.includes(key),
    );
    if (next) setStepKey(next);
  };

  /** Tier evaluado a partir de la experiencia y su validación pasiva. */
  const tierForAnswers = (a: Answers): string | null => {
    if (a.experience === true && a.minuteCheck?.status === "verified") {
      return "tier2_verificado";
    }
    if (a.experience === true) return "tier2_pendiente";
    if (a.experience === false) return "tier1";
    return null;
  };

  const validateExperience = async () => {
    const email = answers.minuteEmail.trim();
    const code = answers.minuteCode.trim();
    if (!email || !code) return;
    setValidatingExperience(true);
    try {
      const check = await checkMinuteExperienceClient(email, code);
      update({ minuteCheck: check });
      if (check.found) setMinuteAccountFound(true);
    } finally {
      setValidatingExperience(false);
    }
  };

  const goNextFromExperience = () => {
    const nextAnswers: Answers = {
      ...answers,
      minuteCheck:
        answers.minuteCheck ??
        {
          found: false,
          codeMatch: null,
          minutes: null,
          sessions: null,
          videos: null,
          rejected: null,
          source: "none",
          status: "not_attempted",
          checkedAt: null,
        },
    };
    const tier = tierForAnswers(nextAnswers);
    trackCustomPixel("QuizTierEvaluado", {
      tier,
      experiencia: answers.experience,
      status: nextAnswers.minuteCheck?.status ?? "not_attempted",
      minutes: nextAnswers.minuteCheck?.minutes ?? null,
      videos: nextAnswers.minuteCheck?.videos ?? null,
      rejected: nextAnswers.minuteCheck?.rejected ?? null,
      value: leadValueForTier(tier),
    });
    goNext();
  };

  const goNextFromMotivation = () => {
    trackCustomPixel("QuizMotivationCompleted");
    goNext();
  };

  const goNoAplica = () => {
    trackCustomPixel("QuizDisqualified", {
      step_key: stepKey,
      reason: stepKey === "phone" ? "equipo_no_compatible" : "requisito_no_cumplido",
    });
    setScreen("noaplica");
  };

  const freshAnswers = (): Answers => {
    const experiments = answers.experiments.length ? answers.experiments : DEFAULT_EXPERIMENTS;
    const fresh: Answers = {
      ...DEFAULTS,
      experiments,
      attribution: loadAttribution() ?? answers.attribution,
    };
    if (experimentVariant(experiments, "hours") === "160") {
      fresh.dailyHours = 6.2;
      fresh.days = [1, 2, 3, 4, 5, 6];
    }
    return fresh;
  };

  const restart = () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    setAnswers(freshAnswers());
    minutePasswordRef.current = "";
    legacyDoneRef.current = false;
    setMinuteState("idle");
    setMinuteCreds(null);
    setEntornoError("");
    setSubmitting(false);
    setStepKey("phone");
    setRethink(false);
    setGuard({ kind: "idle" });
    setDeviceHint(null);
    setMinuteAccountFound(false);
    setValidatingExperience(false);
    leadIdRef.current = null;
    leadEventIdRef.current = null;
    completeEventIdRef.current = null;
    completeFiredRef.current = false;
    setScreen("landing");
  };
  const startQuiz = () => {
    setAnswers(freshAnswers());
    minutePasswordRef.current = "";
    legacyDoneRef.current = false;
    setMinuteState("idle");
    setMinuteCreds(null);
    setEntornoError("");
    setSubmitting(false);
    setStepKey("phone");
    setGuard({ kind: "idle" });
    setDeviceHint(null);
    setMinuteAccountFound(false);
    setValidatingExperience(false);
    leadIdRef.current = null;
    leadEventIdRef.current = null;
    completeEventIdRef.current = null;
    completeFiredRef.current = false;
    setScreen("quiz");
    window.scrollTo({ top: 0, behavior: "instant" });
    trackPixel("ViewContent", { content_name: "Entrena la IA · Quiz", content_type: "quiz" });
    trackCustomPixel("QuizStarted", {
      experiment_name: answers.experiments[0]?.name,
      experiment_variant: answers.experiments[0]?.variant,
    });
  };

  /** Registra la decisión del headmount en el onboarding (pool de portal-app) y, si aplica, crea la cuenta de grabación. */
  const finalizarOnboarding = async (entorno: string) => {
    const token = answers.onbToken;
    const choice: HeadmountChoice =
      answers.delivery === "compra" ? "comprar" : answers.delivery === "propio" ? "propio" : "comodato";
    const flow: MinuteFlow = entorno === "comercial" ? "comercial" : "residencial";
    const password = minutePasswordRef.current;

    if (choice === "propio" && answers.experience === true && password) {
      setMinuteState("pending");
      try {
        let res = await crearCuentaMinute(token, answers.correo, password, flow);
        if (!res.ok) res = await iniciarSesionMinute(token, answers.correo, password, flow);
        if (res.ok) {
          setMinuteCreds({ email: res.email || answers.correo, password: res.password || password });
          setMinuteState("ok");
        } else {
          setMinuteState("error");
        }
      } catch {
        setMinuteState("error");
      }
    }

    if (!token) throw new Error("Tu sesión de registro no está disponible. Vuelve a empezar tu registro.");
    try {
      const contrato = choice === "comodato" ? answers.contratoComodato : null;
      await finalizarRegistro(token, {
        headmountChoice: choice,
        contratoHash: contrato?.hash ?? null,
        contratoFirmadoAt: contrato?.firmadoAt ?? null,
      });
    } catch (e) {
      console.error("[onboarding] finalizar registro:", e);
      throw new Error("No pudimos enviar tu solicitud. Intenta de nuevo.");
    }
  };

  const enviarPostulacion = async (entorno: "residencial" | "comercial") => {
    if (answers.delivery === "comodato" && !answers.contratoComodato) {
      setStepKey(answers.onbToken ? "contract" : "cedula");
      return;
    }
    if (answers.delivery === "compra" && !answers.purchaseConfirmed) {
      setStepKey(answers.onbToken ? "comprar" : "cedula");
      return;
    }
    if (!minutePasswordRef.current) {
      setStepKey("details");
      return;
    }
    const idNumber = `${answers.nacionalidad}${answers.cedula}`.toUpperCase();
    if (answers.onbToken && !legacyDoneRef.current) {
      const dup = await checkQuizDuplicatesClient({ email: answers.correo, idNumber, whatsapp: answers.whatsapp }).catch(() => null);
      if (dup && (dup.email || dup.idNumber)) legacyDoneRef.current = true;
    }
    if (legacyDoneRef.current) {
      setEntornoError("");
      setSubmitting(true);
      try {
        setLeadName(answers.nombre);
        await finalizarOnboarding(entorno);
        setScreen("success");
      } catch (e) {
        setEntornoError(e instanceof Error ? e.message : "No pudimos enviar tu postulación. Intenta de nuevo.");
      } finally {
        setSubmitting(false);
      }
      return;
    }
    setEntornoError("");
    setSubmitting(true);
    try {
      if (answers.onbToken) {
        void guardarPasoRegistro(answers.onbToken, "entorno", { entorno }).catch(() => {});
      }
      await handleSubmit(
        {
          name: answers.nombre,
          whatsapp: answers.whatsapp,
          email: answers.correo,
          idNumber: `${answers.nacionalidad}${answers.cedula}`,
        },
        entorno,
      );
    } catch (e) {
      setEntornoError(
        e instanceof DuplicateLeadError
          ? e.fields.map((f) => DUPLICATE_FIELD_MESSAGE[f]).join(" ")
          : e instanceof Error
            ? e.message
            : "No pudimos enviar tu postulación. Intenta de nuevo.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (
    { name, whatsapp, email, idNumber }: LeadContact,
    entorno: string,
  ) => {
    if (!plan) throw new Error("Plan no disponible");

    // Bloqueo temprano y con mensaje por campo: correo, cédula y WhatsApp deben
    // ser únicos en todo el proceso. El INSERT conserva la última barrera.
    const normalizedId = idNumber.toString().toUpperCase().trim();
    const duplicates = await checkQuizDuplicatesClient({
      email,
      idNumber: normalizedId,
      whatsapp,
    });
    if (duplicates) {
      const fields: DuplicateField[] = [];
      if (duplicates.email) fields.push("email");
      if (duplicates.idNumber) fields.push("idNumber");
      if (duplicates.whatsapp) fields.push("whatsapp");
      if (fields.length) throw new DuplicateLeadError(fields);
    }

    const days = answers.days.length ? answers.days : [1, 2, 3, 4, 5, 6];
    const diasTexto = WEEK_ORDER.filter((d) => days.includes(d))
      .map((d) => DAY_LABELS[d].label)
      .join(", ");

    // Validación de experiencia: si el candidato ya validó en el paso, se usa
    // ese resultado. Si no, se conserva el chequeo pasivo por correo existente.
    const minute = await checkMinuteEmailClient(email);
    const minuteCheck: MinuteExperienceCheck | null =
      answers.minuteCheck && answers.minuteCheck.status !== "not_attempted"
        ? answers.minuteCheck
        : null;
    if (minute.found === true || minuteCheck?.found) setMinuteAccountFound(true);

    const tier = tierForAnswers(answers);
    const leadValue = leadValueForTier(tier);
    const attribution = mergeAttribution(answers.attribution, loadAttribution());
    const experiments = answers.experiments.length
      ? answers.experiments
      : DEFAULT_EXPERIMENTS;
    const experimentName = experiments[0]?.name ?? null;
    const experimentVariantValue = experiments[0]?.variant ?? null;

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
      headmount_propio: answers.headmountPropio ?? false,
      fit_score: plan.score,
      minute_account_found: minute.found,
      minute_account_source: minute.source,
      minute_checked_at: minute.checkedAt,
      // Paso · experiencia en la plataforma de grabación
      experiencia_minute: answers.experience,
      minute_email: answers.minuteEmail || null,
      minute_code: answers.minuteCode || null,
      minute_code_match: minuteCheck?.codeMatch ?? null,
      minute_check_status: minuteCheck?.status ?? "not_attempted",
      minute_minutos: minuteCheck?.minutes ?? null,
      minute_videos: minuteCheck?.videos ?? null,
      minute_rechazados: minuteCheck?.rejected ?? null,
      motivacion: answers.motivation,
      acepta_exclusividad: answers.exclusivity,
      tier_evaluacion: tier,
      atribucion: attribution,
      experimentos: experiments,
      experiment_name: experimentName,
      experiment_variant: experimentVariantValue,
      fecha_envio: new Date().toISOString(),
    };

    const leadId =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

    const row: AitrainerClientRow = {
      id: leadId,
      nombre: name,
      whatsapp,
      email,
      id_number: normalizedId,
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
      // Experiencia en la plataforma de grabación
      experiencia_minute: answers.experience,
      experiencia_verificada: minuteCheck?.status === "verified",
      minute_email: answers.minuteEmail || null,
      minute_code: answers.minuteCode || null,
      minute_code_match: minuteCheck?.codeMatch ?? null,
      minute_check_status: minuteCheck?.status ?? "not_attempted",
      minute_minutos: minuteCheck?.minutes ?? null,
      minute_videos: minuteCheck?.videos ?? null,
      minute_rechazados: minuteCheck?.rejected ?? null,
      tier_evaluacion: tier,
      motivacion: answers.motivation,
      acepta_exclusividad: answers.exclusivity,
      // Atribución
      utm_source: attribution?.utm_source ?? null,
      utm_medium: attribution?.utm_medium ?? null,
      utm_campaign: attribution?.utm_campaign ?? null,
      utm_content: attribution?.utm_content ?? null,
      utm_term: attribution?.utm_term ?? null,
      fbclid: attribution?.fbclid ?? null,
      fbc: attribution?.fbc ?? null,
      fbp: attribution?.fbp ?? null,
      referrer: attribution?.referrer ?? null,
      landing_url: attribution?.landing_url ?? null,
      experiments,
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
      if (!res.skipped && res.conflict?.length) {
        throw new DuplicateLeadError(res.conflict);
      }
      console.error("[quiz] guardar lead en Supabase:", res.skipped ? res.reason : res.error);
      throw new Error("No pudimos guardar tu preselección. Intenta de nuevo.");
    }
    const persistedLeadId = res.id ?? leadId;
    leadIdRef.current = persistedLeadId;
    legacyDoneRef.current = true;


    setLeadName(name);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }

    const completionUrl = new URL(window.location.href);
    completionUrl.searchParams.set("quiz", "completed");
    window.history.replaceState(null, "", completionUrl.toString());

    // ---- Meta Pixel: QuizCompleted + Lead (con eventID para CAPI) ----------
    const leadEventId =
      leadEventIdRef.current ??
      (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
    leadEventIdRef.current = leadEventId;

    trackPixel("PageView", {
      content_name: "Entrena la IA · Quiz completado",
      content_type: "quiz",
    });
    trackCustomPixel("QuizCompleted", { tier });
    const zonaPrioritaria = answers.delivery === "presencial"; // Caracas / Maracay
    trackPixel(
      "Lead",
      {
        content_name: "Entrena la IA · Quiz",
        value: leadValue,
        currency: "USD",
        tier,
        fit_score: plan.score,
        horas_mes: plan.monthlyHours,
        salario_estimado: plan.salary,
        entrega_headmount: answers.delivery || null,
        zona_prioritaria: zonaPrioritaria,
        experiment_name: experimentName,
        experiment_variant: experimentVariantValue,
      },
      { eventID: leadEventId },
    );

    // CAPI server-side con el mismo event_id (fire-and-forget).
    sendCapiEvent({
      leadId: persistedLeadId,
      eventName: "Lead",
      eventId: leadEventId,
      eventSourceUrl: window.location.href,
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

    await finalizarOnboarding(entorno);
    setScreen("success");
  };

  // CompleteRegistration: una sola vez en la pantalla de éxito, con eventID
  // compartido entre navegador y CAPI para que Meta deduplique.
  useEffect(() => {
    if (screen !== "success") return;
    if (completeFiredRef.current) return;
    completeFiredRef.current = true;

    const eventId =
      completeEventIdRef.current ??
      (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
    completeEventIdRef.current = eventId;

    const tier = tierForAnswers(answers);
    trackPixel(
      "CompleteRegistration",
      { content_name: "Entrena la IA · Quiz", value: leadValueForTier(tier), currency: "USD", tier },
      { eventID: eventId },
    );
    sendCapiEvent({
      leadId: leadIdRef.current,
      eventName: "CompleteRegistration",
      eventId,
      eventSourceUrl: window.location.href,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen]);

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
  if (screen === "success") {
    const mode: SuccessMode =
      answers.delivery === "propio"
        ? answers.experience === true
          ? "propio_exp"
          : "propio"
        : answers.delivery === "compra"
          ? "compra"
          : "comodato";
    return (
      <QuizShell onRestart={restart}>
        <SuccessStep mode={mode} name={leadName} minute={minuteCreds} minuteState={minuteState} />
      </QuizShell>
    );
  }

  /* ------------------------------ Paso actual ------------------------------ */
  const renderStep = () => {
    switch (stepKey) {
      case "phone":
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
      case "pov":
        return <PovStep onNext={goNext} />;
      case "venezuela":
        return (
          <YesNoStep
            icon="🇻🇪"
            title="¿Resides en Venezuela?"
            subtitle="El envío y la entrega del headmount se coordinan dentro de Venezuela (Caracas, Maracay y oficinas Zoom en todo el país)."
            yesLabel="Sí, vivo en Venezuela"
            noLabel="No, vivo fuera de Venezuela"
            onYes={() => {
              update({ venezuela: true });
              goNext({ venezuela: true });
            }}
            onNo={() => {
              update({ venezuela: false });
              goNoAplica();
            }}
          />
        );
      case "fiber":
        return (
          <YesNoStep
            icon="🌐"
            title="¿Tienes internet de fibra óptica estable?"
            subtitle="Cada video puede pesar cientos de MB: necesitas buena velocidad de subida para que tus horas se registren y se aprueben sin problemas."
            yesLabel="Sí, fibra óptica con buena subida"
            noLabel="No, mi conexión es inestable o lenta"
            onYes={() => {
              update({ fiber: true });
              goNext({ fiber: true });
            }}
            onNo={() => {
              update({ fiber: false });
              goNoAplica();
            }}
          />
        );
      case "commitment":
        return (
          <CommitmentStep
            onPick={(commitmentBand) => {
              const patch = { commitment: true, commitmentBand };
              update(patch);
              goNext(patch);
            }}
          />
        );
      case "hours":
        return (
          <>
            <HoursStep
              dailyHours={answers.dailyHours}
              days={answers.days}
              onChange={(h, d) => update({ dailyHours: h, days: d })}
            />
            <div className="mt-4">
              <PrimaryButton onClick={() => goNext()}>Continuar con mi jornada →</PrimaryButton>
            </div>
          </>
        );
      case "headmount":
        return (
          <HeadmountStep
            canApplyForComodato={answers.commitmentBand === "50to80" || answers.commitmentBand === "100plus"}
            onChooseHours={answers.commitmentBand === null ? () => setStepKey("commitment") : undefined}
            onPick={(choice) => {
              const patch = {
                headmount: true,
                quality: true,
                noFaces: true,
                delivery: choice,
                headmountPropio: choice === "propio",
                contratoComodato: null,
              };
              update(patch);
              goNext(patch);
            }}
          />
        );
      case "contract":
        return (
          <ComodatoStep
            nombre={answers.nombre}
            cedula={`${answers.nacionalidad}-${answers.cedula}`}
            onAccept={(contratoComodato) => {
              const patch = { contratoComodato };
              update(patch);
              goNext(patch);
            }}
            onBuy={() => {
              const patch = { delivery: "compra", headmountPropio: false };
              update(patch);
              goNext(patch);
            }}
            onOwn={() => {
              const patch = { delivery: "propio", headmountPropio: true };
              update(patch);
              goNext(patch);
            }}
          />
        );
      case "availability":
        return (
          <>
            <AvailabilityStep
              availability={answers.availability}
              onPick={(v) => update({ availability: v })}
            />
            <div className="mt-4">
              <PrimaryButton
                onClick={() => goNext({ activities: activities.map((a) => a.id) })}
                disabled={!answers.availability}
              >
                Continuar →
              </PrimaryButton>
            </div>
          </>
        );
      case "experience":
        return (
          <ExperienceStep
            experience={answers.experience}
            minuteEmail={answers.minuteEmail}
            minuteCode={answers.minuteCode}
            minuteCheck={answers.minuteCheck}
            proofRequired={experimentVariant(answers.experiments, "proof") !== "optional"}
            validating={validatingExperience}
            onPickExperience={(value) =>
              update({
                experience: value,
                minuteCheck: value ? answers.minuteCheck : null,
              })
            }
            onEmail={(value) => update({ minuteEmail: value, minuteCheck: null })}
            onCode={(value) => update({ minuteCode: value, minuteCheck: null })}
            onValidate={validateExperience}
            onNext={goNextFromExperience}
          />
        );
      case "comprar":
        return <ComprarStep onBuy={() => goNext()} onBack={() => setStepKey("headmount")} />;
      case "compraCodigo":
        return (
          <CompraCodigoStep
            onBack={() => setStepKey("comprar")}
            onVerify={async (codigo) => {
              const result = await confirmarCompraHeadmount(answers.onbToken, codigo);
              if (!result.ok) {
                if (result.reason === "demasiados_intentos") return "Alcanzaste el límite de intentos. Contacta a ByP para que podamos ayudarte.";
                if (result.reason === "sesion_invalida") return "No pudimos validar tu sesión de registro. Contacta a ByP para continuar.";
                return "El código no es válido o ya fue usado. Revisa el código impreso en el paquete.";
              }
              const patch = { purchaseConfirmed: true };
              update(patch);
              goNext(patch);
            }}
          />
        );
      case "cedula":
        return (
          <CedulaStep
            initial={{ cedula: answers.cedula, nacionalidad: answers.nacionalidad }}
            onNext={(d) => {
              const patch = {
                cedula: d.cedula,
                nacionalidad: d.nacionalidad,
                nombre: d.nombre,
                nombreDesdePadron: d.nombreDesdePadron,
              };
              update(patch);
              goNext(patch);
            }}
            onResume={async (cedula, correo) => {
              try {
                const sesion = await buscarProgreso(cedula, correo);
                const lead = await obtenerRegistro(sesion.token);
                if (!lead) return "No encontramos tu registro. Intenta nuevamente.";
                const choiceDb = lead.headmount_choice as string | null;
                const choice = choiceDb === "comprar" ? "compra" : choiceDb;
                const paso = String(lead.paso ?? "details");
                update({
                  cedula,
                  nacionalidad: (lead.nacionalidad as "V" | "E") ?? answers.nacionalidad,
                  nombre: String(lead.nombre ?? ""),
                  nombreDesdePadron: false,
                  correo: String(lead.email ?? correo),
                  onbToken: sesion.token,
                  contratoComodato: null,
                  whatsapp: String(lead.telefono ?? ""),
                  fechaNacimiento: String(lead.fecha_nacimiento ?? ""),
                  delivery: choice ?? "",
                  headmountPropio: choice === "propio",
                });
                if (!choice) {
                  setStepKey("headmount");
                  return null;
                }
                setStepKey(paso === "entorno" ? "entorno" : "details");
                return null;
              } catch (e) {
                return e instanceof Error ? e.message : "No pudimos reanudar tu registro.";
              }
            }}
          />
        );
      case "email":
        return (
          <EmailStep
            nombre={answers.nombre}
            bloqueado={answers.nombreDesdePadron}
            onNext={async (nombre, correo) => {
              try {
                const res = await iniciarRegistro({
                  nombre,
                  email: correo,
                  cedula: answers.cedula,
                  nacionalidad: answers.nacionalidad,
                });
                const patch = { nombre, correo, onbToken: res.token };
                update(patch);
                goNext(patch);
                return null;
              } catch (e) {
                return e instanceof Error
                  ? e.message
                  : "No pudimos guardar tu avance. Intenta nuevamente.";
              }
            }}
          />
        );
      case "details":
        return (
          <DetailsStep
            whatsapp={answers.whatsapp}
            fechaNacimiento={answers.fechaNacimiento}
            onNext={({ whatsapp, fechaNacimiento, password }) => {
              minutePasswordRef.current = password;
              const patch = { whatsapp, fechaNacimiento };
              update(patch);
              if (answers.onbToken) {
                void guardarPasoRegistro(answers.onbToken, "details", {
                  nombre: answers.nombre,
                  telefono: whatsapp,
                  fechaNacimiento,
                  minutePassword: password,
                }).catch(() => {});
              }
              goNext(patch);
            }}
          />
        );
      case "entorno":
        return (
          <EntornoStep
            submitting={submitting}
            error={entornoError}
            onSubmit={(entorno) => void enviarPostulacion(entorno)}
          />
        );
      case "motivation":
        return (
          <MotivationStep
            motivation={answers.motivation}
            exclusivity={answers.exclusivity}
            onMotivation={(value) => update({ motivation: value })}
            onExclusivity={(value) => update({ exclusivity: value })}
            onNext={goNextFromMotivation}
          />
        );
      default:
        return null;
    }
  };

  const currentStepNumber = Math.max(1, flow.indexOf(stepKey) + 1);

  return (
    <QuizShell onRestart={restart}>
      <StepProgressProvider step={currentStepNumber} total={flow.length}>
        <div className="mx-auto w-full max-w-2xl">{renderStep()}</div>
      </StepProgressProvider>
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
            <span className="block text-[11px] font-medium text-slate-500">Captura visual · IA</span>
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
        </a>
      </footer>
    </div>
  );
}
