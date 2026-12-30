// ============================================================================
// inicia-lead · registra el lead del flujo Inicia en formulario-aitrainer.
//
// Reemplazo del INSERT anon directo (quiz_aitrainer_insert_public). La politica
// anon se cierra solo DESPUES de validar esta funcion en preview.
//
// Body: { nombre, email, whatsapp, id_number?, horas_mes?, camino?,
//         respuestas_quiz?, utm_source?, utm_medium?, utm_campaign?,
//         utm_content?, utm_term?, fbclid?, fbc?, fbp?, referrer?, landing_url? }
// Respuesta: { ok, lead_id, camino, token } | { ok:false, status:"duplicate"|"invalid"|"error", error }
// `token` es HMAC-SHA256 firmado (INICIA_TOKEN_SECRET). Sirve SOLO para leer el
// estado del propio lead en inicia-progress. No da permiso de escritura.
//
// `camino` es opcional: vanguardia | overclock | striker. Si falta, se guarda null
// (los agentes existentes quedan en "legacy" hasta asignacion manual).
// Los identificadores de proveedor NO van aqui.
// ============================================================================

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const TOKEN_TTL_S = 60 * 60 * 24 * 30; // 30 dias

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
const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

// Verificación server-side de Cloudflare Turnstile. El token es de un solo uso y
// lo valida Cloudflare con el secreto; el navegador no puede falsificar el resultado.
async function verificarTurnstile(token: string, remoteIp: string | null, secret: string): Promise<boolean> {
  const form = new FormData();
  form.append("secret", secret);
  form.append("response", token);
  if (remoteIp) form.append("remoteip", remoteIp);
  try {
    const res = await fetch(TURNSTILE_VERIFY_URL, { method: "POST", body: form });
    const data = (await res.json().catch(() => null)) as { success?: boolean } | null;
    return data?.success === true;
  } catch {
    return false;
  }
}
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const CAMINOS = new Set(["vanguardia", "overclock", "striker"]);
const ORIGEN = "quiz-aitrainer";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function str(v: unknown, max: number): string | null {
  const s = String(v ?? "").trim();
  return s ? s.slice(0, max) : null;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, status: "invalid", error: "metodo no permitido" }, 405);
  const secret = tokenSecret();
  const turnstileSecret = Deno.env.get("TURNSTILE_SECRET_KEY") || "";
  if (!SUPABASE_URL || !SERVICE_ROLE || !secret || !turnstileSecret) {
    return json({ ok: false, status: "error", error: "servicio no configurado" }, 503);
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return json({ ok: false, status: "invalid", error: "cuerpo invalido" }, 400);

  const nombre = str(body.nombre, 120);
  const email = str(body.email, 254)?.toLowerCase() ?? null;
  const whatsapp = str(body.whatsapp, 32);
  const whatsappDigits = (whatsapp || "").replace(/\D/g, "");

  if (!nombre || nombre.length < 2) return json({ ok: false, status: "invalid", error: "nombre requerido" }, 400);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ ok: false, status: "invalid", error: "correo invalido" }, 400);
  }
  if (whatsappDigits.length < 7 || whatsappDigits.length > 15) {
    return json({ ok: false, status: "invalid", error: "whatsapp invalido" }, 400);
  }

  // Turnstile: obligatorio antes de tocar la base de datos.
  const turnstileToken = str(body.turnstile_token, 2048);
  if (!turnstileToken) return json({ ok: false, status: "invalid", error: "verificacion requerida" }, 400);
  const remoteIp = (req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || null;
  if (!(await verificarTurnstile(turnstileToken, remoteIp, turnstileSecret))) {
    return json({ ok: false, status: "forbidden", error: "verificacion fallida, intenta de nuevo" }, 403);
  }

  const cam = str(body.camino, 20)?.toLowerCase() ?? null;
  if (cam && !CAMINOS.has(cam)) return json({ ok: false, status: "invalid", error: "camino invalido" }, 400);

  let horas: number | null = null;
  if (body.horas_mes !== undefined && body.horas_mes !== null && body.horas_mes !== "") {
    const n = Number(body.horas_mes);
    if (!Number.isFinite(n) || n < 0 || n > 744) return json({ ok: false, status: "invalid", error: "horas invalidas" }, 400);
    horas = Math.round(n);
  }

  const row = {
    nombre,
    email,
    whatsapp,
    id_number: str(body.id_number, 32),
    horas_mes: horas,
    camino: cam,
    respuestas_quiz: body.respuestas_quiz && typeof body.respuestas_quiz === "object" ? body.respuestas_quiz : null,
    origen: ORIGEN,
    utm_source: str(body.utm_source, 200),
    utm_medium: str(body.utm_medium, 200),
    utm_campaign: str(body.utm_campaign, 200),
    utm_content: str(body.utm_content, 200),
    utm_term: str(body.utm_term, 200),
    fbclid: str(body.fbclid, 500),
    fbc: str(body.fbc, 500),
    fbp: str(body.fbp, 500),
    referrer: str(body.referrer, 500),
    landing_url: str(body.landing_url, 500),
  };

  const db = createClient(SUPABASE_URL, SERVICE_ROLE, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await db
    .from("formulario-aitrainer")
    .insert(row)
    .select("id, camino")
    .single();

  if (error) {
    // 23505 = unique_violation (indice de deduplicacion por correo/whatsapp/cedula).
    if (error.code === "23505") {
      return json({ ok: false, status: "duplicate", error: "ya existe un registro con estos datos" }, 409);
    }
    console.error("inicia-lead insert", error.code, error.message);
    return json({ ok: false, status: "error", error: "no se pudo guardar" }, 500);
  }

  const token = await signLeadToken(
    { lead_id: String(data.id), email, exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_S },
    secret,
  );
  return json({ ok: true, lead_id: data.id, camino: data.camino ?? null, token });
});
