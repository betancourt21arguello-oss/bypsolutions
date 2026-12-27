// ============================================================
// Tipos del flujo de onboarding
// ============================================================

export type Entorno = "comercial" | "residencial";
export type Equipo = "iphone" | "samsung" | "pixel";
export type Verificacion = "verificado" | "no_verificable" | "bloqueado";
export type HeadmountChoice = "propio" | "comprar" | "comodato";
export type Paso =
  | "cedula" | "email" | "device" | "details" | "entorno"
  | "popup" | "creando" | "headmount" | "comprar" | "comodato" | "revision";

/** Datos del formulario que se guardan en cada paso (para reanudar). */
export interface LeadProgress {
  nombre: string;
  telefono: string;
  fechaNacimiento: string;
  referidoPor: string;
  equipo: Equipo;
  equipoVerificacion: Verificacion;
  entorno: Entorno;
}

export interface Task {
  id: string;
  name: string;
  description: string;
  category: string;
}

export interface Referrer {
  email: string;
  nombre: string;
}

export interface Oficina {
  oficina: string;
  ciudad: string;
  estado: string;
  direccion?: string;
  telefono?: string;
  municipio?: string;
  parroquia?: string;
}

export interface LeadDraft {
  nombre: string;
  email: string;
  nacionalidad: "V" | "E";
  cedula: string;
  nombreDesdePadron?: boolean;
  telefono: string;
  fechaNacimiento: string; // yyyy-mm-dd
  referidoPor: string;
  equipo: Equipo;
  equipoVerificacion: Verificacion;
  entorno: Entorno;
  headmountChoice?: HeadmountChoice;
  headmountOrder?: string;
  headmountPaid?: boolean;
  orderVerified?: boolean;
  office?: Oficina;
  contratoHash?: string;
  contratoFirmadoAt?: string;
  paso: Paso;
  updatedAt: string;
}

export interface InviteResult {
  externalId: string;
  statusToken: string;
  inviteUrl?: string;
  estado?: string;
  invitationComplete?: boolean;
}

export interface FieldMotionStatus {
  estado: string;
  invitationComplete: boolean;
}

export interface MinuteResult {
  ok: boolean;
  status?: string;
  email?: string;
  password?: string;
  note?: string;
  error?: string;
}

export interface ResumeLead {
  id: string;
  token: string;
  nombre: string;
  email: string;
  cedula: string;
  nacionalidad: "V" | "E";
  telefono: string;
  fecha_nacimiento: string | null;
  referido_por: string | null;
  equipo: Equipo;
  equipo_verificacion: Verificacion;
  entorno: Entorno;
  minute_email: string | null;
  minute_password: string | null;
  minute_created_at: string | null;
  headmount_choice: HeadmountChoice | null;
  headmount_order: string | null;
  headmount_paid: boolean | null;
  oficina: Oficina | null;
  estado: Paso | string;
  paso: Paso | string;
  creado_at: string;
}

export interface API {
  /** Crea el registro al terminar el paso de correo, o reanuda el que ya existe. */
  iniciar: (datos: { nombre: string; email: string; cedula: string; nacionalidad: "V" | "E" }) => Promise<{ token: string; paso: string; estado: string }>;
  /** Guarda el avance de un paso para poder reanudarlo. */
  guardarPaso: (token: string, paso: string, datos: Partial<LeadProgress>) => Promise<void>;
  /** Busca un registro en curso por cedula + correo. Lanza error con el motivo si no se puede. */
  buscarProgreso: (cedula: string, email: string) => Promise<{ token: string; paso: string; estado: string }>;
  /** Estado de una cedula: "en_progreso", "finalizado" o null si no tiene registro. */
  estadoCedula: (cedula: string) => Promise<"en_progreso" | "finalizado" | null>;
  get: (token: string) => Promise<ResumeLead | null>;
  fieldmotionStart: (nombre: string, email: string) => Promise<InviteResult>;
  fieldmotionStatus: (statusToken: string, externalId: string) => Promise<FieldMotionStatus>;
  minuteCreate: (token: string, email: string, password: string, flow: string) => Promise<MinuteResult>;
  /** Cuenta de Minute existente: inicia sesión y agrega la organización a esa misma cuenta. */
  minuteLogin: (token: string, email: string, password: string, flow: string) => Promise<MinuteResult>;
  /** Envía el correo de Minute para restablecer la clave. */
  minuteResetPassword: (token: string, email: string) => Promise<MinuteResult>;
  /** Activa el headmount con el codigo impreso (uso unico). */
  activarHeadmount: (token: string, codigo: string) => Promise<{ ok: boolean; reason: string; codigo?: string }>;
  submit: (draft: LeadDraft, token: string) => Promise<{ id: string }>;
  tasks: (type: Entorno) => Promise<Task[]>;
  referrers: () => Promise<Referrer[]>;
  reset: () => void;
}
