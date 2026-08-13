import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import * as pdfjsLib from "pdfjs-dist";
import * as mammoth from "mammoth";
import { CheckCircle2 } from "lucide-react";
import { supabase, uploadFileToSupabase, HAS_SUPABASE } from "./supabaseClient";

// ========== PDF.JS WORKER ==========
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

// ========== I18N ==========
type Lang = "en" | "es";

const I18N: Record<Lang, Record<string, string>> = {
  en: {
    brand: "ByP Solutions",
    tagline: "Apply to join our elite virtual talent network",
    step: "Step",
    of: "of",
    next: "Continue",
    back: "Back",
    submit: "Submit Application",
    submitting: "Submitting...",
    optional: "Optional",
    fastTrackTitle: "Fast Track Application",
    fastTrackSub: "Drop your CV or LinkedIn export. The parser reads your file and pre-fills only what it can extract.",
    dropCV: "Drag & drop your CV (PDF / DOCX) or click to upload",
    parsing: "Reading your CV text and extracting verified profile details...",
    parsedOK: "Real CV data extracted. Review and refine below.",
    parseEmpty: "No readable text was found. If this is a scanned PDF, upload a text-based PDF/DOCX or fill the form manually.",
    parseFilled: "Filled from your CV",
    parseNoFields: "The file was readable, but no matching profile fields were found. Please fill the form manually.",
    parseNoFile: "No file selected.",
    parsePdfLoad: "The PDF parser did not load. Please refresh and try again.",
    parseDocxLoad: "The DOCX parser did not load. Please refresh and try again.",
    parseOldDoc: "Older .doc files cannot be read reliably in the browser. Please export your CV as PDF or DOCX.",
    parseUnsupported: "Unsupported file type. Please upload a PDF, DOCX, or TXT CV.",
    skipParse: "Skip and fill manually",
    hardGateTitle: "Hard Gates",
    hardGateSubtitle: "Minimum technical requirements to qualify for this role",
    profileTitle: "Profile & Traceability",
    profileSubtitle: "Personal information and referral details",
    logisticsTitle: "Logistics & Location",
    logisticsSubtitle: "Delivery address and environment details",
    commitmentTitle: "Commitment & Payments",
    commitmentSubtitle: "Time commitment and payment preferences",
    deviceType: "Device Type",
    deviceTypePh: "Select your device model",
    connectionType: "Connection Type",
    connectionTypePh: "Select your internet connection type",
    uploadSpeed: "Upload Speed",
    uploadSpeedPh: "e.g. 100 Mbps, 1 Gbps",
    uploadSpeedFile: "Or upload a speed test screenshot",
    idNumber: "ID Number (Cédula)",
    idNumberPh: "e.g. V-12345678",
    recruiterAssigned: "Recruiter Assigned",
    recruiterAssignedPh: "Auto-filled from link",
    referredBy: "Referred By",
    referredByPh: "Who referred you? (optional - earns $20 bonus)",
    fullName: "Full Name",
    fullNamePh: "e.g. Maria Rodriguez",
    email: "Email Address",
    emailPh: "you@example.com",
    whatsapp: "WhatsApp Number",
    address: "Exact Address",
    addressPh: "Ej: Calle Principal, Caracas, Venezuela",
    referencePoint: "Reference Point / Delivery Details",
    referencePointPh: "Landmarks, delivery instructions, etc.",
    environmentType: "Environment Type",
    environmentTypePh: "Select your work environment",
    domesticEnv: "Home Environment (Daily routines)",
    commercialEnv: "Commercial / Business Environment (B2B)",
    businessName: "Business Name & Industry",
    businessNamePh: "e.g. Tienda el Sol - Retail",
    paymentMethod: "Preferred Payment Method",
    paymentMethodPh: "Select payment method",
    binancePay: "Binance Pay (USDT)",
    zelle: "Zelle",
    pagoMovil: "Pago Móvil",
    timeCommitment: "Time Commitment",
    timeCommitmentLabel: "I confirm I have availability to record between 4 and 5 hours daily to reach the goal of 100 hours monthly.",
    privacyAcceptance: "Privacy Acceptance",
    privacyAcceptanceLabel: "I understand this role requires recording in first person, avoiding identifiable faces, minors, or financial information.",
    pcSpecs: "PC Specs Screenshot",
    pcSpecsHint: "Upload a screenshot of your PC specifications.",
    speedTest: "Speed Test Screenshot",
    speedTestHint: "Upload a screenshot from Speedtest.net showing your network speed.",
    cvDoc: "CV / Primary Document",
    cvDocHint: "Upload your CV or primary document (PDF).",
    uploadHere: "Click or drop file here",
    yes: "Yes",
    no: "No",
    applicationSubmitted: "Application Submitted",
    applicationSubmittedMsg: "Your application has been submitted. Our recruitment team will review it within 3-5 business days.",
    backHome: "Submit another application",
    hardGateFailed: "Application Not Accepted",
    hardGateFailedMsg: "Your application does not meet the minimum technical requirements for this role.",
    fieldRequired: "This field is required",
    invalidEmail: "Please enter a valid email",
    invalidWhatsapp: "Must start with +58 followed by numbers only",
    deviceTypeError: "Device must be iPhone 12+, Samsung S22+, or Pixel 6+",
    connectionWarning: "Warning: Fibra Óptica is recommended. Your application may be automatically rejected.",
    footer: "© 2026 ByP Solutions · Premium Virtual Assistant Talent",
  },
  es: {
    brand: "ByP Solutions",
    tagline: "Postúlate para unirte a nuestra red élite de talento virtual",
    step: "Paso",
    of: "de",
    next: "Continuar",
    back: "Atrás",
    submit: "Enviar Solicitud",
    submitting: "Enviando...",
    optional: "Opcional",
    fastTrackTitle: "Solicitud Express",
    fastTrackSub: "Sube tu CV o exportación de LinkedIn. El analizador lee tu archivo y pre-llena solo lo que puede extraer.",
    dropCV: "Arrastra tu CV (PDF / DOCX) o haz clic para subir",
    parsing: "Leyendo el texto de tu CV y extrayendo datos verificables del perfil...",
    parsedOK: "Datos reales del CV extraídos. Revisa y ajusta a continuación.",
    parseEmpty: "No se encontró texto legible. Si es un PDF escaneado, sube un PDF/DOCX con texto o llena el formulario manualmente.",
    parseFilled: "Completado desde tu CV",
    parseNoFields: "El archivo se pudo leer, pero no se encontraron campos de perfil compatibles. Completa el formulario manualmente.",
    parseNoFile: "No se seleccionó ningún archivo.",
    parsePdfLoad: "El lector de PDF no cargó. Actualiza la página e inténtalo de nuevo.",
    parseDocxLoad: "El lector de DOCX no cargó. Actualiza la página e inténtalo de nuevo.",
    parseOldDoc: "Los archivos .doc antiguos no se pueden leer de forma confiable en el navegador. Exporta tu CV como PDF o DOCX.",
    parseUnsupported: "Tipo de archivo no compatible. Sube un CV en PDF, DOCX o TXT.",
    skipParse: "Omitir y llenar manualmente",
    hardGateTitle: "Filtros Eliminatorios",
    hardGateSubtitle: "Requisitos técnicos mínimos para calificar en este rol",
    profileTitle: "Perfil y Trazabilidad",
    profileSubtitle: "Información personal y detalles de referencia",
    logisticsTitle: "Logística y Ubicación",
    logisticsSubtitle: "Dirección de entrega y detalles del entorno",
    commitmentTitle: "Compromiso y Pagos",
    commitmentSubtitle: "Disponibilidad de tiempo y preferencias de pago",
    deviceType: "Tipo de Dispositivo",
    deviceTypePh: "Selecciona tu modelo de dispositivo",
    connectionType: "Tipo de Conexión",
    connectionTypePh: "Selecciona tu tipo de conexión a internet",
    uploadSpeed: "Velocidad de Subida",
    uploadSpeedPh: "Ej: 100 Mbps, 1 Gbps",
    uploadSpeedFile: "O sube una captura del test de velocidad",
    idNumber: "Número de Cédula",
    idNumberPh: "Ej: V-12345678",
    recruiterAssigned: "Reclutador Asignado",
    recruiterAssignedPh: "Auto-completado desde el enlace",
    referredBy: "Referido Por",
    referredByPh: "Quién te refirió? (opcional - gana $20 de bono)",
    fullName: "Nombre Completo",
    fullNamePh: "ej. María Rodríguez",
    email: "Correo Electrónico",
    emailPh: "tu@ejemplo.com",
    whatsapp: "Número de WhatsApp",
    address: "Dirección Exacta",
    addressPh: "Ej: Calle Principal, Caracas, Venezuela",
    referencePoint: "Punto de Referencia / Detalles de Entrega",
    referencePointPh: "Puntos de referencia, instrucciones de entrega, etc.",
    environmentType: "Tipo de Entorno",
    environmentTypePh: "Selecciona tu entorno de trabajo",
    domesticEnv: "Entorno Doméstico (Rutinas de casa)",
    commercialEnv: "Entorno Comercial / Negocio (B2B)",
    businessName: "Nombre y Rubro del Negocio",
    businessNamePh: "Ej: Tienda el Sol - Retail",
    paymentMethod: "Método de Pago Preferido",
    paymentMethodPh: "Selecciona método de pago",
    binancePay: "Binance Pay (USDT)",
    zelle: "Zelle",
    pagoMovil: "Pago Móvil",
    timeCommitment: "Compromiso de Tiempo",
    timeCommitmentLabel: "Confirmo que tengo disponibilidad para grabar entre 4 y 5 horas diarias para alcanzar la meta de 100 horas mensuales.",
    privacyAcceptance: "Aceptación de Privacidad",
    privacyAcceptanceLabel: "Entiendo que este rol requiere grabar en primera persona, evitando capturar rostros identificables, menores de edad o información financiera.",
    pcSpecs: "Captura de Especificaciones del PC",
    pcSpecsHint: "Sube una captura de pantalla de las especificaciones de tu PC.",
    speedTest: "Captura del Test de Velocidad",
    speedTestHint: "Sube una captura desde Speedtest.net mostrando tu velocidad de red.",
    cvDoc: "CV / Documento Principal",
    cvDocHint: "Sube tu CV o documento principal (PDF).",
    uploadHere: "Haz clic o arrastra el archivo aquí",
    yes: "Sí",
    no: "No",
    applicationSubmitted: "Solicitud Enviada",
    applicationSubmittedMsg: "Tu solicitud ha sido enviada. Nuestro equipo de reclutamiento la revisará dentro de 3-5 días hábiles.",
    backHome: "Enviar otra solicitud",
    hardGateFailed: "Solicitud No Aceptada",
    hardGateFailedMsg: "Tu solicitud no cumple con los requisitos técnicos mínimos para este rol.",
    fieldRequired: "Este campo es obligatorio",
    invalidEmail: "Ingresa un correo válido",
    invalidWhatsapp: "Debe comenzar con +58 seguido solo de números",
    deviceTypeError: "El dispositivo debe ser iPhone 12+, Samsung S22+, o Pixel 6+",
    connectionWarning: "Advertencia: Se recomienda Fibra Óptica. Tu solicitud puede ser rechazada automáticamente.",
    footer: "© 2026 ByP Solutions · Talento Premium de Asistentes Virtuales",
  },
};

// ========== STATIC OPTIONS ==========
const DEVICE_TYPES = ["iPhone 12+", "Samsung S22+", "Pixel 6+", "Other"];
const CONNECTION_TYPES = ["Fibra Óptica", "Cable", "Móvil", "ADSL", "Otro"];
const PAYMENT_METHODS = ["Binance Pay (USDT)", "Zelle", "Pago Móvil"];

// ========== UTIL ==========
const cn = (...c: (string | false | undefined | null)[]) => c.filter(Boolean).join(" ");
const emailRx = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const whatsappRx = /^\+58\d+$/;

function parserError(code: string) {
  const err = new Error(code);
  (err as any).code = code;
  return err;
}

async function extractCvText(file: File): Promise<string> {
  if (!file) throw parserError("parseNoFile");
  const name = (file.name || "").toLowerCase();
  const type = (file.type || "").toLowerCase();

  if (name.endsWith(".pdf") || type.includes("pdf")) {
    const data = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data }).promise;
    const pages: string[] = [];
    for (let pn = 1; pn <= pdf.numPages; pn++) {
      const page = await pdf.getPage(pn);
      const content = await page.getTextContent({});
      let lastY: number | null = null;
      let pageText = "";
      for (const item of content.items) {
        const curY = (item as any).transform ? (item as any).transform[5] : null;
        if (lastY !== null && curY !== null) {
          const dy = Math.abs(curY - lastY);
          if (dy > 5) pageText += "\n";
          else if (pageText.length > 0 && !pageText.endsWith("\n")) pageText += " ";
        }
        pageText += (item as any).str || "";
        if (curY !== null) lastY = curY;
      }
      pages.push(pageText);
    }
    return pages.join("\n");
  }

  if (name.endsWith(".docx") || type.includes("wordprocessingml")) {
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer });
    return result.value || "";
  }

  if (name.endsWith(".txt") || type.includes("text")) return await file.text();
  if (name.endsWith(".doc")) throw parserError("parseOldDoc");
  throw parserError("parseUnsupported");
}

function normalizeCvText(text: string) {
  return (text || "")
    .replace(/\u0000/g, " ")
    .replace(/[\t\f\v]+/g, " ")
    .replace(/\r/g, "\n")
    .replace(/ {2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function cleanCvLine(line: string) {
  return (line || "").replace(/^[•*\-–—\s]+/, "").replace(/\s+/g, " ").trim();
}

function cvLines(text: string) {
  return normalizeCvText(text).split("\n").map(cleanCvLine).filter(Boolean);
}

function isLikelySectionHeading(line: string) {
  const l = line.toLowerCase().replace(/[:|]+$/g, "").trim();
  return /^(summary|professional summary|profile|about me|objective|experience|work experience|professional experience|employment history|education|academic background|skills|technical skills|languages|certifications|projects|references|perfil|resumen|objetivo|experiencia|experiencia laboral|educacion|educación|formacion|formación|habilidades|idiomas|certificaciones|proyectos|referencias)$/.test(l);
}

function extractSection(lines: string[], startPatterns: RegExp[], stopPatterns: RegExp[]) {
  const start = lines.findIndex((line) => startPatterns.some((rx) => rx.test(line)));
  if (start === -1) return [];
  const out: string[] = [];
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (stopPatterns.some((rx) => rx.test(line)) || (isLikelySectionHeading(line) && out.length > 0)) break;
    out.push(line);
  }
  return out;
}

function firstLikelyName(lines: string[]) {
  const bad = /(resume|curriculum|vitae|cv|profile|summary|contact|email|phone|whatsapp|linkedin|portfolio|address|www\.|http|@)/i;
  for (const line of lines.slice(0, 14)) {
    const words = line.split(/\s+/).filter(Boolean);
    if (line.length < 3 || line.length > 80 || words.length < 2 || words.length > 7) continue;
    if (bad.test(line) || /\d/.test(line)) continue;
    if (!/[A-Za-zÀ-ÿ]{2,}/.test(line)) continue;
    const alphaWords = words.filter((w) => /^[A-Za-zÀ-ÿ.'-]+$/.test(w));
    if (alphaWords.length >= 2) return line;
  }
  for (const line of lines.slice(0, 10)) {
    const words = line.split(/\s+/).filter(Boolean);
    if (bad.test(line) || /\d/.test(line)) continue;
    const alphaWords = words.filter((w) => /^[A-Za-zÀ-ÿ.'-]+$/.test(w));
    if (alphaWords.length >= 2 && alphaWords.length <= 5) {
      const candidate = alphaWords.join(" ");
      if (candidate.length >= 3 && candidate.length <= 50) return candidate;
    }
  }
  const allWords = lines.slice(0, 6).join(" ").split(/\s+/).filter(Boolean);
  const startAlpha = allWords.filter((w) => /^[A-Za-zÀ-ÿ.'-]+$/.test(w) && w.length >= 2);
  if (startAlpha.length >= 2) return startAlpha.slice(0, 3).join(" ");
  return "";
}

function extractSummary(lines: string[]) {
  const stop = [/^(experience|work experience|professional experience|employment|education|skills|languages|certifications|projects|experiencia|educación|educacion|habilidades|idiomas|certificaciones|proyectos)\b/i];
  const summaryLines = extractSection(lines, [/^(summary|professional summary|profile|about me|objective|perfil|resumen|objetivo)\b/i], stop);
  const summary = summaryLines.join(" ").trim();
  if (summary.length >= 50) return summary;
  const intro: string[] = [];
  for (const line of lines.slice(1, 18)) {
    if (isLikelySectionHeading(line)) break;
    if (emailRx.test(line) || /(phone|whatsapp|linkedin|portfolio|address|www\.|http)/i.test(line)) continue;
    if (line.length > 25) intro.push(line);
  }
  const fallback = intro.join(" ").trim();
  return fallback.length >= 50 ? fallback : "";
}

const durationRx = /((jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|ene|abr|ago|dic)[a-z.]*\s*)?((19|20)\d{2}|present|current|presente|actual).{0,28}(-|–|—|to|a|hasta).{0,28}((jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|ene|abr|ago|dic)[a-z.]*\s*)?((19|20)\d{2}|present|current|presente|actual)/i;
const yearRx = /\b(19|20)\d{2}\b/;

function splitRoleCompany(line: string) {
  const separators = [/\s+at\s+/i, /\s+en\s+/i, /\s+@\s+/, /\s+[-–—|]\s+/];
  for (const rx of separators) {
    const parts = line.split(rx).map((x) => x.trim()).filter(Boolean);
    if (parts.length >= 2) return { role: parts[0], company: parts.slice(1).join(" ") };
  }
  return null;
}

function extractExperience(lines: string[]) {
  const stop = [/^(education|academic background|skills|languages|certifications|projects|references|educación|educacion|habilidades|idiomas|certificaciones|proyectos|referencias)\b/i];
  const section = extractSection(lines, [/^(experience|work experience|professional experience|employment history|experiencia|experiencia laboral)\b/i], stop);
  const entries: { company: string; role: string; duration: string }[] = [];
  section.forEach((line, idx) => {
    const durationMatch = line.match(durationRx);
    if (!durationMatch) return;
    const before = section.slice(Math.max(0, idx - 3), idx).map(cleanCvLine).filter((x) => x && !durationRx.test(x) && !/^[•*\-–—]/.test(x));
    let duration = durationMatch[0].trim();
    let role = "";
    let company = "";
    const sameLine = line.replace(durationMatch[0], "").replace(/[|,\-–—]+$/g, "").trim();
    const splitSame = sameLine ? splitRoleCompany(sameLine) : null;
    if (splitSame) {
      role = splitSame.role;
      company = splitSame.company;
    } else if (sameLine && sameLine.length > 3) {
      role = sameLine;
    }
    if (!role && before.length) {
      const splitPrev = splitRoleCompany(before[before.length - 1]);
      if (splitPrev) {
        role = splitPrev.role;
        company = splitPrev.company;
      } else {
        role = before[before.length - 1] || "";
        company = before[before.length - 2] || "";
      }
    }
    if (role || company || duration) entries.push({ company, role, duration });
  });
  return entries.slice(0, 5);
}

function extractEducation(lines: string[]) {
  const stop = [/^(skills|languages|certifications|projects|experience|work experience|professional experience|habilidades|idiomas|certificaciones|proyectos|experiencia)\b/i];
  const section = extractSection(lines, [/^(education|academic background|educación|educacion|formación|formacion)\b/i], stop);
  const entries: { institution: string; degree: string; year: string }[] = [];
  section.forEach((line, idx) => {
    const yearMatch = line.match(yearRx);
    if (!yearMatch) return;
    const before = section.slice(Math.max(0, idx - 2), idx).map(cleanCvLine).filter(Boolean);
    const afterYear = line.replace(yearMatch[0], "").replace(/[|,\-–—]+$/g, "").trim();
    const degree = afterYear || before[before.length - 1] || "";
    const institution = before.length > 1 ? before[before.length - 2] : before[0] || "";
    entries.push({ institution, degree, year: yearMatch[0] });
  });
  if (!entries.length && section.length >= 2) {
    entries.push({
      institution: section[0] || "",
      degree: section[1] || "",
      year: (section.join(" ").match(yearRx) || [""])[0],
    });
  }
  return entries.slice(0, 4);
}

function extractLanguagesFromCv(text: string) {
  const found: { language: string; proficiency: string }[] = [];
  const LANG_OPTIONS = ["English", "Spanish", "Portuguese", "French", "Italian", "German", "Chinese", "Tagalog"];
  LANG_OPTIONS.forEach((language) => {
    const rx = new RegExp(`\\b${language}\\b`, "i");
    if (!rx.test(text)) return;
    const idx = text.toLowerCase().indexOf(language.toLowerCase());
    const nearby = text.slice(Math.max(0, idx - 60), idx + 90).toLowerCase();
    let proficiency = "Conversational";
    if (/native|nativo|mother tongue|lengua materna/.test(nearby)) proficiency = "Native";
    else if (/fluent|fluido|advanced|avanzado|bilingual|biling/.test(nearby)) proficiency = "Fluent";
    found.push({ language, proficiency });
  });
  return found;
}

function parseCvText(rawText: string) {
  const text = normalizeCvText(rawText);
  const lines = cvLines(text);
  const email = (text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i) || [""])[0];
  const phone = (text.match(/(\+\d{1,3}[\s.-]?)?(\(?\d{2,4}\)?[\s.-]?)?\d{3,4}[\s.-]?\d{3,4}/) || [""])[0].trim();
  return {
    full_name: firstLikelyName(lines),
    email,
    whatsapp_num: phone.replace(/^\+\d{1,3}\s*/, ""),
    summary: extractSummary(lines),
    experience: extractExperience(lines),
    education: extractEducation(lines),
    languages: extractLanguagesFromCv(text),
  };
}

// ========== TYPES ==========
interface ExperienceEntry {
  company: string;
  role: string;
  duration: string;
}

interface EducationEntry {
  institution: string;
  degree: string;
  year: string;
}

interface LanguageEntry {
  language: string;
  proficiency: string;
}

type FileMap = {
  cv: File | null;
  pcSpecs: File | null;
  speedTest: File | null;
  primaryDoc: File | null;
};

interface FormState {
  device_type: string;
  connection_type: string;
  upload_speed_text: string;
  full_name: string;
  id_number: string;
  whatsapp: string;
  email: string;
  recruiter_id: string;
  referred_by: string;
  address: string;
  address_components: string;
  lat: number | null;
  lng: number | null;
  reference_point: string;
  environment_type: string;
  business_name: string;
  payment_method: string;
  time_commitment: boolean;
  privacy_accepted: boolean;
}

// ========== SUB-COMPONENTS ==========
function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className={cn("toggle", on && "on")} onClick={() => onChange(!on)} role="switch" aria-checked={on}>
      <div className="knob" />
    </div>
  );
}

function LangSwitch({ lang, setLang }: { lang: Lang; setLang: (l: Lang) => void }) {
  return (
    <div className="flex items-center gap-2 glass rounded-full p-1 pr-2">
      <button
        onClick={() => setLang("en")}
        className={cn("px-3 py-1.5 rounded-full text-xs font-bold transition", lang === "en" ? "bg-white text-black" : "text-zinc-400 hover:text-white")}
      >
        EN
      </button>
      <button
        onClick={() => setLang("es")}
        className={cn("px-3 py-1.5 rounded-full text-xs font-bold transition", lang === "es" ? "bg-white text-black" : "text-zinc-400 hover:text-white")}
      >
        ES
      </button>
    </div>
  );
}

function StepBar({ step, total, t }: { step: number; total: number; t: Record<string, string> }) {
  const pct = (step / (total - 1)) * 100;
  const stepKeys = ["hardGateTitle", "profileTitle", "logisticsTitle", "commitmentTitle"];
  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-3">
        <div className="text-xs mono uppercase tracking-[0.2em] text-zinc-400">
          {t.step} <span className="text-white font-bold">{String(step + 1).padStart(2, "0")}</span> {t.of} {String(total).padStart(2, "0")}
        </div>
        <div className="text-xs mono text-zinc-500">{Math.round(pct)}%</div>
      </div>
      <div className="pbar">
        <div className="pbar-fill" style={{ width: `${pct}%` }} />
      </div>
      <div className="flex items-center justify-between mt-4 gap-2">
        {Array.from({ length: total }).map((_, i) => (
          <div key={i} className="flex-1 flex flex-col items-center gap-2">
            <div
              className={cn(
                "step-dot w-2.5 h-2.5 rounded-full bg-white/15",
                i === step && "step-active w-3 h-3",
                i < step && "step-done",
              )}
            />
            <div
              className={cn(
                "text-[10px] uppercase tracking-wider hidden md:block",
                i === step ? "text-white font-bold" : i < step ? "text-emerald-400" : "text-zinc-600",
              )}
            >
              {t[stepKeys[i]]}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Field({
  label,
  hint,
  error,
  children,
  optional,
}: {
  label: string;
  hint?: React.ReactNode;
  error?: string;
  children: React.ReactNode;
  optional?: string;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="label">
          {label}
          {optional && <span className="ml-2 text-zinc-600 normal-case font-normal">({optional})</span>}
        </label>
        {hint && <span className="text-[11px] text-zinc-500">{hint}</span>}
      </div>
      {children}
      {error && (
        <div className="text-xs text-rose-400 flex items-center gap-1.5">
          <span>⚠</span>
          {error}
        </div>
      )}
    </div>
  );
}

function CardSelect({
  active,
  onClick,
  title,
  desc,
  icon,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  desc?: string;
  icon?: string;
}) {
  return (
    <div className={cn("card-select", active && "active")} onClick={onClick}>
      <div className="flex items-start gap-3">
        {icon && <div className="text-2xl">{icon}</div>}
        <div className="flex-1">
          <div className="font-bold text-white">{title}</div>
          {desc && <div className="text-xs text-zinc-400 mt-1">{desc}</div>}
        </div>
        <div className={cn("w-5 h-5 rounded-full border-2", active ? "border-violet-400 bg-violet-400/30" : "border-white/20")}>
          {active && <div className="w-full h-full rounded-full bg-gradient-to-br from-violet-400 to-cyan-300 scale-50" />}
        </div>
      </div>
    </div>
  );
}

function Dropzone({
  label,
  hint,
  icon,
  file,
  onFile,
  onRemove,
  accept,
}: {
  label: string;
  hint: string;
  icon: string;
  file: File | null | false;
  onFile: (f: File) => void;
  onRemove?: () => void;
  accept: string;
}) {
  const [hover, setHover] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const handle = (f: File | null) => f && onFile(f);
  return (
    <div>
      <div className="flex items-baseline justify-between mb-2">
        <div className="label">{label}</div>
        {file && file !== false && (
          <div className="flex items-center gap-3">
            <div className="text-xs text-emerald-400 mono truncate max-w-[140px]">✓ {file.name}</div>
            {onRemove && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onRemove(); }}
                className="text-[11px] font-bold text-zinc-400 hover:text-white border border-white/10 rounded-full w-5 h-5 flex items-center justify-center leading-none"
                title="Remove file"
              >
                ×
              </button>
            )}
          </div>
        )}
      </div>
      <div
        className={cn("dropzone", hover && "active")}
        onDragOver={(e) => { e.preventDefault(); setHover(true); }}
        onDragLeave={() => setHover(false)}
        onDrop={(e) => { e.preventDefault(); setHover(false); handle(e.dataTransfer.files[0]); }}
        onClick={() => inputRef.current?.click()}
      >
        <input
          ref={inputRef}
          type="file"
          hidden
          accept={accept}
          onChange={(e) => handle(e.target.files?.[0] || null)}
        />
        <div className="text-3xl mb-2">{icon}</div>
        <div className="text-sm font-semibold text-white">{file && file !== false ? file.name : ""}</div>
        {!file && <div className="text-sm text-zinc-300">{label}</div>}
        <div className="text-xs text-zinc-500 mt-1">{hint}</div>
      </div>
    </div>
  );
}

// ========== MAIN APP ==========
export default function FormApp() {
  const [lang, setLang] = useState<Lang>(() => {
    if (typeof navigator !== "undefined") {
      const browserLang = (navigator.language || (navigator as any).userLanguage || "").toLowerCase();
      if (browserLang.startsWith("es")) return "es";
    }
    return "en";
  });
  const t = I18N[lang];
  const [step, setStep] = useState(0);
  const total = 4;
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [showError, setShowError] = useState<string | null>(null);
  const [recruiterId, setRecruiterId] = useState<string>("");
  const [connectionWarning, setConnectionWarning] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setRecruiterId(params.get("rid") || "");
  }, []);

  // ===== Form State =====
  const [form, setForm] = useState<FormState>({
    device_type: "",
    connection_type: "",
    upload_speed_text: "",
    full_name: "",
    id_number: "",
    whatsapp: "",
    email: "",
    recruiter_id: "",
    referred_by: "",
    address: "",
    address_components: "",
    lat: null,
    lng: null,
    reference_point: "",
    environment_type: "",
    business_name: "",
    payment_method: "",
    time_commitment: false,
    privacy_accepted: false,
  });

  // ===== Files =====
  const [files, setFiles] = useState<FileMap>({ cv: null, pcSpecs: null, speedTest: null, primaryDoc: null });

  // ===== Real CV parsing =====
  const [parseState, setParseState] = useState<string>("idle");
  const [parseMessage, setParseMessage] = useState("");

  const startParse = useCallback(async (file: File | null) => {
    if (!file) return;
    setFiles((f) => ({ ...f, cv: file }));
    setParseState("parsing");
    setParseMessage("");
    try {
      const [rawText] = await Promise.all([extractCvText(file), new Promise((resolve) => setTimeout(resolve, 900))]);
      const text = normalizeCvText(rawText);
      if (text.length < 40) throw new Error(t.parseEmpty);
      const parsed = parseCvText(text);
      const filled: string[] = [];

      setForm((f) => {
        const next = { ...f };
        if (!next.full_name && parsed.full_name) { next.full_name = parsed.full_name; filled.push(t.fullName); }
        if (!next.email && parsed.email) { next.email = parsed.email; filled.push(t.email); }
        if (!next.whatsapp && parsed.whatsapp_num) { next.whatsapp = "+58" + parsed.whatsapp_num.replace(/^\+58\s*/, ""); filled.push(t.whatsapp); }
        return next;
      });

      if (filled.length) {
        setParseMessage(`${t.parseFilled}: ${filled.join(", ")}.`);
        setParseState("done");
      } else {
        setParseMessage(t.parseNoFields);
        setParseState("error");
      }
    } catch (err: any) {
      setParseMessage(t[(err as any).code] || err.message || t.parseEmpty);
      setParseState("error");
    }
  }, [t]);

  // ===== Helpers =====
  const upd = (k: keyof FormState, v: any) => setForm((f) => ({ ...f, [k]: v }));

  // ===== Validation =====
  const validateStep = () => {
    const e: Record<string, string> = {};
    if (step === 0) {
      if (!form.device_type) e.device_type = t.fieldRequired;
      else if (!DEVICE_TYPES.includes(form.device_type)) e.device_type = t.deviceTypeError;
      if (!form.connection_type) e.connection_type = t.fieldRequired;
      if (form.connection_type && form.connection_type !== "Fibra Óptica") {
        setConnectionWarning(true);
      } else {
        setConnectionWarning(false);
      }
    }
    if (step === 1) {
      if (!form.full_name.trim()) e.full_name = t.fieldRequired;
      if (!form.id_number.trim()) e.id_number = t.fieldRequired;
      if (!form.whatsapp.trim()) e.whatsapp = t.fieldRequired;
      else if (!whatsappRx.test(form.whatsapp.trim())) e.whatsapp = t.invalidWhatsapp;
      if (!form.email.trim()) e.email = t.fieldRequired;
      else if (!emailRx.test(form.email)) e.email = t.invalidEmail;
    }
    if (step === 2) {
      if (!form.address.trim()) e.address = t.fieldRequired;
      if (!form.environment_type) e.environment_type = t.fieldRequired;
      if (form.environment_type === "commercial" && !form.business_name.trim()) e.business_name = t.fieldRequired;
    }
    if (step === 3) {
      if (!form.payment_method) e.payment_method = t.fieldRequired;
      if (!form.time_commitment) e.time_commitment = t.fieldRequired;
      if (!form.privacy_accepted) e.privacy_accepted = t.fieldRequired;
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const next = () => {
    if (!validateStep()) return;
    setStep((s) => Math.min(total - 1, s + 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const back = () => {
    setStep((s) => Math.max(0, s - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const submit = async () => {
    if (!validateStep()) {
      setSubmitting(false);
      return;
    }

    setSubmitting(true);

    let pcSpecsUrl: string | null = null;
    let speedTestUrl: string | null = null;
    let cvUrl: string | null = null;
    let primaryDocUrl: string | null = null;

    if (HAS_SUPABASE) {
      try {
        const uid = recruiterId || "anonymous";
        if (files.pcSpecs) pcSpecsUrl = await uploadFileToSupabase(files.pcSpecs, "applications", uid);
        if (files.speedTest) speedTestUrl = await uploadFileToSupabase(files.speedTest, "applications", uid);
        if (files.cv) cvUrl = await uploadFileToSupabase(files.cv, "applications", uid);
        if (files.primaryDoc) primaryDocUrl = await uploadFileToSupabase(files.primaryDoc, "applications", uid);
      } catch (uploadErr: any) {
        console.error("Upload error:", uploadErr);
        setShowError("File upload failed: " + (uploadErr.message || "Unknown error") + ". If you are behind a proxy/VPN, try disabling it.");
        setSubmitting(false);
        return;
      }
    }

    const deviceValid = DEVICE_TYPES.includes(form.device_type);
    const connectionValid = form.connection_type === "Fibra Óptica";
    const status = deviceValid && connectionValid ? "pending_review" : "rejected";
    const rejection_reason = !deviceValid ? "Hard gate: device" : !connectionValid ? "Hard gate: connection" : null;

    const applicationPayload: any = {
      device_type: form.device_type,
      connection_type: form.connection_type,
      upload_speed_text: form.upload_speed_text || null,
      upload_speed_file_url: speedTestUrl,
      full_name: form.full_name,
      id_number: form.id_number,
      whatsapp: form.whatsapp,
      email: form.email,
      recruiter_id: recruiterId || null,
      referred_by: form.referred_by || null,
      address: form.address,
      address_components: form.address_components || null,
      lat: form.lat,
      lng: form.lng,
      reference_point: form.reference_point || null,
      environment_type: form.environment_type,
      business_name: form.business_name || null,
      payment_method: form.payment_method,
      time_commitment: form.time_commitment,
      privacy_accepted: form.privacy_accepted,
      status,
      rejection_reason,
      notes: null,
    };

    const filePayload: any = {
      application_id: null,
      pc_specs_url: pcSpecsUrl,
      speed_test_url: speedTestUrl,
      cv_url: cvUrl,
      primary_doc_url: primaryDocUrl,
    };

    try {
      if (HAS_SUPABASE) {
        const { data: appData, error: appError } = await supabase
          .from("applications")
          .insert([applicationPayload])
          .select("id")
          .single();

        if (appError) throw appError;

        const { error: fileError } = await supabase
          .from("application_files")
          .insert([{ ...filePayload, application_id: appData.id }]);

        if (fileError) throw fileError;
      } else {
        await new Promise((r) => setTimeout(r, 1200));
        console.log("[DEMO] application payload:", applicationPayload);
        console.log("[DEMO] file payload:", filePayload);
      }

      if (status === "rejected") {
        setShowError(t.hardGateFailedMsg);
      } else {
        setShowSuccess(true);
      }
    } catch (err: any) {
      console.error(err);
      setShowError(err.message || "Unknown error");
    } finally {
      setSubmitting(false);
    }
  };

  const resetAll = () => {
    setShowSuccess(false);
    setShowError(null);
    setStep(0);
    setForm({
      device_type: "",
      connection_type: "",
      upload_speed_text: "",
      full_name: "",
      id_number: "",
      whatsapp: "",
      email: "",
      recruiter_id: "",
      referred_by: "",
      address: "",
      address_components: "",
      lat: null,
      lng: null,
      reference_point: "",
      environment_type: "",
      business_name: "",
      payment_method: "",
      time_commitment: false,
      privacy_accepted: false,
    });
    setFiles({ cv: null, pcSpecs: null, speedTest: null, primaryDoc: null });
    setParseState("idle");
    setParseMessage("");
    setConnectionWarning(false);
  };

  if (showSuccess) {
    return (
      <div className="min-h-screen flex items-center justify-center p-5 relative">
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse at center top, rgba(183,156,255,0.28), transparent 60%), radial-gradient(ellipse at 80% 20%, rgba(154,215,229,0.22), transparent 55%), radial-gradient(ellipse at 20% 80%, rgba(255,215,186,0.20), transparent 55%)",
          }}
        />
        <div className="glass-strong rounded-3xl p-10 max-w-lg w-full text-center fade-in relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-violet-500/10 via-transparent to-cyan-400/10 pointer-events-none" />
          <div className="relative">
            <div className="w-20 h-20 mx-auto rounded-full bg-gradient-to-br from-emerald-400 to-cyan-300 flex items-center justify-center text-4xl text-black font-bold mb-6 shadow-2xl">
              ✓
            </div>
            <h2 className="text-3xl font-extrabold grad-text mb-3">{t.applicationSubmitted}</h2>
            <p className="text-zinc-300 text-sm leading-relaxed mb-4">{t.applicationSubmittedMsg}</p>
            <button onClick={resetAll} className="btn btn-ghost mt-3 w-full justify-center">
              {t.backHome}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen relative">
      {/* Top decorative grid */}
      <div
        className="absolute inset-x-0 top-0 h-[420px] pointer-events-none opacity-40"
        style={{ background: "radial-gradient(ellipse at center top, rgba(183,156,255,0.24), transparent 62%)" }}
      />

      {/* NAV */}
      <header className="max-w-6xl mx-auto px-5 py-6 flex items-center justify-between relative z-10">
        <div className="flex items-center gap-3">
          <div className="relative">
            <img
              src="https://bypsolutionsbpo.com/img/logo.png"
              alt="ByP Solutions"
              className="w-11 h-11 rounded-xl object-cover ring-1 ring-white/15"
            />
            <div className="absolute -bottom-1 -right-1 w-3 h-3 rounded-full bg-emerald-400 ring-2 ring-[#f8fafc]" />
          </div>
          <div>
            <div className="font-extrabold tracking-tight text-white text-lg leading-tight">ByP Solutions</div>
            <div className="text-[10px] mono uppercase tracking-[0.25em] text-zinc-500">
              {lang === "en" ? "Talent Network" : "Red de Talento"}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <LangSwitch lang={lang} setLang={setLang} />
        </div>
      </header>

      {/* HERO */}
      <section className="max-w-6xl mx-auto px-5 pt-4 pb-8 relative z-10">
        <div className="flex items-center gap-2 mb-4">
          <span className="chip">
            <span className="relative w-2 h-2 bg-violet-400 rounded-full pulse-dot" />{" "}
            {lang === "en" ? "Now accepting applications" : "Postulaciones abiertas"}
          </span>
          <span
            className="chip"
            style={{ background: "rgba(154,215,229,0.22)", borderColor: "rgba(8,121,143,0.18)", color: "#08798f" }}
          >
            {lang === "en" ? "Asistentes Virtuales" : "Asistentes Virtuales"}
          </span>
        </div>
        <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight leading-[1.05] grad-text">
          {lang === "en" ? "Join the future of remote talent." : "Únete al futuro del talento remoto."}
        </h1>
        <p className="text-zinc-400 mt-4 max-w-2xl text-base md:text-lg">{t.tagline}.</p>
      </section>

      {/* MAIN FORM CARD */}
      <main className="max-w-6xl mx-auto px-5 pb-24 relative z-10">
        <div className="glass-strong rounded-3xl p-6 md:p-10 shadow-2xl">
          <StepBar step={step} total={total} t={t} />

          <div className="mt-10">
            {/* STEP 0 — Hard Gates */}
            {step === 0 && (
              <div className="space-y-8 slide-in" key="step0">
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-cyan-400 flex items-center justify-center text-sm font-bold text-black">
                    ⚡
                  </div>
                  <div>
                    <div className="text-lg font-bold text-white">{t.hardGateTitle}</div>
                    <div className="text-xs text-zinc-400">{t.hardGateSubtitle}</div>
                  </div>
                </div>

                {connectionWarning && (
                  <div className="glass rounded-xl p-4 flex gap-3 items-start text-xs text-amber-300 border-amber-500/30">
                    <div className="text-lg mt-0.5">⚠️</div>
                    <div>{t.connectionWarning}</div>
                  </div>
                )}

                <div className="grid md:grid-cols-2 gap-6">
                  <Field label={t.deviceType} error={errors.device_type}>
                    <select className="field" value={form.device_type} onChange={(e) => upd("device_type", e.target.value)}>
                      <option value="">— {t.deviceTypePh} —</option>
                      {DEVICE_TYPES.map((d) => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label={t.connectionType} error={errors.connection_type}>
                    <select className="field" value={form.connection_type} onChange={(e) => { upd("connection_type", e.target.value); setConnectionWarning(e.target.value !== "Fibra Óptica"); }}>
                      <option value="">— {t.connectionTypePh} —</option>
                      {CONNECTION_TYPES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </Field>
                </div>

                <Field label={t.uploadSpeed} optional={t.optional} hint={t.uploadSpeedFile}>
                  <div className="space-y-3">
                    <input
                      className="field"
                      placeholder={t.uploadSpeedPh}
                      value={form.upload_speed_text}
                      onChange={(e) => upd("upload_speed_text", e.target.value)}
                    />
                    <Dropzone
                      label={t.speedTest}
                      hint={t.speedTestHint}
                      icon="📡"
                      file={files.speedTest}
                      onFile={(f) => setFiles((s) => ({ ...s, speedTest: f }))}
                      onRemove={() => setFiles((s) => ({ ...s, speedTest: null }))}
                      accept="image/*"
                    />
                  </div>
                </Field>

                <div className="glass rounded-xl p-4 flex gap-3 items-start text-xs text-zinc-400">
                  <div className="text-xl">🔒</div>
                  <div>
                    {lang === "en"
                      ? "All uploads are encrypted in transit and used solely for verification purposes. ByP Solutions never shares your data with third parties."
                      : "Todas las cargas se cifran en tránsito y se utilizan únicamente para verificación. ByP Solutions nunca comparte tus datos con terceros."}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 1 — Perfil y Trazabilidad */}
            {step === 1 && (
              <div className="space-y-8 slide-in" key="step1">
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-cyan-400 flex items-center justify-center text-sm font-bold text-black">
                    👤
                  </div>
                  <div>
                    <div className="text-lg font-bold text-white">{t.profileTitle}</div>
                    <div className="text-xs text-zinc-400">{t.profileSubtitle}</div>
                  </div>
                </div>

                {/* FAST TRACK */}
                <div className="relative">
                  <div className="flex items-center gap-3 mb-2">
                    <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-cyan-400 flex items-center justify-center text-sm font-bold text-black">
                      ⚡
                    </div>
                    <div>
                      <div className="text-lg font-bold text-white">{t.fastTrackTitle}</div>
                      <div className="text-xs text-zinc-400">{t.fastTrackSub}</div>
                    </div>
                  </div>
                  <div className="relative scan-wrap rounded-2xl">
                    <div
                      className={cn("dropzone relative", parseState === "parsing" && "active")}
                      onClick={() => {
                        if (parseState !== "parsing") document.getElementById("cv-input")?.click();
                      }}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (e.dataTransfer.files[0]) startParse(e.dataTransfer.files[0]);
                      }}
                    >
                      <input
                        id="cv-input"
                        type="file"
                        hidden
                        accept=".pdf,.doc,.docx,.txt"
                        onChange={(e) => e.target.files?.[0] && startParse(e.target.files[0])}
                      />
                      {parseState === "idle" && (
                        <div className="py-4">
                          <div className="text-4xl mb-3">📄</div>
                          <div className="font-semibold text-white">{t.dropCV}</div>
                          <div className="text-xs text-zinc-500 mt-2 mono">
                            {lang === "en" ? "PDF · DOCX · LinkedIn export" : "PDF · DOCX · exportación de LinkedIn"}
                          </div>
                        </div>
                      )}
                      {parseState === "parsing" && (
                        <>
                          <div className="scan-line" />
                          <div className="py-6">
                            <div className="text-4xl mb-3 animate-pulse">🧠</div>
                            <div className="font-semibold text-cyan-300">{t.parsing}</div>
                            <div className="text-xs text-zinc-500 mt-2 mono">{files.cv?.name || "resume.pdf"}</div>
                          </div>
                        </>
                      )}
                      {parseState === "done" && (
                        <div className="py-4">
                          <div className="flex items-center justify-center gap-3">
                            <div>
                              <div className="text-4xl mb-3">✨</div>
                              <div className="font-semibold text-emerald-400">{t.parsedOK}</div>
                              <div className="text-xs text-zinc-500 mt-2 mono">{files.cv?.name}</div>
                              {parseMessage && (
                                <div className="text-xs text-zinc-400 mt-3 max-w-xl mx-auto">{parseMessage}</div>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => { setFiles((s) => ({ ...s, cv: null })); setParseState("idle"); setParseMessage(""); }}
                              className="mt-4 text-xs font-bold text-zinc-500 hover:text-white border border-white/10 rounded-full w-6 h-6 flex items-center justify-center leading-none"
                              title="Remove CV"
                            >
                              ×
                            </button>
                          </div>
                        </div>
                      )}
                      {parseState === "error" && (
                        <div className="py-4">
                          <div className="flex items-center justify-center gap-3">
                            <div>
                              <div className="text-4xl mb-3">!</div>
                              <div className="font-semibold text-rose-400">{parseMessage || t.parseEmpty}</div>
                              <div className="text-xs text-zinc-500 mt-2 mono">{files.cv?.name}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => { setFiles((s) => ({ ...s, cv: null })); setParseState("idle"); setParseMessage(""); }}
                              className="mt-4 text-xs font-bold text-zinc-500 hover:text-white border border-white/10 rounded-full w-6 h-6 flex items-center justify-center leading-none"
                              title="Remove CV"
                            >
                              ×
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                  {parseState === "idle" && (
                    <div className="text-center mt-3">
                      <button
                        className="text-xs text-zinc-500 hover:text-white transition"
                        onClick={() => window.scrollTo({ top: 520, behavior: "smooth" })}
                      >
                        {t.skipParse} →
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex-1 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent" />
                  <div className="text-[10px] mono uppercase tracking-[0.25em] text-zinc-600">{t.profileTitle}</div>
                  <div className="flex-1 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent" />
                </div>

                <div className="grid md:grid-cols-2 gap-6">
                  <Field label={t.fullName} error={errors.full_name}>
                    <input
                      className="field"
                      placeholder={t.fullNamePh}
                      value={form.full_name}
                      onChange={(e) => upd("full_name", e.target.value)}
                    />
                  </Field>
                  <Field label={t.idNumber} error={errors.id_number}>
                    <input
                      className="field"
                      placeholder={t.idNumberPh}
                      value={form.id_number}
                      onChange={(e) => upd("id_number", e.target.value)}
                    />
                  </Field>
                </div>

                <div className="grid md:grid-cols-2 gap-6">
                  <Field label={t.whatsapp} error={errors.whatsapp}>
                    <input
                      className="field"
                      placeholder="+584121234567"
                      value={form.whatsapp}
                      onChange={(e) => upd("whatsapp", e.target.value)}
                    />
                  </Field>
                  <Field label={t.email} error={errors.email}>
                    <input
                      className="field"
                      type="email"
                      placeholder={t.emailPh}
                      value={form.email}
                      onChange={(e) => upd("email", e.target.value)}
                    />
                  </Field>
                </div>

                <div className="grid md:grid-cols-2 gap-6">
                  <Field label={t.recruiterAssigned} optional={t.optional}>
                    <input
                      className="field"
                      placeholder={t.recruiterAssignedPh}
                      value={recruiterId}
                      readOnly
                    />
                  </Field>
                  <Field label={t.referredBy} optional={t.optional}>
                    <input
                      className="field"
                      placeholder={t.referredByPh}
                      value={form.referred_by}
                      onChange={(e) => upd("referred_by", e.target.value)}
                    />
                  </Field>
                </div>
              </div>
            )}

            {/* STEP 2 — Logística y Ubicación */}
            {step === 2 && (
              <div className="space-y-8 slide-in" key="step2">
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-cyan-400 flex items-center justify-center text-sm font-bold text-black">
                    📍
                  </div>
                  <div>
                    <div className="text-lg font-bold text-white">{t.logisticsTitle}</div>
                    <div className="text-xs text-zinc-400">{t.logisticsSubtitle}</div>
                  </div>
                </div>

                <Field label={t.address} error={errors.address}>
                  <input
                    className="field"
                    placeholder={t.addressPh}
                    value={form.address}
                    onChange={(e) => upd("address", e.target.value)}
                  />
                </Field>

                <Field label={t.referencePoint} optional={t.optional}>
                  <textarea
                    className="field min-h-[100px] resize-none"
                    placeholder={t.referencePointPh}
                    value={form.reference_point}
                    onChange={(e) => upd("reference_point", e.target.value)}
                  />
                </Field>

                <Field label={t.environmentType} error={errors.environment_type}>
                  <div className="grid md:grid-cols-2 gap-3">
                    <CardSelect
                      active={form.environment_type === "domestic"}
                      onClick={() => upd("environment_type", "domestic")}
                      icon="🏠"
                      title={t.domesticEnv}
                    />
                    <CardSelect
                      active={form.environment_type === "commercial"}
                      onClick={() => upd("environment_type", "commercial")}
                      icon="🏢"
                      title={t.commercialEnv}
                    />
                  </div>
                </Field>

                {form.environment_type === "commercial" && (
                  <div className="fade-in">
                    <Field label={t.businessName} error={errors.business_name}>
                      <input
                        className="field"
                        placeholder={t.businessNamePh}
                        value={form.business_name}
                        onChange={(e) => upd("business_name", e.target.value)}
                      />
                    </Field>
                  </div>
                )}
              </div>
            )}

            {/* STEP 3 — Compromiso y Pagos */}
            {step === 3 && (
              <div className="space-y-8 slide-in" key="step3">
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-cyan-400 flex items-center justify-center text-sm font-bold text-black">
                    💎
                  </div>
                  <div>
                    <div className="text-lg font-bold text-white">{t.commitmentTitle}</div>
                    <div className="text-xs text-zinc-400">{t.commitmentSubtitle}</div>
                  </div>
                </div>

                <Field label={t.paymentMethod} error={errors.payment_method}>
                  <div className="grid md:grid-cols-3 gap-3">
                    {PAYMENT_METHODS.map((pm) => (
                      <div
                        key={pm}
                        onClick={() => upd("payment_method", pm)}
                        className={cn("card-select text-center !p-4", form.payment_method === pm && "active")}
                      >
                        <div className="text-2xl mb-1">{pm === "Binance Pay (USDT)" ? "₿" : pm === "Zelle" ? "💳" : "📱"}</div>
                        <div className="text-xs font-semibold">{pm}</div>
                      </div>
                    ))}
                  </div>
                </Field>

                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      id="time-commitment"
                      checked={form.time_commitment}
                      onChange={(e) => upd("time_commitment", e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded border-slate-300 focus:ring-2 focus:ring-violet-400"
                    />
                    <label htmlFor="time-commitment" className="text-sm text-zinc-300 cursor-pointer">
                      {t.timeCommitmentLabel}
                    </label>
                  </div>
                  {errors.time_commitment && (
                    <div className="text-xs text-rose-400 flex items-center gap-1.5">
                      <span>⚠</span>
                      {errors.time_commitment}
                    </div>
                  )}

                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      id="privacy-acceptance"
                      checked={form.privacy_accepted}
                      onChange={(e) => upd("privacy_accepted", e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded border-slate-300 focus:ring-2 focus:ring-violet-400"
                    />
                    <label htmlFor="privacy-acceptance" className="text-sm text-zinc-300 cursor-pointer">
                      {t.privacyAcceptanceLabel}
                    </label>
                  </div>
                  {errors.privacy_accepted && (
                    <div className="text-xs text-rose-400 flex items-center gap-1.5">
                      <span>⚠</span>
                      {errors.privacy_accepted}
                    </div>
                  )}
                </div>

                {/* File uploads */}
                <div className="grid md:grid-cols-3 gap-5">
                  <Dropzone
                    label={t.pcSpecs}
                    hint={t.pcSpecsHint}
                    icon="🖥️"
                    file={files.pcSpecs}
                    onFile={(f) => setFiles((s) => ({ ...s, pcSpecs: f }))}
                    onRemove={() => setFiles((s) => ({ ...s, pcSpecs: null }))}
                    accept="image/*"
                  />
                  <Dropzone
                    label={t.cvDoc}
                    hint={t.cvDocHint}
                    icon="📑"
                    file={files.primaryDoc}
                    onFile={(f) => setFiles((s) => ({ ...s, primaryDoc: f }))}
                    onRemove={() => setFiles((s) => ({ ...s, primaryDoc: null }))}
                    accept=".pdf,.doc,.docx"
                  />
                </div>
              </div>
            )}
          </div>

          {/* NAV BUTTONS */}
          <div className="mt-10 pt-6 border-t border-white/5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-4">
              <button onClick={back} className={cn("btn btn-ghost", step === 0 && "opacity-40 pointer-events-none")}>
                ← {t.back}
              </button>
              <div className="text-[10px] mono text-zinc-600 hidden md:block">
                {lang === "en" ? "All fields are encrypted · GDPR compliant" : "Todos los campos están cifrados · Cumple GDPR"}
              </div>
              {step < total - 1 ? (
                <button onClick={next} className="btn btn-primary">
                  {t.next} →
                </button>
              ) : (
                <button
                  onClick={submit}
                  disabled={submitting}
                  className={cn("btn btn-primary")}
                >
                  {submitting ? (
                    <>
                      <span className="animate-spin">◌</span> {t.submitting}
                    </>
                  ) : (
                    <>
                      {t.submit} ✦
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="text-center mt-8 text-xs text-zinc-600">{t.footer}</div>
      </main>

      {/* ERROR MODAL */}
      {showError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl">
          <div className="glass-strong rounded-3xl p-8 max-w-md w-full text-center fade-in border-rose-500/30">
            <div className="w-16 h-16 mx-auto rounded-full bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-3xl mb-4">
              ⚠
            </div>
            <h2 className="text-2xl font-bold text-white mb-2">{step === 0 && showError === t.hardGateFailedMsg ? t.hardGateFailed : t.errorTitle}</h2>
            <p className="text-zinc-400 text-sm">{showError}</p>
            <div className="mt-4 p-3 bg-black/40 rounded-lg text-xs mono text-rose-300 break-all text-left">
              {showError}
            </div>
            <button
              onClick={() => setShowError(null)}
              className="btn btn-ghost mt-6 w-full justify-center"
            >
              {t.errorClose}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
