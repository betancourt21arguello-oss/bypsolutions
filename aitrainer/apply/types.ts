export type Lang = "es";

/**
 * Nacionalidad de la cedula. Solo se usa como prefijo de presentacion
 * ("V-12345678"): el lookup real compara solo digitos, porque en la base el
 * mismo numero esta guardado con y sin prefijo.
 */
export type CedulaNacionalidad = "V" | "E";

export interface FormState {
  // --- Paso 0: cedula (busqueda de postulacion previa) ---
  step0_cedula_nacionalidad: CedulaNacionalidad;
  /** Solo digitos. El campo del formulario escribe aqui, ya normalizado. */
  step0_cedula: string;
  // --- Paso 1: correo, cuando la cedula no aparece ---
  step1_email: string;
  step0_accepted: boolean;
  step0_phone_model: string;
  step0_device_brand: "" | "iphone" | "samsung" | "pixel";
  step0_device_verification: "" | "verificado" | "no_verificable" | "bloqueado";
  step0_detected_model: string;
  step0_device_platform: string;
  step0_device_source: string;
  step2_full_name: string;
  step2_id_number: string;
  step2_whatsapp: string;
  step2_email: string;
  step2_birth_date: string;
  step2_adult_confirmed: boolean;
  step2_address: string;
  step2_estado: string;
  step2_municipio: string;
  step2_parroquia: string;
  step2_zoom_office: string;
  step2_environment_type: "domestic" | "commercial" | "";
  step2_business_name: string;
  step2_referred_by: string;
  step2_refer_id: string | null;
  step2_recruiter_id: string | null;
  step2_consent_accepted: boolean;
  step2_commitment_accepted: boolean;
  /**
   * Tercer consentimiento del paso 5: aceptar reportar a diario los check-ins y
   * check-outs, y avisar las incidencias que impidan cumplir la meta.
   *
   * Va aparte de `step2_commitment_accepted` (las 100 horas) y no se fusiona con
   * el, porque son obligaciones distintas y se leen por separado: quien acepta
   * trabajar 100 horas no esta aceptando todavia la regla de reporte.
   */
  step2_checkin_accepted: boolean;
  // Paso 5: metodo de pago (Binance ID).
  step4_binance_id: string;
  step4_binance_confirmed: boolean;
  // El candidato dijo "lo lleno en otro momento". La fila se crea igual, con
  // `skipped = true`, para que el panel sepa a quien hay que escribirle.
  step4_skip: boolean;

  // --- Paso 8: informacion antes de postular (Likert discreto) ---
  // Pregunta discreta que el candidato responde antes de confirmar su postulacion.
  // El valor es un numero del 1 al 10 (1 = no esta interesado, 10 = muy interesado).
  // Se usa para entender el interes del candidato y para mostrar informacion
  // completa antes de que acepte postularse.
  step8_like_rating: number | null;
  /** Cuando el candidato hace click en el boton de "ver mas informacion". */
  step8_info_viewed: boolean;

  // --- EmpowerLink: seguimiento del registro de cuenta ----------------------
  /** Estado del registro: "started" | "ok" | "error". */
  empowerlink_registration_status: string;
  /** Codigo de organizacion de EmpowerLink. */
  empowerlink_registration_org: string;
  /** Mensaje de error del portal, si lo hubo. */
  empowerlink_registration_error: string | null;
  /** Cuantos intentos se registraron (cada vez que entra al paso). */
  empowerlink_registration_attempts: number;
  /** Momento en que el candidato entro al asistente de EmpowerLink. */
  empowerlink_registration_started_at: string | null;
  /** Momento en que el portal dijo que envio el correo de confirmacion. */
  empowerlink_email_sent_at: string | null;
  /** Momento en que el portal confirmo que la cuenta se creo. */
  empowerlink_account_created_at: string | null;

  ip_address: string;
  user_agent: string;
}

export const ALLOWED_DEVICE_MODELS = [
  "iPhone 12",
  "iPhone 13",
  "iPhone 14",
  "iPhone 15",
  "iPhone 15 Pro",
  "iPhone 15 Pro Max",
  "iPhone 16",
  "iPhone 16 Pro",
  "iPhone 16 Pro Max",
  "iPhone 17",
  "iPhone 17 Pro",
  "iPhone 17 Pro Max",
  "Samsung Galaxy S22",
  "Samsung Galaxy S23",
  "Samsung Galaxy S24",
  "Samsung Galaxy S25",
  "Google Pixel 6",
  "Google Pixel 7",
  "Google Pixel 8",
  "Google Pixel 9",
];
