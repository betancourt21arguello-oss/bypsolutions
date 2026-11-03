// ============================================================================
// tier2-approve · aprobacion de solicitudes Tier 2 desde el portal
//
// El supervisor (JWT valido + role = 'supervisor') aprueba una fila de
// `pendiente_aprobar_tier2`. La funcion, con service role:
//   1. agrega el correo al roster de Train Them AI (idempotente),
//   2. genera una clave y crea la cuenta de Minute,
//   3. guarda correo/clave en `minute_credentials` (solo service role),
//   4. marca el pendiente como aprobado.
//
// Acciones:
//   health                  -> diagnostico sin auth
//   approve { pending_id }  -> roster + Minute
//   reject  { pending_id }  -> borra pendiente y solicitud
//
// El gateway valida la firma del JWT (verify_jwt = true); aqui solo se lee el
// `sub` del token ya verificado, sin llamar a GoTrue (evita timeouts/CPU).
// Todas las llamadas externas tienen timeout para no agotar el wall clock.
// ============================================================================

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

const TTAI_BASE_URL = (Deno.env.get("TTAI_BASE_URL") || "https://partners.trainthemai.com").replace(/\/+$/, "");
const TTAI_API_KEY = Deno.env.get("TTAI_API_KEY") || "";

const MINUTE_API_BASE = (Deno.env.get("MINUTE_API_BASE") ||
  "https://minute-api-production.nicebush-c949d8c8.eastus2.azurecontainerapps.io").replace(/\/+$/, "");
const MINUTE_REGISTER_CODE = Deno.env.get("MINUTE_REGISTER_CODE") || "JFMVGH4C";

const db = createClient(SUPABASE_URL, SERVICE_ROLE, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

interface HttpResult {
  ok: boolean;
  status: number;
  body: any;
  networkError?: boolean;
  timedOut?: boolean;
}

async function httpJson(url: string, init: RequestInit, timeoutMs = 15000): Promise<HttpResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    const text = await res.text();
    let body: any = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = { raw: text };
    }
    return { ok: res.ok, status: res.status, body };
  } catch (e) {
    const timedOut = (e as Error)?.name === "AbortError";
    return {
      ok: false,
      status: 0,
      body: { error: timedOut ? `timeout tras ${timeoutMs}ms` : (e instanceof Error ? e.message : String(e)) },
      networkError: true,
      timedOut,
    };
  } finally {
    clearTimeout(timer);
  }
}

function ttai(path: string, init: RequestInit = {}): Promise<HttpResult> {
  if (!TTAI_API_KEY) {
    return Promise.resolve({ ok: false, status: 0, body: { error: "TTAI_API_KEY no configurada" } });
  }
  return httpJson(`${TTAI_BASE_URL}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${TTAI_API_KEY}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
}

/** Lee el `sub` del JWT. El gateway ya validó la firma (verify_jwt=true). */
function jwtSubject(token: string): string | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    let b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    const payload = JSON.parse(atob(b64));
    return typeof payload?.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

/** Clave aleatoria que cumple mayuscula/minuscula/digito/simbolo. */
function generatePassword(): string {
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const digits = "23456789";
  const symbols = "!@#$%&*";
  const all = lower + upper + digits + symbols;
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const pick = (set: string, b: number) => set[b % set.length];
  let out = "ByP";
  out += pick(upper, bytes[0]);
  out += pick(lower, bytes[1]);
  out += pick(digits, bytes[2]);
  out += pick(symbols, bytes[3]);
  for (let i = 4; i < 14; i++) out += pick(all, bytes[i]);
  return out;
}

async function requireSupervisor(req: Request): Promise<{ ok: boolean; userId?: string; reason?: string }> {
  const auth = req.headers.get("authorization") || "";
  const token = auth.replace(/^Bearer\s+/i, "").trim();
  if (!token) return { ok: false, reason: "missing_token" };

  const userId = jwtSubject(token);
  if (!userId) return { ok: false, reason: "invalid_token" };

  const { data: recruiter, error } = await db
    .from("recruiters")
    .select("id, role")
    .eq("id", userId)
    .maybeSingle();

  if (error) return { ok: false, reason: "role_error" };
  if (!recruiter || recruiter.role !== "supervisor") {
    return { ok: false, reason: "not_supervisor" };
  }
  return { ok: true, userId };
}

async function loadPending(pendingId: string) {
  const { data, error } = await db
    .from("pendiente_aprobar_tier2")
    .select("*")
    .eq("id", pendingId)
    .maybeSingle();
  if (error) throw new Error(`pendiente: ${error.message}`);
  if (!data) return { pending: null, row: null };

  const { data: row, error: rowError } = await db
    .from("equipo_tier2")
    .select("*")
    .eq("id", data.equipo_tier2_id)
    .maybeSingle();
  if (rowError) throw new Error(`equipo_tier2: ${rowError.message}`);
  return { pending: data, row };
}

async function addToRoster(row: any): Promise<{ ok: boolean; status: string; error?: string; retryable?: boolean }> {
  if (row.ttai_roster_status === "added" || row.ttai_roster_status === "duplicate") {
    return { ok: true, status: row.ttai_roster_status };
  }

  const name = String(row.full_name || "").trim();
  if (!name) {
    await db.from("equipo_tier2").update({
      ttai_roster_status: "invalid",
      ttai_roster_error: "La solicitud no tiene nombre.",
      ttai_roster_synced_at: new Date().toISOString(),
    }).eq("id", row.id);
    return { ok: false, status: "invalid", error: "sin nombre" };
  }

  const res = await ttai("/api/v1/partner/roster", {
    method: "POST",
    body: JSON.stringify({ name, email: row.email }),
  });
  const now = new Date().toISOString();
  const code = res.body?.code as string | undefined;

  if (res.status === 200 && res.body?.ok) {
    await db.from("equipo_tier2").update({
      ttai_roster_status: "added",
      ttai_roster_error: null,
      ttai_roster_synced_at: now,
    }).eq("id", row.id);
    return { ok: true, status: "added" };
  }

  if (res.status === 409 && code === "email_on_another_org") {
    const error = "El correo ya está registrado en otra organización de Train Them AI.";
    await db.from("equipo_tier2").update({
      ttai_roster_status: "email_on_another_org",
      ttai_roster_error: error,
      ttai_roster_synced_at: now,
    }).eq("id", row.id);
    return { ok: false, status: "email_on_another_org", error };
  }

  if (res.status === 409) {
    await db.from("equipo_tier2").update({
      ttai_roster_status: "duplicate",
      ttai_roster_error: null,
      ttai_roster_synced_at: now,
    }).eq("id", row.id);
    return { ok: true, status: "duplicate" };
  }

  if ([400, 401, 403].includes(res.status)) {
    const error = res.body?.error || `HTTP ${res.status}`;
    await db.from("equipo_tier2").update({
      ttai_roster_status: "invalid",
      ttai_roster_error: error,
      ttai_roster_synced_at: now,
    }).eq("id", row.id);
    return { ok: false, status: "invalid", error };
  }

  const error = res.body?.error || `HTTP ${res.status}`;
  await db.from("equipo_tier2").update({
    ttai_roster_status: "error",
    ttai_roster_error: error,
    ttai_roster_synced_at: now,
  }).eq("id", row.id);
  return { ok: false, status: "error", error, retryable: true };
}

async function createMinuteAccount(row: any): Promise<{ ok: boolean; status: string; error?: string }> {
  const { data: existing, error: existingError } = await db
    .from("minute_credentials")
    .select("email, created_at")
    .eq("equipo_tier2_id", row.id)
    .maybeSingle();
  if (existingError) throw new Error(`minute_credentials: ${existingError.message}`);

  if (existing?.email && existing?.created_at) {
    return { ok: true, status: "existing" };
  }

  const email = String(row.email || "").trim().toLowerCase();
  if (!email) return { ok: false, status: "invalid", error: "sin correo" };

  const password = generatePassword();
  const res = await httpJson(`${MINUTE_API_BASE}/api/v1/auth/web-register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, code: MINUTE_REGISTER_CODE }),
  });

  const now = new Date().toISOString();

  if (res.ok) {
    await db.from("minute_credentials").upsert({
      equipo_tier2_id: row.id,
      email,
      password,
      created_at: now,
      error: null,
    });
    return { ok: true, status: "created" };
  }

  const error = res.body?.detail || res.body?.error || `HTTP ${res.status}`;
  await db.from("minute_credentials").upsert({
    equipo_tier2_id: row.id,
    email,
    password,
    created_at: null,
    error: String(error),
  });
  return { ok: false, status: "error", error: String(error) };
}

async function handleApprove(req: Request, body: any) {
  const auth = await requireSupervisor(req);
  if (!auth.ok) return json({ ok: false, stage: "auth", reason: auth.reason }, 403);

  const pendingId = String(body?.pending_id || "");
  if (!pendingId) return json({ ok: false, stage: "input", reason: "missing_id" }, 400);

  let loaded;
  try {
    loaded = await loadPending(pendingId);
  } catch (e) {
    return json({ ok: false, stage: "load", reason: e instanceof Error ? e.message : String(e) }, 500);
  }
  const { pending, row } = loaded;
  if (!pending || !row) return json({ ok: false, stage: "load", reason: "not_found" }, 404);
  if (pending.estado === "rechazado") return json({ ok: false, stage: "load", reason: "rejected" }, 409);
  if (row.status !== "complete") return json({ ok: false, stage: "load", reason: "not_complete" }, 409);

  let roster;
  try {
    roster = await addToRoster(row);
  } catch (e) {
    return json({ ok: false, stage: "roster", reason: e instanceof Error ? e.message : String(e) }, 500);
  }

  let minute: { ok: boolean; status: string; error?: string } = { ok: false, status: "skipped" };
  if (roster.ok) {
    try {
      minute = await createMinuteAccount(row);
    } catch (e) {
      minute = { ok: false, status: "error", error: e instanceof Error ? e.message : String(e) };
    }
  }

  const now = new Date().toISOString();
  const patch: Record<string, unknown> = {
    roster_status: roster.status,
    minute_status: minute.status,
    error: roster.ok ? (minute.ok ? null : minute.error || null) : roster.error || null,
    actualizado_at: now,
  };

  if (roster.ok && minute.ok) {
    patch.estado = "aprobado";
    patch.aprobado_at = now;
    patch.aprobado_por = auth.userId;
    await db.from("equipo_tier2").update({ aprobacion_status: "aprobado" }).eq("id", row.id);
  } else {
    patch.estado = "pendiente";
    await db.from("equipo_tier2").update({ aprobacion_status: "pendiente" }).eq("id", row.id);
  }

  try {
    await db.from("pendiente_aprobar_tier2").update(patch).eq("id", pendingId);
  } catch (e) {
    return json({ ok: false, stage: "save", reason: e instanceof Error ? e.message : String(e) }, 500);
  }

  return json({
    ok: roster.ok && minute.ok,
    stage: "done",
    roster: { ok: roster.ok, status: roster.status, error: roster.error },
    minute: { ok: minute.ok, status: minute.status, error: minute.error },
    retryable: roster.retryable === true || (!minute.ok && minute.status === "error"),
  });
}

async function handleReject(req: Request, body: any) {
  const auth = await requireSupervisor(req);
  if (!auth.ok) return json({ ok: false, stage: "auth", reason: auth.reason }, 403);

  const pendingId = String(body?.pending_id || "");
  if (!pendingId) return json({ ok: false, stage: "input", reason: "missing_id" }, 400);

  let loaded;
  try {
    loaded = await loadPending(pendingId);
  } catch (e) {
    return json({ ok: false, stage: "load", reason: e instanceof Error ? e.message : String(e) }, 500);
  }
  const { pending } = loaded;
  if (!pending) return json({ ok: false, stage: "load", reason: "not_found" }, 404);

  await db.from("pendiente_aprobar_tier2").update({
    estado: "rechazado",
    actualizado_at: new Date().toISOString(),
  }).eq("id", pendingId);

  await db.from("equipo_tier2").delete().eq("id", pending.equipo_tier2_id);

  return json({ ok: true, stage: "done" });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, error: "método no permitido" }, 405);

  try {
    const text = await req.text();
    const body = text ? JSON.parse(text) : {};
    const action = String(body?.action || "");

    if (action === "health") {
      return json({
        ok: true,
        hasServiceRole: Boolean(SERVICE_ROLE),
        hasTtaiKey: Boolean(TTAI_API_KEY),
        minuteBase: MINUTE_API_BASE,
        minuteCode: Boolean(MINUTE_REGISTER_CODE),
      });
    }
    if (action === "approve") return await handleApprove(req, body);
    if (action === "reject") return await handleReject(req, body);

    return json({ ok: false, error: "acción desconocida" }, 400);
  } catch (e) {
    console.error("tier2-approve error:", e);
    return json(
      { ok: false, stage: "unhandled", error: e instanceof Error ? e.message : "error interno" },
      500
    );
  }
});
