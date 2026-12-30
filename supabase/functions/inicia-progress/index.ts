// ============================================================================
// inicia-progress · SOLO LECTURA para el lead.
//
// Muestra al lead sus tareas de bonus de STRIKER y el saldo:
//   EN VALIDACION (en_validacion) vs DISPONIBLE (disponible).
//
// NO escribe nada. Estados (disponible, extraida, rechazada) y horas se
// actualizan solo desde backend/admin con service_role (fuera de esta funcion).
// Escribir desde el navegador seria un riesgo de fraude.
//
// Autenticacion: Authorization: Bearer <token>, token emitido por inicia-lead
// (HMAC-SHA256, INICIA_TOKEN_SECRET). El token identifica el lead y expira.
//
// Body: { action: "list" }   (sin otras acciones)
// Respuesta: { ok, camino, tasks, resumen: { en_validacion_horas, disponible_horas } }
//
// El embudo de pasos (step_0..step_4) NO pasa por esta funcion ni toca
// inicia_bonus_tasks: es un registro separado y solo avanza el paso del quiz.
// ============================================================================

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// --- helper de token (inline: cada funcion se despliega como archivo unico) ---
// Token de lead de Inicia: payload JSON firmado con HMAC-SHA256 (Web Crypto).
// Formato: base64url(payload).base64url(firma). Secreto: INICIA_TOKEN_SECRET
// (variable de entorno de Supabase; nunca en el bundle publico).

const enc = new TextEncoder();

type LeadTokenPayload = { lead_id: string; email: string; exp: number };

function b64urlEncode(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64urlDecode(s: string): Uint8Array {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function key(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

function tokenSecret(): string {
  return Deno.env.get("INICIA_TOKEN_SECRET") || "";
}

async function signLeadToken(payload: LeadTokenPayload, secret: string): Promise<string> {
  const body = b64urlEncode(enc.encode(JSON.stringify(payload)));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await key(secret), enc.encode(body)));
  return `${body}.${b64urlEncode(sig)}`;
}

// Devuelve el payload si la firma es valida y no ha expirado; si no, null.
async function verifyLeadToken(token: string, secret: string): Promise<LeadTokenPayload | null> {
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  try {
    const ok = await crypto.subtle.verify(
      "HMAC",
      await key(secret),
      b64urlDecode(parts[1]),
      enc.encode(parts[0]),
    );
    if (!ok) return null;
    const payload = JSON.parse(new TextDecoder().decode(b64urlDecode(parts[0]))) as LeadTokenPayload;
    if (!payload || typeof payload.lead_id !== "string" || typeof payload.email !== "string") return null;
    if (typeof payload.exp !== "number" || Date.now() / 1000 > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, status: "invalid", error: "metodo no permitido" }, 405);

  const secret = tokenSecret();
  if (!SUPABASE_URL || !SERVICE_ROLE || !secret) {
    return json({ ok: false, status: "error", error: "servicio no configurado" }, 503);
  }

  const auth = req.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  const claims = token ? await verifyLeadToken(token, secret) : null;
  if (!claims) return json({ ok: false, status: "unauthorized", error: "token invalido o vencido" }, 401);

  const body = await req.json().catch(() => null);
  if (!body || body.action !== "list") {
    return json({ ok: false, status: "invalid", error: "solo se admite action=list" }, 400);
  }

  const db = createClient(SUPABASE_URL, SERVICE_ROLE, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: lead, error: leadErr } = await db
    .from("formulario-aitrainer")
    .select("id, email, camino")
    .eq("id", claims.lead_id)
    .maybeSingle();
  if (leadErr) {
    console.error("inicia-progress lead", leadErr.message);
    return json({ ok: false, status: "error", error: "no se pudo consultar" }, 500);
  }
  if (!lead || String(lead.email || "").toLowerCase() !== claims.email.toLowerCase()) {
    return json({ ok: false, status: "forbidden", error: "lead no coincide" }, 403);
  }
  if (lead.camino !== "striker") {
    return json({ ok: false, status: "not_applicable", error: "las tareas de bonus solo aplican a STRIKER" }, 409);
  }

  const { data, error } = await db
    .from("inicia_bonus_tasks")
    .select("id, categoria, titulo, estado, horas_bonus, updated_at")
    .eq("lead_id", lead.id)
    .order("created_at", { ascending: true });
  if (error) {
    console.error("inicia-progress list", error.message);
    return json({ ok: false, status: "error", error: "no se pudo consultar" }, 500);
  }

  const tasks = data || [];
  const sum = (estado: string) =>
    tasks.filter((t) => t.estado === estado).reduce((acc, t) => acc + Number(t.horas_bonus || 0), 0);

  return json({
    ok: true,
    camino: lead.camino,
    tasks,
    resumen: {
      en_validacion_horas: sum("en_validacion"),
      disponible_horas: sum("disponible"),
    },
  });
});
