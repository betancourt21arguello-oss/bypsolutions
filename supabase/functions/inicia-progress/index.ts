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
import { tokenSecret, verifyLeadToken } from "../_shared/inicia-token.ts";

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
