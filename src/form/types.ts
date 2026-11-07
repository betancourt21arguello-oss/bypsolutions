export type Lang = "en" | "es";

export interface FormState {
  full_name: string;
  role_type: string;
  category_id: string;
  summary: string;
  whatsapp_cc: string;
  whatsapp_num: string;
  email: string;
  job_type: string;
  availability: Record<string, string[]>;
  languages: Array<{ language: string; proficiency: string }>;
  tools: string[];
  is_specialized: boolean;
  salary_expectation: number;
  experience: Array<{ company: string; role: string; duration: string }>;
  education: Array<{ institution: string; degree: string; year: string }>;
  photo_url: string;
  portfolio_url: string;
  media_intro_url: string;
  media_type: string;
  personality_type: string;
}

export interface PortalCreds {
  username: string;
  password: string;
}

export interface FormFiles {
  cv: File | null;
  pcSpecs: File | null;
  speedTest: File | null;
  primaryDoc: File | null;
}

export interface ExperienceEntry {
  company: string;
  role: string;
  duration: string;
}

export interface EducationEntry {
  institution: string;
  degree: string;
  year: string;
}

export interface LanguageEntry {
  language: string;
  proficiency: string;
}

export type ParseState = "idle" | "parsing" | "done" | "error";