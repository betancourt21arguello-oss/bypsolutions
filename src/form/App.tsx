import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import * as pdfjsLib from "pdfjs-dist";
import * as mammoth from "mammoth";
import { CheckCircle2 } from "lucide-react";
import { supabase, uploadFileToSupabase, sendCredentialsEmail, resendCredentialsEmail, signUp, signIn, getSession, signOut, HAS_SUPABASE } from "./supabaseClient";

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
    add: "Add",
    select: "Select",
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
    s1: "Profile",
    s2: "Contact & Availability",
    s3: "Skills & Tools",
    s4: "Experience & Education",
    s5: "System & Documents",
    s6: "Compensation & Media",
    profileDetails: "Profile Details",
    fullName: "Full Name",
    fullNamePh: "e.g. Maria Rodriguez",
    role: "Desired Role",
    category: "Category",
    summary: "Professional Summary",
    summaryPh: "Tell us about your background, strengths, and what makes you exceptional...",
    chars: "characters",
    minChars: "Minimum 50 characters",
    whatsapp: "WhatsApp Number",
    email: "Email Address",
    emailPh: "you@example.com",
    commitment: "Work Commitment",
    fullTime: "Full-Time",
    partTime: "Part-Time",
    fullTimeDesc: "40+ hours per week, dedicated availability",
    partTimeDesc: "Up to 25 hours per week, flexible schedule",
    availability: "Availability Matrix",
    availabilitySub: "Tap the cells when you're available to work (your local time).",
    selectAll: "Select Weekdays 9–5",
    clearAll: "Clear",
    languages: "Languages Spoken",
    languagesSub: "Add the languages you speak and your proficiency level.",
    addLang: "Add language",
    native: "Native",
    fluent: "Fluent",
    conversational: "Conversational",
    toolsTitle: "Tools & Platforms",
    toolsSub: "Select all the tools and platforms you are proficient in. This helps us match you with the right projects.",
    experience: "Work Experience",
    addExperience: "+ Add experience",
    company: "Company",
    roleField: "Role",
    duration: "Duration (e.g. Jan 2020 – Present)",
    education: "Education",
    addEducation: "+ Add education",
    institution: "Institution",
    degree: "Degree",
    year: "Year",
    pcSpecs: "PC Specs Screenshot",
    pcSpecsHint: "Our platform extracts system details (CPU, RAM, OS) directly from the image via OCR verification.",
    speedTest: "Internet Speed Test",
    speedTestHint: "Upload a screenshot from Speedtest.net showing your network speed.",
    cvDoc: "Primary Document",
    cvDocHint: "Upload your official CV or Cover Letter (PDF).",
    uploadHere: "Click or drop file here",
    salaryTitle: "Compensation",
    salaryNote: "Our standard competitive base compensation rates average $3.00 USD per hour for standard administrative, operational, and customer support roles.",
    specializedQ: "Do you want to apply for these virtual assistant roles, or are you looking to apply for specialized roles with more advanced requirements and limited availability?",
    specializedHint: "Choose Yes only if your profile is specialized, technical, strategic, or niche. You can then enter a rate between $3.00 and $9.00 USD per hour.",
    rateLabel: "Desired Hourly Rate (USD)",
    photo: "Profile Photo URL",
    photoPh: "https://your-photo-link.com",
    portfolio: "Portfolio Link",
    portfolioPh: "https://your-portfolio.com",
    portfolioSub: "Share a link to your portfolio, website, or online profile (e.g. Behance, Dribbble, personal site).",
    mediaIntroTitle: "Video / Audio Introduction",
    mediaIntroSub: "Record a short introduction video (1–3 minutes) where you talk about yourself, highlight your experience, skills, and what makes you a great fit.",
    mediaIntroInstructions: "If applying to a bilingual role, record in English. If applying for a Spanish-speaking role, record in Spanish only.",
    mediaIntroPh: "Loom, YouTube, Drive, SoundCloud...",
    mediaType: "Media Type",
    video: "Video",
    audio: "Audio",
    personalityTitle: "Personality Type",
    personalitySub: "We use the 16Personalities framework to help understand your work style.",
    personalityLink: "Take the free test at 16Personalities.com",
    yes: "Yes",
    no: "No",
    tos: "Terms of Service",
    agreeTos: "I agree to the",
    successTitle: "Application Received",
    successMsg: "Thank you for applying to ByP Solutions. Our recruitment team will review your profile within 3–5 business days.",
    backHome: "Submit another application",
    portalCredentials: "Portal Credentials",
    portalUsername: "Username",
    portalPassword: "Password",
    portalSave: "Save these credentials securely. You'll use them to access your candidate portal.",
    portalAccess: "Access Candidate Portal",
    errorTitle: "Submission Error",
    errorMsg: "We couldn't submit your application. This may be due to Row-Level Security policies or a network issue.",
    errorClose: "Close",
    fieldRequired: "This field is required",
    invalidEmail: "Please enter a valid email",
    summaryShort: "Summary must be at least 50 characters",
    footer: "© 2026 ByP Solutions · Premium Virtual Assistant Talent",
    resendTitle: "Resend Credentials",
    resendMsg: "Enter your email to resend your portal credentials.",
    resendEmailLabel: "Email Address",
    resendEmailPh: "you@example.com",
    resendBtn: "Resend Credentials",
    resending: "Resending...",
    resendSuccess: "Credentials sent! Check your email.",
    resendError: "Could not resend credentials. Please try again.",
    authTitle: "Welcome back",
    authSubtitle: "Start your application in seconds.",
    authRegisterTitle: "Create your account",
    authPassword: "Password",
    authPasswordPh: "Enter a password",
    authPasswordHint: "Use at least 6 characters.",
    authRegisterBtn: "Create account",
    authLoginBtn: "Continue",
    authHaveAccount: "Already have an account?",
    authSignIn: "Sign in",
    authNoAccount: "Don't have an account?",
    authCreateOne: "Create one",
  },
  es: {
    brand: "ByP Solutions",
    tagline: "Postúlate para unirte a nuestra red élite de talento virtual",
    step: "Paso",
    of: "de",
    next: "Continuar",
    back: "Atrás",
    add: "Agregar",
    select: "Seleccionar",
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
    s1: "Perfil",
    s2: "Contacto y Disponibilidad",
    s3: "Habilidades y Herramientas",
    s4: "Experiencia y Educación",
    s5: "Sistema y Documentos",
    s6: "Compensación y Medios",
    profileDetails: "Detalles del Perfil",
    fullName: "Nombre Completo",
    fullNamePh: "ej. María Rodríguez",
    role: "Puesto Deseado",
    category: "Categoría",
    summary: "Resumen Profesional",
    summaryPh: "Cuéntanos sobre tu trayectoria, fortalezas y lo que te hace excepcional...",
    chars: "caracteres",
    minChars: "Mínimo 50 caracteres",
    whatsapp: "Número de WhatsApp",
    email: "Correo Electrónico",
    emailPh: "tu@ejemplo.com",
    commitment: "Compromiso Laboral",
    fullTime: "Tiempo Completo",
    partTime: "Medio Tiempo",
    fullTimeDesc: "40+ horas por semana, disponibilidad dedicada",
    partTimeDesc: "Hasta 25 horas por semana, horario flexible",
    availability: "Matriz de Disponibilidad",
    availabilitySub: "Toca las casillas en las que estás disponible (tu hora local).",
    selectAll: "Seleccionar L–V 9–5",
    clearAll: "Limpiar",
    languages: "Idiomas Hablados",
    languagesSub: "Agrega los idiomas que hablas y tu nivel de dominio.",
    addLang: "Agregar idioma",
    native: "Nativo",
    fluent: "Fluido",
    conversational: "Conversacional",
    toolsTitle: "Herramientas y Plataformas",
    toolsSub: "Selecciona todas las herramientas y plataformas en las que eres competente.",
    experience: "Experiencia Laboral",
    addExperience: "+ Agregar experiencia",
    company: "Empresa",
    roleField: "Puesto",
    duration: "Duración (ej. Ene 2020 – Presente)",
    education: "Educación",
    addEducation: "+ Agregar educación",
    institution: "Institución",
    degree: "Título",
    year: "Año",
    pcSpecs: "Captura de Especificaciones del PC",
    pcSpecsHint: "Nuestra plataforma extrae los detalles del sistema (CPU, RAM, SO) directamente desde la imagen mediante verificación OCR.",
    speedTest: "Test de Velocidad de Internet",
    speedTestHint: "Sube una captura desde Speedtest.net mostrando tu velocidad de red.",
    cvDoc: "Documento Principal",
    cvDocHint: "Sube tu CV oficial o Carta de Presentación (PDF).",
    uploadHere: "Haz clic o arrastra el archivo aquí",
    salaryTitle: "Compensación",
    salaryNote: "Nuestras tarifas de compensación base competitiva estándar promedian $3.00 USD por hora para roles administrativos, operativos y de atención al cliente.",
    specializedQ: "¿Quieres postularte a estos roles de asistente virtual o buscas aplicar a roles especializados con requisitos más avanzados y disponibilidad limitada?",
    specializedHint: "Elige Sí solo si tu perfil es especializado, técnico, estratégico o de nicho. Podrás indicar una tarifa entre $3.00 y $9.00 USD por hora.",
    rateLabel: "Tarifa Deseada por Hora (USD)",
    photo: "URL de Foto de Perfil",
    photoPh: "https://enlace-de-tu-foto.com",
    portfolio: "Enlace de Portafolio",
    portfolioPh: "https://tu-portafolio.com",
    portfolioSub: "Comparte un enlace a tu portafolio, sitio web o perfil en línea (ej. Behance, Dribbble, sitio personal).",
    mediaIntroTitle: "Video / Audio de Presentación",
    mediaIntroSub: "Graba un breve video de presentación (1–3 minutos) donde hables sobre ti, destaca tu experiencia, habilidades y por qué eres un gran candidato.",
    mediaIntroInstructions: "Si te postulas para un rol bilingüe, graba en inglés. Si es para un puesto en español, graba únicamente en español.",
    mediaIntroPh: "Loom, YouTube, Drive, SoundCloud...",
    mediaType: "Tipo de Medio",
    video: "Video",
    audio: "Audio",
    personalityTitle: "Tipo de Personalidad",
    personalitySub: "Usamos el marco de 16Personalities para entender mejor tu estilo de trabajo.",
    personalityLink: "Haz el test gratuito en 16Personalities.com",
    yes: "Sí",
    no: "No",
    tos: "Términos de Servicio",
    agreeTos: "Acepto los",
    successTitle: "Solicitud Recibida",
    successMsg: "Gracias por postularte a ByP Solutions. Nuestro equipo de reclutamiento revisará tu perfil en 3–5 días hábiles.",
    backHome: "Enviar otra solicitud",
    portalCredentials: "Credenciales del Portal",
    portalUsername: "Usuario",
    portalPassword: "Contraseña",
    portalSave: "Guarda estas credenciales de forma segura. Las usarás para acceder a tu portal de candidato.",
    portalAccess: "Acceder al Portal de Candidato",
    errorTitle: "Error de Envío",
    errorMsg: "No pudimos enviar tu solicitud. Esto puede deberse a políticas de seguridad (RLS) o un problema de red.",
    errorClose: "Cerrar",
    fieldRequired: "Este campo es obligatorio",
    invalidEmail: "Ingresa un correo válido",
    summaryShort: "El resumen debe tener al menos 50 caracteres",
    footer: "© 2026 ByP Solutions · Talento Premium de Asistentes Virtuales",
    resendTitle: "Reenviar Credenciales",
    resendMsg: "Ingresa tu correo para reenviar tus credenciales del portal.",
    resendEmailLabel: "Correo Electrónico",
    resendEmailPh: "tu@ejemplo.com",
    resendBtn: "Reenviar Credenciales",
    resending: "Reenviando...",
    resendSuccess: "¡Credenciales enviadas! Revisa tu correo.",
    resendError: "No se pudieron reenviar las credenciales. Intenta de nuevo.",
    authTitle: "Bienvenido de nuevo",
    authSubtitle: "Comienza tu solicitud en segundos.",
    authRegisterTitle: "Crea tu cuenta",
    authPassword: "Contraseña",
    authPasswordPh: "Ingresa una contraseña",
    authPasswordHint: "Usa al menos 6 caracteres.",
    authRegisterBtn: "Crear cuenta",
    authLoginBtn: "Continuar",
    authHaveAccount: "¿Ya tienes cuenta?",
    authSignIn: "Inicia sesión",
    authNoAccount: "¿No tienes cuenta?",
    authCreateOne: "Crea una",
  },
};

// ========== STATIC OPTIONS ==========
const CATEGORIES = [
  { id: 1, en: "Sales & Marketing", es: "Ventas y Marketing" },
  { id: 2, en: "Customer Service", es: "Atención al Cliente" },
  { id: 3, en: "Administrative", es: "Administrativo" },
  { id: 4, en: "Creative & Design", es: "Creativo y Diseño" },
  { id: 5, en: "Technical & IT", es: "Técnico y TI" },
];
const ROLES = [
  "Appointment Setter", "Sales Development Rep", "Customer Success Manager",
  "Virtual Executive Assistant", "Social Media Manager", "Graphic Designer",
  "Data Entry Specialist", "Content Writer", "Project Manager", "Other",
];
const COUNTRY_CODES = [
  { code: "+1", flag: "🇺🇸", name: "US" },
  { code: "+52", flag: "🇲🇽", name: "MX" },
  { code: "+57", flag: "🇨🇴", name: "CO" },
  { code: "+58", flag: "🇻🇪", name: "VE" },
  { code: "+54", flag: "🇦🇷", name: "AR" },
  { code: "+56", flag: "🇨🇱", name: "CL" },
  { code: "+51", flag: "🇵🇪", name: "PE" },
  { code: "+34", flag: "🇪🇸", name: "ES" },
  { code: "+1", flag: "🇨🇦", name: "CA" },
  { code: "+55", flag: "🇧🇷", name: "BR" },
  { code: "+44", flag: "🇬🇧", name: "UK" },
  { code: "+63", flag: "🇵🇭", name: "PH" },
];
const LANG_OPTIONS = ["English", "Spanish", "Portuguese", "French", "Italian", "German", "Chinese", "Tagalog"];
const HOURS = [
  { label: "6–9 AM", range: "06-09" },
  { label: "9–12 PM", range: "09-12" },
  { label: "12–3 PM", range: "12-15" },
  { label: "3–6 PM", range: "15-18" },
  { label: "6–9 PM", range: "18-21" },
  { label: "9–12 AM", range: "21-24" },
];
const STEPS_KEYS = ["s1", "s2", "s3", "s4", "s5", "s6"];

const TOOLS_OPTIONS = [
  "15Five", "1Password", "ActiveCampaign", "ADP", "Adobe Illustrator", "Adobe Photoshop",
  "Affinity Designer", "After Effects", "Ahrefs", "Airbyte", "Akamai", "Amplitude",
  "Apple Notes", "Apollo.io", "Asana", "Ashby", "Auth0", "AWS", "BambooHR", "Bear",
  "BetterCloud", "BigCommerce", "Bill.com", "Bitbucket", "Blender", "Brex", "Buffer",
  "Cal.com", "Calendly", "Canva", "CapCut", "Chargebee", "Cinema 4D", "CircleCI",
  "Clearbit", "Clearscope", "Clerky", "ClickUp", "Cloudflare", "Codeium", "Coda",
  "Confluence", "Contractbook", "CrowdStrike", "GHL", "Cursor", "Crazy Egg",
  "DaVinci Resolve", "Datadog", "dbt", "Deel", "Descript", "DigitalOcean", "Discord",
  "Docker", "DocuSign", "Document360", "Doodle", "Drata", "ElevenLabs", "Etsy Seller",
  "Evernote", "Expensify", "FigJam", "Figma", "Final Cut Pro", "Fivetran", "Flexport",
  "Framer", "FreshBooks", "Freshdesk", "Freshservice", "Front", "Gainsight", "Gemini",
  "GitHub", "GitHub Actions", "GitHub Copilot", "GitLab", "Gmail", "GoHighLevel",
  "Google Ads", "Google Analytics 4", "Google Cloud Platform (GCP)", "Google Meet",
  "Google Workspace", "Gorgias", "Grafana", "Greenhouse", "Gusto", "Heap", "Help Scout",
  "Hootsuite", "Hotjar", "HubSpot", "IntelliJ IDEA", "Intercom", "Ironclad", "Jenkins",
  "Jira", "Jira Product Discovery", "Jira Service Management", "Josys", "Juro",
  "Klaviyo", "Kubernetes", "Lattice", "Later", "Lemlist", "Leonardo.ai", "Lever",
  "LinkedIn Campaign Manager", "Linear", "Looker", "Lusha", "Mailchimp", "Make",
  "Marketo", "Magento", "Maya", "Meta Business Suite", "Metabase", "Microsoft Azure",
  "Microsoft Dynamics 365", "Microsoft Entra", "Microsoft Teams", "Midjourney", "Miro",
  "Mixpanel", "MongoDB", "Monday.com", "Moz", "Mural", "Murf.ai", "MySQL", "n8n",
  "New Relic", "Notion", "Obsidian", "Okta", "Oracle NetSuite", "Outlook", "Outreach",
  "Oyster", "Palo Alto Networks", "PandaDoc", "PayPal", "Perplexity", "Pipedrive",
  "Plausible", "PostgreSQL", "PostHog", "Power BI", "Premiere Pro", "Productboard",
  "Proposify", "QuickBooks Online", "Ramp", "Reclaim.ai", "Redis", "Remote", "Recurly",
  "Rippling", "Roam Research", "RunwayML", "Salesforce", "Salesloft", "SAP", "Scribe",
  "Seamless.ai", "Secureframe", "Semrush", "SentinelOne", "Sentry", "ServiceNow",
  "Shippo", "ShipStation", "Shopify", "Shortwave", "Sketch", "Snowflake", "Sora",
  "Splunk", "Sprout Social", "Square", "Squarespace", "Stitch", "Stripe",
  "Stripe Atlas", "Suno", "Supabase", "SurferSEO", "Synthesia", "Tableau", "Tabnine",
  "Tango", "Terraform", "Things", "TickTick", "TikTok Ads", "TikTok Shop", "Todoist",
  "Totango", "Tray.io", "Trello", "UiPath", "Vanta", "Vendr", "Visual Studio",
  "VS Code", "Vercel", "Webex", "Webflow", "Wix", "Wiz", "WooCommerce", "Workable",
  "Workday", "WordPress", "Xcode", "Xero", "Zendesk", "Zoho CRM", "Zoom", "ZoomInfo",
  "Zscaler",
].sort();

const PERSONALITY_TYPES = [
  { type: "INTJ", label: "The Architect", icon: "🏗️", group: "Analysts", gc: "#7257c7" },
  { type: "INTP", label: "The Logician", icon: "🔬", group: "Analysts", gc: "#7257c7" },
  { type: "ENTJ", label: "The Commander", icon: "👑", group: "Analysts", gc: "#7257c7" },
  { type: "ENTP", label: "The Debater", icon: "💡", group: "Analysts", gc: "#7257c7" },
  { type: "INFJ", label: "The Advocate", icon: "🕯️", group: "Diplomats", gc: "#0f8f5f" },
  { type: "INFP", label: "The Mediator", icon: "🌈", group: "Diplomats", gc: "#0f8f5f" },
  { type: "ENFJ", label: "The Protagonist", icon: "🎭", group: "Diplomats", gc: "#0f8f5f" },
  { type: "ENFP", label: "The Campaigner", icon: "🎉", group: "Diplomats", gc: "#0f8f5f" },
  { type: "ISTJ", label: "The Logistician", icon: "📋", group: "Sentinels", gc: "#08798f" },
  { type: "ISFJ", label: "The Defender", icon: "🛡️", group: "Sentinels", gc: "#08798f" },
  { type: "ESTJ", label: "The Executive", icon: "👔", group: "Sentinels", gc: "#08798f" },
  { type: "ESFJ", label: "The Consul", icon: "🤝", group: "Sentinels", gc: "#08798f" },
  { type: "ISTP", label: "The Virtuoso", icon: "🔧", group: "Explorers", gc: "#c77700" },
  { type: "ISFP", label: "The Adventurer", icon: "🎨", group: "Explorers", gc: "#c77700" },
  { type: "ESTP", label: "The Entrepreneur", icon: "🏃", group: "Explorers", gc: "#c77700" },
  { type: "ESFP", label: "The Entertainer", icon: "🌟", group: "Explorers", gc: "#c77700" },
];

// ========== UTIL ==========
const cn = (...c: (string | false | undefined | null)[]) => c.filter(Boolean).join(" ");
const emailRx = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
  full_name: string;
  role_type: string;
  category_id: string;
  summary: string;
  whatsapp_cc: string;
  whatsapp_num: string;
  email: string;
  job_type: string;
  availability: Record<string, string[]>;
  languages: LanguageEntry[];
  tools: string[];
  is_specialized: boolean;
  salary_expectation: number;
  experience: ExperienceEntry[];
  education: EducationEntry[];
  photo_url: string;
  portfolio_url: string;
  media_intro_url: string;
  media_type: string;
  personality_type: string;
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
              {t[STEPS_KEYS[i]]}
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
  const total = STEPS_KEYS.length;
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [showError, setShowError] = useState<string | null>(null);
  const [showResend, setShowResend] = useState(false);
  const [resendEmail, setResendEmail] = useState("");
  const [resendLoading, setResendLoading] = useState(false);
  const [resendSuccess, setResendSuccess] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);
  const [authView, setAuthView] = useState<"loading" | "register" | "login" | "form">("loading");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isDuplicateEmail, setIsDuplicateEmail] = useState(false);
  const [user, setUser] = useState<any>(null);

  useEffect(() => {
    if (!HAS_SUPABASE) {
      console.warn("[Form] Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your .env file and restart the dev server.");
    }
  }, [HAS_SUPABASE]);

  useEffect(() => {
    if (!HAS_SUPABASE) {
      setAuthView("form");
      return;
    }
    let mounted = true;
    (async () => {
      const { session } = await getSession();
      if (mounted) {
        setUser(session?.user ?? null);
        setAuthView(session ? "form" : "register");
      }
    })();
    return () => { mounted = false; };
  }, [HAS_SUPABASE]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    setIsDuplicateEmail(false);
    try {
      if (authView === "register") {
        const { data, error } = await signUp(authEmail.trim(), authPassword);
        if (error) {
          const msg = (error.message || "").toLowerCase();
          const isDuplicate =
            msg.includes("already registered") ||
            msg.includes("user_already_exists") ||
            msg.includes("email_exists") ||
            msg.includes("already exists");
          if (isDuplicate) {
            setIsDuplicateEmail(true);
            setAuthError(
              lang === "en"
                ? "User already registered. Please sign in."
                : "Usuario ya registrado. Inicia sesión."
            );
            setAuthLoading(false);
            return;
          }
          throw error;
        }
        setUser(data.user ?? null);
        setAuthView("form");
      } else {
        const { data, error } = await signIn(authEmail.trim(), authPassword);
        if (error) throw error;
        setUser(data.user ?? null);
        setAuthView("form");
      }
    } catch (err: any) {
      setAuthError(err.message || "Authentication error");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await signOut();
    setUser(null);
    setAuthView("login");
  };

  // ===== Form State =====
  const [form, setForm] = useState<FormState>({
    full_name: "",
    role_type: "",
    category_id: "",
    summary: "",
    whatsapp_cc: "+58",
    whatsapp_num: "",
    email: "",
    job_type: "Full-Time",
    availability: {},
    languages: [],
    tools: [],
    is_specialized: false,
    salary_expectation: 3.0,
    experience: [{ company: "", role: "", duration: "" }],
    education: [{ institution: "", degree: "", year: "" }],
    photo_url: "",
    portfolio_url: "",
    media_intro_url: "",
    media_type: "video",
    personality_type: "",
  });
  const [agreeTos, setAgreeTos] = useState(false);
  const [portalCreds, setPortalCreds] = useState<{ username: string; password: string } | null>(null);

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
        if (!next.summary && parsed.summary) { next.summary = parsed.summary; filled.push(t.summary); }
        if (!next.email && parsed.email) { next.email = parsed.email; filled.push(t.email); }
        if (!next.whatsapp_num && parsed.whatsapp_num) { next.whatsapp_num = parsed.whatsapp_num; filled.push(t.whatsapp); }
        if (parsed.experience.length) { next.experience = parsed.experience; filled.push(t.experience); }
        if (parsed.education.length) { next.education = parsed.education; filled.push(t.education); }
        if (!next.languages.length && parsed.languages.length) { next.languages = parsed.languages; filled.push(t.languages); }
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
  const updArr = (k: keyof FormState, idx: number, key: string, val: string) =>
    setForm((f) => {
      const arr = [...(f[k] as any[])];
      arr[idx] = { ...arr[idx], [key]: val };
      return { ...f, [k]: arr };
    });
  const addRow = (k: keyof FormState, blank: any) => setForm((f) => ({ ...f, [k]: [...(f[k] as any[]), blank] }));
  const removeRow = (k: keyof FormState, idx: number) =>
    setForm((f) => ({ ...f, [k]: (f[k] as any[]).filter((_, i) => i !== idx) }));

  const toggleCell = (day: string, range: string) =>
    setForm((f) => {
      const cur = f.availability[day] || [];
      const next = cur.includes(range) ? cur.filter((r) => r !== range) : [...cur, range];
      const av = { ...f.availability, [day]: next };
      if (next.length === 0) delete av[day];
      return { ...f, availability: av };
    });

  const presetWeekdays = () => {
    const av: Record<string, string[]> = {};
    ["Mon", "Tue", "Wed", "Thu", "Fri"].forEach((d) => (av[d] = ["09-12", "12-15", "15-18"]));
    setForm((f) => ({ ...f, availability: av }));
  };

  const clearAvailability = () => upd("availability", {});

  // Languages
  const [newLang, setNewLang] = useState("");
  const addLanguage = () => {
    if (!newLang) return;
    if (form.languages.find((l) => l.language === newLang)) return;
    setForm((f) => ({ ...f, languages: [...f.languages, { language: newLang, proficiency: "Fluent" }] }));
    setNewLang("");
  };
  const removeLanguage = (l: string) => setForm((f) => ({ ...f, languages: f.languages.filter((x) => x.language !== l) }));
  const setLangProf = (l: string, p: string) =>
    setForm((f) => ({ ...f, languages: f.languages.map((x) => (x.language === l ? { ...x, proficiency: p } : x)) }));

  // Tools
  const [toolSearch, setToolSearch] = useState("");
  const toolDropdownRef = useRef<HTMLDivElement>(null);
  const toggleTool = (tool: string) =>
    setForm((f) => {
      const tools = f.tools.includes(tool) ? f.tools.filter((t) => t !== tool) : [...f.tools, tool];
      return { ...f, tools };
    });

  const filteredTools = useMemo(() => {
    if (!toolSearch.trim()) return [];
    const q = toolSearch.toLowerCase();
    return TOOLS_OPTIONS.filter((t) => t.toLowerCase().includes(q) && !form.tools.includes(t)).slice(0, 20);
  }, [toolSearch, form.tools]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (toolDropdownRef.current && !toolDropdownRef.current.contains(e.target as Node)) setToolSearch("");
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // Validation
  const validateStep = () => {
    const e: Record<string, string> = {};
    if (step === 0) {
      if (!form.full_name.trim()) e.full_name = t.fieldRequired;
      if (!form.role_type) e.role_type = t.fieldRequired;
      if (!form.category_id) e.category_id = t.fieldRequired;
      if (form.summary.trim().length < 50) e.summary = t.summaryShort;
    }
    if (step === 1) {
      if (!form.whatsapp_num.trim()) e.whatsapp_num = t.fieldRequired;
      if (!form.email.trim()) e.email = t.fieldRequired;
      else if (!emailRx.test(form.email)) e.email = t.invalidEmail;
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

    const e: Record<string, string> = {};
    if (!form.full_name.trim()) e.full_name = t.fieldRequired;
    if (!form.role_type) e.role_type = t.fieldRequired;
    if (!form.category_id) e.category_id = t.fieldRequired;
    if (form.summary.trim().length < 50) e.summary = t.summaryShort;
    if (!form.whatsapp_num.trim()) e.whatsapp_num = t.fieldRequired;
    if (!form.email.trim()) e.email = t.fieldRequired;
    else if (!emailRx.test(form.email)) e.email = t.invalidEmail;
    setErrors(e);
    if (Object.keys(e).length > 0) {
      setSubmitting(false);
      return;
    }

    if (HAS_SUPABASE && !user) {
      setShowError("You must be signed in to submit an application.");
      setSubmitting(false);
      return;
    }

    setSubmitting(true);

    let cvUrl = null, pcSpecsUrl = null, speedTestUrl = null, primaryDocUrl = null;

    if (HAS_SUPABASE) {
      try {
        const uid = user?.id;
        if (files.cv) cvUrl = await uploadFileToSupabase(files.cv, "candidates", uid);
        if (files.pcSpecs) pcSpecsUrl = await uploadFileToSupabase(files.pcSpecs, "candidates", uid);
        if (files.speedTest) speedTestUrl = await uploadFileToSupabase(files.speedTest, "candidates", uid);
        if (files.primaryDoc) primaryDocUrl = await uploadFileToSupabase(files.primaryDoc, "candidates", uid);
      } catch (uploadErr: any) {
        console.error("Upload error:", uploadErr);
        setShowError("File upload failed: " + (uploadErr.message || "Unknown error") + ". If you are behind a proxy/VPN, try disabling it.");
        setSubmitting(false);
        return;
      }
    }

    const payload = {
      full_name: form.full_name,
      role_type: form.role_type,
      category_id: parseInt(form.category_id),
      summary: form.summary,
      whatsapp: `${form.whatsapp_cc} ${form.whatsapp_num}`,
      email: form.email,
      job_type: form.job_type,
      availability: form.availability,
      languages: form.languages,
      tools: form.tools,
      salary_expectation: Number(form.salary_expectation),
      experience: form.experience.filter((x) => x.company || x.role),
      education: form.education.filter((x) => x.institution || x.degree),
      photo_url: form.photo_url || null,
      portfolio_url: form.portfolio_url || null,
      media_intro_url: form.media_intro_url || null,
      media_type: form.media_type,
      personality_type: form.personality_type || null,
      status: "pending_review",
      cv_url: cvUrl,
      pc_specs_url: pcSpecsUrl,
      speed_test_url: speedTestUrl,
      primary_doc_url: primaryDocUrl,
      ...(user?.id ? { user_id: user.id } : {}),
    };

    try {
      if (HAS_SUPABASE) {
        const { error } = await supabase.from("candidates").insert([payload]);
        if (error) throw error;
      } else {
        await new Promise((r) => setTimeout(r, 1200));
        console.log("[DEMO] candidate payload:", payload);
      }

      const uname =
        (form.full_name || "candidate")
          .toLowerCase()
          .replace(/\s+/g, ".")
          .replace(/[^a-z0-9.]/g, "") +
        "." +
        Math.random().toString(36).substring(2, 6);
      const pwd = Math.random().toString(36).substring(2, 10).toUpperCase() + Math.floor(1000 + Math.random() * 9000);
      const creds = { username: uname || "candidate", password: pwd };

      if (HAS_SUPABASE) {
        const { error: credErr } = await supabase
          .from("candidate_credentials")
          .insert([{ portal_username: uname, portal_password: pwd, email: form.email }]);
        if (credErr) throw credErr;

        await sendCredentialsEmail(form.email, form.full_name, uname, pwd);
      }

      const stored = JSON.parse(localStorage.getItem("byp_candidates") || "{}");
      stored[uname] = { ...payload, password: pwd, createdAt: new Date().toISOString() };
      localStorage.setItem("byp_candidates", JSON.stringify(stored));
      setPortalCreds(creds);
      setShowSuccess(true);
    } catch (err: any) {
      console.error(err);
      setShowError(err.message || "Unknown error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!resendEmail.trim()) {
      setResendError("Please enter your email address.");
      return;
    }
    if (!emailRx.test(resendEmail)) {
      setResendError("Please enter a valid email.");
      return;
    }

    setResendLoading(true);
    setResendError(null);
    setResendSuccess(null);

    try {
      await resendCredentialsEmail(resendEmail);
      setResendSuccess(t.resendSuccess);
      setResendEmail("");
    } catch (err: any) {
      console.error(err);
      setResendError(err.message || t.resendError);
    } finally {
      setResendLoading(false);
    }
  };

  const resetAll = () => {
    setShowSuccess(false);
    setStep(0);
    setForm({
      full_name: "",
      role_type: "",
      category_id: "",
      summary: "",
      whatsapp_cc: "+1",
      whatsapp_num: "",
      email: "",
      job_type: "Full-Time",
      availability: {},
      languages: [],
      tools: [],
      is_specialized: false,
      salary_expectation: 3.0,
      experience: [{ company: "", role: "", duration: "" }],
      education: [{ institution: "", degree: "", year: "" }],
      photo_url: "",
      portfolio_url: "",
      media_intro_url: "",
      media_type: "video",
      personality_type: "",
    });
    setFiles({ cv: null, pcSpecs: null, speedTest: null, primaryDoc: null });
    setParseState("idle");
  };

  const daysList = lang === "en" ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] : ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

  if (authView !== "form") {
    const isRegister = authView === "register";
    return (
      <div className="min-h-screen flex items-center justify-center p-5 relative">
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse at center top, rgba(183,156,255,0.28), transparent 60%), radial-gradient(ellipse at 80% 20%, rgba(154,215,229,0.22), transparent 55%), radial-gradient(ellipse at 20% 80%, rgba(255,215,186,0.20), transparent 55%)",
          }}
        />
        <div className="w-full max-w-5xl grid lg:grid-cols-2 gap-6 relative fade-in">
          <div
            className="hidden lg:flex flex-col justify-between rounded-3xl p-10"
            style={{ background: "linear-gradient(135deg, #f5f3ff, #e0f2fe, #ffe4e6)" }}
          >
            <div>
              <h2 className="text-3xl font-extrabold leading-tight text-[#172033]">
                {lang === "en" ? "Join the future of remote talent." : "Únete al futuro del talento remoto."}
              </h2>
              <p className="text-zinc-500 text-base mt-3">
                {lang === "en"
                  ? "Start your application today. It only takes a few minutes to create your profile and access the best opportunities."
                  : "Comienza tu solicitud hoy. Solo toma unos minutos crear tu perfil y acceder a las mejores oportunidades."}
              </p>
              <div className="mt-8 space-y-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 text-violet-300" />
                  <span className="text-[#172033]">{lang === "en" ? "Transparent selection process" : "Proceso de selección transparente"}</span>
                </div>
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 text-violet-300" />
                  <span className="text-[#172033]">{lang === "en" ? "Training and ongoing support" : "Entrenamiento y soporte continuo"}</span>
                </div>
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 text-violet-300" />
                  <span className="text-[#172033]">{lang === "en" ? "Competitive compensation" : "Excelente esquema de compensación"}</span>
                </div>
              </div>
            </div>
            <div className="text-xs text-zinc-500">© {new Date().getFullYear()} ByP Solutions</div>
          </div>

          <div className="glass-strong rounded-3xl p-8 md:p-10 relative">
            <div className="flex justify-end mb-4">
              <LangSwitch lang={lang} setLang={setLang} />
            </div>
            <div className="text-center mb-8">
              <img
                src="https://bypsolutionsbpo.com/img/logo.png"
                alt="ByP Solutions"
                className="w-14 h-14 mx-auto rounded-2xl object-cover ring-1 ring-white/15 mb-4"
              />
              <h1 className="text-2xl md:text-3xl font-extrabold text-[#172033] grad-text">
                {isRegister ? (lang === "en" ? "Create your account" : "Crea tu cuenta") : (lang === "en" ? "Welcome back" : "Bienvenido de nuevo")}
              </h1>
              <p className="text-zinc-500 text-sm mt-2">
                {lang === "en" ? "Step 1: start your application" : "Paso 1: inicia tu aplicación"}
              </p>
            </div>
            <form onSubmit={handleAuth} className="space-y-5">
              <div>
                <label className="label">{t.email}</label>
                <input
                  className="field"
                  type="email"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder={t.emailPh}
                  required
                />
              </div>
              <div>
                <label className="label">{t.authPassword}</label>
                <input
                  className="field"
                  type="password"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder={t.authPasswordPh}
                  required
                  minLength={6}
                />
                {isRegister && (
                  <div className="text-[11px] text-zinc-500 mt-1">
                    {t.authPasswordHint}
                  </div>
                )}
              </div>
              {authError && (
                <div className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-xl p-3">
                  {authError}
                  {isDuplicateEmail && (
                    <button
                      type="button"
                      onClick={() => { setAuthView("login"); setAuthError(null); setIsDuplicateEmail(false); }}
                      className="block mt-2 text-violet-300 hover:text-white font-semibold"
                    >
                      {lang === "en" ? "Sign in" : "Inicia sesión"}
                    </button>
                  )}
                </div>
              )}
              <button type="submit" disabled={authLoading} className={cn("btn btn-primary w-full justify-center")}>
                {authLoading ? (
                  <span className="animate-spin">◌</span>
                ) : isRegister ? (
                  t.authRegisterBtn
                ) : (
                  t.authLoginBtn
                )}
              </button>
            </form>
            <div className="mt-6 text-center text-xs text-zinc-500">
              {isRegister ? (
                <>
                  {t.authHaveAccount}{" "}
                  <button type="button" onClick={() => { setAuthView("login"); setAuthError(null); }} className="text-violet-300 hover:text-white font-semibold">
                    {t.authSignIn}
                  </button>
                </>
              ) : (
                <>
                  {t.authNoAccount}{" "}
                  <button type="button" onClick={() => { setAuthView("register"); setAuthError(null); }} className="text-violet-300 hover:text-white font-semibold">
                    {t.authCreateOne}
                  </button>
                </>
              )}
            </div>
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
          {user && (
            <button onClick={handleLogout} className="text-[11px] font-bold text-zinc-400 hover:text-white border border-white/10 rounded-full px-3 py-1.5">
              {lang === "en" ? "Sign out" : "Cerrar sesión"}
            </button>
          )}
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
            {/* STEP 0 — Profile + Fast Track */}
            {step === 0 && (
              <div className="space-y-10 slide-in" key="step0">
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

                {/* Divider */}
                <div className="flex items-center gap-3">
                  <div className="flex-1 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent" />
                  <div className="text-[10px] mono uppercase tracking-[0.25em] text-zinc-600">{t.profileDetails}</div>
                  <div className="flex-1 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent" />
                </div>

                {/* PROFILE FIELDS */}
                <div className="grid md:grid-cols-2 gap-6">
                  <Field label={t.fullName} error={errors.full_name}>
                    <input
                      className="field"
                      placeholder={t.fullNamePh}
                      value={form.full_name}
                      onChange={(e) => upd("full_name", e.target.value)}
                    />
                  </Field>
                  <Field label={t.role} error={errors.role_type}>
                    <select className="field" value={form.role_type} onChange={(e) => upd("role_type", e.target.value)}>
                      <option value="">— {t.select} —</option>
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>

                <Field label={t.category} error={errors.category_id}>
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                    {CATEGORIES.map((c) => (
                      <div
                        key={c.id}
                        onClick={() => upd("category_id", String(c.id))}
                        className={cn("card-select text-center !p-3", form.category_id === String(c.id) && "active")}
                      >
                        <div className="text-2xl mb-1">{["📈", "💬", "📋", "🎨", "💻"][c.id - 1]}</div>
                        <div className="text-xs font-semibold">{c[lang as keyof typeof c]}</div>
                      </div>
                    ))}
                  </div>
                </Field>

                <Field
                  label={t.summary}
                  error={errors.summary}
                  hint={
                    <span className={cn("mono", form.summary.length >= 50 ? "text-emerald-400" : "text-zinc-500")}>
                      {form.summary.length}/50+ {t.chars}
                    </span>
                  }
                >
                  <textarea
                    className="field min-h-[140px] resize-none"
                    placeholder={t.summaryPh}
                    value={form.summary}
                    onChange={(e) => upd("summary", e.target.value)}
                  />
                </Field>
              </div>
            )}

            {/* STEP 1 — Contact & Availability */}
            {step === 1 && (
              <div className="space-y-8 slide-in" key="step1">
                <div className="grid md:grid-cols-2 gap-6">
                  <Field label={t.whatsapp} error={errors.whatsapp_num}>
                    <div className="flex gap-2">
                      <select
                        className="field !w-36"
                        value={form.whatsapp_cc}
                        onChange={(e) => upd("whatsapp_cc", e.target.value)}
                      >
                        {COUNTRY_CODES.map((c, i) => (
                          <option key={i} value={c.code}>
                            {c.flag} {c.name} {c.code}
                          </option>
                        ))}
                      </select>
                      <input
                        className="field flex-1"
                        placeholder="555 123 4567"
                        value={form.whatsapp_num}
                        onChange={(e) => upd("whatsapp_num", e.target.value.replace(/[^\d\s]/g, ""))}
                      />
                    </div>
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

                {/* AVAILABILITY */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <div className="label">{t.availability}</div>
                      <div className="text-xs text-zinc-500 mt-1">{t.availabilitySub}</div>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={presetWeekdays} className="btn btn-ghost !py-1.5 !px-3 !text-xs">
                        {t.selectAll}
                      </button>
                      <button onClick={clearAvailability} className="btn btn-ghost !py-1.5 !px-3 !text-xs">
                        {t.clearAll}
                      </button>
                    </div>
                  </div>
                  <div className="glass rounded-xl p-4 overflow-x-auto">
                    <div className="min-w-[560px]">
                      <div className="grid gap-1.5" style={{ gridTemplateColumns: "80px repeat(7,1fr)" }}>
                        <div />
                        {daysList.map((d) => (
                          <div key={d} className="day-label">
                            {d}
                          </div>
                        ))}
                        {HOURS.map((h) => (
                          <React.Fragment key={h.range}>
                            <div className="hour-label flex items-center justify-end">{h.label}</div>
                            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => {
                              const on = (form.availability[d] || []).includes(h.range);
                              return (
                                <div
                                  key={d + h.range}
                                  className={cn("cell", on && "on")}
                                  onClick={() => toggleCell(d, h.range)}
                                >
                                  {on ? "✓" : ""}
                                </div>
                              );
                            })}
                          </React.Fragment>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2 — Languages, Commitment & Tools */}
            {step === 2 && (
              <div className="space-y-8 slide-in" key="step2">
                {/* Commitment */}
                <div>
                  <div className="label mb-3">{t.commitment}</div>
                  <div className="grid md:grid-cols-2 gap-3">
                    <CardSelect
                      active={form.job_type === "Full-Time"}
                      onClick={() => upd("job_type", "Full-Time")}
                      icon="⚡"
                      title={t.fullTime}
                      desc={t.fullTimeDesc}
                    />
                    <CardSelect
                      active={form.job_type === "Part-Time"}
                      onClick={() => upd("job_type", "Part-Time")}
                      icon="🕓"
                      title={t.partTime}
                      desc={t.partTimeDesc}
                    />
                  </div>
                </div>

                {/* Languages */}
                <div>
                  <div className="flex items-baseline justify-between mb-2">
                    <div className="label">{t.languages}</div>
                  </div>
                  <div className="text-xs text-zinc-500 mb-3">{t.languagesSub}</div>
                  <div className="flex gap-2 mb-4">
                    <select
                      className="field flex-1"
                      value={newLang}
                      onChange={(e) => setNewLang(e.target.value)}
                    >
                      <option value="">{t.addLang}</option>
                      {LANG_OPTIONS.filter((l) => !form.languages.find((x) => x.language === l)).map((l) => (
                        <option key={l} value={l}>
                          {l}
                        </option>
                      ))}
                    </select>
                    <button onClick={addLanguage} className="btn btn-primary">
                      + {t.add}
                    </button>
                  </div>
                  <div className="space-y-2">
                    {form.languages.length === 0 && (
                      <div className="text-xs text-zinc-600 italic text-center py-6 glass rounded-xl">
                        {lang === "en" ? "No languages added yet." : "Aún no se han agregado idiomas."}
                      </div>
                    )}
                    {form.languages.map((l) => (
                      <div
                        key={l.language}
                        className="glass rounded-xl p-3 flex items-center justify-between gap-3 fade-in"
                      >
                        <div className="font-semibold text-white">{l.language}</div>
                        <div className="flex items-center gap-2">
                          {["Native", "Fluent", "Conversational"].map((p) => (
                            <button
                              key={p}
                              onClick={() => setLangProf(l.language, p)}
                              className={cn(
                                "text-xs px-3 py-1.5 rounded-lg border transition",
                                l.proficiency === p
                                  ? "bg-gradient-to-r from-violet-500/30 to-cyan-400/20 border-violet-400/50 text-white"
                                  : "border-white/10 text-zinc-400 hover:border-white/20",
                              )}
                            >
                              {p}
                            </button>
                          ))}
                          <button
                            onClick={() => removeLanguage(l.language)}
                            className="text-zinc-500 hover:text-rose-400 text-lg leading-none px-2"
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Tools & Platforms */}
                <div>
                  <div className="flex items-center gap-3 mb-3">
                    <div className="text-2xl">🛠️</div>
                    <div>
                      <div className="label">{t.toolsTitle}</div>
                      <div className="text-xs text-zinc-500 mt-1">{t.toolsSub}</div>
                    </div>
                  </div>
                  {form.tools.length > 0 && (
                    <div className="mb-3 flex flex-wrap gap-2">
                      {form.tools.map((tool) => (
                        <span key={tool} className="tool-chip selected" onClick={() => toggleTool(tool)}>
                          <span className="check">✓</span> {tool}{" "}
                          <span style={{ fontSize: 10, marginLeft: 4, opacity: 0.5 }}>✕</span>
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="relative" ref={toolDropdownRef}>
                    <input
                      className="field"
                      placeholder={
                        lang === "en"
                          ? "Type to search tools and platforms..."
                          : "Escribe para buscar herramientas y plataformas..."
                      }
                      value={toolSearch}
                      onChange={(e) => setToolSearch(e.target.value)}
                      onFocus={() => { if (!toolSearch) setToolSearch(" "); }}
                    />
                    {filteredTools.length > 0 && (
                      <div className="tool-dropdown">
                        {filteredTools.map((tool) => (
                          <div
                            key={tool}
                            className="tool-dd-item"
                            onClick={() => { toggleTool(tool); setToolSearch(""); }}
                          >
                            <span style={{ fontSize: 11, color: "#98a2b3" }}>+</span> {tool}
                          </div>
                        ))}
                      </div>
                    )}
                    {toolSearch.trim() && filteredTools.length === 0 && (
                      <div
                        className="tool-dropdown"
                        style={{ maxHeight: "auto", padding: "12px 16px", textAlign: "center" }}
                      >
                        <span className="text-xs" style={{ color: "#98a2b3" }}>
                          {lang === "en" ? "No matching tools found" : "No se encontraron herramientas"}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="text-[11px] mt-2" style={{ color: "#98a2b3" }}>
                    {form.tools.length > 0
                      ? `${form.tools.length} ${lang === "en" ? "tool(s) selected" : "herramienta(s) seleccionada(s)"} · ${lang === "en" ? "Click a tool to remove" : "Haz clic para eliminar"}`
                      : lang === "en"
                        ? "Start typing to find and add tools you know"
                        : "Empieza a escribir para buscar y agregar herramientas que conozcas"}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 3 — Experience & Education */}
            {step === 3 && (
              <div className="space-y-8 slide-in" key="step3">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="label">{t.experience}</div>
                    <button
                      onClick={() => addRow("experience", { company: "", role: "", duration: "" })}
                      className="text-xs text-violet-300 hover:text-white"
                    >
                      {t.addExperience}
                    </button>
                  </div>
                  <div className="space-y-3">
                    {form.experience.map((x, i) => (
                      <div
                        key={i}
                        className="glass rounded-xl p-4 grid md:grid-cols-3 gap-3 fade-in relative"
                      >
                        <input
                          className="field"
                          placeholder={t.company}
                          value={x.company}
                          onChange={(e) => updArr("experience", i, "company", e.target.value)}
                        />
                        <input
                          className="field"
                          placeholder={t.roleField}
                          value={x.role}
                          onChange={(e) => updArr("experience", i, "role", e.target.value)}
                        />
                        <input
                          className="field"
                          placeholder={t.duration}
                          value={x.duration}
                          onChange={(e) => updArr("experience", i, "duration", e.target.value)}
                        />
                        {form.experience.length > 1 && (
                          <button
                            onClick={() => removeRow("experience", i)}
                            className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-zinc-900 border border-white/10 text-zinc-400 hover:text-rose-400 text-xs"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="label">{t.education}</div>
                    <button
                      onClick={() => addRow("education", { institution: "", degree: "", year: "" })}
                      className="text-xs text-violet-300 hover:text-white"
                    >
                      {t.addEducation}
                    </button>
                  </div>
                  <div className="space-y-3">
                    {form.education.map((x, i) => (
                      <div
                        key={i}
                        className="glass rounded-xl p-4 grid md:grid-cols-3 gap-3 fade-in relative"
                      >
                        <input
                          className="field"
                          placeholder={t.institution}
                          value={x.institution}
                          onChange={(e) => updArr("education", i, "institution", e.target.value)}
                        />
                        <input
                          className="field"
                          placeholder={t.degree}
                          value={x.degree}
                          onChange={(e) => updArr("education", i, "degree", e.target.value)}
                        />
                        <input
                          className="field"
                          placeholder={t.year}
                          value={x.year}
                          onChange={(e) => updArr("education", i, "year", e.target.value)}
                        />
                        {form.education.length > 1 && (
                          <button
                            onClick={() => removeRow("education", i)}
                            className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-zinc-900 border border-white/10 text-zinc-400 hover:text-rose-400 text-xs"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 4 — System Requirements */}
            {step === 4 && (
              <div className="space-y-6 slide-in" key="step4">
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
                    label={t.speedTest}
                    hint={t.speedTestHint}
                    icon="📡"
                    file={files.speedTest}
                    onFile={(f) => setFiles((s) => ({ ...s, speedTest: f }))}
                    onRemove={() => setFiles((s) => ({ ...s, speedTest: null }))}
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

            {/* STEP 5 — Compensation & Media */}
            {step === 5 && (
              <div className="space-y-8 slide-in" key="step5">
                <div>
                  <div className="label mb-3">{t.salaryTitle}</div>
                  <div className="glass rounded-2xl p-6 space-y-5">
                    <div className="flex gap-3 items-start">
                      <div className="text-2xl">💎</div>
                      <p className="text-sm text-zinc-300 leading-relaxed">{t.salaryNote}</p>
                    </div>
                    <div className="h-px bg-white/5" />
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <div className="text-sm font-semibold text-white">{t.specializedQ}</div>
                        <div className="text-xs text-zinc-500 mt-1">{t.specializedHint}</div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={cn("text-xs mono", !form.is_specialized && "text-white font-bold")}>
                          {t.no}
                        </span>
                        <Toggle
                          on={form.is_specialized}
                          onChange={(v) => {
                            upd("is_specialized", v);
                            upd("salary_expectation", v ? 5.0 : 3.0);
                          }}
                        />
                        <span className={cn("text-xs mono", form.is_specialized && "text-white font-bold")}>
                          {t.yes}
                        </span>
                      </div>
                    </div>

                    {form.is_specialized && (
                      <div className="fade-in space-y-4 pt-2">
                        <div className="flex items-center justify-between">
                          <div className="label">{t.rateLabel}</div>
                          <div className="text-2xl font-extrabold grad-text mono">
                            ${Number(form.salary_expectation).toFixed(2)}/hr
                          </div>
                        </div>
                        <input
                          type="range"
                          min="3"
                          max="9"
                          step="0.10"
                          value={form.salary_expectation}
                          onChange={(e) => upd("salary_expectation", parseFloat(e.target.value))}
                        />
                        <div className="flex justify-between text-[10px] mono text-zinc-500">
                          <span>$3.00</span>
                          <span>$4.50</span>
                          <span>$6.00</span>
                          <span>$7.50</span>
                          <span>$9.00</span>
                        </div>
                      </div>
                    )}

                    {!form.is_specialized && (
                      <div className="text-center py-3 fade-in">
                        <div className="text-xs text-zinc-500 uppercase tracking-wider">
                          {lang === "en" ? "Standard Rate" : "Tarifa Estándar"}
                        </div>
                        <div className="text-4xl font-extrabold grad-text mono mt-1">
                          $3.00<span className="text-lg text-zinc-400">/hr</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Profile Photo & Portfolio */}
                <div className="grid md:grid-cols-2 gap-6">
                  <Field label={t.photo} optional={t.optional}>
                    <input
                      className="field"
                      placeholder={t.photoPh}
                      value={form.photo_url}
                      onChange={(e) => upd("photo_url", e.target.value)}
                    />
                  </Field>
                  <Field label={t.portfolio} optional={t.optional}>
                    <input
                      className="field"
                      placeholder={t.portfolioPh}
                      value={form.portfolio_url}
                      onChange={(e) => upd("portfolio_url", e.target.value)}
                    />
                    <div className="text-[11px] text-zinc-500 mt-1">{t.portfolioSub}</div>
                  </Field>
                </div>

                {/* Video / Audio Introduction */}
                <div className="glass rounded-2xl p-6 space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="text-2xl">🎥</div>
                    <div>
                      <div className="label">{t.mediaIntroTitle}</div>
                      <div className="text-xs text-zinc-500 mt-1">{t.mediaIntroSub}</div>
                    </div>
                  </div>
                  <div
                    className="glass rounded-xl p-4 border-l-4"
                    style={{ borderLeftColor: "#b79cff" }}
                  >
                    <div className="flex items-start gap-3">
                      <div className="text-lg mt-0.5">💡</div>
                      <div className="space-y-2">
                        <p className="text-xs text-zinc-300 leading-relaxed font-semibold">
                          {t.mediaIntroInstructions}
                        </p>
                        <p className="text-xs text-zinc-400 leading-relaxed">
                          {lang === "en"
                            ? "Speak about yourself, highlighting your overall experience and key skills. Keep it between 1 and 3 minutes long."
                            : "Habla sobre ti, destacando tu experiencia general y habilidades clave. Mantenlo entre 1 y 3 minutos de duración."}
                        </p>
                      </div>
                    </div>
                  </div>
                  <Field label={lang === "en" ? "Introduction URL" : "URL de Presentación"} optional={t.optional}>
                    <input
                      className="field"
                      placeholder={t.mediaIntroPh}
                      value={form.media_intro_url}
                      onChange={(e) => upd("media_intro_url", e.target.value)}
                    />
                  </Field>
                  <Field label={t.mediaType}>
                    <div className="grid grid-cols-2 gap-3 max-w-md">
                      <CardSelect
                        active={form.media_type === "video"}
                        onClick={() => upd("media_type", "video")}
                        icon="🎬"
                        title={t.video}
                        desc="Loom, YouTube, Vimeo"
                      />
                      <CardSelect
                        active={form.media_type === "audio"}
                        onClick={() => upd("media_type", "audio")}
                        icon="🎙️"
                        title={t.audio}
                        desc="SoundCloud, MP3"
                      />
                    </div>
                  </Field>
                </div>

                {/* Personality Type */}
                <div>
                  <div className="flex items-center gap-3 mb-2">
                    <div className="text-2xl">🧠</div>
                    <div>
                      <div className="label">
                        {t.personalityTitle}{" "}
                        <span className="text-zinc-600 normal-case font-normal">({t.optional})</span>
                      </div>
                      <div className="text-xs text-zinc-500 mt-1">{t.personalitySub}</div>
                    </div>
                  </div>
                  <a
                    href="https://www.16personalities.com/free-personality-test"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-xs font-semibold text-violet-600 hover:text-violet-800 underline mb-4 transition"
                  >
                    🌐 {t.personalityLink}
                  </a>
                  {form.personality_type && (
                    <div className="mb-3">
                      <span
                        className="chip"
                        style={{
                          background: (PERSONALITY_TYPES.find((p) => p.type === form.personality_type)?.gc ?? "#7257c7") + "33",
                          borderColor: (PERSONALITY_TYPES.find((p) => p.type === form.personality_type)?.gc ?? "#7257c7") + "55",
                        }}
                      >
                        {PERSONALITY_TYPES.find((p) => p.type === form.personality_type)?.icon}{" "}
                        {form.personality_type} —
                        {PERSONALITY_TYPES.find((p) => p.type === form.personality_type)?.label}
                      </span>
                      <button
                        onClick={() => upd("personality_type", "")}
                        className="ml-2 text-xs text-zinc-500 hover:text-rose-400 transition"
                      >
                        ✕
                      </button>
                    </div>
                  )}
                  <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                    {PERSONALITY_TYPES.map((p) => (
                      <div
                        key={p.type}
                        className={cn("personality-card", form.personality_type === p.type && "selected")}
                        style={
                          form.personality_type === p.type
                            ? {
                                borderColor: p.gc + "66",
                                background: `linear-gradient(135deg, ${p.gc}22, ${p.gc}11)`,
                              }
                            : {}
                        }
                        onClick={() => upd("personality_type", p.type)}
                      >
                        <span className="p-group" style={{ background: p.gc }}>
                          {p.group}
                        </span>
                        <span className="p-icon">{p.icon}</span>
                        <div className="p-type">{p.type}</div>
                        <div className="p-label">{p.label}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* NAV BUTTONS */}
          <div className="mt-10 pt-6 border-t border-white/5 flex flex-col gap-4">
            <div className="flex items-start gap-3 px-2">
              <input
                type="checkbox"
                id="tos-agree"
                checked={agreeTos}
                onChange={(e) => setAgreeTos(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 focus:ring-2 focus:ring-violet-400"
              />
              <label htmlFor="tos-agree" className="text-xs text-zinc-500 cursor-pointer">
                {t.agreeTos}{" "}
                <a href="tos.html" target="_blank" className="text-violet-600 underline hover:text-violet-700">
                  {t.tos}
                </a>
                .
              </label>
            </div>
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
                  disabled={submitting || !agreeTos}
                  className={cn("btn btn-primary", !agreeTos && "opacity-50 cursor-not-allowed")}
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

      {/* SUCCESS MODAL */}
      {showSuccess && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl">
          {Array.from({ length: 30 }).map((_, i) => (
            <div
              key={i}
              className="conf"
              style={{
                left: `${Math.random() * 100}%`,
                top: `-${Math.random() * 100}vh`,
                background: ["#b79cff", "#9ad7e5", "#ffd7ba", "#fff", "#16a36b"][i % 5],
                animationDelay: `${Math.random() * 3}s`,
                animationDuration: `${2 + Math.random() * 3}s`,
              }}
            />
          ))}
          <div className="glass-strong rounded-3xl p-10 max-w-lg w-full text-center fade-in relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-br from-violet-500/10 via-transparent to-cyan-400/10 pointer-events-none" />
            <div className="relative">
              <div className="w-20 h-20 mx-auto rounded-full bg-gradient-to-br from-emerald-400 to-cyan-300 flex items-center justify-center text-4xl text-black font-bold mb-6 shadow-2xl">
                ✓
              </div>
              <h2 className="text-3xl font-extrabold grad-text mb-3">{t.successTitle}</h2>
              <p className="text-zinc-300 text-sm leading-relaxed mb-4">{t.successMsg}</p>
              {portalCreds && (
                <div className="glass rounded-xl p-4 mb-4 text-left">
                  <div className="text-xs mono uppercase tracking-wider text-zinc-500 mb-2">
                    {t.portalCredentials}
                  </div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs text-zinc-400">{t.portalUsername}</span>
                    <span className="font-mono font-bold text-white">{portalCreds.username}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-zinc-400">{t.portalPassword}</span>
                    <span className="font-mono font-bold text-white">{portalCreds.password}</span>
                  </div>
                  <div className="text-[10px] text-zinc-500 mt-3">{t.portalSave}</div>
                </div>
              )}
              <a href="portal.html" className="btn btn-primary mt-4 w-full justify-center inline-block">
                {t.portalAccess}
              </a>
              <button onClick={() => setShowResend(true)} className="btn btn-ghost mt-3 w-full justify-center">
                {t.resendBtn}
              </button>
              <button onClick={resetAll} className="btn btn-ghost mt-3 w-full justify-center">
                {t.backHome}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ERROR MODAL */}
      {showError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl">
          <div className="glass-strong rounded-3xl p-8 max-w-md w-full text-center fade-in border-rose-500/30">
            <div className="w-16 h-16 mx-auto rounded-full bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-3xl mb-4">
              ⚠
            </div>
            <h2 className="text-2xl font-bold text-white mb-2">{t.errorTitle}</h2>
            <p className="text-zinc-400 text-sm">{t.errorMsg}</p>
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

      {/* RESEND MODAL */}
      {showResend && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl">
          <div className="glass-strong rounded-3xl p-8 max-w-md w-full text-center fade-in">
            <h2 className="text-2xl font-bold text-white mb-2">{t.resendTitle}</h2>
            <p className="text-zinc-400 text-sm mb-6">{t.resendMsg}</p>
            {resendSuccess && (
              <div className="mb-4 p-3 bg-emerald-500/20 border border-emerald-500/40 rounded-lg text-sm text-emerald-300">
                {resendSuccess}
              </div>
            )}
            {resendError && (
              <div className="mb-4 p-3 bg-rose-500/20 border border-rose-500/40 rounded-lg text-sm text-rose-300">
                {resendError}
              </div>
            )}
            <input
              type="email"
              value={resendEmail}
              onChange={(e) => setResendEmail(e.target.value)}
              placeholder={t.resendEmailPh}
              className="input w-full mb-4"
              onKeyDown={(e) => e.key === 'Enter' && handleResend()}
            />
            <button
              onClick={handleResend}
              disabled={resendLoading}
              className="btn btn-primary w-full justify-center"
            >
              {resendLoading ? (
                <>
                  <span className="animate-spin">◌</span> {t.resending}
                </>
              ) : (
                t.resendBtn
              )}
            </button>
            <button onClick={() => { setShowResend(false); setResendSuccess(null); setResendError(null); }} className="btn btn-ghost mt-3 w-full justify-center">
              {t.errorClose}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}