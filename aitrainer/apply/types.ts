export type Lang = "es";

export interface FormState {
  step0_accepted: boolean;
  step0_phone_model: string;
  step1_nda_accepted: boolean;
  step2_full_name: string;
  step2_id_number: string;
  step2_whatsapp: string;
  step2_email: string;
  step2_address: string;
  step2_address_components: string;
  step2_lat: number | null;
  step2_lng: number | null;
  step2_environment_type: "domestic" | "commercial" | "";
  step2_business_name: string;
  step2_referred_by: string;
  step2_recruiter_id: string | null;
  step2_id_photo_url: string | null;
  step2_hardware_status: "VERIFIED_EXIF" | "VERIFIED_UA" | "NEEDS_MANUAL_REVIEW" | "REJECTED_HARDWARE" | "";
  step2_detected_model: string | null;
  step3_test_start_time: number | null;
  step3_test_responses: Record<number, number>;
  step3_test_duration: number | null;
  step4_signature_url: string | null;
  ip_address: string;
  user_agent: string;
}

export interface IntegrityTestQuestion {
  id: number;
  text: string;
  type: "positive" | "negative";
}

export interface ApplicationPayload {
  full_name: string;
  id_number: string;
  whatsapp: string;
  email: string;
  address: string;
  address_components: string;
  lat: number | null;
  lng: number | null;
  environment_type: string;
  business_name: string;
  referred_by: string;
  recruiter_id: string | null;
  phone_model: string;
  id_photo_url: string | null;
  hardware_status: string;
  detected_model: string | null;
  signature_url: string | null;
  ip_address: string;
  user_agent: string;
  score_test: number;
  status: "new" | "rejected" | "pending_review";
  rejection_reason: string | null;
}

export const ALLOWED_DEVICE_MODELS = [
  "iPhone 12",
  "iPhone 13",
  "iPhone 14",
  "iPhone 15",
  "iPhone 15 Pro",
  "iPhone 15 Pro Max",
  "Samsung Galaxy S22",
  "Samsung Galaxy S23",
  "Samsung Galaxy S24",
  "Google Pixel 6",
  "Google Pixel 7",
  "Google Pixel 8",
];

export const INTEGRITY_TEST_QUESTIONS: IntegrityTestQuestion[] = [
  { id: 1, text: "Si una tarea de grabación me sale mal (ej: iluminación deficiente, corte del video), pero creo que el sistema no lo detectará, estaría tentado a enviarla de todas formas para ahorrar tiempo.", type: "negative" },
  { id: 2, text: "Prefiero repetir una grabación 5 veces hasta que quede perfecta, antes que enviar una versión mediocre que cumpla apenas los requisitos mínimos.", type: "positive" },
  { id: 3, text: "Si me doy cuenta de que la plataforma me pagó por error $30 adicionales por un video que nunca entregué, lo más inteligente sería no decir nada.", type: "negative" },
  { id: 4, text: "En proyectos freelance anteriores, he exagerado ligeramente mis habilidades técnicas en el perfil para conseguir más trabajos.", type: "negative" },
  { id: 5, text: "Si durante una grabación POV de mi cocina aparecen datos personales visibles (facturas, documentos), pero repetir la toma tomaría 20 minutos, enviaría el video original con los datos visibles.", type: "negative" },
  { id: 6, text: "Para confirmar que estás leyendo las instrucciones detenidamente, selecciona la opción 'En desacuerdo' (opción 2) para esta pregunta.", type: "attention" },
  { id: 7, text: "Si las instrucciones de grabación dicen 'realiza la tarea de forma natural' pero veo que otros colaboradores están simulando las acciones con el pie (sin usar las manos como se requiere), probablemente haría lo mismo para terminar más rápido.", type: "negative" },
  { id: 8, text: "Muchas empresas de IA explotan a los trabajadores freelance pagando poco, por lo que es comprensible que un colaborador intente 'tomar atajos' si puede.", type: "negative" },
  { id: 9, text: "Si una instrucción técnica dice 'graba a 30fps en resolución 1080p' pero mi dispositivo solo permite 720p, preferiría notificarlo antes de empezar, en lugar de enviar videos y esperar que funcione.", type: "positive" },
  { id: 10, text: "He fingido entender instrucciones complejas en trabajos anteriores, porque preguntar me hacía ver incompetente.", type: "negative" },
];
