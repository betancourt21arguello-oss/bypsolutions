import type { DeviceDetection, EquipoVeredicto, PhoneChoice, EquipoVerificacion } from "@/lib/device-check";
import type { Camino, HeadmountLab } from "@/lib/rules";
import type { PrioridadRuta, RangoHoras } from "@/lib/lab-3d-flow";
import type {
  ActividadId,
  DiasPorSemana,
  HogarOpcion,
  HorasPorDia,
  InternetOpcion,
} from "@/lib/survey-questions";

export type PasoLab =
  | "hero"
  | "gate"
  | "calibracion"
  | "encrucijada"
  | "compra"
  | "identidad"
  | "resultado";

export type GatePaso =
  | "equipo"
  | "equipo_error"
  | "edad"
  | "residencia"
  | "fibra"
  | "abierto"
  | "bloqueado";
export type CalPaso =
  | "horasDia"
  | "dias"
  | "ayudaFamiliar"
  | "headmount"
  | "actividades"
  | "experiencia"
  | "prioridad";

/** 1) cédula (CNE) · 2) correo (nuevo o reanudar) · 3) datos de contacto y cierre. */
export type IdentidadPaso = "cedula" | "correo" | "contacto";

export interface LabController {
  paso: PasoLab;
  setPaso: (paso: PasoLab) => void;
  gatePaso: GatePaso;
  setGatePaso: (paso: GatePaso) => void;
  calPaso: CalPaso;
  setCalPaso: (paso: CalPaso) => void;
  identidadPaso: IdentidadPaso;
  setIdentidadPaso: (paso: IdentidadPaso) => void;

  // Portal
  equipo: PhoneChoice | null;
  /** Detección real del dispositivo (plataforma y modelo), para la pista y el sub-step. */
  deteccion: DeviceDetection | null;
  elegirEquipo: (marca: PhoneChoice) => void;
  verificandoEquipo: boolean;
  equipoValidado: boolean;
  equipoVeredicto: EquipoVeredicto | null;
  equipoVerificacion: EquipoVerificacion | null;
  deviceError: string;
  verificarEquipo: () => Promise<void>;
  /** Sub-step de error: confirmar el equipo real detectado y reverificar. */
  confirmarEquipoDetectado: (marca: PhoneChoice) => void;
  /** Sub-step de error: volver a la lista de modelos. */
  volverAElegirEquipo: () => void;
  mayor18: boolean | null;
  responderEdad: (valor: boolean) => void;
  residenciaOpcion: string | null;
  elegirCiudad: (opcion: string) => void;
  internetOpcion: InternetOpcion | null;
  elegirInternet: (opcion: InternetOpcion) => void;
  bloqueoGatePaso: GatePaso | null;
  setBloqueoGatePaso: (valor: GatePaso | null) => void;

  // Perfil
  horasPorDia: HorasPorDia | null;
  setHorasPorDia: (valor: HorasPorDia) => void;
  diasPorSemana: DiasPorSemana | null;
  setDiasPorSemana: (valor: DiasPorSemana) => void;
  horasEstimadas: number;
  hogar: HogarOpcion | null;
  elegirAyudaFamiliar: (valor: HogarOpcion) => void;
  headmount: HeadmountLab | null;
  elegirHeadmount: (valor: HeadmountLab) => void;
  actividad: ActividadId | null;
  elegirActividad: (id: ActividadId) => void;
  flujoComercial: boolean;
  salirComercial: () => void;
  experienciaPrevia: boolean | null;
  responderExperiencia: (valor: boolean) => void;
  experienciaCorreo: string;
  setExperienciaCorreo: (valor: string) => void;
  experienciaOrg: string;
  setExperienciaOrg: (valor: string) => void;
  experienciaValida: boolean;
  continuarExperiencia: () => void;
  prioridad: PrioridadRuta | null;
  responderPrioridad: (valor: PrioridadRuta) => void;
  necesitaPrioridad: boolean;
  rango: RangoHoras | null;
  cuentas: 1 | "2-3" | null;
  cocinar: boolean | null;
  enfoque: Camino | null;
  avanzarCalibracion: () => void;
  retrocederCalibracion: () => void;

  // Estimación de ingresos (basada en horas reales que el candidato planea dedicar)
  horasEstimacion: number;
  setHorasEstimacion: (valor: number) => void;
  horasBonusEstimacion: number;
  setHorasBonusEstimacion: (valor: number) => void;

  // Compra
  codigoCompra: string;
  setCodigoCompra: (valor: string) => void;
  codigoVerificado: boolean;
  setCodigoVerificado: (valor: boolean) => void;
  verificandoCodigo: boolean;
  errorCodigo: string;
  validarCodigoCompra: () => Promise<void>;

  // Identidad (CNE + reanudación + contacto)
  nacionalidad: "V" | "E";
  setNacionalidad: (valor: "V" | "E") => void;
  numeroCedula: string;
  setNumeroCedula: (valor: string) => void;
  cedulaVerificada: boolean;
  nombreDesdePadron: boolean;
  verificandoCedula: boolean;
  errorCedula: string;
  verificarCedula: () => Promise<void>;
  modoIdentidad: "nuevo" | "reanudar";
  /** Correo y nombre recuperados de Supabase para el camino "reanudar". */
  reanudarEmail: string | null;
  reanudarNombre: string | null;
  correo: string;
  setCorreo: (valor: string) => void;
  verificandoCorreo: boolean;
  errorCorreo: string;
  continuarConCorreo: () => Promise<void>;
  volverACedula: () => void;
  /** Camino "reanudar": confirmar el correo guardado o cambiarlo. */
  correoEditando: boolean;
  editarCorreoReanudacion: () => void;
  cancelarCorreoEditando: () => void;
  confirmarCorreoGuardado: () => Promise<void>;
  cambiarCorreoYReanudar: () => Promise<void>;
  nombre: string;
  setNombre: (valor: string) => void;
  whatsapp: string;
  setWhatsapp: (valor: string) => void;
  ciudad: string;
  setCiudad: (valor: string) => void;
  fechaNacimiento: string;
  setFechaNacimiento: (valor: string) => void;
  password: string;
  setPassword: (valor: string) => void;
  confirmPassword: string;
  setConfirmPassword: (valor: string) => void;
  turnstileToken: string;
  setTurnstileToken: (valor: string) => void;
  turnstileReset: number;
  enviando: boolean;
  errorContacto: string;
  finalizarRegistro: () => Promise<void>;

  // Resultado y navegación
  leadId: string;
  firmaContrato: string | null;
  setFirmaContrato: (datosUrl: string | null) => void;
  contratoFirmado: boolean;
  camino: Camino | null;
  volver: () => void;
}
