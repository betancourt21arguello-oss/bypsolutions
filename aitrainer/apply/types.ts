export type Lang = "es";

export interface FormState {
  step0_accepted: boolean;
  step0_phone_model: string;
  step0_device_brand: "" | "iphone" | "samsung" | "pixel";
  step0_iphone_12_plus: boolean | null;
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
