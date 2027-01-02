"use client";

/**
 * Inicia · ByP Solutions · flujo de registro interactivo.
 * Una decisión por pantalla, escenas 3D integradas y verificación real:
 *   - Equipo: detectEquipo() + verificarSeleccion() sobre el dispositivo real.
 *   - Identidad: /cedula-ve (CNE) + onboarding-progreso (estado_cedula, iniciar, buscar).
 *   - Cierre: cuenta de captura, validación de código de compra, contrato y lead.
 * La pantalla "Inicializar Unidad" (hero) queda oculta: el registro empieza
 * directamente en Acceso (¿Con qué celular vas a grabar?). La landing de inicio
 * vive en la portada y lleva aquí al hacer click en "Iniciar postulación".
 * Sin simulaciones ni datos de ejemplo.
 */
import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { captureAttribution, loadAttribution, mergeAttribution } from "@/lib/attribution";
import { fullNameFromCedulaVE, validateCedulaVE } from "@/lib/cedula-ve";
import {
  choiceDetectado,
  construirRegistro,
  detectEquipo,
  fraseChoice,
  mensajeBloqueo,
  pistaEquipo,
  tituloBloqueo,
  verificarSeleccion,
} from "@/lib/device-check";
import type { DeviceDetection, EquipoVeredicto, PhoneChoice } from "@/lib/device-check";
import { contratoConDatos, hashContratoFirmado } from "@/lib/firma-contrato";
import { DUPLICATE_FIELD_MESSAGE } from "@/lib/lead-errors";
import { horasDeRango, necesitaPrioridad, veredictoGate } from "@/lib/lab-3d-flow";
import type { PrioridadRuta } from "@/lib/lab-3d-flow";
import { caminoIdentidad, destinoReanudacion, type EstadoCedula } from "@/lib/identidad-flow";
import { sendCapiEvent, trackPixel } from "@/lib/meta-pixel";
import {
  asegurarCuenta,
  buscarProgreso,
  cambiarEmailRegistro,
  caminoInicia,
  confirmarCompraHeadmount,
  crearCuentaMinute,
  datosCedula,
  estadoCedula,
  finalizarRegistro,
  guardarPasoRegistro,
  iniciarRegistro,
  iniciarSesionMinute,
  obtenerRegistro,
} from "@/lib/onboarding-api";
import { codigoHeadmountValido, normalizarCodigoHeadmount } from "@/lib/rules";
import type { HeadmountLab } from "@/lib/rules";
import { checkQuizDuplicatesClient, insertAitrainerLeadClient } from "@/lib/supabase-client";
import type { AitrainerClientRow } from "@/lib/supabase-client";
import { conexionSuficiente, nivelConexion, tipoEscena } from "@/lib/lab-scene";
import {
  derivarCocinar,
  derivarCuentas,
  derivarFibra,
  derivarResidencia,
  DIAS_POR_SEMANA,
  enfoqueDeActividad,
  esActividadComercial,
  estimarHorasMes,
  ETIQUETA_RANGO,
  HORAS_POR_DIA,
  OPCION_FUERA,
  rangoDesdeRutina,
} from "@/lib/survey-questions";
import type { ActividadId, DiasPorSemana, HogarOpcion, HorasPorDia, InternetOpcion } from "@/lib/survey-questions";
import { avatarInicial, modeloRobot, type RobotAvatarState } from "@/lib/robot-appearance";
import HeroBlueprint from "./hero-blueprint";
import SceneStage from "./scene-stage";
import SceneVideo, { VIDEO_HEADMOUNT, VIDEO_TAREAS } from "./scene-video";
import { TURNSTILE_ENABLED, Turnstile } from "./turnstile";
import {
  CalibrationPanel,
  caminoResuelto,
  ComercialPanel,
  CrossroadsPanel,
  GatePanel,
  IdentityPanel,
  PurchasePanel,
  ResultadoPanel,
} from "./lab-panels";
import type { CalPaso, GatePaso, IdentidadPaso, LabController, PasoLab } from "./lab-types";

type Capacidad = { listo: boolean; usar3d: boolean };
const CAP_INICIAL: Capacidad = { listo: false, usar3d: false };
let capCliente: Capacidad | null = null;
const sinSuscripcion = () => () => {};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** ¿La fecha (YYYY-MM-DD) corresponde a alguien de 18 años o más? */
function mayorDeEdad(fecha: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
  const [y, m, d] = fecha.split("-").map(Number);
  const nacimiento = new Date(y, m - 1, d);
  const limite = new Date();
  limite.setFullYear(limite.getFullYear() - 18);
  return nacimiento <= limite;
}
const CLAVE_REQUISITOS = [
  { id: "largo", texto: "Mínimo 8 caracteres", cumple: (p: string) => p.length >= 8 },
  { id: "mayuscula", texto: "Una letra mayúscula (A-Z)", cumple: (p: string) => /[A-Z]/.test(p) },
  { id: "minuscula", texto: "Una letra minúscula (a-z)", cumple: (p: string) => /[a-z]/.test(p) },
  { id: "numero", texto: "Un número (0-9)", cumple: (p: string) => /\d/.test(p) },
  { id: "sin_espacios", texto: "Sin espacios", cumple: (p: string) => !/\s/.test(p) },
];

const generarUuid = (): string => {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  const b = new Uint8Array(16);
  c.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};
const FUNNEL_ENDPOINT = `${process.env.NEXT_PUBLIC_SUPABASE_URL || ""}/functions/v1/inicia-funnel`;
const STORAGE_KEY = "inicia_registro_sesion_v1";

function leerCapacidadCliente(): Capacidad {
  if (capCliente) return capCliente;
  try {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const nav = navigator as Navigator & { deviceMemory?: number };
    const memoria = typeof nav.deviceMemory === "number" ? nav.deviceMemory : 8;
    const nucleos = typeof navigator.hardwareConcurrency === "number" ? navigator.hardwareConcurrency : 8;
    const gamaBaja = memoria <= 2 || nucleos <= 2;
    const canvas = document.createElement("canvas");
    const webgl = Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
    capCliente = { listo: true, usar3d: webgl && !reduce && !gamaBaja };
  } catch {
    capCliente = { listo: true, usar3d: false };
  }
  return capCliente;
}

function funnelSessionId(): string {
  const nuevo = (): string => {
    const c = globalThis.crypto;
    if (c && typeof c.randomUUID === "function") return c.randomUUID();
    const b = new Uint8Array(16);
    c.getRandomValues(b);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  };
  try {
    const guardado = sessionStorage.getItem("inicia_sid");
    if (guardado && /^[0-9a-f-]{36}$/i.test(guardado)) return guardado;
    const id = nuevo();
    sessionStorage.setItem("inicia_sid", id);
    return id;
  } catch {
    return nuevo();
  }
}

function registrarPaso(paso: number, camino: string | null) {
  if (typeof window === "undefined") return;
  fetch(FUNNEL_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    keepalive: true,
    body: JSON.stringify({ session_id: funnelSessionId(), paso, camino: camino ? camino.toLowerCase() : null }),
  }).catch(() => undefined);
}

const ORDEN_CAL: readonly CalPaso[] = [
  "horasDia",
  "dias",
  "ayudaFamiliar",
  "headmount",
  "actividades",
  "experiencia",
  "prioridad",
];

const ORDEN_MISION: readonly PasoLab[] = ["gate", "calibracion", "encrucijada", "compra", "identidad", "resultado"];

const NOMBRE_PASO: Record<PasoLab, string> = {
  hero: "Inicio",
  gate: "Acceso",
  calibracion: "Tu perfil",
  encrucijada: "Tu ruta",
  compra: "Equipamiento",
  identidad: "Identidad",
  resultado: "Registro enviado",
};

export default function LabFlow({
  pantallaInicial = "gate",
  onVolver,
}: {
  pantallaInicial?: PasoLab;
  onVolver?: () => void;
} = {}) {
  const cap = useSyncExternalStore(sinSuscripcion, leerCapacidadCliente, () => CAP_INICIAL);
  const usar3d = cap.usar3d;

  const irAlInicio = () => {
    if (onVolver) return onVolver();
    if (typeof window !== "undefined") {
      window.location.assign(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/`);
    }
  };

  const [paso, setPaso] = useState<PasoLab>(pantallaInicial);
  const [gatePaso, setGatePaso] = useState<GatePaso>("equipo");
  const [calPaso, setCalPaso] = useState<CalPaso>("horasDia");
  const [identidadPaso, setIdentidadPaso] = useState<IdentidadPaso>("cedula");

  // Portal
  const [equipo, setEquipo] = useState<PhoneChoice | null>(null);
  const [verificacionEquipo, setVerificacionEquipo] = useState<EquipoVeredicto | null>(null);
  const [deteccion, setDeteccion] = useState<DeviceDetection | null>(null);
  const [verificandoEquipo, setVerificandoEquipo] = useState(false);
  const [deviceError, setDeviceError] = useState("");
  const equipoTimer = useRef<number | null>(null);
  const ciudadTimer = useRef<number | null>(null);
  const [mayor18, setMayor18] = useState<boolean | null>(null);
  const [residenciaOpcion, setResidenciaOpcion] = useState<string | null>(null);
  const [internetOpcion, setInternetOpcion] = useState<InternetOpcion | null>(null);
  const [bloqueoGatePaso, setBloqueoGatePaso] = useState<GatePaso | null>(null);

  // Perfil
  const [horasDia, setHorasDia] = useState<HorasPorDia | null>(null);
  const [dias, setDias] = useState<DiasPorSemana | null>(null);
  const [hogar, setHogar] = useState<HogarOpcion | null>(null);
  const [headmount, setHeadmount] = useState<HeadmountLab | null>(null);
  const [actividad, setActividad] = useState<ActividadId | null>(null);
  const [flujoComercial, setFlujoComercial] = useState(false);
  const [experienciaPrevia, setExperienciaPrevia] = useState<boolean | null>(null);
  const [experienciaCorreo, setExperienciaCorreo] = useState("");
  const [experienciaOrg, setExperienciaOrg] = useState("");
  const [prioridad, setPrioridad] = useState<PrioridadRuta | null>(null);

  // Estimación de ingresos (horas que el candidato planea dedicar)
  const [horasEstimacion, setHorasEstimacion] = useState(40);
  const [horasBonusEstimacion, setHorasBonusEstimacion] = useState(0);

  // Compra e identidad
  const [codigoCompra, setCodigoCompra] = useState("");
  const [codigoVerificado, setCodigoVerificado] = useState(false);
  const [verificandoCodigo, setVerificandoCodigo] = useState(false);
  const [errorCodigo, setErrorCodigo] = useState("");
  const [onbToken, setOnbToken] = useState("");
  const [nacionalidad, setNacionalidad] = useState<"V" | "E">("V");
  const [numeroCedula, setNumeroCedula] = useState("");
  const [cedulaVerificada, setCedulaVerificada] = useState(false);
  const [nombreDesdePadron, setNombreDesdePadron] = useState(false);
  const [verificandoCedula, setVerificandoCedula] = useState(false);
  const [errorCedula, setErrorCedula] = useState("");
  const [modoIdentidad, setModoIdentidad] = useState<"nuevo" | "reanudar">("nuevo");
  const [reanudarEmail, setReanudarEmail] = useState<string | null>(null);
  const [reanudarNombre, setReanudarNombre] = useState<string | null>(null);
  const [correoEditando, setCorreoEditando] = useState(false);
  const [correo, setCorreo] = useState("");
  const [verificandoCorreo, setVerificandoCorreo] = useState(false);
  const [errorCorreo, setErrorCorreo] = useState("");
  const [nombre, setNombre] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [ciudad, setCiudad] = useState("");
  const [fechaNacimiento, setFechaNacimiento] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [enviando, setEnviando] = useState(false);
  const [errorContacto, setErrorContacto] = useState("");
  const [leadId, setLeadId] = useState("");
  const [firmaContrato, setFirmaContrato] = useState<string | null>(null);
  const contratoFirmado = firmaContrato !== null;

  // Derivaciones canónicas
  const residencia = useMemo(() => derivarResidencia(residenciaOpcion), [residenciaOpcion]);
  const fibraOptica = useMemo(() => derivarFibra(internetOpcion), [internetOpcion]);
  const horasEstimadas = useMemo(() => estimarHorasMes(horasDia, dias), [horasDia, dias]);
  const rango = useMemo(() => rangoDesdeRutina(horasDia, dias), [horasDia, dias]);
  const cuentas = useMemo(() => derivarCuentas(hogar), [hogar]);
  const cocinar = useMemo(() => derivarCocinar(actividad), [actividad]);
  const enfoque = useMemo(() => enfoqueDeActividad(actividad), [actividad]);
  const experienciaValida = EMAIL_RE.test(experienciaCorreo.trim()) && experienciaOrg.trim().length >= 3;

  const gateResult = useMemo(
    () =>
      veredictoGate({
        equipo,
        verificacionEquipo,
        mayor18,
        viveVenezuela: residencia.viveVenezuela,
        fibraOptica,
      }),
    [equipo, verificacionEquipo, mayor18, residencia.viveVenezuela, fibraOptica],
  );

  const prioridadRequerida = useMemo(
    () =>
      necesitaPrioridad({
        headmount,
        horas: rango ? horasDeRango(rango) : 0,
        cuentas,
        cocinar,
        experienciaPrevia,
        enfoque,
      }),
    [headmount, rango, cuentas, cocinar, experienciaPrevia, enfoque],
  );

  const camino = useMemo(
    () =>
      caminoResuelto({
        headmount,
        rango,
        cocinar,
        cuentas,
        experienciaPrevia,
        prioridad,
        horasPorDia: horasDia,
        diasPorSemana: dias,
        enfoque,
      }),
    [headmount, rango, cocinar, cuentas, experienciaPrevia, prioridad, horasDia, dias, enfoque],
  );

  const equipoValidado = verificacionEquipo?.veredicto === "ok";
  const chipValidado = equipoValidado && equipo !== null;

  // Guarda el progreso no sensible en la sesión para no perder respuestas al recargar.
  useEffect(() => {
    if (paso === "hero" || paso === "resultado") return;
    try {
      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          paso,
          gatePaso,
          calPaso,
          identidadPaso,
          equipo,
          verificacionEquipo,
          deteccion,
          mayor18,
          residenciaOpcion,
          internetOpcion,
          bloqueoGatePaso,
          horasDia,
          dias,
          hogar,
          headmount,
          actividad,
          flujoComercial,
          experienciaPrevia,
          experienciaCorreo,
          experienciaOrg,
          prioridad,
          horasEstimacion,
          horasBonusEstimacion,
          codigoCompra,
          codigoVerificado,
          onbToken,
          nacionalidad,
          numeroCedula,
          cedulaVerificada,
          nombreDesdePadron,
          modoIdentidad,
          reanudarEmail,
          reanudarNombre,
          correo,
          nombre,
          whatsapp,
          ciudad,
          fechaNacimiento,
          leadId,
        }),
      );
    } catch {
      /* sessionStorage no disponible */
    }
  }, [
    paso, gatePaso, calPaso, identidadPaso, equipo, verificacionEquipo, deteccion, mayor18,
    residenciaOpcion, internetOpcion, bloqueoGatePaso, horasDia, dias, hogar, headmount,
    actividad, flujoComercial, experienciaPrevia, experienciaCorreo, experienciaOrg, prioridad,
    horasEstimacion, horasBonusEstimacion, codigoCompra, codigoVerificado, onbToken,
    nacionalidad, numeroCedula, cedulaVerificada, nombreDesdePadron, modoIdentidad, reanudarEmail,
    reanudarNombre, correo, nombre, whatsapp, ciudad, fechaNacimiento, leadId,
  ]);

  useEffect(() => {
    const search = window.location.search;
    captureAttribution(search, document.referrer);
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const s = JSON.parse(raw) as Record<string, unknown>;
      const set = <T,>(key: string, fn: (v: T) => void) => {
        if (s[key] !== undefined) fn(s[key] as T);
      };
      set("paso", setPaso);
      set("gatePaso", setGatePaso);
      set("calPaso", setCalPaso);
      set("identidadPaso", setIdentidadPaso);
      set("equipo", setEquipo);
      set("verificacionEquipo", setVerificacionEquipo);
      set("deteccion", setDeteccion);
      set("mayor18", setMayor18);
      set("residenciaOpcion", setResidenciaOpcion);
      set("internetOpcion", setInternetOpcion);
      set("bloqueoGatePaso", setBloqueoGatePaso);
      set("horasDia", setHorasDia);
      set("dias", setDias);
      set("hogar", setHogar);
      set("headmount", setHeadmount);
      set("actividad", setActividad);
      set("flujoComercial", setFlujoComercial);
      set("experienciaPrevia", setExperienciaPrevia);
      set("experienciaCorreo", setExperienciaCorreo);
      set("experienciaOrg", setExperienciaOrg);
      set("prioridad", setPrioridad);
      set("horasEstimacion", setHorasEstimacion);
      set("horasBonusEstimacion", setHorasBonusEstimacion);
      set("codigoCompra", setCodigoCompra);
      set("codigoVerificado", setCodigoVerificado);
      set("onbToken", setOnbToken);
      set("nacionalidad", setNacionalidad);
      set("numeroCedula", setNumeroCedula);
      set("cedulaVerificada", setCedulaVerificada);
      set("nombreDesdePadron", setNombreDesdePadron);
      set("modoIdentidad", setModoIdentidad);
      set("reanudarEmail", setReanudarEmail);
      set("reanudarNombre", setReanudarNombre);
      set("correo", setCorreo);
      set("nombre", setNombre);
      set("whatsapp", setWhatsapp);
      set("ciudad", setCiudad);
      set("fechaNacimiento", setFechaNacimiento);
      set("leadId", setLeadId);
    } catch {
      sessionStorage.removeItem(STORAGE_KEY);
    }
  }, []);

  // Embudo de conversión (no bloquea el flujo).
  useEffect(() => {
    if (paso === "hero") return;
    const idx = ORDEN_MISION.indexOf(paso === "resultado" ? "identidad" : paso);
    registrarPaso(Math.min(4, Math.max(0, idx)), camino);
  }, [paso, camino]);

  // Detección previa del equipo: habilita la pista "Parece que estás en un
  // iPhone…" antes de que exista cualquier error, para que el candidato toque
  // la opción correcta y la verificación pase a la primera.
  useEffect(() => {
    if (paso !== "gate" || gatePaso !== "equipo" || deteccion) return;
    let vivo = true;
    detectEquipo()
      .then((det) => {
        if (vivo) setDeteccion(det);
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [paso, gatePaso, deteccion]);

  // Los avances automáticos no deben quedar pendientes al salir del flujo.
  useEffect(
    () => () => {
      if (equipoTimer.current) window.clearTimeout(equipoTimer.current);
      if (ciudadTimer.current) window.clearTimeout(ciudadTimer.current);
    },
    [],
  );

  const avatar: RobotAvatarState = useMemo(() => {
    const base = avatarInicial();
    if (paso === "hero") return base;
    const enResultado = paso === "resultado";
    const revelar = paso === "encrucijada" || paso === "compra" || enResultado;
    return {
      ...base,
      dispositivo: equipo,
      anillosGate: gateResult.anillos,
      portalActivo: gateResult.estado === "ok",
      gateFallido: gatePaso === "bloqueado",
      rangoHoras: rango,
      cuentas,
      headmount,
      cocinar,
      experienciaPrevia,
      prioridad,
      camino: revelar ? camino : null,
      headmountValidado: codigoVerificado,
      contratoFirmado,
      selloActivacion: enResultado,
      chipValidado,
      terminosAceptados: mayor18,
      firmaContrato,
      ciudadElegida: residenciaOpcion !== null && residenciaOpcion !== OPCION_FUERA,
      ciudadNombre: residenciaOpcion,
      actividad,
      comercial: flujoComercial,
      experienciaValidada: experienciaPrevia === true && experienciaValida,
    };
  }, [
    paso, gateResult, gatePaso, equipo, rango, cuentas, headmount, cocinar, experienciaPrevia,
    prioridad, camino, codigoVerificado, contratoFirmado, chipValidado, mayor18, residenciaOpcion,
    firmaContrato, actividad, experienciaValida, flujoComercial,
  ]);

  const escenaTipo = tipoEscena({ paso, gatePaso });
  const nivel = Math.max(nivelConexion(internetOpcion), internetOpcion ? 0.02 : 0);
  const sceneModel = useMemo(() => modeloRobot(avatar, usar3d, escenaTipo, nivel), [avatar, usar3d, escenaTipo, nivel]);

  /* ------------------------------- Portal ------------------------------- */

  /** Tocar una opción ya dispara la verificación: no hay botón de "insertar chip". */
  const elegirEquipo = (marca: PhoneChoice) => {
    setEquipo(marca);
    setVerificacionEquipo(null);
    setDeviceError("");
    if (equipoTimer.current) window.clearTimeout(equipoTimer.current);
    equipoTimer.current = window.setTimeout(() => {
      equipoTimer.current = null;
      void verificarEquipo(marca);
    }, 350);
  };

  const verificarEquipo = async (marca: PhoneChoice | null = null) => {
    const objetivo = marca ?? equipo;
    if (!objetivo) return;
    setVerificandoEquipo(true);
    setDeviceError("");
    try {
      const det = await detectEquipo();
      const res = verificarSeleccion(objetivo, det);
      setDeteccion(det);
      setVerificacionEquipo(res);
      if (res.veredicto === "ok") {
        window.setTimeout(() => setGatePaso("edad"), 700);
      } else {
        setDeviceError(mensajeBloqueo(objetivo, res));
        // El error abre un sub-step con opciones, no un mensaje suelto.
        setGatePaso("equipo_error");
      }
    } catch {
      setDeviceError(
        "No pudimos leer las características de este dispositivo. Abre el enlace desde tu celular compatible e inténtalo de nuevo.",
      );
      setGatePaso("equipo_error");
    } finally {
      setVerificandoEquipo(false);
    }
  };

  /** Sub-step de error: confirmar el equipo real detectado y reverificar. */
  const confirmarEquipoDetectado = (marca: PhoneChoice) => {
    setGatePaso("equipo");
    setDeviceError("");
    setVerificacionEquipo(null);
    setEquipo(marca);
    if (equipoTimer.current) window.clearTimeout(equipoTimer.current);
    equipoTimer.current = window.setTimeout(() => {
      equipoTimer.current = null;
      void verificarEquipo(marca);
    }, 350);
  };

  /** Sub-step de error: volver a la lista de modelos. */
  const volverAElegirEquipo = () => {
    setGatePaso("equipo");
    setDeviceError("");
    setVerificacionEquipo(null);
  };

  const responderEdad = (valor: boolean) => {
    setMayor18(valor);
    if (!valor) {
      setBloqueoGatePaso("edad");
      window.setTimeout(() => setGatePaso("bloqueado"), 350);
      return;
    }
    window.setTimeout(() => setGatePaso("residencia"), 400);
  };

  const elegirCiudad = (opcion: string) => {
    setResidenciaOpcion(opcion);
    const derivada = derivarResidencia(opcion);
    if (derivada.ciudad) setCiudad(derivada.ciudad);
    else if (opcion === "Otra ciudad de Venezuela") setCiudad("");
    if (ciudadTimer.current) window.clearTimeout(ciudadTimer.current);
    if (derivada.viveVenezuela === false) {
      setBloqueoGatePaso("residencia");
      ciudadTimer.current = window.setTimeout(() => {
        ciudadTimer.current = null;
        setGatePaso("bloqueado");
      }, 350);
      return;
    }
    // Avance automático con ~1.4 s de espera: alcanza a verse la animación del
    // pin cayendo en el mapa antes de pasar a la conexión.
    ciudadTimer.current = window.setTimeout(() => {
      ciudadTimer.current = null;
      setGatePaso("fibra");
    }, 1400);
  };

  const elegirInternet = (opcion: InternetOpcion) => {
    setInternetOpcion(opcion);
    if (!conexionSuficiente(opcion)) {
      setBloqueoGatePaso("fibra");
      window.setTimeout(() => setGatePaso("bloqueado"), 700);
      return;
    }
    window.setTimeout(() => setGatePaso("abierto"), 700);
  };

  /* ------------------------------ Perfil ------------------------------ */

  const revelarRuta = () => {
    setHorasEstimacion(horasEstimadas || (rango ? horasDeRango(rango) : 40));
    setPaso("encrucijada");
  };

  const irASiguientePerfil = (desde: CalPaso) => {
    const siguiente = ORDEN_CAL[ORDEN_CAL.indexOf(desde) + 1];
    if (!siguiente) return;
    if (siguiente === "prioridad" && !prioridadRequerida) {
      revelarRuta();
      return;
    }
    setCalPaso(siguiente);
  };

  const retrocederCalibracion = () => {
    const indice = ORDEN_CAL.indexOf(calPaso);
    if (indice <= 0) return;
    let anterior = ORDEN_CAL[indice - 1];
    if (anterior === "prioridad" && !prioridadRequerida) {
      const previo = ORDEN_CAL[indice - 2];
      if (!previo) return;
      anterior = previo;
    }
    setCalPaso(anterior);
  };

  const seleccionarHorasDia = (valor: HorasPorDia) => {
    setHorasDia(valor);
    setCalPaso("dias");
  };

  const seleccionarDias = (valor: DiasPorSemana) => {
    setDias(valor);
    setHorasEstimacion(estimarHorasMes(horasDia, valor) || 40);
    setCalPaso("ayudaFamiliar");
  };

  const elegirAyudaFamiliar = (valor: HogarOpcion) => {
    setHogar(valor);
    setCalPaso("headmount");
  };

  const elegirHeadmount = (valor: HeadmountLab) => {
    setHeadmount(valor);
    setCalPaso("actividades");
  };

  const elegirActividad = (id: ActividadId) => {
    setActividad(id);
    if (esActividadComercial(id)) {
      setFlujoComercial(true);
      return;
    }
    setCalPaso("experiencia");
  };

  const salirComercial = () => {
    setFlujoComercial(false);
    setActividad(null);
  };

  const avanzarTrasExperiencia = (exp: boolean) => {
    const requierePrioridad = necesitaPrioridad({
      headmount,
      horas: rango ? horasDeRango(rango) : 0,
      cuentas,
      cocinar,
      experienciaPrevia: exp,
      enfoque,
    });
    if (requierePrioridad) setCalPaso("prioridad");
    else revelarRuta();
  };

  const responderExperiencia = (valor: boolean) => {
    setExperienciaPrevia(valor);
    if (!valor) avanzarTrasExperiencia(false);
  };

  const continuarExperiencia = () => {
    if (experienciaValida) avanzarTrasExperiencia(true);
  };

  const responderPrioridad = (valor: PrioridadRuta) => {
    setPrioridad(valor);
    revelarRuta();
  };

  /* ---------------------------- Compra ---------------------------- */

  const validarCodigoCompra = useCallback(async () => {
    const normalizado = normalizarCodigoHeadmount(codigoCompra);
    setCodigoCompra(normalizado);
    setErrorCodigo("");
    if (!codigoHeadmountValido(normalizado)) {
      setErrorCodigo("El código debe tener 4 caracteres, un guion y 4 caracteres hexadecimales.");
      return;
    }
    if (!onbToken) {
      setErrorCodigo("Confirma tu cédula y correo para poder validar el código.");
      return;
    }
    setVerificandoCodigo(true);
    try {
      const res = await confirmarCompraHeadmount(onbToken, normalizado);
      if (!res.ok) {
        setErrorCodigo(
          res.reason === "demasiados_intentos"
            ? "Alcanzaste el límite de intentos. Contacta a ByP para recibir ayuda."
            : "El código no es válido o ya fue usado. Revisa el código impreso en el paquete.",
        );
        setCodigoVerificado(false);
        return;
      }
      setCodigoVerificado(true);
    } catch {
      setErrorCodigo("No pudimos validar el código ahora. Intenta nuevamente.");
    } finally {
      setVerificandoCodigo(false);
    }
  }, [codigoCompra, onbToken]);

  /* ------------------- Identidad · CNE y reanudación ------------------- */

  /**
   * Cédula → camino. Lo decide un solo dato: lo que Supabase tiene para esta
   * cédula. El padrón (CNE) solo aporta el nombre del saludo y nunca bloquea.
   */
  const verificarCedula = async () => {
    const digitos = numeroCedula.replace(/\D/g, "").slice(0, 8);
    setNumeroCedula(digitos);
    setErrorCedula("");
    if (digitos.length < 6) {
      setErrorCedula("Escribe entre 6 y 8 dígitos.");
      return;
    }
    setVerificandoCedula(true);
    try {
      let estado: EstadoCedula = null;
      let guardado: { email: string; nombre: string } | null = null;
      try {
        const datos = await datosCedula(digitos);
        estado = datos.estado ?? null;
        if (datos.email) guardado = { email: String(datos.email), nombre: String(datos.nombre ?? "") };
      } catch {
        // Función antigua (sin `datos_cedula`): se cae en el estado simple.
        estado = await estadoCedula(digitos).catch(() => null);
      }

      if (estado === "finalizado") {
        setErrorCedula(
          "Tu solicitud ya fue enviada. Un reclutador te contactará por WhatsApp. Si necesitas ayuda, escríbenos.",
        );
        return;
      }

      // Padrón (CNE) a través del proxy server-side: el nombre del saludo.
      let nombrePadron = "";
      try {
        const res = await validateCedulaVE(nacionalidad, digitos);
        if (res.success && res.data) nombrePadron = fullNameFromCedulaVE(res.data);
      } catch {
        nombrePadron = "";
      }

      setCedulaVerificada(true);
      setIdentidadPaso("correo");

      if (caminoIdentidad(estado) === "reanudar") {
        setModoIdentidad("reanudar");
        setCorreoEditando(false);
        setReanudarEmail(guardado?.email ?? null);
        setReanudarNombre(guardado?.nombre || nombrePadron || null);
        setNombre(guardado?.nombre || nombrePadron);
        setNombreDesdePadron(Boolean(nombrePadron));
        return;
      }

      setModoIdentidad("nuevo");
      setReanudarEmail(null);
      setReanudarNombre(null);
      setNombre(nombrePadron);
      setNombreDesdePadron(Boolean(nombrePadron));
    } finally {
      setVerificandoCedula(false);
    }
  };

  /**
   * Restaura lo que haya en Supabase y retoma solo desde lo que falta.
   * `email` es el correo con el que se confirmó la sesión (puede ser uno nuevo).
   */
  const aplicarReanudacion = async (token: string, email: string) => {
    const lead = await obtenerRegistro(token);
    if (!lead) throw new Error("No encontramos tu registro. Intenta nuevamente.");
    setOnbToken(token);
    setErrorCorreo("");
    setCorreoEditando(false);
    const nombreDb = String(lead.nombre ?? "");
    setNombre(nombreDb);
    setNombreDesdePadron(Boolean(nombreDb));
    setCorreo(email || String(lead.email ?? ""));
    setWhatsapp(String(lead.telefono ?? ""));
    setFechaNacimiento(String(lead.fecha_nacimiento ?? ""));
    const choiceDb = lead.headmount_choice as string | null;
    // headmount_choice solo se escribe al finalizar; en un registro en
    // progreso normalmente es null.
    const choice: HeadmountLab | null =
      choiceDb === "comprar" ? "compra" : choiceDb === "propio" || choiceDb === "comodato" ? choiceDb : null;
    const codigoDb = String(lead.headmount_codigo ?? "");
    if (codigoDb) {
      setCodigoCompra(codigoDb);
      setCodigoVerificado(true);
    }
    // Equipo guardado: se restaura y se reverifica en ESTA sesión.
    let equipoDb: PhoneChoice | null = null;
    let equipoVerificado = false;
    if (lead.equipo === "iphone" || lead.equipo === "samsung" || lead.equipo === "pixel") {
      equipoDb = lead.equipo;
      setEquipo(equipoDb);
      try {
        const det = await detectEquipo();
        setDeteccion(det);
        const res = verificarSeleccion(equipoDb, det);
        setVerificacionEquipo(res);
        equipoVerificado = res.veredicto === "ok";
        if (!equipoVerificado) setDeviceError(mensajeBloqueo(equipoDb, res));
      } catch {
        /* sin detección: el gate la vuelve a pedir */
      }
    }
    const fechaGuardada = String(lead.fecha_nacimiento ?? "");
    const mayor18 = mayorDeEdad(fechaGuardada);
    if (mayor18) setMayor18(true);

    const destino = destinoReanudacion({
      headmountChoice: choice,
      equipo: equipoDb,
      equipoVerificado,
      mayor18,
    });
    if (destino.paso === "identidad") {
      if (choice) setHeadmount(choice);
      setIdentidadPaso("contacto");
      setPaso("identidad");
      return;
    }
    setGatePaso(destino.gatePaso);
    setPaso("gate");
  };

  /** Camino "reanudar": usar el correo que ya estaba guardado. */
  const confirmarCorreoGuardado = async () => {
    const email = reanudarEmail?.trim().toLowerCase() || correo.trim().toLowerCase();
    setErrorCorreo("");
    if (!EMAIL_RE.test(email)) {
      setErrorCorreo("Escribe el correo que usaste al empezar tu registro.");
      return;
    }
    setVerificandoCorreo(true);
    try {
      const sesion = await buscarProgreso(numeroCedula, email);
      await aplicarReanudacion(sesion.token, email);
    } catch (e) {
      setErrorCorreo(e instanceof Error ? e.message : "No pudimos reanudar tu registro. Intenta nuevamente.");
    } finally {
      setVerificandoCorreo(false);
    }
  };

  /** Camino "reanudar": usar otro correo (actualiza el correo del registro). */
  const cambiarCorreoYReanudar = async () => {
    const email = correo.trim().toLowerCase();
    setErrorCorreo("");
    if (!EMAIL_RE.test(email)) {
      setErrorCorreo("Escribe un correo válido, por ejemplo nombre@correo.com");
      return;
    }
    if (!reanudarEmail) {
      // Sin correo guardado no hay sesión que actualizar: se busca directo.
      await confirmarCorreoGuardado();
      return;
    }
    setVerificandoCorreo(true);
    try {
      const sesion = await buscarProgreso(numeroCedula, reanudarEmail);
      try {
        await cambiarEmailRegistro(sesion.token, email);
      } catch (e) {
        const mensaje = e instanceof Error ? e.message : "";
        throw new Error(
          /acción inválida|invalid action/i.test(mensaje)
            ? "No pudimos cambiar el correo de tu registro. Usa el correo con el que empezaste o contacta a ByP."
            : mensaje || "No pudimos cambiar tu correo. Intenta nuevamente.",
        );
      }
      await aplicarReanudacion(sesion.token, email);
    } catch (e) {
      setErrorCorreo(e instanceof Error ? e.message : "No pudimos cambiar tu correo. Intenta nuevamente.");
    } finally {
      setVerificandoCorreo(false);
    }
  };

  const continuarConCorreo = async () => {
    const email = correo.trim().toLowerCase();
    setErrorCorreo("");
    if (!EMAIL_RE.test(email)) {
      setErrorCorreo(
        modoIdentidad === "reanudar"
          ? "Escribe el correo que usaste al empezar tu registro."
          : "Escribe un correo válido, por ejemplo nombre@correo.com",
      );
      return;
    }
    setVerificandoCorreo(true);
    try {
      if (modoIdentidad === "reanudar") {
        const sesion = await buscarProgreso(numeroCedula, email);
        await aplicarReanudacion(sesion.token, email);
        return;
      }
      if (nombre.trim().length < 3) {
        setErrorCorreo("Escribe tu nombre completo.");
        return;
      }
      const res = await iniciarRegistro({
        nombre: nombre.trim(),
        email,
        cedula: numeroCedula,
        nacionalidad,
      });
      setOnbToken(res.token);
      setCorreo(email);
      setIdentidadPaso("contacto");
    } catch (e) {
      setErrorCorreo(e instanceof Error ? e.message : "No pudimos guardar tu avance. Intenta nuevamente.");
    } finally {
      setVerificandoCorreo(false);
    }
  };

  const editarCorreoReanudacion = () => {
    setErrorCorreo("");
    setCorreo("");
    setCorreoEditando(true);
  };

  const cancelarCorreoEditando = () => {
    setErrorCorreo("");
    setCorreoEditando(false);
  };

  const volverACedula = () => {
    setErrorCorreo("");
    setIdentidadPaso("cedula");
    setCorreoEditando(false);
    setReanudarEmail(null);
    setReanudarNombre(null);
  };

  /* ------------------------- Cierre y envío ------------------------- */

  const enviarRegistro = async () => {
    setErrorContacto("");
    const nombreLimpio = nombre.trim();
    const correoLimpio = correo.trim().toLowerCase();
    const whatsappDigitos = whatsapp.replace(/\D/g, "");
    const claveOk = CLAVE_REQUISITOS.every((r) => r.cumple(password));
    const fechaOk = mayorDeEdad(fechaNacimiento);

    if (nombreLimpio.length < 3) return setErrorContacto("Escribe tu nombre completo.");
    if (!EMAIL_RE.test(correoLimpio)) return setErrorContacto("Revisa tu correo electrónico.");
    if (whatsappDigitos.length < 10 || whatsappDigitos.length > 15)
      return setErrorContacto("Escribe tu WhatsApp con código de país (por ejemplo +58 412 0000000).");
    if (ciudad.trim().length < 2) return setErrorContacto("Escribe la ciudad donde vives.");
    if (!fechaOk) return setErrorContacto("Debes tener 18 años o más.");
    if (!claveOk) return setErrorContacto("La contraseña no cumple los requisitos.");
    if (password !== confirmPassword) return setErrorContacto("Las contraseñas no coinciden.");
    if (TURNSTILE_ENABLED && !turnstileToken) return setErrorContacto("Completa la verificación anti-bots.");
    if (headmount === "comodato" && !contratoFirmado)
      return setErrorContacto("Firma el contrato de comodato para continuar.");
    if (headmount === "compra" && !codigoVerificado)
      return setErrorContacto("Valida el código impreso en el paquete de tu headmount.");
    if (!onbToken) return setErrorContacto("Tu sesión de registro no está disponible. Vuelve a verificar tu cédula.");

    setEnviando(true);
    try {
      const idNumber = `${nacionalidad}${numeroCedula}`.toUpperCase();
      const dup = await checkQuizDuplicatesClient({ email: correoLimpio, idNumber, whatsapp: whatsapp.trim() });
      if (dup && (dup.email || dup.idNumber || dup.whatsapp)) {
        const campos = (["email", "idNumber", "whatsapp"] as const).filter((k) => dup[k]);
        setErrorContacto(campos.map((c) => DUPLICATE_FIELD_MESSAGE[c]).join(" "));
        setTurnstileToken("");
        setTurnstileReset((n) => n + 1);
        return;
      }

      // Lead del formulario: mismo mecanismo que el cuestionario (?v=1), insert
      // directo a Supabase desde el navegador. Es la fuente de las filas de
      // formulario_aitrainer; no depende de una clave Turnstile.
      const flow = camino === "OVERCLOCK" ? "commercial" : "residential";
      const leadIdLocal = leadId || generarUuid();
      const atrib = mergeAttribution(loadAttribution(), captureAttribution(window.location.search, document.referrer));
      const horasDiaNumero = HORAS_POR_DIA.find((h) => h.id === horasDia)?.horas ?? null;
      const diasNumero = DIAS_POR_SEMANA.find((d) => d.id === dias)?.dias ?? null;
      const fila: AitrainerClientRow = {
        id: leadIdLocal,
        nombre: nombreLimpio,
        whatsapp: whatsapp.trim(),
        email: correoLimpio,
        id_number: idNumber,
        dispositivo: equipo ?? null,
        confirmo_venezuela: true,
        confirmo_fibra: true,
        confirmo_headmount: true,
        confirmo_calidad: true,
        confirmo_sin_caras: true,
        confirmo_compromiso_horas: true,
        horas_dia: horasDiaNumero,
        dias_por_semana: diasNumero,
        horas_mes: horasEstimacion,
        actividades: actividad,
        respuestas_quiz: {
          sistema: "inicia-lab",
          equipo: equipo,
          equipo_verificacion: verificacionEquipo?.verificacion ?? null,
          vive_venezuela: true,
          fibra_optica: true,
          nacionalidad,
          horas_dia: horasDia,
          dias_por_semana: dias,
          horas_mes: horasEstimacion,
          horas_bonus: camino === "STRIKER" ? Math.min(horasBonusEstimacion, horasEstimacion) : null,
          camino,
          headmount,
          experiencia_previa: experienciaPrevia,
          experiencia_correo: experienciaPrevia ? experienciaCorreo : null,
          experiencia_org: experienciaPrevia ? experienciaOrg : null,
          ciudad,
        },
        experiencia_minute: experienciaPrevia,
        experiencia_verificada: experienciaPrevia === true && experienciaValida,
        utm_source: atrib?.utm_source ?? null,
        utm_medium: atrib?.utm_medium ?? null,
        utm_campaign: atrib?.utm_campaign ?? null,
        utm_content: atrib?.utm_content ?? null,
        utm_term: atrib?.utm_term ?? null,
        fbclid: atrib?.fbclid ?? null,
        fbc: atrib?.fbc ?? null,
        fbp: atrib?.fbp ?? null,
        referrer: atrib?.referrer ?? (document.referrer || null),
        landing_url: atrib?.landing_url ?? window.location.href,
        origen: "inicia-lab",
        created_at: new Date().toISOString(),
      };
      const leadRes = await insertAitrainerLeadClient(fila);
      if (!leadRes.ok) {
        if (!leadRes.skipped && leadRes.conflict?.length) {
          const campos = leadRes.conflict;
          setErrorContacto(campos.map((c) => DUPLICATE_FIELD_MESSAGE[c]).join(" "));
        } else {
          setErrorContacto("No pudimos guardar tu registro. Intenta nuevamente.");
        }
        setTurnstileToken("");
        setTurnstileReset((n) => n + 1);
        return;
      }
      const leadCreado = leadRes.id ?? leadIdLocal;

      // El camino se guarda en el lead: es la fuente de verdad del boton
      // "Firmar contrato" de la app y de la organizacion de Minute.
      const caminoMin = caminoInicia(camino);
      await guardarPasoRegistro(onbToken, "details", {
        nombre: nombreLimpio,
        telefono: whatsapp.trim(),
        fechaNacimiento,
        minutePassword: password,
        equipo: equipo ?? undefined,
        equipoVerificacion: verificacionEquipo?.verificacion ?? undefined,
        entorno: flow,
        camino: caminoMin ?? undefined,
      });

      let cuenta = await crearCuentaMinute(onbToken, correoLimpio, password, { camino: caminoMin });
      if (!cuenta.ok) cuenta = await iniciarSesionMinute(onbToken, correoLimpio, password, { camino: caminoMin });
      if (!cuenta.ok) {
        setErrorContacto(
          `No pudimos crear tu cuenta de captura (tu registro ya quedó guardado). Escríbenos a ByP para recibir ayuda. Detalle: ${cuenta.error ?? "desconocido"}`,
        );
        return;
      }

      const contratoFirmadoDatos =
        headmount === "comodato" && firmaContrato
          ? await hashContratoFirmado({
              comodatario: contratoConDatos({
                nombre: nombreLimpio,
                nacionalidad,
                numeroCedula,
                ciudad: ciudad.trim(),
              }).comodatario,
              firmaDataUrl: firmaContrato,
            })
          : null;

      const headmountChoice = headmount === "compra" ? "comprar" : (headmount ?? "propio");
      const cierre = await finalizarRegistro(onbToken, {
        headmountChoice,
        contratoHash: contratoFirmadoDatos?.hash ?? null,
        contratoFirmadoAt: contratoFirmadoDatos?.firmadoAt ?? null,
      });
      setLeadId(leadCreado || cierre.id);

      // Cierre zero-touch reforzado: con el registro ya enviado (estado real) el
      // backend garantiza el alta de Minute y la organizacion del camino. Si el
      // alta del paso anterior fallo por Minute caido, esta llamada la completa;
      // si quedo en la org residencial, la realinea. No bloquea el resultado.
      if (caminoMin) {
        void asegurarCuenta(onbToken).catch(() => undefined);
      }

      setPassword("");
      setConfirmPassword("");
      try {
        sessionStorage.removeItem(STORAGE_KEY);
      } catch {
        /* ignore */
      }
      // Meta Pixel + Conversions API con el mismo eventID (fire-and-forget).
      const leadEventId = generarUuid();
      trackPixel(
        "Lead",
        {
          content_name: camino ? `Inicia · ${camino}` : "Inicia",
          currency: "USD",
        },
        { eventID: leadEventId },
      );
      sendCapiEvent({
        leadId: leadCreado || cierre.id,
        eventName: "Lead",
        eventId: leadEventId,
        eventSourceUrl: window.location.href,
      });
      setPaso("resultado");
    } catch (e) {
      setErrorContacto(e instanceof Error ? e.message : "No pudimos enviar tu registro. Intenta de nuevo.");
      setTurnstileToken("");
      setTurnstileReset((n) => n + 1);
    } finally {
      setEnviando(false);
    }
  };

  const volver = () => {
    if (paso === "hero") return;
    if (paso === "gate") {
      if (gatePaso === "equipo_error") {
        setGatePaso("equipo");
        setDeviceError("");
        setVerificacionEquipo(null);
      } else if (gatePaso === "bloqueado") {
        setGatePaso(bloqueoGatePaso ?? "equipo");
        setBloqueoGatePaso(null);
      } else if (gatePaso === "abierto") setGatePaso("fibra");
      else if (gatePaso === "fibra") setGatePaso("residencia");
      else if (gatePaso === "residencia") setGatePaso("edad");
      else if (gatePaso === "edad") setGatePaso("equipo");
      else irAlInicio();
    } else if (paso === "calibracion") {
      if (flujoComercial) {
        setFlujoComercial(false);
        setActividad(null);
      } else if (calPaso === "horasDia") setPaso("gate");
      else retrocederCalibracion();
    } else if (paso === "encrucijada") {
      setPaso("calibracion");
      setCalPaso(prioridadRequerida ? "prioridad" : "experiencia");
    } else if (paso === "compra") setPaso("encrucijada");
    else if (paso === "identidad") {
      if (identidadPaso === "contacto") setIdentidadPaso("correo");
      else if (identidadPaso === "correo") volverACedula();
      else setPaso(headmount === "compra" ? "compra" : "encrucijada");
    } else if (paso === "resultado") {
      irAlInicio();
    }
  };

  const controller: LabController = {
    paso, setPaso, gatePaso, setGatePaso, calPaso, setCalPaso, identidadPaso, setIdentidadPaso,
    equipo, deteccion, elegirEquipo, verificandoEquipo, equipoValidado, equipoVeredicto: verificacionEquipo,
    equipoVerificacion: construirRegistroSafe(deteccion, equipo, verificacionEquipo),
    deviceError, verificarEquipo, confirmarEquipoDetectado, volverAElegirEquipo,
    mayor18, responderEdad, residenciaOpcion, elegirCiudad, internetOpcion, elegirInternet,
    bloqueoGatePaso, setBloqueoGatePaso,
    horasPorDia: horasDia, setHorasPorDia: seleccionarHorasDia,
    diasPorSemana: dias, setDiasPorSemana: seleccionarDias,
    horasEstimadas, hogar, elegirAyudaFamiliar,
    headmount, elegirHeadmount,
    actividad, elegirActividad, flujoComercial, salirComercial,
    experienciaPrevia, responderExperiencia,
    experienciaCorreo, setExperienciaCorreo, experienciaOrg, setExperienciaOrg,
    experienciaValida, continuarExperiencia,
    prioridad, responderPrioridad, necesitaPrioridad: prioridadRequerida,
    rango, cuentas, cocinar, enfoque,
    avanzarCalibracion: () => irASiguientePerfil(calPaso), retrocederCalibracion,
    horasEstimacion, setHorasEstimacion, horasBonusEstimacion, setHorasBonusEstimacion,
    codigoCompra,
    setCodigoCompra: (v) => { setCodigoCompra(v); setErrorCodigo(""); setCodigoVerificado(false); },
    codigoVerificado, setCodigoVerificado, verificandoCodigo, errorCodigo, validarCodigoCompra,
    nacionalidad, setNacionalidad, numeroCedula, setNumeroCedula,
    cedulaVerificada, nombreDesdePadron, verificandoCedula, errorCedula, verificarCedula,
    modoIdentidad, reanudarEmail, reanudarNombre, correo, setCorreo, verificandoCorreo, errorCorreo,
    continuarConCorreo, volverACedula, correoEditando, editarCorreoReanudacion, cancelarCorreoEditando,
    confirmarCorreoGuardado, cambiarCorreoYReanudar,
    nombre, setNombre, whatsapp, setWhatsapp, ciudad, setCiudad,
    fechaNacimiento, setFechaNacimiento, password, setPassword,
    confirmPassword, setConfirmPassword,
    turnstileToken, setTurnstileToken, turnstileReset,
    enviando, errorContacto, finalizarRegistro: enviarRegistro,
    leadId, firmaContrato, setFirmaContrato, contratoFirmado,
    camino, volver,
  };

  /* -------------------------------- escenas -------------------------------- */

  const pista = paso === "gate" && gatePaso === "equipo" && deteccion ? pistaEquipo(deteccion) : null;

  let escena: React.ReactNode;
  let sceneLabel: string | undefined;

  if (paso === "gate" && gatePaso === "abierto") {
    escena = <SceneVideo src={VIDEO_TAREAS} autoPlay label="Ejemplos de tareas grabadas en primera persona" />;
    sceneLabel = "así se ven las tareas";
  } else if (paso === "calibracion" && calPaso === "headmount") {
    escena = <SceneVideo src={VIDEO_HEADMOUNT} autoPlay label="Cómo se usa el headmount" />;
    sceneLabel = "cómo se usa";
  } else {
    escena = <SceneStage model={sceneModel} usar3d={usar3d} />;
    sceneLabel =
      escenaTipo === "chip"
        ? chipValidado ? "chip verificado" : "insertar chip"
        : escenaTipo === "terminos"
          ? "acuerdo del programa"
          : escenaTipo === "mapa"
            ? "mapa de Venezuela"
            : escenaTipo === "medidor"
              ? "midiendo conexión"
              : flujoComercial
                ? "variante comercial"
                : paso === "resultado"
                  ? "unidad activada"
                  : `acceso ${gateResult.anillos}/4`;
  }

  const indiceMision = ORDEN_MISION.indexOf(paso === "resultado" ? "identidad" : paso);

  return (
    <>
      {paso === "hero" ? (
        <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6 sm:max-w-3xl lg:max-w-5xl lg:px-8">
          <header className="flex items-center gap-3">
            <Image
              src={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/brand/logo.png`}
              alt="ByP Solutions"
              width={52}
              height={36}
              unoptimized
              priority
              className="h-9 w-auto shrink-0 object-contain"
            />
            <div>
              <p className="text-[0.88rem] font-semibold leading-tight text-[var(--tinta)]">Inicia · ByP Solutions</p>
              <p className="text-[0.74rem] leading-tight text-[var(--tinta-tenue)]">Registro de postulación</p>
            </div>
          </header>

          <div className="grid flex-1 items-center gap-8 py-8 lg:grid-cols-2 lg:gap-12">
            <div>
              <p className="text-[0.78rem] font-medium uppercase tracking-[0.12em] text-[var(--azul)]">
                Trabajo remoto · Entrenamiento para IA
              </p>
              <h1 className="mt-3 text-[2.1rem] font-semibold leading-[1.1] tracking-[-0.02em] text-[var(--tinta)] sm:text-[2.7rem] lg:text-[3.1rem]">
                Inicializar Unidad
              </h1>
              <p className="mt-4 max-w-md text-[0.98rem] leading-relaxed text-[var(--tinta-suave)]">
                Responde unas preguntas cortas sobre tu día a día, verifica tu equipo y tu identidad, y descubre qué
                ruta de trabajo encaja contigo.
              </p>
              <ul className="mt-6 space-y-2.5">
                {[
                  "Verificación real de tu celular y tu cédula",
                  "Tres rutas de trabajo según tu ritmo y experiencia",
                  "Tu avance queda guardado para continuar donde lo dejaste",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-[0.9rem] text-[var(--tinta-suave)]">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--azul-borde)]" />
                    {item}
                  </li>
                ))}
              </ul>
              <div className="mt-8 max-w-xs">
                <button type="button" className="btn-primary" onClick={() => setPaso("gate")}>
                  INICIAR REGISTRO
                </button>
              </div>
            </div>
            <div className="order-first lg:order-none">
              <HeroBlueprint />
            </div>
          </div>

          <footer className="border-t border-[var(--borde-suave)] pt-4 text-[0.74rem] text-[var(--tinta-tenue)]">
            ByP Solutions · Inicia
          </footer>
        </main>
      ) : (
        <main className="mx-auto w-full max-w-md px-4 pb-[max(5rem,env(safe-area-inset-bottom))] pt-3 sm:max-w-xl lg:max-w-2xl">
          <div className="top-bar -mx-4 mb-4 px-4 py-2.5 sm:-mx-6 sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={volver}
                disabled={paso === "resultado"}
                aria-label="Volver al paso anterior"
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[var(--borde)] bg-white text-[var(--tinta-suave)] disabled:opacity-40"
              >
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M15 18l-6-6 6-6" />
                </svg>
              </button>
              <Image
                src={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/brand/logo.png`}
                alt="ByP Solutions"
                width={36}
                height={25}
                unoptimized
                className="h-6 w-auto shrink-0 object-contain"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[0.9rem] font-semibold leading-tight text-[var(--tinta)]">
                  {flujoComercial ? "Variante comercial" : NOMBRE_PASO[paso]}
                </p>
                <div className="mt-1.5 flex gap-1" aria-hidden="true">
                  {ORDEN_MISION.map((etapa, i) => (
                    <span
                      key={etapa}
                      className={`h-1 flex-1 rounded-full ${i <= indiceMision ? "bg-[var(--azul)]" : "bg-[var(--borde)]"}`}
                    />
                  ))}
                </div>
              </div>
              {paso === "resultado" ? <TurnstileSpacer /> : null}
            </div>
          </div>

          <div>
            {paso === "gate" && <GatePanel l={controller} escena={escena} sceneLabel={sceneLabel} />}
            {paso === "calibracion" && flujoComercial && <ComercialPanel l={controller} escena={escena} sceneLabel={sceneLabel} />}
            {paso === "calibracion" && !flujoComercial && <CalibrationPanel l={controller} escena={escena} sceneLabel={sceneLabel} />}
            {paso === "encrucijada" && camino && <CrossroadsPanel l={controller} camino={camino} escena={escena} sceneLabel={sceneLabel} />}
            {paso === "compra" && <PurchasePanel l={controller} escena={escena} sceneLabel={sceneLabel} />}
            {paso === "identidad" && <IdentityPanel l={controller} escena={escena} sceneLabel={sceneLabel} />}
            {paso === "resultado" && camino && <ResultadoPanel l={controller} camino={camino} escena={escena} sceneLabel={sceneLabel} />}
            {pista && (
              <p className="mt-3 rounded-xl border border-[var(--borde)] bg-white px-3.5 py-2.5 text-[0.83rem] text-[var(--tinta-suave)]">
                {pista}
              </p>
            )}
          </div>

          <p className="sr-only" aria-live="polite">
            {paso === "gate" ? gateResult.motivo : ""}
            {paso === "encrucijada" && camino ? `Tu ruta es ${camino}.` : ""}
            {paso === "resultado" ? "Registro enviado correctamente." : ""}
          </p>
        </main>
      )}
    </>
  );
}

function TurnstileSpacer() {
  return <span className="w-12 shrink-0" aria-hidden="true" />;
}

/** Registro de verificación del equipo solo cuando existe una detección real. */
function construirRegistroSafe(
  det: DeviceDetection | null,
  equipo: PhoneChoice | null,
  veredicto: EquipoVeredicto | null,
) {
  if (!det || !equipo || !veredicto || veredicto.veredicto !== "ok") return null;
  return construirRegistro(det, equipo, veredicto.verificacion);
}
