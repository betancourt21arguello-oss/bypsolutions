// ============================================================================
// onboarding-submit · guarda la decision de headmount, el orden de compra y
// el contrato de comodato. Ruteo (migración 20261230190000):
//   - propio, o compra con código validado  -> zero-touch (estado 'activo')
//   - comodato, o compra sin código         -> revision (pool de supervisor)
//
// Body: {
//   token, headmountChoice, headmountOrder?, headmountPaid?,
//   oficina?, contratoHash?, contratoFirmadoAt?
// }
// ============================================================================

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ALLOWED_ORIGIN = Deno.env.get("ONBOARDING_ALLOWED_ORIGIN") || "https://bypsolutionsbpo.com";
const corsHeaders = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "metodo no permitido" }, 405);
  if (req.headers.get("origin") !== ALLOWED_ORIGIN) return json({ error: "origen no permitido" }, 403);
  if (!SUPABASE_URL || !SERVICE_ROLE) return json({ error: "servicio no configurado" }, 503);

  try {
    const body = await req.json().catch(() => null);
    const token = String(body?.token || "").trim();
    if (!token) return json({ error: "token requerido" }, 400);

    const choice = String(body?.headmountChoice || "");
    if (!["propio", "comprar", "comodato"].includes(choice)) {
      return json({ error: "Selecciona una opcion de headmount valida." }, 400);
    }

    const sinCuenta = String(body?.flujo || "") === "inicia";
    const order = body?.headmountOrder ? String(body.headmountOrder).trim() : null;
    if (choice === "comprar" && !order && !sinCuenta) {
      return json({ error: "Captura el numero de orden para continuar." }, 400);
    }

    const db = createClient(SUPABASE_URL, SERVICE_ROLE, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: lead, error: leadError } = await db
      .from("onboarding_leads")
      .select("id, estado, minute_created_at, headmount_codigo")
      .eq("token", token)
      .maybeSingle();

    if (leadError) throw leadError;
    if (!lead) return json({ error: "token invalido" }, 403);
    if (sinCuenta && choice === "comprar" && !lead.headmount_codigo) {
      return json({ error: "Valida el código que recibiste con tu headmount para continuar." }, 409);
    }
    if (!sinCuenta && !lead.minute_created_at) {
      return json({ error: "Primero crea la cuenta de Minute." }, 409);
    }
    if (!["revision", "aprobado", "rechazado"].includes(lead.estado)) {
      // Se permite reenvio solo desde los estados previos al envio.
    }

    const { data: leadId, error: submitError } = await db.rpc("onboarding_submit", {
      p_token: token,
      p_headmount_choice: choice,
      p_headmount_order: order,
      p_headmount_paid: Boolean(body?.headmountPaid ?? false),
      p_oficina: body?.oficina ?? null,
      p_contrato_hash: body?.contratoHash ?? null,
      p_contrato_firmado_at: body?.contratoFirmadoAt ?? null,
    });

    if (submitError) {
      console.error("onboarding_submit RPC:", submitError);
      const msg = String(submitError.message || "");
      if (msg.includes("cuenta_no_creada")) {
        return json({ error: "Primero crea la cuenta de Minute." }, 409);
      }
      if (msg.includes("estado invalido")) {
        return json({ error: "Tu solicitud ya no se puede enviar desde este paso. Recarga la página." }, 409);
      }
      if (msg.includes("el codigo ya fue validado")) {
        return json({ error: "Tu código ya fue validado: elige compra para continuar." }, 409);
      }
      return json({ error: "No pudimos enviar tu solicitud. Intenta nuevamente." }, 500);
    }

    return json({ ok: true, id: leadId });
  } catch (e) {
    console.error("onboarding-submit error:", e);
    return json({ error: "No pudimos enviar tu solicitud. Intenta nuevamente." }, 500);
  }
});
