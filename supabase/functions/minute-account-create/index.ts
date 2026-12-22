// ============================================================================
// minute-account-create · crea la cuenta de Minute del lead en el flujo de
// onboarding (y en otros flujos, usando un flow distinto).
//
// El codigo de registro NO viaja desde el navegador. El cliente envia un `flow`
// opaco ("residential" / "commercial" / ...); el servidor resuelve el codigo
// secreto desde MINUTE_REGISTER_CODES (JSON en secretos de Supabase). Asi el
// mismo edge function sirve a todos los flujos sin exponer los codigos.
//
// Body: { token, email, password, flow }
// Respuesta: { ok, status: "created" | "already_exists" | "error", email, password }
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

type Codes = Record<string, string>;

function registerCode(flow: string): string {
  const raw = Deno.env.get("MINUTE_REGISTER_CODES") || "";
  try {
    const map = JSON.parse(raw) as Codes;
    const code = map[flow] ?? map.default;
    if (code) return code;
  } catch {
    // JSON invalido: se maneja abajo como falta de configuracion.
  }
  if (flow === "residential") return Deno.env.get("MINUTE_REGISTER_CODE_RESIDENTIAL") || "DEF7W6FZ";
  return Deno.env.get("MINUTE_REGISTER_CODE") || "";
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const db = createClient(SUPABASE_URL, SERVICE_ROLE, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function saveCredentials(row: {
  email_minute: string;
  clave_minute: string;
  agente_nombre: string | null;
  origen: string;
}) {
  const { data: existing, error: selectError } = await db
    .from("minute_credenciales")
    .select("email_minute, clave_minute")
    .eq("email_minute", row.email_minute)
    .maybeSingle();

  if (selectError) throw selectError;

  if (existing?.clave_minute) {
    // La cuenta ya tenia clave: no la reemplazamos con la del lead.
    return { ok: true as const, status: "already_exists" as const, existing: true };
  }

  const { error } = await db.from("minute_credenciales").upsert(
    {
      email_minute: row.email_minute,
      clave_minute: row.clave_minute,
      agente_nombre: row.agente_nombre,
      origen: row.origen,
      verificado: false,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "email_minute" }
  );
  if (error) throw error;
  return { ok: true as const, status: "created" as const, existing: false };
}

async function registerMinuteAccount(email: string, password: string, code: string, agentName: string) {
  const res = await fetch(`${MINUTE_API_BASE}/api/v1/auth/web-register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, code }),
  });

  const text = await res.text();
  let body: any = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text }; }

  if (res.ok) return { ok: true as const, status: "created" as const };

  const detail = JSON.stringify(body || {}).toLowerCase();
  const alreadyExists =
    res.status === 409 ||
    detail.includes("already registered") ||
    detail.includes("ya existe") ||
    detail.includes("ya está registrad") ||
    detail.includes("email_exists");

  return {
    ok: false as const,
    status: "error" as const,
    alreadyExists,
    error: body?.detail || body?.error || `HTTP ${res.status}`,
    raw: body,
    agentName,
  };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, error: "metodo no permitido" }, 405);
  if (!SUPABASE_URL || !SERVICE_ROLE) return json({ ok: false, error: "servicio no configurado" }, 503);

  try {
    const body = await req.json().catch(() => null);
    const token = String(body?.token || "").trim();
    const email = String(body?.email || "").trim().toLowerCase();
    const password = String(body?.password || "");
    const flow = String(body?.flow || "residential").trim();

    if (!token) return json({ ok: false, error: "token requerido" }, 400);
    if (!email || !email.includes("@")) return json({ ok: false, error: "correo requerido" }, 400);
    if (password.length < 8) return json({ ok: false, error: "la contrasena debe tener al menos 8 caracteres" }, 400);

    const code = registerCode(flow);
    if (!code) return json({ ok: false, error: "flujo sin codigo de registro configurado" }, 503);

    const { data: lead, error: leadError } = await db
      .from("onboarding_leads")
      .select("id, email, nombre, minute_email, minute_password, minute_created_at")
      .eq("token", token)
      .maybeSingle();

    if (leadError) throw leadError;
    if (!lead) return json({ ok: false, error: "token invalido" }, 403);
    if (lead.email.toLowerCase() !== email) return json({ ok: false, error: "correo no coincide con la solicitud" }, 403);
    if (lead.minute_created_at && lead.minute_password) {
      return json({
        ok: true,
        status: "already_exists",
        email,
        password: lead.minute_password,
        note: "La cuenta de Minute ya estaba creada.",
      });
    }

    const result = await registerMinuteAccount(email, password, code, lead.nombre);

if (result.ok) {
      const saved = await saveCredentials({
        email_minute: email,
        clave_minute: password,
        agente_nombre: lead.nombre,
        origen: `onboarding:${flow}`,
      });

      await db.rpc("onboarding_save_minute", {
        p_token: token,
        p_minute_email: email,
        p_minute_password: password,
        p_agente_nombre: lead.nombre,
      });

      if (saved.existing) {
        return json({
          ok: true,
          status: "already_exists",
          email,
          note: "Ya existia una cuenta con este correo y se conservo su clave previa.",
        });
      }

      return json({ ok: true, status: "created", email, password });
    }

    if (result.alreadyExists) {
      // No hay clave disponible. Se marca el lead para revision y se avisa al
      // usuario para que use la cuenta existente en lugar de crear otra.
      await db.from("onboarding_leads").update({
        minute_error: "La cuenta ya existia en Minute sin credenciales guardadas.",
        actualizado_at: new Date().toISOString(),
      }).eq("token", token);

      return json({
        ok: false,
        status: "already_exists",
        email,
        error: "Ese correo ya tiene cuenta en Minute. Inicia sesion con la clave que ya tenias.",
      });
    }

    await db.from("onboarding_leads").update({
      minute_error: String(result.error || "error").slice(0, 500),
      actualizado_at: new Date().toISOString(),
    }).eq("token", token);

    return json({
      ok: false,
      status: "error",
      error: result.error,
      retryable: true,
    });
  } catch (e) {
    console.error("minute-account-create error:", e);
    return json({ ok: false, error: e instanceof Error ? e.message : "error interno" }, 500);
  }
});
