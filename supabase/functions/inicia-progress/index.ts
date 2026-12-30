// ============================================================================
// inicia-progress · tareas de bonus de STRIKER (inicia_bonus_tasks).
//
// Body: { action: "list", lead_id, email }
//       { action: "upsert", lead_id, email, task: { categoria, titulo, estado, horas_bonus } }
// Respuesta: { ok, camino, tasks } | { ok:false, status, error }
//
// Solo aplica a leads con camino = striker. Estados validos:
//   en_validacion | disponible | extraida | rechazada
//
// SEGURIDAD (pendiente de decision): la identificacion es lead_id + email, igual
// que un token debil. Antes de activar en produccion conviene reemplazarla por un
// token firmado (HMAC) emitido por inicia-lead.
// ============================================================================

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const ESTADOS = new Set(["en_validacion", "disponible", "extraida", "rechazada"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function str(v: unknown, max: number): string {
  return String(v ?? "").trim().slice(0, max);
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, status: "invalid", error: "metodo no permitido" }, 405);
  if (!SUPABASE_URL || !SERVICE_ROLE) return json({ ok: false, status: "error", error: "servicio no configurado" }, 503);

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return json({ ok: false, status: "invalid", error: "cuerpo invalido" }, 400);

  const leadId = str(body.lead_id, 36);
  const email = str(body.email, 254).toLowerCase();
  const action = str(body.action, 10);
  if (!UUID_RE.test(leadId) || !email.includes("@")) {
    return json({ ok: false, status: "invalid", error: "lead o correo invalido" }, 400);
  }
  if (action !== "list" && action !== "upsert") return json({ ok: false, status: "invalid", error: "accion invalida" }, 400);

  const db = createClient(SUPABASE_URL, SERVICE_ROLE, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: lead, error: leadErr } = await db
    .from("formulario-aitrainer")
    .select("id, email, camino")
    .eq("id", leadId)
    .maybeSingle();
  if (leadErr) {
    console.error("inicia-progress lead", leadErr.message);
    return json({ ok: false, status: "error", error: "no se pudo consultar" }, 500);
  }
  if (!lead || String(lead.email || "").toLowerCase() !== email) {
    return json({ ok: false, status: "forbidden", error: "lead no coincide" }, 403);
  }
  if (lead.camino !== "striker") {
    return json({ ok: false, status: "not_applicable", error: "las tareas de bonus solo aplican a STRIKER" }, 409);
  }

  if (action === "list") {
    const { data, error } = await db
      .from("inicia_bonus_tasks")
      .select("id, categoria, titulo, estado, horas_bonus, updated_at")
      .eq("lead_id", leadId)
      .order("created_at", { ascending: true });
    if (error) {
      console.error("inicia-progress list", error.message);
      return json({ ok: false, status: "error", error: "no se pudo consultar" }, 500);
    }
    return json({ ok: true, camino: lead.camino, tasks: data || [] });
  }

  // upsert
  const t = body.task && typeof body.task === "object" ? body.task : null;
  const categoria = str(t?.categoria, 40);
  const titulo = str(t?.titulo, 120);
  const estado = str(t?.estado, 20) || "en_validacion";
  const horas = Number(t?.horas_bonus ?? 0);
  if (!categoria || !titulo) return json({ ok: false, status: "invalid", error: "tarea incompleta" }, 400);
  if (!ESTADOS.has(estado)) return json({ ok: false, status: "invalid", error: "estado invalido" }, 400);
  if (!Number.isFinite(horas) || horas < 0 || horas > 100) {
    return json({ ok: false, status: "invalid", error: "horas_bonus invalidas" }, 400);
  }

  const { data: existing, error: selErr } = await db
    .from("inicia_bonus_tasks")
    .select("id")
    .eq("lead_id", leadId)
    .eq("titulo", titulo)
    .limit(1);
  if (selErr) return json({ ok: false, status: "error", error: "no se pudo consultar" }, 500);

  const now = new Date().toISOString();
  const write = existing && existing.length
    ? db.from("inicia_bonus_tasks").update({ categoria, estado, horas_bonus: horas, updated_at: now }).eq("id", existing[0].id)
    : db.from("inicia_bonus_tasks").insert({ lead_id: leadId, categoria, titulo, estado, horas_bonus: horas, updated_at: now });
  const { error: writeErr } = await write;
  if (writeErr) {
    console.error("inicia-progress upsert", writeErr.message);
    return json({ ok: false, status: "error", error: "no se pudo guardar" }, 500);
  }

  const { data: tasks } = await db
    .from("inicia_bonus_tasks")
    .select("id, categoria, titulo, estado, horas_bonus, updated_at")
    .eq("lead_id", leadId)
    .order("created_at", { ascending: true });
  return json({ ok: true, camino: lead.camino, tasks: tasks || [] });
});
