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
  step2_address_validated: boolean;
  step2_environment_type: "domestic" | "commercial" | "";
  step2_business_name: string;
  step2_referred_by: string;
  step2_recruiter_id: string | null;
  step2_id_photo_url: string | null;
  step2_hardware_status: "VERIFIED_EXIF" | "VERIFIED_UA" | "NEEDS_MANUAL_REVIEW" | "REJECTED_HARDWARE" | "";
  step2_detected_model: string | null;
  step4_signature_url: string | null;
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
  "Samsung Galaxy S22",
  "Samsung Galaxy S23",
  "Samsung Galaxy S24",
  "Google Pixel 6",
  "Google Pixel 7",
  "Google Pixel 8",
];
