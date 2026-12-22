// ============================================================
// Sandbox: API simulada para probar el flujo completo sin
// enviar datos reales. Persiste en localStorage.
// ============================================================

import type { API, LeadDraft, ResumeLead, Task, Referrer, InviteResult, FieldMotionStatus, MinuteResult, Entorno } from "./types";

const LEADS_KEY = "byp_onboarding_leads";
const CURRENT_KEY = "byp_onboarding_token";

function randToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16))).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function loadLeads(): Map<string, ResumeLead> {
  try {
    const raw = localStorage.getItem(LEADS_KEY);
    if (!raw) return new Map();
    const arr = JSON.parse(raw) as ResumeLead[];
    return new Map(arr.map((l) => [l.token, l]));
  } catch { return new Map(); }
}
function saveLeads(map: Map<string, ResumeLead>): void {
  localStorage.setItem(LEADS_KEY, JSON.stringify([...map.values()]));
}

const MOCK_REFERRERS: Referrer[] = [
  { email: "ana.garcia@bypsolutionsbpo.com", nombre: "Ana García" },
  { email: "carlos.ruiz@bypsolutionsbpo.com", nombre: "Carlos Ruiz" },
  { email: "maria.lopez@bypsolutionsbpo.com", nombre: "María López" },
  { email: "jorge.mendez@bypsolutionsbpo.com", nombre: "Jorge Méndez" },
];

const MOCK_TASKS: Record<Entorno, Task[]> = {
  residential: [
    { id: "loading-unloading", name: "Carga y descarga de vehículo", description: "Subida y bajada de paquetes en reparto residencial", category: "Reparto" },
    { id: "last-mile", name: "Última milla", description: "Entrega de paquetes a domicilio en zona urbana", category: "Reparto" },
    { id: "reverse-logistics", name: "Logística inversa", description: "Recogida de devoluciones y empaque de reembolso", category: "Reparto" },
  ],
  commercial: [
    { id: "commercial-delivery", name: "Entrega comercial", description: "Reparto a comercios y locales en horario de oficina", category: "Comercial" },
    { id: "bulk-delivery", name: "Reparto por volumen", description: "Entrega de múltiples bultos por ruta comercial", category: "Comercial" },
    { id: "store-restock", name: "Abastecimiento de tienda", description: "Reposición de stock en puntos de venta", category: "Comercial" },
  ],
};

export const sandboxAPI: API = {
  start: (draft) => {
    const map = loadLeads();
    const token = randToken();
    const id = token;
    const lead: ResumeLead = {
      id,
      token,
      nombre: draft.nombre || "",
      email: draft.email || "",
      cedula: draft.cedula || "",
      nacionalidad: draft.nacionalidad,
      telefono: draft.telefono || "",
      fecha_nacimiento: draft.fechaNacimiento || undefined,
      referido_por: draft.referidoPor || undefined,
      equipo: draft.equipo || "iphone",
      equipo_verificacion: draft.equipoVerificacion || "no_verificable",
      entorno: draft.entorno || "residencial",
      estado: draft.paso || "cedula",
      creado_at: new Date().toISOString(),
    };
    map.set(token, lead);
    saveLeads(map);
    localStorage.setItem(CURRENT_KEY, token);
    return Promise.resolve({ token, id });
  },
  get: (token) => Promise.resolve(loadLeads().get(token) ?? null),
  fieldmotionStart: async (nombre, email) => {
    await sleep(400);
    const externalId = `fm_${randToken()}`;
    return {
      id: externalId,
      token: `st_${randToken()}`,
      email,
      inviteUrl: `https://fieldmotion.mock/start?token=${externalId}`,
      statusToken: `st_${randToken()}`,
      onRoster: false,
      invitationComplete: false,
    };
  },
  fieldmotionStatus: async (_token, externalId) => {
    await sleep(500);
    const doneKey = `fm_done_${externalId ?? "x"}`;
    const done = localStorage.getItem(doneKey) === "1";
    return {
      estado: done ? "en_roster" : "invitado",
      en_roster: done,
      invitation_status: done ? "accepted" : "pending",
      fieldmotion_status: done ? "registered" : "pending",
      invited: done ? 0 : 1,
      invite_complete: done,
      checked_at: new Date().toISOString(),
    };
  },
  minuteCreate: async (token, email, password) => {
    await sleep(1200);
    const map = loadLeads();
    const lead = map.get(token);
    if (!lead) throw new Error("token invalido");
    lead.minute_email = email;
    lead.minute_password = password;
    lead.minute_created_at = new Date().toISOString();
    lead.estado = "headmount_pregunta";
    lead.actualizado_at = new Date().toISOString();
    map.set(token, lead);
    saveLeads(map);
    return { ok: true, status: "created", email, password };
  },
  verifyOrder: async (orderId) => {
    await sleep(800);
    const ok = /^MLV-\d{6,}$/.test(orderId);
    return { verified: ok, reason: ok ? "verificado (sandbox)" : "numero de orden invalido" };
  },
  submit: async (draft, token) => {
    await sleep(900);
    const map = loadLeads();
    const lead = map.get(token);
    if (!lead) throw new Error("token invalido");
    lead.headmount_choice = draft.headmountChoice;
    lead.headmount_order = draft.headmountOrder;
    lead.headmount_paid = draft.headmountPaid ?? false;
    lead.oficina = draft.office ?? null;
    lead.estado = "revision";
    lead.actualizado_at = new Date().toISOString();
    map.set(token, lead);
    saveLeads(map);
    return { id: lead.id };
  },
  tasks: async (type) => Promise.resolve([...MOCK_TASKS[type]].sort((a, b) => a.name.localeCompare(b.name))),
  referrers: async () => Promise.resolve([...MOCK_REFERRERS]),
  reset: () => {
    localStorage.removeItem(LEADS_KEY);
    localStorage.removeItem(CURRENT_KEY);
  },
};

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
