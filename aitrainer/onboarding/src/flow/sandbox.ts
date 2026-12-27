// ============================================================
// Sandbox: API simulada para probar el flujo completo sin
// enviar datos reales. Persiste en localStorage.
// ============================================================

import type {
  API, LeadDraft, ResumeLead, Task, Referrer, InviteResult,
  FieldMotionStatus, MinuteResult, Entorno,
} from "./types";

const LEADS_KEY = "byp_onboarding_leads";
const CURRENT_KEY = "byp_onboarding_token";
const FM_KEY = "byp_sandbox_fm";

function randToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function loadLeads(): Map<string, ResumeLead> {
  try {
    const raw = localStorage.getItem(LEADS_KEY);
    if (!raw) return new Map();
    const arr = JSON.parse(raw) as ResumeLead[];
    return new Map(arr.map((l) => [l.token, l]));
  } catch {
    return new Map();
  }
}

function saveLeads(map: Map<string, ResumeLead>): void {
  localStorage.setItem(LEADS_KEY, JSON.stringify([...map.values()]));
}

function saveSandboxMinute(token: string, email: string, password: string): void {
  const map = loadLeads();
  const lead = map.get(token);
  if (!lead) throw new Error("token invalido");
  lead.minute_email = email;
  lead.minute_password = password;
  lead.minute_created_at = new Date().toISOString();
  lead.estado = "headmount_pregunta";
  map.set(token, lead);
  saveLeads(map);
}

const MOCK_REFERRERS: Referrer[] = [
  { email: "ana.garcia@bypsolutionsbpo.com", nombre: "Ana García" },
  { email: "carlos.ruiz@bypsolutionsbpo.com", nombre: "Carlos Ruiz" },
  { email: "maria.lopez@bypsolutionsbpo.com", nombre: "María López" },
  { email: "jorge.mendez@bypsolutionsbpo.com", nombre: "Jorge Méndez" },
];

const MOCK_TASKS: Record<Entorno, Task[]> = {
  residencial: [
    { id: "loading-unloading", name: "Carga y descarga de vehículo", description: "Subida y bajada de paquetes en reparto residencial", category: "Reparto" },
    { id: "last-mile", name: "Última milla", description: "Entrega de paquetes a domicilio en zona urbana", category: "Reparto" },
    { id: "reverse-logistics", name: "Logística inversa", description: "Recogida de devoluciones y empaque de reembolso", category: "Reparto" },
    { id: "home-delivery", name: "Entrega a domicilio", description: "Reparto de pedidos en zonas residenciales", category: "Reparto" },
  ],
  comercial: [
    { id: "commercial-delivery", name: "Entrega comercial", description: "Reparto a comercios y locales en horario de oficina", category: "Comercial" },
    { id: "bulk-delivery", name: "Reparto por volumen", description: "Entrega de múltiples bultos por ruta comercial", category: "Comercial" },
    { id: "store-restock", name: "Abastecimiento de tienda", description: "Reposición de stock en puntos de venta", category: "Comercial" },
  ],
};

export const sandboxAPI: API = {
  start: async (draft: LeadDraft) => {
    const map = loadLeads();
    const token = randToken();
    const lead: ResumeLead = {
      id: token,
      token,
      nombre: draft.nombre,
      email: draft.email,
      cedula: draft.cedula,
      nacionalidad: draft.nacionalidad,
      telefono: draft.telefono,
      fecha_nacimiento: draft.fechaNacimiento || null,
      referido_por: draft.referidoPor || null,
      equipo: draft.equipo,
      equipo_verificacion: draft.equipoVerificacion,
      entorno: draft.entorno,
      minute_email: null,
      minute_password: null,
      minute_created_at: null,
      headmount_choice: draft.headmountChoice ?? null,
      headmount_order: draft.headmountOrder ?? null,
      headmount_paid: draft.headmountPaid ?? null,
      oficina: draft.office ?? null,
      estado: draft.paso,
      creado_at: new Date().toISOString(),
    };
    map.set(token, lead);
    saveLeads(map);
    localStorage.setItem(CURRENT_KEY, token);
    await sleep(250);
    return { token, id: token };
  },

  get: async (token) => loadLeads().get(token) ?? null,

  fieldmotionStart: async (nombre, email): Promise<InviteResult> => {
    await sleep(400);
    const externalId = `fm_${randToken()}`;
    localStorage.removeItem(`${FM_KEY}_done_${externalId}`);
    return {
      externalId,
      statusToken: `st_${randToken()}`,
      inviteUrl: `https://fieldmotion.mock/start?token=${externalId}&email=${encodeURIComponent(email)}&nombre=${encodeURIComponent(nombre)}`,
      estado: "invitado",
      invitationComplete: false,
    };
  },

  fieldmotionStatus: async (_statusToken, externalId): Promise<FieldMotionStatus> => {
    await sleep(350);
    const done = localStorage.getItem(`${FM_KEY}_done_${externalId}`) === "1";
    return {
      estado: done ? "completado" : "invitado",
      invitationComplete: done,
    };
  },

  // En sandbox, un correo que contenga "existe" simula una cuenta de Minute ya creada.
  minuteCreate: async (token, email, password): Promise<MinuteResult> => {
    await sleep(1500);
    if (!loadLeads().has(token)) throw new Error("token invalido");
    if (email.toLowerCase().includes("existe")) {
      return {
        ok: false,
        status: "already_exists",
        email,
        error: "Ese correo ya tiene cuenta en Minute. Inicia sesion con la clave que ya tenias.",
      };
    }
    saveSandboxMinute(token, email, password);
    return { ok: true, status: "created", email, password };
  },

  // En sandbox, cualquier clave de 8+ caracteres sirve salvo las que contengan "incorrecta".
  minuteLogin: async (token, email, password): Promise<MinuteResult> => {
    await sleep(1100);
    if (!loadLeads().has(token)) throw new Error("token invalido");
    if (password.length < 8 || password.toLowerCase().includes("incorrecta")) {
      return { ok: false, status: "invalid_credentials", error: "La clave no coincide con tu cuenta de Minute. Revisala e intenta de nuevo." };
    }
    saveSandboxMinute(token, email, password);
    return { ok: true, status: "joined", email, password };
  },

  minuteResetPassword: async (_token, email): Promise<MinuteResult> => {
    await sleep(700);
    return { ok: true, status: "reset_sent", email };
  },

  activarHeadmount: async (_token, codigo) => {
    await sleep(700);
    const cleaned = codigo.trim().toUpperCase();
    const ok = /^[0-9A-F]{4}-[0-9A-F]{4}$/.test(cleaned);
    return ok
      ? { ok: true, reason: "activado", codigo: cleaned }
      : { ok: false, reason: "codigo_invalido" };
  },

  submit: async (draft, token) => {
    await sleep(700);
    const map = loadLeads();
    const lead = map.get(token);
    if (!lead) throw new Error("token invalido");
    lead.headmount_choice = draft.headmountChoice ?? lead.headmount_choice;
    lead.headmount_order = draft.headmountOrder ?? null;
    lead.headmount_paid = draft.headmountPaid ?? false;
    lead.oficina = draft.office ?? null;
    lead.estado = "revision";
    map.set(token, lead);
    saveLeads(map);
    return { id: lead.id };
  },

  tasks: async (type) => {
    await sleep(300);
    return [...MOCK_TASKS[type]].sort((a, b) => a.name.localeCompare(b.name));
  },

  referrers: async () => [...MOCK_REFERRERS],

  reset: () => {
    localStorage.removeItem(LEADS_KEY);
    localStorage.removeItem(CURRENT_KEY);
    Object.keys(localStorage)
      .filter((k) => k.startsWith(FM_KEY))
      .forEach((k) => localStorage.removeItem(k));
  },
};
