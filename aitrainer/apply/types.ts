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
  type: "positive" | "negative" | "attention" | "lie";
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
  { id: 1, text: "En ocasiones anteriores, cuando un sistema o cliente me ha pagado de más por error, he esperado a que ellos lo notaran en lugar de avisar yo primero.", type: "negative" },
  { id: 2, text: "Si estoy grabando un video y noto que por error expuse un documento personal en el fondo, pero ya llevo horas grabando y el sistema raramente lo detecta, prefiero repetir la toma para proteger la privacidad de terceros antes que enviarla tal cual para ahorrar tiempo.", type: "positive" },
  { id: 3, text: "Cuando las instrucciones de una tarea son ambiguas, usualmente procedo por mi cuenta y hago lo que creo correcto en lugar de pedir aclaraciones.", type: "negative" },
  { id: 4, text: "En proyectos anteriores, he fingido entender instrucciones complejas porque preguntar me hacía ver incompetente.", type: "negative" },
  { id: 5, text: "Si veo que otros colaboradores están simulando acciones para ahorrar tiempo, probablemente haría lo mismo si creo que no lo van a detectar.", type: "negative" },
  { id: 6, text: "En mi experiencia, cuando una tarea toma mucho tiempo prefiero tomar atajos. Si has leído hasta aquí, para esta pregunta selecciona la opción 2.", type: "attention" },
  { id: 7, text: "Si mi dispositivo solo permite grabar en 720p pero las instrucciones piden 1080p, preferiría notificar al equipo antes de enviar videos que no cumplen el estándar.", type: "positive" },
  { id: 8, text: "Nunca en mi vida he exagerado mis habilidades en un perfil profesional para conseguir un trabajo.", type: "lie" },
  { id: 9, text: "Si durante una grabación POV aparecen datos personales visibles en el fondo, pero repetir la toma tomaría 20 minutos, enviaría el video original para no perder mi tiempo.", type: "negative" },
  { id: 10, text: "Si me ofrecieran un pago extra por enviar un video con errores de calidad que el sistema no detectaría, lo enviaría de todas formas para maximizar mis ganancias.", type: "negative" },
];
