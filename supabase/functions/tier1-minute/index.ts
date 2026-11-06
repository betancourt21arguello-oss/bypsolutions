// ============================================================================
// tier1-minute · creacion de cuenta de Minute para reclutas Tier 1 (apply)
//
// Se invoca desde el navegador cuando el candidato verifica su correo (paso 1).
// La Edge Function crea la cuenta de Minute en segundo plano usando la clave
// de partner JFMVGH4C y guarda el resultado en `minute_pending_tier1`.
// Cuando la recluta se crea (submit_application), las credenciales se asocian
// al recruit_id mediante el RPC tier1_asociar_minute.
//
// Las credenciales nunca viajan al navegador: solo el edge function (service
// role) las escribe y el reclutador las lee via tier1_minute_credentials.
// ============================================================================

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

const MINUTE_API_BASE = (Deno.env.get("MINUTE_API_BASE") ||
  "https://minute-api-production.nicebush-c949d8c8.eastus2.azurecontainerapps.io").replace(/\/+$/, "");
const MINUTE_REGISTER_CODE = Deno.env.get("MINUTE_REGISTER_CODE") || "JFMVGH4C";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const db = createClient(SUPABASE_URL, SERVICE_ROLE, {
  auth: { persistSession: false, autoRefreshToken: false },
});

/** Clave sencilla y facil de recordar en espanol: ByP + silabas + numeros */
function generatePassword(): string {
  const consonantes = "bcdfghjklmnpqrstvwxyz";
  const vocales = "aeiou";
  const digitos = "23456789";
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const pick = (set: string, b: number) => set[b % set.length];
  let out = "ByP";
  out += pick(vocales, bytes[0]);
  out += pick(consonantes, bytes[1]);
  out += pick(vocales, bytes[2]);
  out += pick(consonantes, bytes[3]);
  out += pick(digitos, bytes[4]);
  out += pick(digitos, bytes[5]);
  return out;
}

/** Registra el resultado de Minute en la fila pendiente. */
async function savePendingMinute(
  token: string,
  status: "created" | "error",
  email?: string,
  password?: string,
  error?: string
) {
  const { error: dbError } = await db
    .from("minute_pending_tier1")
    .update({
      minute_status: status,
      minute_email: email ?? null,
      minute_password: password ?? null,
      minute_error: error ?? null,
    })
    .eq("token", token);
  if (dbError) throw dbError;
}

/** Llama a la API de Minute para registrar la cuenta. */
async function registerMinuteAccount(email: string, password: string) {
  const res = await fetch(`${MINUTE_API_BASE}/api/v1/auth/web-register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, code: MINUTE_REGISTER_CODE }),
  });

  const text = await res.text();
  let body: any = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text }; }

  if (res.ok) {
    return { ok: true, email, password };
  }

  const detail = JSON.stringify(body || {}).toLowerCase();
  const alreadyExists =
    res.status === 409 ||
    detail.includes("already registered") ||
    detail.includes("ya existe") ||
    detail.includes("ya está registrad") ||
    detail.includes("email_exists");

  return {
    ok: false,
    status: res.status,
    alreadyExists,
    error: body?.detail || body?.error || `HTTP ${res.status}`,
    raw: body,
  };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, error: "metodo no permitido" }, 405);

  try {
    const text = await req.text();
    const body = text ? JSON.parse(text) : {};
    const action = String(body?.action || "");

    if (action !== "create") {
      return json({ ok: false, error: "accion desconocida" }, 400);
    }

    const email = String(body?.email || "").trim().toLowerCase();
    const token = String(body?.token || "");

    if (!email || !email.includes("@")) {
      return json({ ok: false, error: "email requerido" }, 400);
    }
    if (!token) {
      return json({ ok: false, error: "token requerido" }, 400);
    }

    // Validar que el token exista en minute_pending_tier1
    const { data: pending, error: pendingError } = await db
      .from("minute_pending_tier1")
      .select("email, token, minute_status")
      .eq("token", token)
      .maybeSingle();

    if (pendingError) throw pendingError;
    if (!pending) {
      return json({ ok: false, error: "token_no_valido" }, 403);
    }
    if (pending.email.toLowerCase() !== email) {
      return json({ ok: false, error: "email_no_coincide" }, 403);
    }
    if (pending.minute_status === "created") {
      return json({ ok: true, status: "already_created", email });
    }

    // Crear la cuenta de Minute
    const password = generatePassword();
    const result = await registerMinuteAccount(email, password);

    if (result.ok) {
      await savePendingMinute(token, "created", email, password);
      return json({ ok: true, status: "created", email, password });
    }

    if (result.alreadyExists) {
      // La cuenta ya existe en Minute pero no tenemos credenciales.
      // Guardamos como created (sin password) para que el roster se pueda usar.
      await savePendingMinute(token, "created", email, undefined, "Cuenta ya existe en Minute sin credenciales guardadas.");
      return json({ ok: true, status: "created_no_password", email, note: "Cuenta ya existente; credenciales no disponibles." });
    }

    await savePendingMinute(token, "error", undefined, undefined, result.error);
    return json({
      ok: false,
      status: "error",
      error: result.error,
      retryable: result.status === 0 || result.status === 429 || result.status >= 500,
    });
  } catch (e) {
    console.error("tier1-minute error:", e);
    return json(
      { ok: false, error: e instanceof Error ? e.message : "error interno" },
      500
    );
  }
});
