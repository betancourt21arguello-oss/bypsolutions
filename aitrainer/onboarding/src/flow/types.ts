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
  creado_at: string;
}

export interface API {
  start: (draft: LeadDraft) => Promise<{ token: string; id: string }>;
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
