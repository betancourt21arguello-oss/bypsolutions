// ============================================================================
// inicia-funnel · registro ligero del embudo ?v=2 (step_0 .. step_4).
//
// SEPARADO de inicia-progress y de inicia_bonus_tasks: solo escribe en
// inicia_funnel_eventos. No guarda correo, nombre ni cédula.
//
// Body: { session_id: uuid (anónimo, por navegador), paso: 0..4, camino?: vanguardia|overclock|striker|null }
// Respuesta: { ok: true } | { ok: false, error }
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
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CAMINOS = new Set(["vanguardia", "overclock", "striker"]);

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, error: "metodo no permitido" }, 405);
  if (!SUPABASE_URL || !SERVICE_ROLE) return json({ ok: false, error: "servicio no configurado" }, 503);

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return json({ ok: false, error: "cuerpo invalido" }, 400);

  const sessionId = String(body.session_id ?? "");
  const paso = Number(body.paso);
  const camino = body.camino == null ? null : String(body.camino).toLowerCase();

  if (!UUID_RE.test(sessionId)) return json({ ok: false, error: "session_id invalido" }, 400);
  if (!Number.isInteger(paso) || paso < 0 || paso > 4) return json({ ok: false, error: "paso invalido" }, 400);
  if (camino !== null && !CAMINOS.has(camino)) return json({ ok: false, error: "camino invalido" }, 400);

  const db = createClient(SUPABASE_URL, SERVICE_ROLE, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await db.from("inicia_funnel_eventos").insert({ session_id: sessionId, paso, camino });
  if (error) {
    console.error("inicia-funnel insert", error.code, error.message);
    return json({ ok: false, error: "no se pudo registrar" }, 500);
  }
  return json({ ok: true });
});
