// ============================================================
// Tipos del flujo de onboarding (tareas, orden, credenciales)
// ============================================================

export type Entorno = "comercial" | "residencial";
export type Equipo = "iphone" | "samsung" | "pixel";
export type Verificacion = "verificado" | "no_verificable" | "bloqueado";
export type HeadmountChoice = "propio" | "comprar" | "comodato";
export type Paso = "cedula" | "email" | "device" | "details" | "entorno" | "popup" | "creando" | "headmount" | "comprar" | "comodato" | "revision";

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
  municipio?: string;
  parroquia?: string;
  telefono?: string;
}

export interface LeadDraft {
  nombre: string;
  email: string;
  nacionalidad: "V" | "E";
  cedula: string;
  telefono: string;
  fechaNacimiento: string; // yyyy-mm-dd
  referidoPor: string;
  equipo: Equipo;
  equipoVerificacion: Verificacion;
  entorno: Entorno;
  password: string; // solo en sesion, nunca se envia al navegador como estado final
  showPassword?: boolean;
  minuteEmail?: string;
  minutoCreado?: boolean;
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
  id: string;
  token: string;
  email: string;
  inviteUrl?: string;
  statusToken?: string;
  onRoster?: boolean;
  invitationComplete?: boolean;
}

export interface FieldMotionStatus {
  estado: string;
  en_roster?: boolean;
  invitation_status?: string | null;
  fieldmotion_status?: string | null;
  invited?: number | string | null;
  invite_complete?: boolean;
  checked_at?: string;
}

export interface MinuteResult {
  ok: boolean;
  status: "created" | "already_exists" | "error";
  email?: string;
  password?: string;
  note?: string;
  error?: string;
  retryable?: boolean;
}

export interface ResumeLead {
  id: string;
  token: string;
  nombre: string;
  email: string;
  paso?: string;
  entorno?: Entorno;
  nombre?: string;
  cedula?: string;
  nacionalidad?: "V" | "E";
  telefono?: string;
  fecha_nacimiento?: string;
  referido_por?: string;
  equipo?: Equipo;
  equipo_verificacion?: Verificacion;
  entorno?: Entorno;
  minute_email?: string;
  minute_password?: string;
  minute_created_at?: string;
  headmount_choice?: HeadmountChoice;
  headmount_order?: string;
  headmount_paid?: boolean;
  oficina?: Oficina;
  estado: Paso;
  creado_at: string;
}

export interface TaskCatalogProps {
  type: Entorno;
}

export type SandboxAPI = {
  start: (draft: Partial<LeadDraft>) => Promise<{ token: string; id: string }>;
  get: (token: string) => Promise<ResumeLead | null>;
  fieldmotionStart: (nombre: string, email: string) => Promise<InviteResult>;
  fieldmotionStatus: (token: string, externalId?: string) => Promise<FieldMotionStatus>;
  minuteCreate: (token: string, email: string, password: string, flow: string) => Promise<MinuteResult>;
  verifyOrder: (orderId: string, email: string) => Promise<{ verified: boolean; reason: string }>;
  submit: (draft: LeadDraft, token: string) => Promise<{ id: string }>;
  tasks: (type: Entorno) => Promise<Task[]>;
  referrers: () => Promise<Referrer[]>;
  reset: () => void;
};

export type API = SandboxAPI;
