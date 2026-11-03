import type { CedulaNacionalidad } from "../apply/types";

export type { CedulaNacionalidad };

export type EnvironmentType = "domestic" | "commercial";

export interface FormState {
  // Paso 0: cedula
  step0_cedula_nacionalidad: CedulaNacionalidad;
  step0_cedula: string;

  // Paso 1: reclutador (solo lectura, viene del enlace)
  recruiter_id: string | null;
  reclutador_alias: string;
  supervisor: string;

  // Paso 2: email
  step1_email: string;

  // Paso 3: dispositivo
  step0_accepted: boolean;
  step0_phone_model: string;
  step0_device_brand: "" | "iphone" | "samsung" | "pixel";
  step0_device_verification: "" | "verificado" | "no_verificable" | "bloqueado";
  step0_detected_model: string;
  step0_device_platform: string;
  step0_device_source: string;

  // Paso 4: datos personales
  full_name: string;
  whatsapp: string;
  birth_date: string;
  adult_confirmed: boolean;
  address: string;

  // Paso 5: ubicacion
  estado: string;
  municipio: string;
  parroquia: string;
  environment_type: EnvironmentType;
  business_name: string;

  // Paso 6: headmount
  headmount_propio: boolean;
  zoom_office: string;

  // Paso 9: pago
  binance_id: string;
  binance_confirmed: boolean;
  usdt_wallet: string;
  payment_skip: boolean;

  // contexto
  ip_address: string;
  user_agent: string;
}

export const emptyForm = (): FormState => ({
  step0_cedula_nacionalidad: "V",
  step0_cedula: "",
  recruiter_id: null,
  reclutador_alias: "",
  supervisor: "",
  step1_email: "",
  step0_accepted: false,
  step0_phone_model: "",
  step0_device_brand: "",
  step0_device_verification: "",
  step0_detected_model: "",
  step0_device_platform: "",
  step0_device_source: "",
  full_name: "",
  whatsapp: "",
  birth_date: "",
  adult_confirmed: false,
  address: "",
  estado: "",
  municipio: "",
  parroquia: "",
  environment_type: "domestic",
  business_name: "",
  headmount_propio: false,
  zoom_office: "",
  binance_id: "",
  binance_confirmed: false,
  usdt_wallet: "",
  payment_skip: false,
  ip_address: "",
  user_agent: "",
});

export type Step =
  | 0
  | 1
  | 2
  | 3
  | 4
  | 5
  | 6
  | 7
  | 8
  | 9
  | "finishing"
  | "done";

export interface Tier2Status {
  ok: boolean;
  reason?: string;
  status?: string;
  id_number?: string;
  email?: string;
  full_name?: string | null;
  whatsapp?: string | null;
  birth_date?: string | null;
  adult_confirmed?: boolean | null;
  address?: string | null;
  estado?: string | null;
  municipio?: string | null;
  parroquia?: string | null;
  environment_type?: EnvironmentType | null;
  business_name?: string | null;
  zoom_office?: string | null;
  headmount_propio?: boolean;
  device_brand?: string | null;
  detected_device_model?: string | null;
  device_platform?: string | null;
  device_detection_source?: string | null;
  device_verification?: string | null;
  phone_model?: string | null;
  binance_id?: string | null;
  binance_confirmed?: boolean | null;
  usdt_wallet?: string | null;
  headmount_contract_signed?: boolean;
  agreement_signed?: boolean;
  agreement_pdf_path?: string | null;
  headmount_contract_pdf_path?: string | null;
  payment_skipped?: boolean;
  progress_step?: number | null;
  ttai_roster_status?: string | null;
  ttai_roster_error?: string | null;
}
