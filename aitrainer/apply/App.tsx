import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import clsx from "clsx";
import { ArrowRight, CheckCircle2, RotateCcw } from "lucide-react";
import {
  supabase,
  HAS_SUPABASE,
  saveApplication,
  savePaymentMethodOnApply,
  sha256Hex,
  signHeadmountContract,
  uploadContractFiles,
  createRecruitInitial,
  updateRecruitPersonalData,
  registerEmpowerlinkAccount,
} from "./supabaseClient";
import { type CedulaNacionalidad, type FormState } from "./types";
import ContractStep from "./ContractStep";
import {
  CONTRACT_VERSION,
  contractTextFor,
  dataUrlToBytes,
  ventanaComodato,
  type ContractVars,
} from "./headmountContract";
import { buildSignedContractPdf } from "./contractPdf";
import {
  detectEquipo,
  mensajeBloqueo,
  pistaEquipo,
  type DeviceDetection,
  type PhoneChoice,
  verificarSeleccion,
} from "./device-check";
import {
  checkEmailCedulaBinding,
  findRecruitByCedula,
  getRecruiterFromQuery,
  getReferrerFromQuery,
  searchRecruits,
  type Recruit,
  type RecruitRecord,
} from "./recruiters";
import { VENEZUELA } from "./venezuela";
import { ZOOM_OFFICES } from "./zoomOffices";
import { mismoLugar, prefillFromCedulaVE, validateCedulaVE } from "./cedulaVE";
import {
  BinanceIdField,
  PAYMENT_COPY,
  PaymentRules,
  normalizeBinanceId,
  validateBinanceId,
} from "./paymentInfo";
import { resolveEmpowerlinkOrg, type OrgResolution } from "./assistant/org";
import { getValidRecruiterUrl } from "./fallbackUrls";

/**
 * Base del portal suelto de metodo de pago.
 *
 * El reclutador le manda al candidato este link + `?id=<uuid>&t=<token>`. El
 * token lo genera la base de datos por recruit (ver migracion 00049) y solo lo
 * puede leer un recruiter con sesion, asi que se arma el link en el panel, no
 * aqui. Esta constante existe para que el candidato vea, en la pantalla de
 * confirmacion, a donde puede ir si marco "lo lleno en otro momento".
 *
 * La barra final importa: el portal se sirve tambien como archivo real
 * (`addpaymentmethod/index.html`) y Cloudflare lo canoniza a la ruta con
 * barra. Sin ella, la landing se cuela. Ver scripts/copy-apply.js.
 */
const PAYMENT_PORTAL_BASE =
  "https://bypsolutionsbpo.com/aitrainer/apply/addpaymentmethod/";

/**
 * Los ocho pasos que ve el candidato, en orden.
 *
 * 0 cedula -> 1 correo -> 2 dispositivo -> 3 datos -> 4 ubicacion ->
 * 5 oficina ZOOM -> 6 contrato de comodato -> 7 metodo de pago, y despues las
 * pantallas que ya no son captura (`submitting`, `done`, `portal`, `closed`).
 *
 * Los dos primeros son los que se agregaron para que el postulante que ya
 * existe pueda volver a su postulacion en vez de empezar de cero. Antes de ellos
 * el formulario arrancaba en el aviso de dispositivo.
 *
 * EL CONTRATO VA ANTES DEL PAGO, Y POR ESO EL ALTA SE PARTIO EN DOS
 * ---------------------------------------------------------------
 * El paso 6 (contrato) guarda la firma contra el `recruits.id`, asi que la
 * fila tiene que existir ANTES. Por eso al entrar al contrato se corre
 * `guardarSolicitud()`, que es la mitad de arriba de lo que antes era
 * `submitForm()`. La otra mitad (el metodo de pago) queda en el paso 7.
 *
 * Esa division es la unica forma de que el contrato quede guardado contra la
 * postulacion correcta: si se firmara despues del alta, habria que esperar a
 * que exista un `recruits.id`, y en ese momento el candidato ya esta en otra
 * pantalla. Guardar el PDF antes de alta y unirlo despues seria dos pasos y un
 * estado intermedio que se puede perder.
 *
 * `portal` no es un paso mas: es la salida para quien ya tiene cuenta creada y
 * lo que le queda es hacer el examen. Va aparte de `done` porque `done` es el
 * final de quien acaba de registrarse aqui mismo, y este es el final de quien
 * vuelve: las dos terminan en EmpowerLink, pero la explicacion que se le da es
 * distinta.
 */
type Step = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | "submitting" | "done" | "portal" | "closed";

/** Cuantos pasos hay que ver en la barra. Coincide con los numeros de arriba. */
const TOTAL_STEPS = 8;

/**
 * Pausa antes de cambiar de pantalla sola.
 *
 * Los pasos 0 y 1 se consultan contra el servidor, y cuando responden hay que
 * darle tiempo a la persona a leer el resultado. Saltar de inmediato hace que
 * el mensaje "ya estás registrado" o "esa cédula ya terminó" no llegue a verse
 * nunca, y en el caso del cruce es peor: el avance automático se pierde y la
 * persona cree que si pudo pasar.
 *
 * Suficiente para leer una linea, corto para que no se sienta un tirón.
 */
const AUTO_ADVANCE_MS = 1400;

const I18N: Record<string, string> = {
  brand: "ByP Solutions",
  tagline: "Postúlate para unirte a nuestra red élite de talento virtual",
  welcomeTitle: "¡Bienvenid@ a ByP Solutions!",
  welcomeSubtitle:
    "Estamos emocionados de que quieras formar parte de nuestra red élite de talento virtual.",
  dossierNote: "Ver el dossier completo del programa",
  cedulaTitle: "Cédula de identidad",
  cedulaIntro: "Inicia tu registro con tu número de cédula de identidad de Venezuela.",
  cedulaHello: "Hola",
  cedulaLabel: "Cédula de identidad",
  cedulaPh: "12345678",
  cedulaNationality: "Nacionalidad",
  cedulaVerify: "Continuar",
  cedulaVerifying: "Verificando…",
  cedulaTooShort: "La cédula tiene al menos 6 dígitos.",
  cedulaFoundNew: "Ya estás registrado. Cargaremos lo que habías enviado.",
  cedulaFoundDone:
    "Ya estás registrado y tu cuenta de EmpowerLink está creada. Te llevamos directo a la aplicación para que hagas el examen.",
  cedulaFoundPending:
    "Ya tienes tu registro, solo falta crear tu cuenta en EmpowerLink. Te llevamos directo ahí.",
  cedulaFoundError:
    "Tu registro anterior tuvo un problema al crear la cuenta de EmpowerLink. Contacta a tu supervisor para que lo revisen.",
  emailTitle: "¿Cuál es tu email?",
  emailIntro: "Para avisarte cada paso de tu registro necesitamos tu correo.",
  emailLabel: "Correo electrónico",
  emailPh: "tu@correo.com",
  emailVerify: "Continuar",
  emailVerifying: "Verificando…",
  emailInvalid: "Escribe un correo válido.",
  emailTakenOtherCedula:
    "Ese correo ya está registrado con otra cédula. Contacta a tu supervisor para que lo revisen.",
  emailTakenEmpowerlinkAccount:
    "Este correo ya tiene una cuenta de EmpowerLink creada. Contacta a tu supervisor para que la revisen.",
  emailTakenSameCedula: "Ya está registrado con tu cédula. Continuamos.",
  emailFree: "Correo listo. Continuamos con tus datos.",
  deviceDisclaimerTitle: "Aviso de Dispositivo",
  deviceDisclaimerBody:
    "Este formulario debe ser llenado desde el dispositivo que usarás para el trabajo. ¿Estás ingresando desde el dispositivo que usarás para el trabajo?",
  deviceYesOption:
    "Si, estoy utilizando el dispositivo que planeo utilizar en mi jornada de trabajo.",
  deviceNoOption: "No, no estoy en el dispositivo de trabajo",
  deviceSelectPh: "Selecciona tu modelo de dispositivo",
  deviceNotAdequate: "No estoy ingresando desde el dispositivo adecuado",
  deviceInvalid: "Este dispositivo no cumple con los requisitos (iPhone 12+, Galaxy S21+, Pixel 6+).",
  personalTitle: "Datos Personales",
  fullName: "Nombre y Apellido",
  fullNamePh: "ej. María Rodríguez",
  idNumber: "Cédula de Identidad",
  idNumberPh: "Ej: V-12345678",
  whatsapp: "Teléfono de Contacto",
  whatsappPh: "+58 414 555 1234",
  referredBy: "Referido Por",
  referredByPh: "Quién te refirió? (opcional)",
  locationTitle: "Ubicación",
  estado: "Estado",
  estadoPh: "Selecciona tu estado",
  municipio: "Municipio",
  municipioPh: "Selecciona tu municipio",
  parroquia: "Parroquia",
  parroquiaPh: "Selecciona tu parroquia",
  environmentType: "Tipo de Entorno",
  domesticEnv: "Entorno Doméstico (Casa)",
  commercialEnv: "Entorno Comercial / Negocio",
  businessName: "Nombre y Rubro del Negocio",
  businessNamePh: "Ej: Tienda el Sol - Retail",
  zoomOfficeTitle: "Oficina de Retiro ZOOM",
  zoomOfficeInstruction: "Indica la oficina ZOOM donde retirarás tu equipo de grabación (head mount). Puedes escribirla o seleccionarla de la lista.",
  zoomOfficeModeWrite: "Escribe la oficina de ZOOM",
  zoomOfficeModeSelect: "Selecciona la oficina de Zoom",
  zoomOfficeLabel: "Escribe la oficina de ZOOM",
  zoomOfficePh: "Escribe la oficina ZOOM...",
  zoomOfficeSelectLabel: "Selecciona la oficina de Zoom",
  zoomOfficeSelectPh: "Selecciona tu oficina de Zoom",
  summaryTitle: "Confirma tu contacto interno",
  summarySubtitle: "Revisa tus datos antes de continuar al portal oficial de EmpowerLink.",
  submitting: "Guardando tu solicitud, por favor espera...",
  redirecting: "Te llevamos al portal de EmpowerLink...",
  submittedTitle: "¡Cuenta creada!",
  submittedMsg:
    "Tu cuenta de EmpowerLink quedó creada. Revisa el correo que te enviaron para confirmarla y después completa la capacitación, el examen y la firma.",
  accountCreatedTitle: "¡Todo listo!",
  accountCreatedMsg:
    "Tu solicitud quedó registrada y tu cuenta de EmpowerLink está creada. Revisa el correo que te enviaron para confirmarla y sigue con la capacitación, el examen y la firma.",
  emailPendingMsg:
    "Tu solicitud quedó registrada. Te enviamos un correo para que confirmes tu cuenta y poder seguir con la capacitación.",
  backHome: "Regresar al Inicio",
  // Pantalla "portal": la salida de quien vuelve con una cedula que ya tiene
  // cuenta creada. El titulo y el cuerpo van dirigidos a la persona, no a la
  // base de datos: lo que le interesa es saber que solo le falta el examen y
  // que la direccion para entrar ya esta lista.
  portalTitle: "¡Ya estás registrado!",
  portalMsg:
    "Tu cuenta de EmpowerLink ya está creada y tu registro está completo. Solo te falta hacer el examen y la firma.",
  portalEnter: "Ir a la aplicación de EmpowerLink",
  portalHint:
    "Entra con el correo que registraste. Ahí te aparece el examen, la capacitación y la firma.",
  portalHelp:
    "¿No te deja entrar? Escríbele a tu reclutador para que revise tu cuenta.",
  closedTitle: "Formulario Cerrado",
  closedMsg: "Tu solicitud no cumple con los requisitos técnicos mínimos para este rol.",
  fieldRequired: "Este campo es obligatorio",
  invalidEmail: "Ingresa un correo válido",
  invalidWhatsapp: "Debe comenzar con +58 seguido con el número de teléfono (ej: +58 414 555 1234)",
  step: "Paso",
  of: "de",
  next: "Continuar",
  back: "Atrás",
  optional: "Opcional",
  saveAndContinue: "Continuar",
  // Boton discreto para empezar de cero (ver restablecerFormulario()).
  resetForm: "Restablecer formulario",
  resetFormHint: "Borra lo guardado y vuelve al primer paso",
  resetConfirmTitle: "¿Empezar de nuevo?",
  resetConfirmBody:
    "Se borrarán los datos guardados de este formulario en este dispositivo y volverás al primer paso. Esta acción no se puede deshacer.",
  resetConfirmCancel: "Cancelar",
  resetConfirmAction: "Sí, borrar todo",
};

const emptyForm = (): FormState => ({
  step0_cedula_nacionalidad: "V",
  step0_cedula: "",
  step1_email: "",
  step0_accepted: false,
  step0_phone_model: "",
  step0_device_brand: "",
  step0_device_verification: "",
  step0_detected_model: "",
  step0_device_platform: "",
  step0_device_source: "",
  step2_full_name: "",
  step2_id_number: "",
  step2_whatsapp: "",
  step2_email: "",
  step2_birth_date: "",
  step2_adult_confirmed: false,
  step2_address: "",
  step2_estado: "",
  step2_municipio: "",
  step2_parroquia: "",
  step2_zoom_office: "",
  step2_environment_type: "domestic",
  step2_business_name: "",
  step2_referred_by: "",
  step2_refer_id: null,
  step2_recruiter_id: null,
  step2_consent_accepted: false,
  step2_commitment_accepted: false,
  step2_checkin_accepted: false,
  step4_binance_id: "",
  step4_binance_confirmed: false,
  step4_skip: false,
  step8_like_rating: null,
  step8_info_viewed: false,
  empowerlink_registration_status: "",
  empowerlink_registration_org: "",
  empowerlink_registration_error: null,
  empowerlink_registration_attempts: 0,
  empowerlink_registration_started_at: null,
  empowerlink_email_sent_at: null,
  empowerlink_account_created_at: null,
  ip_address: "",
  user_agent: "",
});

// ============================================================
// Recruiter redirect-URL caching
// ============================================================
const RECRUITER_URL_STORAGE_KEY = "byp_apply_recruiter_url";

function cacheRecruiterUrl(url: string | null): void {
  if (!url) return;
  try {
    localStorage.setItem(RECRUITER_URL_STORAGE_KEY, url);
  } catch {
    /* ignore */
  }
}

export default function App() {
  const [step, setStepState] = useState<Step>(0);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, setMinuteToken] = useState<string | null>(null);
  // Confirmacion en dos pasos del boton "Restablecer formulario": el primer
  // clic solo abre el aviso, el segundo borra de verdad.
  const [confirmReset, setConfirmReset] = useState(false);
  /**
   * Generacion de la sesion de captura. Se incrementa al restablecer para que
   * las respuestas asincronicas que sigan en vuelo (buscar cedula, verificar
   * correo, detectar equipo) se descarten y no salten al paso siguiente ni
   * vuelvan a llenar el formulario limpio.
   */
  const resetSessionRef = useRef(0);
  /** Temporizador unico de auto-avance, cancelable desde el restablecer. */
  const autoAdvanceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Zona del boton de restablecer, para traerla a la vista al confirmar. */
  const resetZoneRef = useRef<HTMLDivElement | null>(null);
  /**
   * Despues de restablecer, el efecto que guarda el borrador recibe el
   * `setForm(emptyForm())` y volveria a escribir la clave que se acaba de
   * borrar. Esta bandera le dice que ese primer cambio es el del reset y que
   * no hay nada que persistir.
   */
  const skipNextDraftSaveRef = useRef(false);
  const [zoomOfficeSearch, setZoomOfficeSearch] = useState("");
  const [showZoomOfficeOptions, setShowZoomOfficeOptions] = useState(false);
  const [zoomOfficeMode, setZoomOfficeMode] = useState<"write" | "select">("write");
  const zoomOfficeRef = useRef<HTMLDivElement>(null);
  const [referrerSearch, setReferrerSearch] = useState("");
  const [showReferrerOptions, setShowReferrerOptions] = useState(false);
  const [referrerResults, setReferrerResults] = useState<Recruit[]>([]);
  const referrerRef = useRef<HTMLDivElement>(null);
  const [deviceDetection, setDeviceDetection] = useState<DeviceDetection | null>(null);
  const [deviceHint, setDeviceHint] = useState<string | null>(null);
  const [deviceChecking, setDeviceChecking] = useState(false);
  const [applicationId, setApplicationId] = useState<string | null>(null);
  const [accountCreated, setAccountCreated] = useState<boolean>(false);
  const [emailSent, setEmailSent] = useState<boolean>(false);
  // Estado del metodo de pago para la pantalla final: si el candidato lo dejo
  // pendiente, hay que mostrarle donde enviarlo.
  const [paymentSkipped, setPaymentSkipped] = useState(false);
  const [paymentWarning, setPaymentWarning] = useState<string | null>(null);
  // Codigo de organizacion de EmpowerLink.
  const [org, setOrg] = useState<OrgResolution>({ org: "EQUIPO-DANIELA", source: "default" });

  const STEP_STORAGE_KEY = "byp_apply_step";

  /**
   * Programa el auto-avance de los pasos 0, 1 y 2.
   *
   * Usa un unico temporizador en `autoAdvanceRef` en vez de `setTimeout`
   * sueltos: si se restablece el formulario a mitad de la espera hay que poder
   * cancelarlo, o la pantalla saltaria al paso siguiente despues de limpiar.
   */
  const programarAvance = useCallback((fn: () => void) => {
    if (autoAdvanceRef.current) clearTimeout(autoAdvanceRef.current);
    autoAdvanceRef.current = setTimeout(() => {
      autoAdvanceRef.current = null;
      fn();
    }, AUTO_ADVANCE_MS);
  }, []);

  useEffect(() => {
    return () => {
      if (autoAdvanceRef.current) clearTimeout(autoAdvanceRef.current);
    };
  }, []);

  // Persiste el paso actual en localStorage en cada cambio, para que al
  // reabrir el formulario se retome en el mismo paso (no desde el cero).
  const setStep = useCallback((next: Step) => {
    setStepState(next);
    try {
      localStorage.setItem(STEP_STORAGE_KEY, String(next));
    } catch {
      /* localStorage no disponible: el paso vive solo en memoria */
    }
  }, [STEP_STORAGE_KEY]);

  // Estado del link de informacion completa antes de postular.
  const [infoLinkClicked, setInfoLinkClicked] = useState(false);

  // Estado del Likert discreto (1-10) que el candidato responde antes de
  // confirmar su postulacion. El valor 0 significa "sin respuesta".
  const [likeRating, setLikeRating] = useState<number | null>(null);
  // ------------------------------------------------------------------
  // Estado del contrato de comodato (paso 6)
  // ------------------------------------------------------------------
  // El texto del contrato se arma UNA vez con `contractVars` y se usa tanto
  // para la pantalla como para el PDF. Si se calculara dos veces y el
  // candidato volviera atras y cambiara un dato, la pantalla y el PDF
  // acabarían mostrando textos distintos, que es justo lo que no puede pasar
  // en un documento firmado.
  const [contractRead, setContractRead] = useState(false);
  const [contractAccepted, setContractAccepted] = useState(false);
  /** Firma como data URL PNG. Vive en memoria: todavia no hay donde guardarla. */
  const [contractSignature, setContractSignature] = useState<string | null>(null);
  const [contractSigning, setContractSigning] = useState(false);
  /** Aviso de que la firma quedo guardada (o de que no se pudo guardar). */
  const [contractWarning, setContractWarning] = useState<string | null>(null);
  const [contractDone, setContractDone] = useState(false);
  // Espejo de `applicationId` para leerlo DENTRO de un `useCallback` sin que
  // este se vuelva a crear en cada cambio de estado, y para que el guarda de
  // "ya guardado" sea fiable: si solo miramos `applicationId` del closure,
  // dos llamadas seguidas dentro del mismo render verian `null` las dos y
  // crearian dos postulaciones.
  const applicationIdRef = useRef<string | null>(null);
  const applicationStorageKey = "byp_apply_application_id";
  // Borrador del formulario (NUNCA incluye la contrasena).
  const DRAFT_STORAGE_KEY = "byp_apply_draft";
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(null);

  // ------------------------------------------------------------------
  // Estado del paso 0 (cedula) y del paso 1 (correo)
  // ------------------------------------------------------------------
  // Vive en useState y NO en FormState a proposito: son estados de pantalla
  // (spinners, mensajes, el record que trajo el lookup). Lo unico que pasa al
  // FormState es lo que al final se manda a Supabase.
  const [cedulaBusy, setCedulaBusy] = useState(false);
  const [cedulaNotice, setCedulaNotice] = useState<string | null>(null);
  /** Postulacion previa hallada por cedula, si la hubo. */
  const [cedulaHit, setCedulaHit] = useState<RecruitRecord | null>(null);
  /**
   * La cedula tiene datos pero `empowerlink_account_created_at` esta en NULL:
   * le falta la segunda parte. Se le lleva directo a la pantalla de EmpowerLink
   * con lo que ya habia enviado.
   */
  // La bandera solo se escribe: en el render lo que se mira es `cedulaNotice`.
  // El hueco del destructuring es para no declarar un valor que nadie lee (el
  // `tsc -p tsconfig.check.json` del repo lo marca como error si se declara).  /** El proceso ya termino (o fallo con error). No hay nada que seguir. */
  const [cedulaAlreadyDone, setCedulaAlreadyDone] = useState(false);
  /**
   * Nombre de quien ya esta dado de alta, para saludarlo en la pantalla `portal`.
   *
   * Va aparte de `cedulaHit` porque el camino que llena esto no siempre pasa por
   * el acierto por cedula: tambien se llega desde el paso 1, cuando el correo
   * resulto ser el mismo. Guardar el nombre aqui evita tener que reconstruirlo
   * en el render desde un estado que quizas ya se limpio.
   */
  const [portalName, setPortalName] = useState<string | null>(null);
  /**
   * El nombre y el apellido vinieron de la cedula (CNE o CedulaVE). El campo se
   * deja fijo: es el dato que se acaba de confirmar contra el documento, y
   * reescribirlo a mano es la forma mas facil de que la postulacion quede
   * guardada a nombre de otra persona. Si la consulta no trajo nombre, queda
   * editable como antes.
   */
  const [nombreBloqueado, setNombreBloqueado] = useState(false);
  /**
   * El aviso de error. Vive al final del formulario, debajo de la tarjeta del
   * paso, asi que en pantallas de celular puede quedar fuera de vista: este ref
   * es para poder llevar la pantalla hasta el cuando algo no deja avanzar.
   */
  const errorRef = useRef<HTMLDivElement>(null);

  const [emailBusy, setEmailBusy] = useState(false);
  const [emailNotice, setEmailNotice] = useState<string | null>(null);
  const [emailBlocked, setEmailBlocked] = useState(false);

  useEffect(() => {
    const ua = navigator.userAgent;
    setForm((f) => ({ ...f, user_agent: ua }));
    detectEquipo().then((detection) => {
      setDeviceDetection(detection);
      setDeviceHint(pistaEquipo(detection));
    });
    fetch("https://api.ipify.org?format=json")
      .then((r) => r.json())
      .then((d) => setForm((f) => ({ ...f, ip_address: d.ip || "" })))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!HAS_SUPABASE || !supabase) return;
    getRecruiterFromQuery(supabase)
      .then((r) => {
        if (r) {
          setForm((f) => ({ ...f, step2_recruiter_id: r.id }));
          cacheRecruiterUrl(r.Sup_URL || null);
        }
      })
      .catch(() => {});
    getReferrerFromQuery(supabase)
      .then((r) => {
        if (r) {
          setForm((f) => ({
            ...f,
            step2_referred_by: r.full_name,
            step2_refer_id: r.id,
          }));
        }
      })
      .catch(() => {});
  }, []);

  // Resolver el `org` de EmpowerLink. El Sup_URL que devuelve Supabase tiene
  // prioridad (es la fuente editable por el equipo de recruiters); si no hay
  // red, resolveEmpowerlinkOrg cae a fallbackUrls.ts, luego a la URL cacheada
  // en este navegador y por ultimo al default. Nunca lanza.
  useEffect(() => {
    let active = true;
    if (!HAS_SUPABASE || !supabase) {
      setOrg(resolveEmpowerlinkOrg(null));
      return;
    }
    getRecruiterFromQuery(supabase)
      .then((r) => {
        if (active) setOrg(resolveEmpowerlinkOrg(r?.Sup_URL || null));
      })
      .catch(() => {
        if (active) setOrg(resolveEmpowerlinkOrg(null));
      });
    return () => {
      active = false;
    };
  }, []);

  // Resume-on-reopen: restaura el PASO y el BORRADOR aunque todavia no
  // exista fila en Supabase. Antes el paso solo se restauraba si habia un
  // application_id, asi que quien recargaba antes del paso 6 perdia todo lo
  // escrito y el paso 0 solo podia adivinar por la cedula.
  useEffect(() => {
    try {
      const rawDraft = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (rawDraft) {
        const parsed = JSON.parse(rawDraft);
        if (parsed && typeof parsed === "object") {
          delete parsed.password;
          delete parsed.passwordConfirm;
          setForm((f) => ({ ...f, ...parsed }));
        }
      }
    } catch {
      /* borrador corrupto: se ignora y se empieza limpio */
    }

    const savedStep = localStorage.getItem(STEP_STORAGE_KEY);
    if (savedStep) {
      const n = Number(savedStep);
      if (Number.isFinite(n) && n >= 0 && n <= 7) {
        setStepState(n as Step);
      }
    }

    const savedApplicationId = localStorage.getItem(applicationStorageKey);
    if (savedApplicationId) {
      applicationIdRef.current = savedApplicationId;
      setApplicationId(savedApplicationId);
      const savedToken = localStorage.getItem("byp_apply_minute_token");
      if (savedToken) setMinuteToken(savedToken);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Guardar borrador en cada cambio del formulario (sin contrasena).
  useEffect(() => {
    if (skipNextDraftSaveRef.current) {
      // Es el formulario recien restablecido: la clave ya se borro y no hay
      // que volver a escribirla hasta que el candidato empiece a llenarlo.
      skipNextDraftSaveRef.current = false;
      return;
    }
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(form));
    } catch {
      /* storage lleno o no disponible */
    }
  }, [form]);

  // Aviso nativo del navegador al cerrar/recargar con el formulario a medias.
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (step === "done" || step === "portal" || step === "closed") return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [step]);

  // En las pantallas terminales se limpia todo el rastro local.
  useEffect(() => {
    if (step === "done" || step === "portal" || step === "closed") {
      try {
        localStorage.removeItem(STEP_STORAGE_KEY);
        localStorage.removeItem(applicationStorageKey);
        localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        /* no disponible */
      }
    }
  }, [step, STEP_STORAGE_KEY, applicationStorageKey]);

  // El aviso de confirmacion del restablecer no sobrevive a un cambio de paso:
  // si la persona sigue avanzando, se entiende que ya no quiere borrar nada.
  useEffect(() => {
    setConfirmReset(false);
  }, [step]);

  useEffect(() => {
    if (!confirmReset) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setConfirmReset(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmReset]);

  /**
   * Restablecer formulario: vuelve al paso 0 con todo en blanco.
   *
   * Que se borra (es "lo guardado" en este navegador):
   *   - byp_apply_draft            -> respuestas del formulario
   *   - byp_apply_step             -> el paso en el que iba
   *   - byp_apply_application_id   -> el id que hacia idempotente el guardado
   *   - byp_apply_minute_token     -> token local del proceso
   *
   * Que se conserva a proposito, porque no son respuestas del candidato:
   *   - el reclutador/referido que vienen en la URL (si no, la postulacion
   *     nueva se guardaria sin atribucion),
   *   - el user agent y la IP ya detectados,
   *   - byp_apply_recruiter_url (cache del link del reclutador para resolver
   *     el `org` de EmpowerLink cuando Supabase falla).
   *
   * El registro que ya exista en Supabase NO se toca: esto limpia el
   * formulario local, no borra una postulacion del servidor.
   */
  const restablecerFormulario = useCallback(() => {
    resetSessionRef.current += 1;
    if (autoAdvanceRef.current) {
      clearTimeout(autoAdvanceRef.current);
      autoAdvanceRef.current = null;
    }

    skipNextDraftSaveRef.current = true;

    try {
      localStorage.removeItem(STEP_STORAGE_KEY);
      localStorage.removeItem(applicationStorageKey);
      localStorage.removeItem(DRAFT_STORAGE_KEY);
      localStorage.removeItem("byp_apply_minute_token");
    } catch {
      /* storage no disponible: solo queda limpiar la memoria */
    }

    applicationIdRef.current = null;
    setApplicationId(null);
    setMinuteToken(null);
    setForm((prev) => {
      // Lo unico que sobrevive al borrado es el contexto de la sesion, que no
      // lo escribio el candidato: el dispositivo/IP detectados y la atribucion
      // (reclutador o referido) que venia en el link. Si no, la postulacion
      // nueva se guardaria sin reclutador.
      const contexto: Partial<FormState> = {};
      if (prev.user_agent) contexto.user_agent = prev.user_agent;
      if (prev.ip_address) contexto.ip_address = prev.ip_address;
      if (prev.step2_recruiter_id) contexto.step2_recruiter_id = prev.step2_recruiter_id;
      if (prev.step2_refer_id) contexto.step2_refer_id = prev.step2_refer_id;
      if (prev.step2_referred_by) contexto.step2_referred_by = prev.step2_referred_by;
      return { ...emptyForm(), ...contexto };
    });
    setStepState(0);
    setSubmitting(false);
    setError(null);
    setConfirmReset(false);

    setCedulaBusy(false);
    setCedulaNotice(null);
    setCedulaHit(null);
    setCedulaAlreadyDone(false);
    setPortalName(null);
    setNombreBloqueado(false);
    setEmailBusy(false);
    setEmailNotice(null);
    setEmailBlocked(false);
    setDeviceChecking(false);

    setAccountCreated(false);
    setEmailSent(false);

    setLikeRating(null);
    setInfoLinkClicked(false);

    setContractRead(false);
    setContractAccepted(false);
    setContractSignature(null);
    setContractSigning(false);
    setContractWarning(null);
    setContractDone(false);

    setPassword("");
    setPasswordConfirm("");
    setPasswordVisible(false);
    setRegisterError(null);

    setPaymentSkipped(false);
    setPaymentWarning(null);

    setZoomOfficeSearch("");
    setShowZoomOfficeOptions(false);
    setZoomOfficeMode("write");
    setReferrerSearch("");
    setShowReferrerOptions(false);
    setReferrerResults([]);

    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [STEP_STORAGE_KEY, applicationStorageKey, DRAFT_STORAGE_KEY]);

  // ------------------------------------------------------------------
  // Validaciones
  // ------------------------------------------------------------------

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (zoomOfficeRef.current && !zoomOfficeRef.current.contains(event.target as Node)) {
        setShowZoomOfficeOptions(false);
      }
      if (referrerRef.current && !referrerRef.current.contains(event.target as Node)) {
        setShowReferrerOptions(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const update = useCallback(
    (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch })),
    []
  );

  // Sincroniza el estado del Likert y del link de informacion con el FormState.
  // No se pierde al cambiar de paso ni al volver atras.
  useEffect(() => {
    if (likeRating !== null || infoLinkClicked) {
      update({
        step8_like_rating: likeRating,
        step8_info_viewed: infoLinkClicked,
      });
    }
  }, [likeRating, infoLinkClicked, update]);

  /**
   * El campo de cedula del paso 3 es un espejo del paso 0, que es el que se
   * verifico.
   *
   * Sin esta sincronizacion, el input muestra "V-12345678" mientras
   * `step2_id_number` sigue vacio -el valor sale de `cedulaCanonical`-, y
   * `validateStep1` corta con "Este campo es obligatorio" sobre una cedula que
   * el candidato si escribio. Con el espejo, los dos son siempre el mismo dato.
   */
  useEffect(() => {
    const digitos = form.step0_cedula.replace(/\D/g, "");
    if (digitos.length < 6) return;
    const canonica = `${form.step0_cedula_nacionalidad}-${digitos}`;
    if (form.step2_id_number !== canonica) update({ step2_id_number: canonica });
  }, [form.step0_cedula, form.step0_cedula_nacionalidad, form.step2_id_number, update]);

  // ------------------------------------------------------------------
  // Paso 0 · Cedula
  // ------------------------------------------------------------------

  /**
   * Copia los datos de una postulacion previa al formulario.
   *
   * Cada campo se precarga SOLO si viene informado. Si el registro guardado
   * tiene el municipio vacio, el `select` de municipio arranca vacio en vez de
   * quedar apuntando a una opcion que no existe.
   *
   * Para el nombre se usa el guardado, no el de CedulaVE: la base es la fuente
   * de verdad de lo que el postulante ya habia mandado.
   */
  const precargarDesde = useCallback(
    (r: RecruitRecord) => {
      const parche: Partial<FormState> = {};
      if (r.full_name) parche.step2_full_name = r.full_name;
      if (r.email) parche.step2_email = r.email;
      if (r.whatsapp) parche.step2_whatsapp = r.whatsapp;
      if (r.birth_date) parche.step2_birth_date = r.birth_date;
      if (r.address) parche.step2_address = r.address;
      if (r.estado) parche.step2_estado = r.estado;
      if (r.municipio) parche.step2_municipio = r.municipio;
      if (r.parroquia) parche.step2_parroquia = r.parroquia;
      if (r.zoom_office) parche.step2_zoom_office = r.zoom_office;
      if (r.business_name) parche.step2_business_name = r.business_name;
      if (r.referred_by) parche.step2_referred_by = r.referred_by;
      if (r.refer_id) parche.step2_refer_id = r.refer_id;
      if (r.recruiter_id) parche.step2_recruiter_id = r.recruiter_id;
      if (Object.keys(parche).length) update(parche);
    },
    [update]
  );

  /**
   * Busca la cedula y decide a donde va el candidato.
   *
   * El orden importa:
   *   1. la base primero, porque es la fuente de verdad de "ya me postule";
   *   2. CedulaVE despues, y solo como autocompletar, nunca como veredicto;
   *   3. si nada, se ofrece el paso 1 para crear el registro con un correo.
   *
   * Ninguna de las tres ramas puede frenar el avance por una caida de red. Si
   * Supabase no responde se avisa y se deja continuar, porque un postulante al
   * que se le cae el WIFI a mitad de postulacion no puede quedar atrapado en
   * una pantalla de spinner.
   */
  const verificarCedula = useCallback(async () => {
    const digitos = form.step0_cedula.replace(/\D/g, "");
    if (digitos.length < 6) {
      setError(I18N.cedulaTooShort);
      return;
    }

    setCedulaBusy(true);
    setCedulaNotice(null);
    setCedulaHit(null);
    setCedulaAlreadyDone(false);
    setError(null);
    // Cada consulta decide de nuevo si el nombre queda fijo: si el padron no
    // contesta, el candidato tiene que poder escribirlo.
    setNombreBloqueado(false);

    const sesion = resetSessionRef.current;
    const found = await findRecruitByCedula(
      supabase,
      form.step0_cedula_nacionalidad,
      digitos
    );
    // El formulario se restablecio mientras la consulta viajaba: lo que
    // respondio ya no pertenece a esta pantalla.
    if (sesion !== resetSessionRef.current) return;

    if (found) {
      setCedulaHit(found);
      // B5: fijar el id para que "guardar" sea idempotente y el alta no
      // cree una segunda solicitud si el usuario recarga o vuelve.
      if (found.id) {
        setApplicationId(found.id);
        applicationIdRef.current = found.id;
        try { localStorage.setItem(applicationStorageKey, found.id); } catch {}
      }
      if (found.email) update({ step1_email: found.email });
      precargarDesde(found);

      // Los campos empowerlink_* del registro dicen en que parte del proceso
      // quedo esta persona. No son adorno: cada uno cambia a donde se le manda.
      //
      //   account_created_at con valor -> proceso completo. Reenviar el
      //     formulario solo genera una postulacion duplicada, asi que se le
      //     lleva directo a la aplicacion de EmpowerLink: es lo que le queda
      //     (examen y firma), no volver a escribir sus datos.
      //   registration_error con valor -> el intento de alta fallo. Volver a
      //     pedirle los datos no lo arregla; necesita una persona.
      //   account_created_at NULL, con datos -> le falta la segunda parte, que
      //     es la cuenta de EmpowerLink. Se le lleva ahi con los datos ya
      //     cargados.
      //   account_created_at NULL, sin datos -> registro a medio hacer. Se
      //     sigue por el formulario normal.
      if (found.empowerlink_account_created_at) {
        setCedulaAlreadyDone(true);
        setCedulaNotice(I18N.cedulaFoundDone);
        setPortalName(found.full_name?.split(/\s+/)[0] || null);
        setCedulaBusy(false);
        // Se muestra el aviso y, AUTO_ADVANCE_MS despues, la pantalla `portal`.
        // Antes se quedaba aqui para siempre con un "contacta a tu supervisor":
        // el postulante ya estaba dado de alta, no tenia nada pendiente aqui y
        // se iba sin hacer el examen, que es justo lo que si le tocaba.
        programarAvance(() => setStep("portal"));
        return;
      }

      if (found.empowerlink_registration_error) {
        setCedulaAlreadyDone(true);
        setCedulaNotice(I18N.cedulaFoundError);
        setCedulaBusy(false);
        return;
      }

      const tieneDatos = Boolean(
        found.full_name || found.whatsapp || found.address || found.estado
      );
      if (tieneDatos) {
        // Ya hizo la parte de datos. Lo unico que falta es crear la cuenta
        // de EmpowerLink, que pasa con los datos del paso 3 + la contrasena.
        // Se le lleva a ese paso (los datos ya vienen precargados del borrador).
        setCedulaNotice(I18N.cedulaFoundPending);
        setCedulaBusy(false);
        programarAvance(() => setStep(3));
        return;
      }

      setCedulaNotice(I18N.cedulaFoundNew);
      setCedulaBusy(false);
      programarAvance(() => setStep(2));
      return;
    }

    // Cedula nueva: no hay postulacion previa en recruits.
    // Se consulta el padron para autocompletar y, sobre todo, para poder saludar por su nombre.
    //
    // Lo que NO se le dice es que se comprobo que no existe su registro. Para
    // quien esta empezando de cero eso no es informacion util, y en el peor
    // caso suena a "ya lo buscamos y no hay nada tuyo aqui". Lo que se muestra
    // es un saludo, que es lo unico que la persona espera ver.
    const ve = await validateCedulaVE(form.step0_cedula_nacionalidad, digitos);
    if (sesion !== resetSessionRef.current) return;

    let nombre = "";
    if (ve.success && ve.data) {
      const pf = prefillFromCedulaVE(ve.data);
      nombre = pf.fullName;

      // La API y las listas del formulario escriben los lugares distinto, y un
      // valor que no esta en el `<select>` deja el campo en blanco aunque se
      // haya escrito. Asi que se busca la opcion real antes de asignar nada, y
      // lo que no coincide se deja para que lo escriba el candidato.
      const estado = VENEZUELA.find((e) => mismoLugar(e.nombre, pf.estado));
      const municipio = estado?.municipios.find((m) => mismoLugar(m.nombre, pf.municipio));
      const parroquia = municipio?.parroquias.find((p) => mismoLugar(p.nombre, pf.parroquia));

      const parche: Partial<FormState> = {};
      if (pf.fullName) parche.step2_full_name = pf.fullName;
      if (estado) parche.step2_estado = estado.nombre;
      if (municipio) parche.step2_municipio = municipio.nombre;
      if (parroquia) parche.step2_parroquia = parroquia.nombre;
      update(parche);
      // El nombre sale del padron: se deja fijo en el paso 3 y el candidato solo
      // lo ve escrito en el saludo y en el formulario.
      setNombreBloqueado(Boolean(pf.fullName));
    }

    // Sin nombre (la cedula no esta en el padron) el saludo va sin el. Es
    // preferible un "Hola" a secas a inventar un nombre o a mostrar un guion.
    setCedulaNotice(
      nombre ? `${I18N.cedulaHello}, ${nombre}` : I18N.cedulaHello
    );

    setCedulaBusy(false);
    // El paso siguiente es el correo, y se entra solo.
    programarAvance(() => setStep(1));
  }, [form.step0_cedula, form.step0_cedula_nacionalidad, precargarDesde, programarAvance, supabase, update]);

  // ------------------------------------------------------------------
  // Paso 1 · Correo
  // ------------------------------------------------------------------

  /**
   * Comprueba el correo antes de crear la postulacion.
   *
   * La unica razon para frenar es un cruce: el correo ya pertenece a OTRA
   * cedula. Eso significa que hay dos personas claiming el mismo correo, y
   * dejarlo pasar mezclaría los datos de una con los de la otra. Cuando el
   * correo es de la misma cedula no hay conflicto, solo se confirma.
   *
   * Si la consulta falla se deja pasar. Un falso negativo aqui es un annoyance
   * (se detecta el cruce al revisar en el panel); un falso positivo bloquea a
   * alguien que si deberia poder seguir.
   */
  const verificarEmail = useCallback(async () => {
    const correo = form.step1_email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
      setError(I18N.emailInvalid);
      return;
    }

    setEmailBusy(true);
    setEmailNotice(null);
    setEmailBlocked(false);
    setError(null);

    const sesion = resetSessionRef.current;
    const binding = await checkEmailCedulaBinding(
      supabase,
      correo,
      form.step0_cedula.replace(/\D/g, "")
    );
    if (sesion !== resetSessionRef.current) return;

    update({ step1_email: correo, step2_email: correo });

    // Tres salidas, y solo una frena:
    //   - el correo es nuevo             -> se crea el registro, sigue el formulario
    //   - es la misma cedula             -> se le cargan sus datos, como cuando
    //                                       la cedula si existia
    //   - pertenece a otra cedula       -> cruce, se dice que hable con su
    //                                       supervisor y no se sigue
    if (!binding.emailTaken) {
      setEmailNotice(I18N.emailFree);
      setEmailBusy(false);
      programarAvance(() => setStep(2));
      return;
    }

    if (binding.cedulaMatches) {
      setEmailNotice(I18N.emailTakenSameCedula);
      if (binding.recruit) {
        // B5: fijar el id para que el guardado sea idempotente y el alta
        // no duplique la solicitud.
        setApplicationId(binding.recruit.id);
        applicationIdRef.current = binding.recruit.id;
        try { localStorage.setItem(applicationStorageKey, binding.recruit.id); } catch {}
        // El correo lo trajo a un registro que la busqueda por cedula no
        // encuentra. Ocurre cuando la cedula esta guardada con otro formato
        // raro, o cuando la postulacion se creo desde otro canal. Mismo
        // tratamiento que un acierto por cedula.
        setCedulaHit(binding.recruit);
        precargarDesde(binding.recruit);

        if (binding.recruit.empowerlink_account_created_at) {
          setCedulaAlreadyDone(true);
          setEmailNotice(I18N.cedulaFoundDone);
          setPortalName(binding.recruit.full_name?.split(/\s+/)[0] || null);
          setEmailBusy(false);
          // Mismo criterio que en el paso 0: la cuenta ya existe, asi que lo
          // que le falta es el examen, no volver a llenar el formulario.
          programarAvance(() => setStep("portal"));
          return;
        }
        if (binding.recruit.empowerlink_registration_error) {
          setCedulaAlreadyDone(true);
          setEmailNotice(I18N.cedulaFoundError);
          setEmailBusy(false);
          return;
        }

        const tieneDatos = Boolean(
          binding.recruit.full_name ||
            binding.recruit.whatsapp ||
            binding.recruit.address ||
            binding.recruit.estado
        );
        if (tieneDatos) {
          setEmailNotice(I18N.cedulaFoundPending);
          setEmailBusy(false);
          programarAvance(() => setStep(3));
          return;
        }
      }
      setEmailBusy(false);
      programarAvance(() => setStep(2));
      return;
    }

    setEmailBlocked(true);
    // Si el correo ya tiene una cuenta de EmpowerLink creada (sea con esta
    // cedula o con otra), no se puede crear un registro nuevo: se muestra error,
    // nunca exito.
    if (binding.emailHasEmpowerlinkAccount) {
      setEmailNotice(I18N.emailTakenEmpowerlinkAccount);
    } else {
      setEmailNotice(I18N.emailTakenOtherCedula);
    }
    setEmailBusy(false);
  }, [form.step1_email, form.step0_cedula, precargarDesde, programarAvance, supabase, update]);


  const handleDeviceChoice = useCallback(async (choice: PhoneChoice) => {
    setDeviceChecking(true);
    setError(null);
    const sesion = resetSessionRef.current;
    const detection = await detectEquipo();
    if (sesion !== resetSessionRef.current) {
      setDeviceChecking(false);
      return;
    }
    const verdict = verificarSeleccion(choice, detection);
    setDeviceDetection(detection);
    if (verdict.veredicto !== "ok") {
      setError(mensajeBloqueo(choice, verdict));
      setDeviceChecking(false);
      // El aviso de error se dibuja al final del formulario, debajo de la
      // tarjeta del paso: en un celular puede quedar fuera de la pantalla. Se
      // espera un instante para que React lo haya pintado y se baja hasta el.
      setTimeout(() => {
        errorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 120);
      return;
    }
    update({
      step0_device_brand: choice,
      step0_phone_model: choice === "iphone" ? "iPhone 12 o superior" : (detection.modelo || ""),
      step0_detected_model: detection.modelo || (choice === "iphone" ? "iPhone (modelo no expuesto)" : ""),
      step0_device_platform: detection.plataforma,
      step0_device_source: detection.fuente,
      step0_device_verification: verdict.verificacion,
    });
    setDeviceChecking(false);
    // El equipo es el correcto: se entra solo a los datos personales (paso 3).
    // Antes esto volvia al paso 2, que es la pantalla en la que ya estaba el
    // candidato, asi que no pasaba nada visible y parecia que el boton no
    // funcionaba.
    programarAvance(() => setStep(3));
  }, [programarAvance, update]);

  /** El paso 0 (cedula) solo pide 6 digitos: la validacion real la hace el RPC. */
  const validateCedula = useCallback((): boolean => {
    if (form.step0_cedula.replace(/\D/g, "").length < 6) {
      setError(I18N.cedulaTooShort);
      return false;
    }
    return true;
  }, [form.step0_cedula]);

  /**
   * El correo se da por bueno si tiene forma de correo Y no esta atado a otra
   * cedula.
   *
   * La segunda mitad solo se revisa si el candidato ya presiono "Verificar
   * correo". Si solo escribio y le dio Continuar, se acepta: pedir una ronda
   * extra de red por cada avance del formulario es la forma mas rapida de
   // perder a alguien en el camino.
   */
  const validateEmail = useCallback((): boolean => {
    const correo = form.step1_email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
      setError(I18N.emailInvalid);
      return false;
    }
    if (emailBlocked) {
      setError(I18N.emailTakenOtherCedula);
      return false;
    }
    return true;
  }, [form.step1_email, emailBlocked]);

  const validateStep0 = useCallback((): boolean => {
    if (!form.step0_accepted) {
      setError("Debes confirmar que usas el dispositivo de trabajo.");
      return false;
    }
    if (!form.step0_device_brand) {
      setError("Selecciona el tipo de dispositivo que usarás para trabajar.");
      return false;
    }
    if (form.step0_device_verification === "bloqueado") {
      setError(I18N.deviceInvalid);
      return false;
    }
    if (!form.step0_device_platform) {
      setError("No pudimos verificar el dispositivo. Recarga la página desde tu celular.");
      return false;
    }
    return true;
  }, [form, I18N.deviceInvalid]);

  const validateStep1 = useCallback((): boolean => {
    if (password.length < 8) {
      setError("La contrasena debe tener al menos 8 caracteres.");
      return false;
    }
    if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      setError("La contrasena debe incluir letras y al menos un numero.");
      return false;
    }
    if (password !== passwordConfirm) {
      setError("Las contrasenas no coinciden.");
      return false;
    }
    if (form.step2_full_name.trim().split(/\s+/).filter(Boolean).length < 2) {
      setError("Ingresa tu nombre y al menos un apellido.");
      return false;
    }
    if (!form.step2_id_number.trim()) {
      setError(I18N.fieldRequired);
      return false;
    }
    if (!form.step2_whatsapp.trim() || !form.step2_whatsapp.startsWith("+58")) {
      setError(I18N.invalidWhatsapp);
      return false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.step2_email.trim())) {
      setError(I18N.invalidEmail);
      return false;
    }
    if (!form.step2_birth_date) {
      setError("Selecciona tu fecha de nacimiento.");
      return false;
    }
    if (!form.step2_adult_confirmed) {
      setError("Debes confirmar que tienes 18 años o más.");
      return false;
    }
    if (!form.step2_address.trim()) {
      setError("Ingresa la dirección donde se enviará tu equipo.");
      return false;
    }
    return true;
  }, [form, password, passwordConfirm]);

  const validateStep2 = useCallback((): boolean => {
    if (!form.step2_estado) {
      setError("Selecciona tu estado.");
      return false;
    }
    if (!form.step2_municipio) {
      setError("Selecciona tu municipio.");
      return false;
    }
    if (!form.step2_parroquia) {
      setError("Selecciona tu parroquia.");
      return false;
    }
    if (form.step2_environment_type !== "domestic") {
      setError("Este registro es para grabación en entorno residencial.");
      return false;
    }
    return true;
  }, [form]);

  const validateStep3 = useCallback((): boolean => {
    if (!form.step2_zoom_office) {
      setError("Selecciona tu oficina de retiro ZOOM.");
      return false;
    }
    if (!form.step2_commitment_accepted) {
      setError("Confirma que puedes cumplir el compromiso de grabación.");
      return false;
    }
    if (!form.step2_consent_accepted) {
      setError("Acepta la política de tratamiento de datos y el contacto por WhatsApp.");
      return false;
    }
    if (!form.step2_checkin_accepted) {
      setError("Confirma que reportarás a diario tus check-ins y check-outs a tu supervisor.");
      return false;
    }
    return true;
  }, [form]);

  /**
   * Paso 5: metodo de pago.
   *
   * Si el candidato marco "lo lleno en otro momento" no se pide nada: es una
   * opcion valida y deliberada. Sin ese camino, alguien que todavia no tiene
   * la cuenta de Binance se quedaria atascado en el formulario y no podria
   * seguir con el alta de EmpowerLink.
   */
  const validateStep4 = useCallback((): boolean => {
    if (form.step4_skip) return true;

    const problem = validateBinanceId(form.step4_binance_id);
    if (problem) {
      setError(problem);
      return false;
    }
    if (!form.step4_binance_confirmed) {
      setError(PAYMENT_COPY.confirmLabel);
      return false;
    }
    return true;
  }, [form.step4_binance_id, form.step4_binance_confirmed, form.step4_skip]);

  /**
   * Cedula canonica del postulante, en el unico formato que se guarda.
   *
   * Se arma desde el paso 0 con prefijo y guion ("V-12345678") porque en
   * produccion conviven cinco formas de escribirla. Si el candidato llego sin
   * pasar por el paso 0 se cae al campo del paso 3, que se sigue pidiendo.
   */
  const cedulaCanonical =
    form.step0_cedula.replace(/\D/g, "").length > 0
      ? `${form.step0_cedula_nacionalidad}-${form.step0_cedula.replace(/\D/g, "")}`
      : form.step2_id_number.trim();

  /**
   * El alta en `recruits`, en su propia mitad.
   *
   * Se separo de `submitForm()` porque el paso 6 (contrato) necesita el
   * `recruits.id` para colgar la firma, y ese paso va ANTES del pago. Al
   * entrar al contrato se corre esto una vez; el resto del formulario ya
   * trabaja contra `applicationId`.
   *
   * Es idempotente por ACCION, no por la base: si `applicationId` ya esta
   * puesto, no vuelve a llamar a `submit_application`. Eso importa porque el
   * boton "Atras" del paso 7 al 6 y otra vez al 7 pasaria por aqui dos veces, y
   * sin este guarda cada pasada crearia una postulacion duplicada.
   *
   * @returns `true` si hay un id utilizable (nuevo o ya existente).
   */
  const guardarSolicitud = useCallback(async (): Promise<boolean> => {
    setSubmitting(true);
    setError(null);

    const payload: Record<string, any> = {
      full_name: form.step2_full_name,
      id_number: cedulaCanonical,
      whatsapp: form.step2_whatsapp,
      email: form.step2_email.trim() || form.step1_email,
      birth_date: form.step2_birth_date,
      adult_confirmed: form.step2_adult_confirmed,
      address: form.step2_address,
      empowerlink_consent_accepted: form.step2_consent_accepted,
      empowerlink_commitment_accepted: form.step2_commitment_accepted,
      daily_checkin_accepted: form.step2_checkin_accepted,
      empowerlink_consent_version: "cookies-v4-a1",
      estado: form.step2_estado,
      municipio: form.step2_municipio,
      parroquia: form.step2_parroquia,
      zoom_office: form.step2_zoom_office,
      environment_type: "domestic",
      business_name: form.step2_business_name || null,
      referred_by: form.step2_referred_by || null,
      refer_id: form.step2_refer_id || null,
      recruiter_id: form.step2_recruiter_id,
      device_brand: form.step0_device_brand,
      detected_device_model: form.step0_detected_model,
      device_platform: form.step0_device_platform,
      device_detection_source: form.step0_device_source,
      device_verification: form.step0_device_verification,
      phone_model: form.step0_phone_model,
      ip_address: form.ip_address,
      user_agent: form.user_agent,
      step8_like_rating: form.step8_like_rating ?? null,
      step8_info_viewed: form.step8_info_viewed,
      created_at: new Date().toISOString(),
    };

    // Cuando hay reclutador o referido en la URL, el recluta NO debe caer en
    // el pool general de `recruits`. Debe ir a `recruits_sinaprobar` (pool
    // privado del supervisor) para que solo ese supervisor lo apruebe o rechace.
    const tieneReferido = Boolean(form.step2_recruiter_id || form.step2_refer_id);

    try {
      let recruitId: string | null = null;

      if (tieneReferido) {
        const [nac, num] = cedulaCanonical.split("-");
        const q = new URLSearchParams(window.location.search);
        const reclutador = q.get("reclutador") || null;

        // Si ya hay un applicationId, solo actualizar los datos personales
        // (el alta de EmpowerLink y Minute se dispara tras la aprobacion).
        if (applicationIdRef.current) {
          await updateRecruitPersonalData(applicationIdRef.current, {
            full_name: form.step2_full_name,
            birth_date: form.step2_birth_date,
            adult_confirmed: form.step2_adult_confirmed,
            address: form.step2_address,
            estado: form.step2_estado,
            municipio: form.step2_municipio,
            parroquia: form.step2_parroquia,
            zoom_office: form.step2_zoom_office,
            environment_type: "domestic",
            business_name: form.step2_business_name || null,
            whatsapp: form.step2_whatsapp,
            referred_by: form.step2_referred_by || null,
            refer_id: form.step2_refer_id || null,
            device_brand: form.step0_device_brand,
            detected_device_model: form.step0_detected_model,
            device_platform: form.step0_device_platform,
            device_detection_source: form.step0_device_source,
            device_verification: form.step0_device_verification,
            phone_model: form.step0_phone_model,
            ip_address: form.ip_address,
            user_agent: form.user_agent,
            empowerlink_consent_accepted: form.step2_consent_accepted,
            empowerlink_commitment_accepted: form.step2_commitment_accepted,
          });
          recruitId = applicationIdRef.current;
        } else {
          recruitId = await createRecruitInitial({
            nacionalidad: (nac ?? "") as "V" | "E",
            cedula: num ?? "",
            email: form.step2_email.trim() || form.step1_email,
            recruiter_id: form.step2_recruiter_id || null,
            referido: form.step2_refer_id || null,
            reclutador,
          });

          if (!recruitId) {
            throw new Error("No se pudo crear el registro de referido.");
          }

          await updateRecruitPersonalData(recruitId, {
            full_name: form.step2_full_name,
            birth_date: form.step2_birth_date,
            adult_confirmed: form.step2_adult_confirmed,
            address: form.step2_address,
            estado: form.step2_estado,
            municipio: form.step2_municipio,
            parroquia: form.step2_parroquia,
            zoom_office: form.step2_zoom_office,
            environment_type: "domestic",
            business_name: form.step2_business_name || null,
            whatsapp: form.step2_whatsapp,
            referred_by: form.step2_referred_by || null,
            refer_id: form.step2_refer_id || null,
            device_brand: form.step0_device_brand,
            detected_device_model: form.step0_detected_model,
            device_platform: form.step0_device_platform,
            device_detection_source: form.step0_device_source,
            device_verification: form.step0_device_verification,
            phone_model: form.step0_phone_model,
            ip_address: form.ip_address,
            user_agent: form.user_agent,
            empowerlink_consent_accepted: form.step2_consent_accepted,
            empowerlink_commitment_accepted: form.step2_commitment_accepted,
          });
        }

        localStorage.setItem(applicationStorageKey, recruitId);
        applicationIdRef.current = recruitId;
        setApplicationId(recruitId);
        return true;
      }

      // Si ya existe applicationId (no-referido), solo actualizar datos.
      if (applicationIdRef.current) {
        await saveApplication(payload);
        return true;
      }

      const savedId = await saveApplication(payload);
      if (!savedId) {
        throw new Error("La solicitud se envió pero no se recibió confirmación de guardado.");
      }
      localStorage.setItem(applicationStorageKey, savedId);
      applicationIdRef.current = savedId;
      setApplicationId(savedId);

      // La fila nace en estado interno; el alta real de la cuenta
      // la hace la Edge Function empowerlink-register al final del formulario.
      return true;
    } catch (e: any) {
      const detail = e && typeof e.message === "string" ? e.message.slice(0, 180) : "error desconocido";
      console.error("saveApplication failed:", e);
      setError("No pudimos guardar tu solicitud. Verifica tu conexión a internet y vuelve a intentarlo. Detalle: " + detail);
      return false;
    } finally {
      setSubmitting(false);
    }
  }, [form, cedulaCanonical]);

  // ------------------------------------------------------------------
  // Paso 6: el contrato de comodato
  // ------------------------------------------------------------------

  /**
   * Los datos con los que se arma el texto del contrato.
   *
   * Se calcula con `useMemo` y no en cada render porque tiene que ser el
   * MISMO objeto para la pantalla y para el PDF. Si `ventanaComodato()` se
   * llamara dos veces en el mismo render podria cruzar medianoche y la
   * pantalla diria "29 de septiembre" mientras el PDF dice "30": el
   * candidato leeria un documento y firmaria otro.
   */
  const contractVars = useMemo<ContractVars>(() => {
    const { inicio, fin } = ventanaComodato();
    return {
      nombre: form.step2_full_name.trim(),
      cedula: cedulaCanonical,
      direccion: form.step2_address.trim(),
      oficina: form.step2_zoom_office.trim(),
      inicio,
      fin,
    };
  }, [
    form.step2_full_name,
    form.step2_address,
    form.step2_zoom_office,
    cedulaCanonical,
  ]);

  /**
   * Firma el contrato y lo guarda.
   *
   * El orden importa y no es negociable:
   *
   *   1. validar (las tres cosas),
   *   2. generar el PDF con la firma dentro,
   *   3. subirlo y registrar la fila,   -> el reclutador lo tiene
   *   4. recién ahi avanzar al paso de pago.
   *
   * YA NO SE DESCARGA NADA (cambio del 2026-10-01, pedido explicito):
   * antes el paso 3 era `descargarPdf()`, y el paso 4 era "subirlo". Ahora el PDF
   * se genera igual y sube igual a Storage, pero el CANDIDATO no se lleva ningun
   * archivo: no descarga, no aparece ningun aviso de descarga y no hay ninguna
   * forma de que se le entregue un PDF.
   *
   * QUE NO SE ROMPE CON ESTO
   * -------------------------
   * El PDF se sigue generando y subiendo, porque es lo que lee el panel de
   * recruiters con su enlace temporal (`createSignedUrl`) y es el registro legal
   * de la firma. Lo que se quito es solo la COPIA del candidato.
   *
   * Si en el futuro hiciera falta volver a darselo, el camino es el de siempre:
   * que el reclutador comparta el enlace temporal, o un boton en el panel. No
   * hace falta tocar el navegador del candidato para eso.
   */
  const firmarContrato = useCallback(async (): Promise<boolean> => {
    if (!contractRead) {
      setError("Lee el contrato completo antes de firmar.");
      return false;
    }
    if (!contractSignature) {
      setError("Firma en el recuadro para continuar.");
      return false;
    }
    if (!contractAccepted) {
      setError("Acepta las condiciones del contrato para continuar.");
      return false;
    }

    setContractSigning(true);
    setError(null);
    setContractWarning(null);

    // El alta tiene que existir antes de firmar: la fila del contrato cuelga
    // del `recruits.id`. En el camino normal ya se guardo al entrar al paso.
    if (!applicationIdRef.current) {
      const ok = await guardarSolicitud();
      if (!ok) {
        setContractSigning(false);
        return false;
      }
    }
    const recruitId = applicationIdRef.current;
    if (!recruitId) {
      setContractSigning(false);
      setError("No pudimos guardar tu solicitud. Recarga la página e inténtalo de nuevo.");
      return false;
    }

    try {
      const firmadoEn = new Date();

      // --- 2. El PDF, con la firma dentro.
      // La data URL del canvas se pasa a bytes con `fetch`: es lo unico que
      // convierte base64 -> Uint8Array sin traer un decodificador.
      const png = await dataUrlToBytes(contractSignature);
      // `filename` ya no se usa: era el nombre de la descarga del candidato, que
      // se elimino. Los archivos que suben a Storage llevan su propio nombre con
      // sello de tiempo (ver `uploadContractFiles`), asi que no hace falta.
      const { bytes } = await buildSignedContractPdf(contractVars, png, firmadoEn);

      // --- 3. Subir y registrar.
      // El PDF se guarda igual aunque el candidato ya no lo descargue: es el
      // documento que lee el panel de recruiters y el registro de la firma.
      const correo = form.step2_email.trim() || form.step1_email;
      const files = await uploadContractFiles({ recruitId, firmaPng: png, pdfBytes: bytes });
      const hash = await sha256Hex(contractTextFor(contractVars));
      const res = await signHeadmountContract({
        recruitId,
        idNumber: cedulaCanonical,
        signaturePath: files.signaturePath,
        pdfPath: files.pdfPath,
        documentVersion: CONTRACT_VERSION,
        documentSha256: hash,
        fullName: form.step2_full_name,
        email: correo,
        ip: form.ip_address,
      });

      if (!res.ok) {
        // El PDF ya esta descargado, asi que el candidato tiene su copia igual:
        // se avisa y se deja avanzar. Un id_mismatch aqui significa que la
        // cedula del formulario no es la del registro, que es un dato del
        // servidor, no algo que el candidato pueda arreglar.
        console.warn("sign_headmount_contract no acepto la firma:", res.reason);
        setContractWarning(
          res.reason === "id_mismatch"
            ? "Tu contrato quedó descargado, pero no pudimos asociarlo a tu registro. Escríbele a tu reclutador para avisarle."
            : "Tu contrato quedó descargado, pero no pudimos guardarlo en nuestro sistema. Escríbele a tu reclutador para avisarle."
        );
      } else {
        setContractDone(true);
      }

      return true;
    } catch (e) {
      // El PDF se genero ANTES de este bloque, pero la descarga tambien pudo
      // fallar si el navegador la bloquea. En cualquiera de los dos casos, lo
      // honesto es no dejar avanzar dando por firmado algo que no se guardo:
      // se avisa y se reintenta.
      console.error("firmarContrato failed:", e);
      setError(
        "No pudimos preparar tu contrato firmado. Revisa tu conexión a internet y vuelve a intentarlo."
      );
      return false;
    } finally {
      setContractSigning(false);
    }
  }, [
    contractRead,
    contractSignature,
    contractAccepted,
    contractVars,
    form.step2_email,
    form.step1_email,
    form.step2_full_name,
    form.ip_address,
    cedulaCanonical,
    guardarSolicitud,
  ]);

  // Crea la cuenta de EmpowerLink llamando a la Edge Function. La usa tanto
  // submitForm (camino normal) como el boton "Reintentar" de la pantalla de
  // espera. Es idempotente del lado del servidor: si la cuenta ya existe,
  // responde ok con alreadyCreated.
  const registerEmpowerlink = useCallback(
    async (recruitId: string): Promise<boolean> => {
      setRegisterError(null);
      setStep("submitting");
      const res = await registerEmpowerlinkAccount({
        recruitId,
        password,
        org: org.org,
      });
      if (res.ok) {
        setAccountCreated(true);
        setEmailSent(res.emailConfirmationRequired !== false);
        setStep("done");
        return true;
      }
      setRegisterError(
        res.message || "No se pudo crear tu cuenta de EmpowerLink. Intentalo de nuevo."
      );
      return false;
    },
    [password, org.org]
  );

  const submitForm = useCallback(async () => {
    // El alta ya se guardo al entrar al paso del contrato. Este `next` es la
    // red de seguridad del boton: si alguien llega aqui sin `applicationId` (por
    // ejemplo porque entro por una recarga en medio del paso 6), se guarda
    // antes de seguir. En el camino normal es un no-op.
    if (!applicationId) {
      const ok = await guardarSolicitud();
      if (!ok) return;
    }

    const savedId = applicationIdRef.current;
    if (!savedId) {
      setError("No pudimos guardar tu solicitud. Recarga la página y vuelve a intentarlo.");
      return;
    }

    // ---------------------------------------------------------- metodo de pago
    // Su fallo NO invalida nada: la postulacion ya esta en `recruits` y el
    // contrato ya esta firmado. Si esto falla (red caída, Supabase
    // intermitente) el candidato ya se postulo igual, y bloquearlo aqui solo
    // lo haria perder el trabajo por un dato que se puede mandar despues. Asi
    // que se avisa y se sigue con la creacion de la cuenta en el backend: el
    // queda en la pantalla final y el panel puede pedirlo por WhatsApp.
    setPaymentWarning(null);
    try {
      await savePaymentMethodOnApply({
        recruitId: savedId,
        binanceId: form.step4_skip ? null : normalizeBinanceId(form.step4_binance_id),
        skipped: form.step4_skip,
        fullName: form.step2_full_name,
        idNumber: cedulaCanonical,
        email: form.step2_email.trim() || form.step1_email,
        recruiterId: form.step2_recruiter_id,
      });
      setPaymentSkipped(form.step4_skip);
    } catch (e) {
      console.error("savePaymentMethodOnApply failed:", e);
      setPaymentSkipped(form.step4_skip);
      setPaymentWarning(
        form.step4_skip
          ? "No pudimos registrar que falta tu método de pago, pero tu solicitud quedó guardada. Tu reclutador te enviará el enlace."
          : "No pudimos guardar tu Binance ID, pero tu solicitud quedó guardada. Tu reclutador te enviará un enlace para agregarlo."
      );
    }

    // Todo guardado. Crear la cuenta de EmpowerLink en el backend.
    await registerEmpowerlink(savedId);
  }, [form, applicationId, guardarSolicitud, registerEmpowerlink]);

  const next = useCallback(async () => {
    setError(null);

    if (step === 0) {
      if (!validateCedula()) return;
      // Si la cedula ya tiene la cuenta de EmpowerLink creada, el formulario no
      // aplica: se manda directo a la pantalla final para no duplicar la
      // postulacion.
      //
      // A `portal`, NO a `empowerlink`. Este `next` es la red de seguridad del
      // auto-avance y tambien lo llama el boton de la pantalla de cedula: si
      // caia en el asistente, alguien que ya tiene cuenta creada aterrizaba en el
      // asistente para CREAR una cuenta nueva, que es justo el error que se
      // reporto (la cedula "dejaba pasar" y la persona terminaba en el alta en
      // vez de en el examen). `portal` es la unica salida correcta para quien
      // ya esta dado de alta.
      if (cedulaAlreadyDone) {
        setStep("portal");
        return;
      }
      // Con registro previo hay datos cargados, asi que el correo ya se
      // conoce y el paso 1 sobra. Sin registro, el correo es lo siguiente.
      setStep(cedulaHit ? 2 : 1);
      return;
    }

    if (step === 1) {
      if (!validateEmail()) return;
      setStep(2);
      return;
    }

    if (step === 2) {
      if (!validateStep0()) return;
      setStep(3);
      return;
    }
    if (step === 3) {
      if (!validateStep1()) return;
      setStep(4);
      return;
    }
    if (step === 4) {
      if (!validateStep2()) return;
      setStep(5);
      return;
    }
    if (step === 5) {
      if (!validateStep3()) return;
      // Antes de mostrar el contrato se guarda el alta. La firma cuelga del
      // `recruits.id`, y esperar a guardarla hasta el final del formulario
      // obligaria al candidato a firmar "en el aire" y unir el PDF despues, que
      // es justo el estado que se pierde con un cierre de pestana.
      //
      // El paso se cambia SIEMPRE, incluso si el alta falla: el candidato
      // tiene que poder ver el contrato y firmarlo de todos modos, y su PDF
      // se le descarga igual. El error queda mostrado arriba y el paso 7 lo
      // reintenta. Frenar aqui dejaria a alguien sin poder avanzar por una
      // caida de red, con los datos ya escritos.
      void guardarSolicitud();
      setStep(6);
      return;
    }
    if (step === 6) {
      // El unico camino al pago pasa por firmar. `firmarContrato` valida las
      // tres condiciones y solo devuelve true si la firma quedo resuelta.
      const ok = await firmarContrato();
      if (!ok) return;
      setStep(7);
      return;
    }
    if (step === 7) {
      if (!validateStep4()) return;
      await submitForm();
    }
  }, [
    step,
    form,
    cedulaHit,
    cedulaAlreadyDone,
    validateCedula,
    validateEmail,
    validateStep0,
    validateStep1,
    validateStep2,
    validateStep3,
    validateStep4,
    guardarSolicitud,
    firmarContrato,
    submitForm,
  ]);

  const back = useCallback(() => {
    setError(null);
    if ((step as number) > 0) setStep(((step as number) - 1) as Step);
  }, [step]);

  // La barra de progreso cubre los 7 pasos de captura. Las pantallas de
  // assisted ("submitting", "done") tienen su propio chequeo, asi que no
  // entran: sin esto Number("submitting") seria NaN y los dots no se pintarian.
  const totalSteps = TOTAL_STEPS;
  const isWizardStep = typeof step === "number";
  const currentStepNum = isWizardStep ? (step as number) : totalSteps;

  // Derived data for cascading selects
  const selectedEstado = VENEZUELA.find((e) => e.nombre === form.step2_estado);
  const selectedMunicipio = selectedEstado?.municipios.find(
    (m) => m.nombre === form.step2_municipio
  );
  const PROXIMITY_MAP: Record<string, string[]> = {
    "Miranda|Sucre": ["Distrito Capital"],
    "Miranda|Baruta": ["Distrito Capital"],
    "Miranda|Chacao": ["Distrito Capital"],
    "Miranda|El Hatillo": ["Distrito Capital"],
    "Miranda|Guaicaipuro": ["Distrito Capital"],
    "Vargas|La Guaira": ["Distrito Capital"],
    "Vargas|Catia La Mar": ["Distrito Capital"],
    "Vargas|Maiquetía": ["Distrito Capital"],
    "Vargas|Caraballeda": ["Distrito Capital"],
    "Vargas|Carayaca": ["Distrito Capital"],
  };

  const filteredZoomOffices = form.step2_estado
    ? (() => {
        const proximityKey = form.step2_municipio
          ? `${form.step2_estado}|${form.step2_municipio}`
          : null;
        const proximityEstados = proximityKey
          ? PROXIMITY_MAP[proximityKey] || []
          : [];

        if (proximityEstados.length > 0) {
          const sameEstado = ZOOM_OFFICES.filter(
            (o) => o.estado === form.step2_estado
          );
          const proximityOffices = ZOOM_OFFICES.filter(
            (o) =>
              proximityEstados.includes(o.estado) &&
              o.estado !== form.step2_estado
          );
          return [...sameEstado, ...proximityOffices];
        }

        return ZOOM_OFFICES.filter((o) => o.estado === form.step2_estado);
      })()
    : ZOOM_OFFICES;

  const searchedZoomOffices = filteredZoomOffices.filter((o) =>
    o.nombre.toLowerCase().includes(zoomOfficeSearch.toLowerCase())
  );

  // Mientras hay una accion en curso (guardar, firmar o consultar) no se deja
  // restablecer: borrar el formulario a mitad de un envio dejaria respuestas
  // en el aire.
  const resetBusy =
    submitting || contractSigning || cedulaBusy || emailBusy || deviceChecking;
  // En las pantallas terminales no hay nada guardado que borrar (sus efectos ya
  // limpiaron el localStorage) y ofrecer "Restablecer" ahi solo confundiria.
  // En "submitting" se muestra unicamente cuando el alta fallo, que es cuando
  // la persona puede querer empezar de cero.
  const showReset =
    typeof step === "number" || (step === "submitting" && Boolean(registerError));

  return (
    <div className="min-h-screen pb-12">

      <header className="pt-8 pb-4 px-5 text-center">
        <img
          src="https://bypsolutionsbpo.com/img/logo.png"
          alt={I18N.brand}
          className="mx-auto h-14 w-auto object-contain mb-2"
        />
        <p className="text-xs" style={{ color: "var(--muted)" }}>
          {I18N.tagline}
        </p>
      </header>

      {isWizardStep && (
        <div className="flex items-center justify-center gap-2 px-6 mb-6">
          {Array.from({ length: totalSteps }).map((_, i) => (
            <div
              key={i}
              className={clsx(
                "step-dot h-2 flex-1 max-w-[40px] rounded-full",
                i < currentStepNum && "step-done",
                i === currentStepNum && "step-active"
              )}
            />
          ))}
        </div>
      )}

      <main className="px-4 max-w-lg mx-auto">
        {step === 0 && (
          <div className="glass rounded-2xl p-5 fade-in">
            <div className="text-center mb-5">
              <div className="text-4xl mb-2">👋</div>
              <h2 className="text-xl font-bold grad-text">
                {I18N.welcomeTitle}
              </h2>
              <p className="text-sm mt-2" style={{ color: "var(--muted)" }}>
                {I18N.welcomeSubtitle}
              </p>
              <a
                href="https://bypsolutionsbpo.com/aitrainer/entrena-la-ia-hoy/#formulario"
                target="_blank"
                rel="noreferrer"
                className="dossier-pill mt-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold"
                style={{
                  background: "rgba(183,156,255,0.16)",
                  border: "1px solid rgba(114,87,199,0.22)",
                  color: "#44337a",
                  textDecoration: "none",
                }}
              >
                📲 {I18N.dossierNote}
              </a>
            </div>

            <h3 className="text-lg font-bold mb-1">{I18N.cedulaTitle}</h3>
            <p className="text-sm mb-4" style={{ color: "var(--muted)" }}>
              {I18N.cedulaIntro}
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void verificarCedula();
              }}
            >
              <div className="flex gap-2">
                <label className="sr-only" htmlFor="cedula-nac">
                  {I18N.cedulaNationality}
                </label>
                <select
                  id="cedula-nac"
                  className="field"
                  style={{ width: 96, flexShrink: 0 }}
                  value={form.step0_cedula_nacionalidad}
                  onChange={(e) =>
                    update({
                      step0_cedula_nacionalidad: e.target.value as CedulaNacionalidad,
                    })
                  }
                >
                  <option value="V">V</option>
                  <option value="E">E</option>
                </select>

                <div className="flex-1">
                  <label className="sr-only" htmlFor="cedula-num">
                    {I18N.cedulaLabel}
                  </label>
                  <input
                    id="cedula-num"
                    className="field mono"
                    inputMode="numeric"
                    autoComplete="off"
                    spellCheck={false}
                    enterKeyHint="search"
                    placeholder={I18N.cedulaPh}
                    value={form.step0_cedula}
                    // Se queda solo con digitos mientras se escribe: el guion y
                    // la letra los pone el prefijo de la izquierda, y aceptarlos
                    // aqui es la forma de que el mismo numero acabe guardado de
                    // cinco maneras distintas.
                    onChange={(e) => {
                      const solo = e.target.value.replace(/\D/g, "").slice(0, 8);
                      update({ step0_cedula: solo });
                      // Cualquier cambio invalida lo que se habia buscado antes.
                      setCedulaHit(null);
                      setCedulaNotice(null);
                      setCedulaAlreadyDone(false);                    }}
                  />
                </div>
              </div>

              <button
                type="submit"
                className={clsx("btn btn-primary w-full justify-center mt-3")}
                disabled={cedulaBusy || form.step0_cedula.replace(/\D/g, "").length < 6}
                style={
                  cedulaBusy || form.step0_cedula.replace(/\D/g, "").length < 6
                    ? { opacity: 0.6, pointerEvents: "none" }
                    : undefined
                }
              >
                {cedulaBusy ? (
                  <>
                    <span className="animate-spin">◌</span> {I18N.cedulaVerifying}
                  </>
                ) : (
                  <>
                    {I18N.cedulaVerify} <ArrowRight size={16} />
                  </>
                )}
              </button>
            </form>

            {/*
              El saludo de cédula nueva ("Hola, Maria") se muestra como
              saludo: sin caja de color y centrado. En una caja verde de
              "confirmado" se leeria como una notificacion del sistema, que es
              justo lo que se quiere evitar. Los casos que SI son un
              resultado de una consulta (ya registrado, proceso terminado)
              siguen en su caja, porque ahi el color si comunica algo.
            */}
            {cedulaNotice && !error && !cedulaHit && !cedulaAlreadyDone && (
              <p
                className="mt-5 text-center text-lg font-bold grad-text"
                role="status"
                aria-live="polite"
              >
                {cedulaNotice}
              </p>
            )}

            {cedulaNotice && !error && (cedulaHit || cedulaAlreadyDone) && (
              <div
                className="mt-4 p-3 rounded-xl text-sm"
                role="status"
                aria-live="polite"
                style={
                  cedulaAlreadyDone
                    ? {
                        background: "rgba(199,119,0,0.12)",
                        border: "1px solid rgba(199,119,0,0.3)",
                      }
                    : {
                        background: "rgba(22,163,107,0.12)",
                        border: "1px solid rgba(22,163,107,0.28)",
                      }
                }
              >
                <p>{cedulaNotice}</p>
                {cedulaHit?.full_name && (
                  <p className="mt-1 font-semibold">{cedulaHit.full_name}</p>
                )}
              </div>
            )}

            {/*
              El avance lo hace solo la pantalla cuando la consulta responde
              (AUTO_ADVANCE_MS). Este boton queda como red de seguridad para lo
              que no depende del temporizador: si la persona prefiere no
              esperar, si el auto-avance se perdio por un cambio de pestana, o
              si esta usando lector de pantalla y no quiere que la pantalla le
              cambie sola.

              Se oculta con `cedulaAlreadyDone` a proposito. Cuando la cedula ya
              esta dada de alta, la unica accion correcta es ir a la aplicacion
              de EmpowerLink: dejarlo mostrar este boton era la forma de que
              alguien lo pulsara y volviera al formulario para pedirle todo de
              nuevo, perdiendo el examen por el camino. El temporizador ya lo
              lleva a `portal`; este boton solo existe para cuando el
              temporizador se perdio, y en ese caso la pantalla final lo cubre.
            */}
            {cedulaNotice && !cedulaAlreadyDone && (
              <button
                type="button"
                className="btn btn-ghost w-full justify-center mt-2 text-xs"
                onClick={next}
              >
                {I18N.saveAndContinue} <ArrowRight size={14} />
              </button>
            )}
          </div>
        )}

        {step === 1 && (
          <div className="glass rounded-2xl p-5 fade-in">
            <h2 className="text-lg font-bold mb-1">{I18N.emailTitle}</h2>
            <p className="text-sm mb-4" style={{ color: "var(--muted)" }}>
              {I18N.emailIntro}
            </p>

            <p
              className="mono text-sm mb-4 inline-block px-3 py-1.5 rounded-lg"
              style={{ background: "rgba(255,255,255,0.7)", border: "1px solid var(--line)" }}
            >
              {cedulaCanonical || "—"}
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void verificarEmail();
              }}
            >
              <label className="label block mb-1" htmlFor="email-step1">
                {I18N.emailLabel}
              </label>
              <input
                id="email-step1"
                className="field"
                type="email"
                inputMode="email"
                autoComplete="email"
                enterKeyHint="send"
                placeholder={I18N.emailPh}
                value={form.step1_email}
                onChange={(e) => {
                  update({ step1_email: e.target.value });
                  setEmailNotice(null);
                  setEmailBlocked(false);
                }}
              />
              <button
                type="submit"
                className="btn btn-primary w-full justify-center mt-3"
                disabled={emailBusy}
                style={emailBusy ? { opacity: 0.6 } : undefined}
              >
                {emailBusy ? (
                  <>
                    <span className="animate-spin">◌</span> {I18N.emailVerifying}
                  </>
                ) : (
                  <>
                    {I18N.emailVerify} <ArrowRight size={16} />
                  </>
                )}
              </button>
            </form>

            {emailNotice && (
              <div
                className="mt-4 p-3 rounded-xl text-sm"
                role="status"
                aria-live="polite"
                style={
                  emailBlocked
                    ? {
                        background: "rgba(192,38,78,0.12)",
                        border: "1px solid rgba(192,38,78,0.3)",
                        color: "var(--bad)",
                      }
                    : {
                        background: "rgba(22,163,107,0.12)",
                        border: "1px solid rgba(22,163,107,0.28)",
                      }
                }
              >
                {emailNotice}
              </div>
            )}

            {/* Red de seguridad del auto-avance. Ver nota en el pie de pagina. */}
            {emailNotice && !emailBlocked && (
              <button
                type="button"
                className="btn btn-ghost w-full justify-center mt-2 text-xs"
                onClick={next}
              >
                {I18N.saveAndContinue} <ArrowRight size={14} />
              </button>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="glass rounded-2xl p-5 fade-in">
            <h3 className="text-lg font-bold mb-1">
              {I18N.deviceDisclaimerTitle}
            </h3>
            <p className="text-sm mb-4" style={{ color: "var(--muted)" }}>
              {I18N.deviceDisclaimerBody}
            </p>

            <div className="space-y-3">
              {[true, false].map((accepted) => (
                <label
                  key={String(accepted)}
                  className="flex items-start gap-3 p-4 rounded-xl cursor-pointer"
                  style={{
                    background: "rgba(255,255,255,0.6)",
                    border: "1px solid var(--line)",
                  }}
                >
                  <input
                    type="radio"
                    name="device_accept"
                    checked={form.step0_accepted === accepted}
                    onChange={() => {
                      update({ step0_accepted: accepted });
                      if (!accepted) setError("Debes completar este formulario desde el dispositivo que usarás para trabajar.");
                    }}
                    className="mt-1 h-5 w-5 accent-[#7257c7]"
                  />
                  <span className="text-sm font-medium">
                    {accepted ? I18N.deviceYesOption : I18N.deviceNoOption}
                  </span>
                </label>
              ))}
            </div>

            {form.step0_accepted && (
              <div className="mt-5 space-y-4 fade-in">
                {deviceHint && (
                  <p className="text-xs text-center" style={{ color: "var(--muted)" }}>{deviceHint}</p>
                )}
                {!form.step0_device_brand && (
                  <div className="grid gap-3 sm:grid-cols-3">
                    {([
                      ["iphone", "iPhone 12+", "🍎"],
                      ["samsung", "Galaxy S21+", "📱"],
                      ["pixel", "Google Pixel 6+", "🤖"],
                    ] as const).map(([choice, label, icon]) => (
                      <button
                        key={choice}
                        type="button"
                        disabled={deviceChecking}
                        onClick={() => void handleDeviceChoice(choice)}
                        className="card-select text-center py-4 text-sm font-semibold disabled:opacity-60"
                      >
                        <span className="block text-2xl">{icon}</span>
                        <span className="mt-1 block">{label}</span>
                      </button>
                    ))}
                  </div>
                )}
                {deviceChecking && (
                  <p className="text-center text-sm" style={{ color: "var(--muted)" }}>Verificando tu equipo…</p>
                )}
                {form.step0_device_brand && (
                  <p className="text-center text-sm font-semibold" style={{ color: "var(--good)" }}>
                    Equipo verificado: {form.step0_detected_model || `detectado: ${deviceDetection?.plataforma || "dispositivo compatible"}`}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {step === 3 && (
          <div className="glass rounded-2xl p-5 fade-in">
            <h2 className="text-lg font-bold mb-4">{I18N.personalTitle}</h2>
            <div className="space-y-4">
              <div>
                <label className="label block mb-1">{I18N.fullName}</label>
                {/* Cuando el nombre vino del padron se muestra fijo: se acaba de
                    confirmar contra la cedula y reescribirlo a mano es la forma
                    mas facil de que la postulacion quede a nombre de otra
                    persona. Si la consulta no trajo nada, queda editable. */}
                <input
                  className="field"
                  placeholder={I18N.fullNamePh}
                  value={form.step2_full_name}
                  readOnly={nombreBloqueado}
                  disabled={nombreBloqueado}
                  style={nombreBloqueado ? { opacity: 0.75 } : undefined}
                  onChange={(e) => update({ step2_full_name: e.target.value })}
                />
                {nombreBloqueado && (
                  <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                    Lo tomamos de tu cédula.
                  </p>
                )}
              </div>
              <div>
                <label className="label block mb-1">{I18N.idNumber}</label>
                {/* La cedula se escribio en el paso 0 y ya se uso para buscar la
                    postulacion previa. Dejarla editable aca permitiria guardar una
                    cedula distinta de la que se verifico, y el registro quedaria
                    partido en dos sin que nadie lo note. Se muestra fija. */}
                <input
                  className="field mono"
                  value={cedulaCanonical}
                  readOnly
                  disabled
                  style={{ opacity: 0.75 }}
                />
                <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                  La confirmamos con tu cédula en el paso 1.
                </p>
              </div>
              <div>
                <label className="label block mb-1">{I18N.whatsapp}</label>
                <input
                  className="field"
                  placeholder={I18N.whatsappPh}
                  value={form.step2_whatsapp}
                  onChange={(e) => update({ step2_whatsapp: e.target.value })}
                />
              </div>
              <div>
                <label className="label block mb-1">Correo electrónico</label>
                <input
                  className="field"
                  type="email"
                  placeholder="tu@correo.com"
                  value={form.step2_email}
                  onChange={(e) => update({ step2_email: e.target.value })}
                />
              </div>
              <div>
                <label className="label block mb-1" htmlFor="apply-password">
                  Contrasena de tu cuenta de EmpowerLink
                </label>
                <div className="relative">
                  <input
                    id="apply-password"
                    className="field pr-12"
                    type={passwordVisible ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Min. 8 caracteres, con letras y numeros"
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); if (error) setError(null); }}
                  />
                  <button
                    type="button"
                    onClick={() => setPasswordVisible((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold"
                    style={{ color: "var(--muted)", background: "none", border: "none", cursor: "pointer" }}
                  >
                    {passwordVisible ? "Ocultar" : "Ver"}
                  </button>
                </div>
                <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                  Con esta contrasena entraras al portal de EmpowerLink. Se guarda cifrada en ByP; solo tu la conoces.
                </p>
              </div>
              <div>
                <label className="label block mb-1" htmlFor="apply-password-confirm">
                  Confirmar contrasena
                </label>
                <input
                  id="apply-password-confirm"
                  className="field"
                  type={passwordVisible ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Repite la contrasena"
                  value={passwordConfirm}
                  onChange={(e) => { setPasswordConfirm(e.target.value); if (error) setError(null); }}
                />
              </div>
              <div>
                <label className="label block mb-1">Fecha de nacimiento</label>
                <input
                  className="field"
                  type="date"
                  value={form.step2_birth_date}
                  onChange={(e) => update({ step2_birth_date: e.target.value })}
                />
              </div>
              <div>
                <label className="label block mb-1">Dirección de entrega</label>
                <input
                  className="field"
                  placeholder="Calle, número, apartamento o referencia"
                  value={form.step2_address}
                  onChange={(e) => update({ step2_address: e.target.value })}
                />
              </div>
              <label className="flex items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={form.step2_adult_confirmed}
                  onChange={(e) => update({ step2_adult_confirmed: e.target.checked })}
                  className="mt-1 h-4 w-4 accent-[#7257c7]"
                />
                <span>Confirmo que tengo 18 años o más.</span>
              </label>
              <div ref={referrerRef} className="relative">
                <label className="label block mb-1">
                  {I18N.referredBy}{" "}
                  <span className="normal-case">({I18N.optional})</span>
                </label>
                <input
                  className="field"
                  placeholder={I18N.referredByPh}
                  value={form.step2_referred_by}
                  onChange={(e) => {
                    const value = e.target.value;
                    update({ step2_referred_by: value, step2_refer_id: null });
                    setReferrerSearch(value);
                    setShowReferrerOptions(true);
                    searchRecruits(supabase, value)
                      .then(setReferrerResults)
                      .catch(() => setReferrerResults([]));
                  }}
                  onFocus={() => {
                    if (referrerSearch.trim()) setShowReferrerOptions(true);
                  }}
                />
                {showReferrerOptions && referrerSearch.trim() && referrerResults.length > 0 && (
                  <div
                    className="absolute z-10 mt-1 w-full bg-white border rounded-xl shadow-lg overflow-hidden"
                    style={{ maxHeight: "240px", overflowY: "auto" }}
                  >
                    {referrerResults.map((r, i) => (
                      <div
                        key={`${r.id}-${i}`}
                        className="px-4 py-2.5 cursor-pointer hover:bg-gray-50 text-sm"
                        style={{ borderBottom: "1px solid var(--line)" }}
                        onClick={() => {
                          update({ step2_referred_by: r.full_name, step2_refer_id: r.id });
                          setReferrerSearch("");
                          setShowReferrerOptions(false);
                        }}
                      >
                        <p className="font-medium">{r.full_name}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="glass rounded-2xl p-5 fade-in">
            <h2 className="text-lg font-bold mb-4">{I18N.locationTitle}</h2>
            <div className="space-y-4">
              <div>
                <label className="label block mb-1">{I18N.estado}</label>
                <select
                  className="field"
                  value={form.step2_estado}
                  onChange={(e) =>
                    update({ step2_estado: e.target.value, step2_municipio: "", step2_parroquia: "", step2_zoom_office: "" })
                  }
                >
                  <option value="">{I18N.estadoPh}</option>
                  {VENEZUELA.map((e) => (
                    <option key={e.nombre} value={e.nombre}>
                      {e.nombre}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label block mb-1">{I18N.municipio}</label>
                <select
                  className="field"
                  value={form.step2_municipio}
                  disabled={!form.step2_estado}
                  onChange={(e) =>
                    update({ step2_municipio: e.target.value, step2_parroquia: "" })
                  }
                >
                  <option value="">{I18N.municipioPh}</option>
                  {selectedEstado?.municipios.map((m) => (
                    <option key={m.nombre} value={m.nombre}>
                      {m.nombre}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label block mb-1">{I18N.parroquia}</label>
                <select
                  className="field"
                  value={form.step2_parroquia}
                  disabled={!form.step2_municipio}
                  onChange={(e) => update({ step2_parroquia: e.target.value })}
                >
                  <option value="">{I18N.parroquiaPh}</option>
                  {selectedMunicipio?.parroquias.map((p) => (
                    <option key={p.nombre} value={p.nombre}>
                      {p.nombre}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label block mb-2">{I18N.environmentType}</label>
                <div className="rounded-xl border p-4 text-sm" style={{ borderColor: "var(--line)", background: "rgba(255,255,255,0.7)" }}>
                  <p className="font-semibold">{I18N.domesticEnv}</p>
                  <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>La cuenta EmpowerLink de este proceso se registra únicamente para grabación en casa.</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="glass rounded-2xl p-5 fade-in">
            <h2 className="text-lg font-bold mb-1">{I18N.zoomOfficeTitle}</h2>
            <p className="text-sm mb-4" style={{ color: "var(--muted)" }}>
              {I18N.zoomOfficeInstruction}
            </p>

            <div className="grid grid-cols-2 gap-3 mb-4">
              <button
                type="button"
                onClick={() => {
                  setZoomOfficeMode("write");
                  update({ step2_zoom_office: "" });
                }}
                className={clsx(
                  "card-select text-center py-3 text-sm font-semibold",
                  zoomOfficeMode === "write" && "active"
                )}
              >
                ✍️ {I18N.zoomOfficeModeWrite}
              </button>
              <button
                type="button"
                onClick={() => {
                  setZoomOfficeMode("select");
                  update({ step2_zoom_office: "" });
                }}
                className={clsx(
                  "card-select text-center py-3 text-sm font-semibold",
                  zoomOfficeMode === "select" && "active"
                )}
              >
                📋 {I18N.zoomOfficeModeSelect}
              </button>
            </div>

            {zoomOfficeMode === "write" ? (
              <div ref={zoomOfficeRef} className="relative">
                <label className="label block mb-1">{I18N.zoomOfficeLabel}</label>
                <input
                  className="field"
                  placeholder={I18N.zoomOfficePh}
                  value={zoomOfficeSearch}
                  onChange={(e) => {
                    setZoomOfficeSearch(e.target.value);
                    setShowZoomOfficeOptions(true);
                  }}
                  onFocus={() => setShowZoomOfficeOptions(true)}
                />
                {showZoomOfficeOptions && zoomOfficeSearch && searchedZoomOffices.length > 0 && (
                  <div
                    className="absolute z-10 mt-1 w-full bg-white border rounded-xl shadow-lg overflow-hidden"
                    style={{ maxHeight: "240px", overflowY: "auto" }}
                  >
                    {searchedZoomOffices.map((o, i) => (
                      <div
                        key={`${o.nombre}-${i}`}
                        className="px-4 py-2.5 cursor-pointer hover:bg-gray-50 text-sm"
                        style={{ borderBottom: "1px solid var(--line)" }}
                        onClick={() => {
                          update({ step2_zoom_office: o.nombre });
                          setZoomOfficeSearch("");
                          setShowZoomOfficeOptions(false);
                        }}
                      >
                        <p className="font-medium">{o.nombre}</p>
                        <p className="text-xs" style={{ color: "var(--muted)" }}>
                          {o.ciudad}, {o.estado}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div>
                <label className="label block mb-1">{I18N.zoomOfficeSelectLabel}</label>
                <select
                  className="field"
                  value={form.step2_zoom_office}
                  onChange={(e) => update({ step2_zoom_office: e.target.value })}
                >
                  <option value="">{I18N.zoomOfficeSelectPh}</option>
                  {filteredZoomOffices.map((o, i) => (
                    <option key={`${o.nombre}-${i}`} value={o.nombre}>
                      {o.nombre} — {o.ciudad}, {o.estado}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {form.step2_zoom_office && (
                <div
                  className="mt-3 p-3 rounded-xl text-xs"
                  style={{
                    background: "rgba(183,156,255,0.12)",
                    border: "1px solid rgba(114,87,199,0.18)",
                    color: "var(--text)",
                  }}
                >
                  {(() => {
                    const office = filteredZoomOffices.find(
                      (o) => o.nombre === form.step2_zoom_office
                    );
                    if (!office) return null;
                    return (
                      <>
                        <p className="font-semibold">{office.nombre}</p>
                        <p style={{ color: "var(--muted)" }}>{office.direccion}</p>
                        <p style={{ color: "var(--muted)" }}>{office.ciudad}, {office.estado}</p>
                        <p style={{ color: "var(--muted)" }}>📞 {office.telefono}</p>
                      </>
                    );
                  })()}
                </div>
              )}

              <div className="space-y-3">
                <label className="flex items-start gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={form.step2_commitment_accepted}
                    onChange={(e) => update({ step2_commitment_accepted: e.target.checked })}
                    className="mt-1 h-4 w-4 accent-[#7257c7]"
                  />
                  <span>Confirmo que puedo cumplir el compromiso mínimo de 100 horas mensuales de grabación.</span>
                </label>
                <label className="flex items-start gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={form.step2_consent_accepted}
                    onChange={(e) => update({ step2_consent_accepted: e.target.checked })}
                    className="mt-1 h-4 w-4 accent-[#7257c7]"
                  />
                  <span>Acepto la Política de Tratamiento de Datos y autorizo el contacto por WhatsApp para coordinar mi participación.</span>
                </label>
                {/* El TERCER consentimiento. Va debajo del de WhatsApp, no junto al
                    de las 100 horas: los dos de arriba ya se leen como "lo que
                    acepto del proyecto" y este es lo que acepto del DIA A DIA, que
                    es lo que se revisa en el seguimiento. */}
                <label className="flex items-start gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={form.step2_checkin_accepted}
                    onChange={(e) => update({ step2_checkin_accepted: e.target.checked })}
                    className="mt-1 h-4 w-4 accent-[#7257c7]"
                  />
                  <span>
                    Entiendo que debo reportar diariamente a mi supervisor mis
                    check-ins y check-outs, así como cualquier incidencia que no
                    me permita cumplir con la meta diaria, y que la ausencia sin
                    justificación podría resultar en la terminación de mi
                    participación en el programa.
                  </span>
                </label>
              </div>
              <div className="mt-6 pt-4" style={{ borderTop: "1px solid var(--line)" }}>
              <h3 className="text-sm font-bold mb-2">{I18N.summaryTitle}</h3>
              <p className="text-xs mb-3" style={{ color: "var(--muted)" }}>
                {I18N.summarySubtitle}
              </p>
              <div className="space-y-1 text-sm">
                <p><span className="font-semibold">Nombre:</span> {form.step2_full_name}</p>
                <p><span className="font-semibold">Cédula:</span> {form.step2_id_number}</p>
                <p><span className="font-semibold">Teléfono:</span> {form.step2_whatsapp}</p>
                <p><span className="font-semibold">Ubicación:</span> {form.step2_parroquia}, {form.step2_municipio}, {form.step2_estado}</p>
                <p><span className="font-semibold">Correo:</span> {form.step2_email}</p>
                <p><span className="font-semibold">Fecha de nacimiento:</span> {form.step2_birth_date}</p>
                <p><span className="font-semibold">Dirección:</span> {form.step2_address}</p>
                <p><span className="font-semibold">Entorno:</span> Residencial</p>
                <p><span className="font-semibold">Oficina ZOOM:</span> {form.step2_zoom_office}</p>
              </div>
            </div>
          </div>
        )}

        {step === 6 && (
          <ContractStep
            vars={contractVars}
            read={contractRead}
            onReadChange={setContractRead}
            accepted={contractAccepted}
            onAcceptedChange={setContractAccepted}
            signature={contractSignature}
            onSignatureChange={setContractSignature}
            disabled={contractSigning}
          />
        )}

        {step === 6 && contractWarning && (
          <div
            className="mt-4 p-4 rounded-xl text-sm"
            style={{
              background: "rgba(199,119,0,0.12)",
              border: "1px solid rgba(199,119,0,0.3)",
              color: "var(--text)",
            }}
            role="alert"
          >
            {contractWarning}
          </div>
        )}

        {step === 6 && contractDone && (
          <div
            className="mt-4 p-3 rounded-xl text-xs flex items-start gap-2"
            style={{
              background: "rgba(22,163,107,0.1)",
              border: "1px solid rgba(22,163,107,0.24)",
            }}
          >
            <CheckCircle2 size={14} aria-hidden style={{ color: "var(--good)", flexShrink: 0, marginTop: 2 }} />
            <span>
              Contrato firmado y registrado con tu postulación. Si necesitas
              una copia, escríbele a tu reclutador.
            </span>
          </div>
        )}

        {step === 7 && (
          <div className="glass rounded-2xl p-5 fade-in">
            <h2 className="text-lg font-bold mb-1">{PAYMENT_COPY.title}</h2>
            <p className="text-sm mb-4" style={{ color: "var(--muted)" }}>
              {PAYMENT_COPY.intro}
            </p>

            <div className="mb-4">
              <PaymentRules />
            </div>

            {/* ------------------------------------------------- informacion antes de postular */}
            <div className="mb-5">
              <h3 className="text-sm font-bold mb-3">Información antes de postular</h3>
              <p className="text-sm mb-4" style={{ color: "var(--muted)" }}>
                Si quieres entender cómo funciona el entrenamiento de IA en ByP
                Solutions, este es el lugar indicado. No necesarias
                inscripción previa: solo tienes que entrar y ver el material.
              </p>

              <div className="likert-wrap mb-4">
                <label className="likert-label" htmlFor="like-rating">
                  ¿Qué tan interesado estás en capacitarte para entrenar IA?
                </label>
                <div className="likert-scale">
                  {Array.from({ length: 10 }, (_, i) => {
                    const value = i + 1;
                    return (
                      <div key={value} className="likert-group">
                        <button
                          type="button"
                          id={`like-${value}`}
                          aria-label={`Interesado ${value} de 10`}
                          aria-pressed={likeRating === value}
                          className={clsx(
                            "likert-btn",
                            likeRating === value && "selected",
                            likeRating !== value && "unselected"
                          )}
                          disabled={submitting}
                          onClick={() => setLikeRating(value)}
                        >
                          <span className="likert-value">{value}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
                {likeRating !== null && (
                  <div
                    className={`likert-feedback ${likeRating >= 7 ? "success" : "info"}`}
                    role="status"
                  >
                    <span className="feedback-icon">
                      {likeRating >= 7 ? "👍" : "🤔"}
                    </span>
                    <span>
                      {likeRating >= 7
                        ? "Gracias por tu interés. Siguiente paso: registra tu Binance ID."
                        : "No te preocupes. También puedes continuar sin responder esto y tus datos se guardan igual."}
                    </span>
                  </div>
                )}
              </div>

              <a
                href="https://bypsolutionsbpo.com/aitrainer/entrena-la-ia-hoy/"
                target="_blank"
                rel="noreferrer"
                className="info-link"
                onClick={() => {
                  setInfoLinkClicked(true);
                  setLikeRating(null);
                }}
              >
                <span className="link-icon" aria-hidden>
                  🔗
                </span>
                <span className="link-label">
                  ¿Quieres ver cómo funciona el entrenamiento de IA? Entra aquí
                </span>
                <span className="link-chevron" aria-hidden>
                  →
                </span>
              </a>
            </div>

            {form.step4_skip ? (
              <div
                className="p-4 rounded-2xl text-sm"
                style={{
                  background: "rgba(154,215,229,0.16)",
                  border: "1px solid rgba(8,121,143,0.2)",
                }}
              >
                <p className="font-semibold mb-1">Sin problema por ahora</p>
                <p style={{ color: "var(--muted)" }}>
                  {PAYMENT_COPY.skipHint} Podrás continuar con el registro sin
                  problema.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    update({ step4_skip: false });
                    setError(null);
                  }}
                  className="btn btn-ghost text-xs mt-3"
                >
                  Escribirlo ahora
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <BinanceIdField
                  id="binance-id-apply"
                  value={form.step4_binance_id}
                  onChange={(next) => {
                    update({ step4_binance_id: next });
                    if (error) setError(null);
                  }}
                />

                <label className="flex items-start gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={form.step4_binance_confirmed}
                    onChange={(e) => {
                      update({ step4_binance_confirmed: e.target.checked });
                      if (error) setError(null);
                    }}
                    className="mt-1 h-4 w-4 accent-[#7257c7]"
                  />
                  <span>{PAYMENT_COPY.confirmLabel}</span>
                </label>

                <div
                  className="pt-3"
                  style={{ borderTop: "1px solid var(--line)" }}
                >
                  <label className="flex items-start gap-3 text-sm">
                    <input
                      type="checkbox"
                      checked={form.step4_skip}
                      onChange={(e) => {
                        update({ step4_skip: e.target.checked });
                        if (error) setError(null);
                      }}
                      className="mt-1 h-4 w-4 accent-[#7257c7]"
                    />
                    <span>
                      <span className="font-semibold">{PAYMENT_COPY.skipLabel}</span>
                      <span
                        className="block text-xs mt-0.5"
                        style={{ color: "var(--muted)" }}
                      >
                        {PAYMENT_COPY.skipHint}
                      </span>
                    </span>
                  </label>
                </div>
              </div>
            )}
          </div>
        )}

        {step === "submitting" && (
          <div className="glass rounded-2xl p-8 text-center fade-in">
            {!registerError ? (
              <div className="flex flex-col items-center justify-center py-10">
                <div className="relative w-16 h-16 mb-6">
                  <div
                    className="absolute inset-0 rounded-full border-4"
                    style={{ borderColor: "rgba(114,87,199,0.15)" }}
                  />
                  <div
                    className="absolute inset-0 rounded-full border-4 border-transparent animate-spin"
                    style={{ borderTopColor: "#7257c7", borderRightColor: "#9ad7e5" }}
                  />
                </div>
                <h2 className="text-xl font-bold mb-2 grad-text">
                  Creando tu cuenta de EmpowerLink...
                </h2>
                <p className="text-sm" style={{ color: "var(--muted)" }}>
                  No cierres ni recargues esta pagina. Tarda unos segundos.
                </p>
                <div className="mt-6 w-full max-w-[240px]">
                  <div className="pbar">
                    <div className="pbar-fill" style={{ width: "100%" }} />
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center py-6">
                <div className="text-5xl mb-4">&#9888;&#65039;</div>
                <h2 className="text-xl font-bold mb-2">No pudimos crear tu cuenta</h2>
                <p className="text-sm mb-6" style={{ color: "var(--muted)" }}>
                  {registerError}
                </p>
                <div className="flex flex-col gap-2 w-full max-w-[320px]">
                  <button
                    className="btn btn-primary justify-center"
                    onClick={() => {
                      const id = applicationIdRef.current;
                      if (id) void registerEmpowerlink(id);
                    }}
                  >
                    Reintentar
                  </button>
                  <button
                    className="btn btn-ghost justify-center"
                    onClick={() => setStep(3)}
                  >
                    Corregir mis datos
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {step === "done" && (
          <div className="glass rounded-2xl p-8 text-center fade-in">
            <div className="text-5xl mb-4">{accountCreated ? "✅" : "⏳"}</div>
            <h2 className="text-xl font-bold mb-2">
              {accountCreated ? I18N.accountCreatedTitle : I18N.submittedTitle}
            </h2>
            <p className="text-sm mb-6" style={{ color: "var(--muted)" }}>
              {accountCreated
                ? emailSent
                  ? I18N.accountCreatedMsg
                  : I18N.emailPendingMsg
                : I18N.submittedMsg}
            </p>
            {paymentWarning && (
              <div
                className="p-4 rounded-2xl text-sm mb-5 text-left"
                style={{
                  background: "rgba(199,119,0,0.12)",
                  border: "1px solid rgba(199,119,0,0.3)",
                  color: "var(--text)",
                }}
                role="alert"
              >
                {paymentWarning}
              </div>
            )}

            {paymentSkipped && (
              <div
                className="p-4 rounded-2xl text-sm mb-5 text-left"
                style={{
                  background: "rgba(183,156,255,0.14)",
                  border: "1px solid rgba(114,87,199,0.22)",
                }}
              >
                <p className="font-semibold mb-1">Falta tu método de pago</p>
                <p className="mb-3" style={{ color: "var(--muted)" }}>
                  Tu reclutador te va a enviar un enlace para que registres tu
                  Binance ID. También puedes abrirlo ahora mismo:
                </p>
                <a
                  className="btn btn-ghost text-xs break-all"
                  href={PAYMENT_PORTAL_BASE}
                  target="_blank"
                  rel="noreferrer"
                  style={{ textDecoration: "none" }}
                >
                  {PAYMENT_PORTAL_BASE}
                </a>
              </div>
            )}

            {/*
              El portal SIEMPRE se ofrece, no solo cuando `accountCreated` es
              true. Antes el boton estaba atado a esa bandera, asi que un
              registro exitoso cuyo marcado de cuenta fallo (por ejemplo por un
              corte de red en `mark_empowerlink_account_created`) terminaba en
              una pantalla de celebracion sin ninguna salida: la persona se
              iba sin saber donde hacer el examen. La regla del proyecto es
              que todo registro exitoso termine en EmpowerLink, y esta pantalla
              es la ultima del camino: aunque nuestro marcado haya fallado, la
              cuenta en EmpowerLink si se creo, asi que el enlace es valido.
            */}
            <a
              className="btn btn-primary w-full justify-center"
              href={getValidRecruiterUrl(org.org)}
              target="_blank"
              rel="noreferrer"
              style={{ textDecoration: "none" }}
            >
              {I18N.portalEnter}
            </a>
          </div>
        )}

        {step === "portal" && (
          <div className="glass rounded-2xl p-8 text-center fade-in">
            <div className="text-5xl mb-4">🎓</div>
            <h2 className="text-xl font-bold mb-2">
              {portalName ? `${I18N.portalTitle.replace("!", `, ${portalName}!`)}` : I18N.portalTitle}
            </h2>
            <p className="text-sm mb-6" style={{ color: "var(--muted)" }}>
              {I18N.portalMsg}
            </p>

            <div
              className="p-4 rounded-2xl text-sm text-left mb-5"
              style={{
                background: "rgba(22,163,107,0.1)",
                border: "1px solid rgba(22,163,107,0.24)",
              }}
            >
              <p style={{ color: "var(--muted)" }}>{I18N.portalHint}</p>
            </div>

            <a
              className="btn btn-primary w-full justify-center"
              href={getValidRecruiterUrl(org.org)}
              target="_blank"
              rel="noreferrer"
              style={{ textDecoration: "none" }}
            >
              {I18N.portalEnter}
            </a>

            <p
              className="mt-5 text-xs"
              style={{ color: "var(--muted)", lineHeight: 1.6 }}
            >
              {I18N.portalHelp}
            </p>
          </div>
        )}

        {step === "closed" && (
          <div className="glass rounded-2xl p-8 text-center fade-in">
            <div className="text-5xl mb-4">⚠️</div>
            <h2 className="text-xl font-bold mb-2">{I18N.closedTitle}</h2>
            <p className="text-sm mb-6" style={{ color: "var(--muted)" }}>
              {I18N.closedMsg}
            </p>
          </div>
        )}

        {error && (
          <div
            ref={errorRef}
            className="mt-4 p-4 rounded-xl text-sm"
            style={{
              background: "rgba(192,38,78,0.12)",
              border: "1px solid rgba(192,38,78,0.3)",
              color: "var(--bad)",
            }}
          >
            {error}
          </div>
        )}

        {/*
          Los pasos 0 y 1 NO muestran este pie. Cada uno tiene su propio boton de
          ancho completo, que hace la consulta y despues avanza solo
          (AUTO_ADVANCE_MS). Con el pie aparte quedarian dos "Continuar" a la
          vista y no quedaria claro cual de los dos hace la consulta: el que
          no la hace deja al postulante saltandose la verificacion.

          El boton chico que si queda en el paso 0 y el 1 es la red de seguridad
          del auto-avance, no un segundo camino.
        */}
        {(step as number) >= 2 && (step as number) < totalSteps && (
          <div
            className="mt-8 pt-6 flex flex-col gap-3"
            style={{ borderTop: "1px solid var(--line)" }}
          >
            <div className="flex items-center justify-between gap-4">
              <button
                onClick={back}
                className="btn btn-ghost"
              >
                ← {I18N.back}
              </button>
              <span className="text-xs mono" style={{ color: "var(--muted)" }}>
                {I18N.step} {currentStepNum + 1} {I18N.of} {totalSteps}
              </span>
              <button
                onClick={next}
                disabled={submitting}
                className={clsx(
                  "btn btn-primary",
                  submitting && "opacity-60 pointer-events-none"
                )}
              >
                {submitting ? (
                  <span className="animate-spin">◌</span>
                ) : (
                  <>
                    {I18N.saveAndContinue} <ArrowRight size={16} />
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/*
          Boton discreto para volver a empezar. Va fuera de la tarjeta del paso
          y debajo del pie del wizard para que no compita con "Continuar": es
          una salida de emergencia ("me equivoque de cedula", "quiero
          empezar de cero"), no parte del flujo normal. El primer clic no
          borra nada: abre la confirmacion, y solo el segundo borra.
        */}
        {showReset && (
          <div className="reset-zone" ref={resetZoneRef}>
            {!confirmReset ? (
              <button
                type="button"
                className="reset-btn"
                onClick={() => {
                  // El aviso vive debajo del boton, al final de la tarjeta: en
                  // un celular puede quedar fuera de pantalla. Se trae a la
                  // vista para que la confirmacion no pase inadvertida.
                  setError(null);
                  setConfirmReset(true);
                  setTimeout(() => {
                    resetZoneRef.current?.scrollIntoView({
                      behavior: "smooth",
                      block: "nearest",
                    });
                  }, 60);
                }}
                disabled={resetBusy}
                title="Borra lo guardado en este dispositivo y vuelve al primer paso"
                aria-label="Restablecer formulario: borra lo guardado y vuelve al primer paso"
              >
                <RotateCcw size={13} aria-hidden />
                <span>{I18N.resetForm}</span>
              </button>
            ) : (
              <div
                className="reset-confirm"
                role="alertdialog"
                aria-modal="false"
                aria-labelledby="reset-confirm-title"
                aria-describedby="reset-confirm-body"
              >
                <div className="reset-confirm-head">
                  <span className="reset-confirm-icon" aria-hidden>
                    <RotateCcw size={14} />
                  </span>
                  <div>
                    <p id="reset-confirm-title" className="reset-confirm-title">
                      {I18N.resetConfirmTitle}
                    </p>
                    <p id="reset-confirm-body" className="reset-confirm-body">
                      {I18N.resetConfirmBody}
                    </p>
                  </div>
                </div>
                <div className="reset-confirm-actions">
                  <button
                    type="button"
                    className="reset-cancel"
                    onClick={() => setConfirmReset(false)}
                    autoFocus
                  >
                    {I18N.resetConfirmCancel}
                  </button>
                  <button
                    type="button"
                    className="reset-danger"
                    onClick={restablecerFormulario}
                    disabled={resetBusy}
                  >
                    {I18N.resetConfirmAction}
                  </button>
                </div>
              </div>
            )}
            {!confirmReset && (
              <p className="reset-hint">{I18N.resetFormHint}</p>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
