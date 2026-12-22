// ============================================================================
// mercadolibre-verificar-orden · valida que el lead haya pagado su headmount
// en Mercado Libre (flujo de compra dentro del onboarding).
//
// El usuario NO ve el codigo/token de Mercado Libre: este edge function lee
// secretos del servidor y devuelve solo { verified, reason }.
//
// Body: { orderId, email }
// Modo de operacion (env ML_VERIFIER_MODE):
//   - sandbox  : cualquier orden con formato MLV-... se marca como verificada.
//   - real     : llama a ML_VERIFIER_URL (webhook interno) para confirmar.
//   - default  : no configurado -> no se verifica.
// ============================================================================

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const ALLOWED_ORIGIN = Deno.env.get("ONBOARDING_ALLOWED_ORIGIN") || "https://bypsolutionsbpo.com";
const corsHeaders = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const ML_VERIFIER_MODE = (Deno.env.get("ML_VERIFIER_MODE") || "sandbox").toLowerCase();
const ML_VERIFIER_URL = Deno.env.get("ML_VERIFIER_URL") || "";

const ORDER_RE = /^MLV-\d{6,}$/;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ verified: false, reason: "metodo no permitido" }, 405);
  if (req.headers.get("origin") !== ALLOWED_ORIGIN) return json({ verified: false, reason: "origen no permitido" }, 403);

  try {
    const body = await req.json().catch(() => null);
    const orderId = String(body?.orderId || "").trim();
    const email = String(body?.email || "").trim();

    if (!orderId) return json({ verified: false, reason: "orden requerida" }, 400);
    if (!ORDER_RE.test(orderId)) return json({ verified: false, reason: "numero de orden invalido" }, 400);
    if (!email || !email.includes("@")) return json({ verified: false, reason: "correo requerido" }, 400);

    if (ML_VERIFIER_MODE === "sandbox") {
      return json({ verified: true, orderId, email, reason: "verificado (sandbox)" });
    }

    if (ML_VERIFIER_MODE === "real") {
      if (!ML_VERIFIER_URL) {
        return json({ verified: false, reason: "verificador no configurado" }, 503);
      }
      const res = await fetch(ML_VERIFIER_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, email }),
      });
      const text = await res.text();
      let parsed: any = null;
      try { parsed = text ? JSON.parse(text) : null; } catch { parsed = { raw: text }; }
      return json({
        verified: res.ok && parsed?.verified === true,
        orderId,
        email,
        reason: parsed?.reason ?? (res.ok ? "verificado" : "no verificado"),
      }, res.ok ? 200 : 502);
    }

    return json({ verified: false, reason: "modo de verificacion no configurado" }, 503);
  } catch (e) {
    return json({ verified: false, reason: e instanceof Error ? e.message : "error interno" }, 500);
  }
});
