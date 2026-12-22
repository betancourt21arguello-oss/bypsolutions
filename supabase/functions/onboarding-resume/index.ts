// ============================================================================
// onboarding-resume · correo de reunion a los 3 dias.
// Se ejecuta con cron (pg_cron o el scheduler de Supabase) una vez al dia.
//
// Body opcional: { dryRun?: boolean }
// ============================================================================

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") || "";
const RESEND_FROM = Deno.env.get("RESEND_FROM") || "onboarding@bypsolutionsbpo.com";
const BASE_URL = (Deno.env.get("ONBOARDING_BASE_URL") || "https://bypsolutionsbpo.com/aitrainer/onboarding/").replace(/\/+$/, "");

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok");
  if (req.method !== "POST" && req.method !== "GET") return json({ error: "metodo no permitido" }, 405);
  if (!SUPABASE_URL || !SERVICE_ROLE) return json({ error: "servicio no configurado" }, 503);

  try {
    const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    if (body?.dryRun) {
      const db = createClient(SUPABASE_URL, SERVICE_ROLE, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await db.rpc("onboarding_resume_due", { p_days: 3 });
      if (error) return json({ error: error.message }, 500);
      return json({ dryRun: true, leads: data ?? [] });
    }

    if (!RESEND_API_KEY) {
      // Sin proveedor de correo no se marca nada: el siguiente run reintenta.
      console.error("onboarding-resume: RESEND_API_KEY no configurada");
      return json({ error: "email provider not configured" }, 503);
    }

    const db = createClient(SUPABASE_URL, SERVICE_ROLE, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: leads, error: leadError } = await db.rpc("onboarding_resume_due", { p_days: 3 });
    if (leadError) return json({ error: leadError.message }, 500);

    const results: Array<{ id: string; email: string; ok: boolean; error?: string }> = [];

    for (const lead of leads ?? []) {
      const link = `${BASE_URL}/?lead=${encodeURIComponent(lead.token)}`;
      const nombre = escapeHtml(String(lead.nombre || ""));
      const paso = String(lead.paso || "minute");

      const errorMessage =
        paso === "minute"
          ? "Todavia no creamos tu cuenta de Minute. Sigue donde quedaste y la terminamos en un minuto."
          : paso === "headmount"
            ? "Falta tu decision sobre el headmount. Si ya lo tienes, podemos mostrarte tus accesos; si no, seguimos con la entrega."
            : "Firma tu contrato de comodato y confirma la oficina para dejar tu solicitud en revision.";

      const html = `
        <div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#172033;max-width:520px;margin:0 auto;padding:24px">
          <strong style="font-size:16px">BYP Solutions BPO</strong>
          <h1 style="font-size:22px;margin:16px 0 8px">Sigue tu registro, ${nombre}</h1>
          <p style="font-size:15px;line-height:1.55;color:#4b5563">
            Tu solicitud esta a un paso. ${errorMessage}
          </p>
          <p style="font-size:15px;line-height:1.55;color:#4b5563">
            Entorno: <strong>${lead.entorno === "comercial" ? "Comercial" : "Residencial"}</strong>
          </p>
          <p style="margin:24px 0 0">
            <a href="${escapeHtml(link)}"
               style="display:inline-block;background:#7257c7;color:#fff;text-decoration:none;font-weight:700;padding:14px 22px;border-radius:12px">
              Continuar mi registro
            </a>
          </p>
          <p style="font-size:12px;color:#6b7280;margin-top:24px">
            Si no pediste este correo, ignora este mensaje.
          </p>
        </div>`;

      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: RESEND_FROM,
          to: [lead.email],
          subject: "Sigue tu registro en ByP Solutions",
          html,
        }),
      });

      if (!res.ok) {
        results.push({ id: lead.id, email: lead.email, ok: false, error: `HTTP ${res.status}` });
        continue;
      }

      const { error: markError } = await db.rpc("onboarding_mark_reminded", { p_id: lead.id });
      if (markError) console.error("onboarding_mark_reminded:", markError);
      results.push({ id: lead.id, email: lead.email, ok: true });
    }

    return json({ ok: true, results });
  } catch (e) {
    console.error("onboarding-resume error:", e);
    return json({ error: e instanceof Error ? e.message : "error interno" }, 500);
  }
});
