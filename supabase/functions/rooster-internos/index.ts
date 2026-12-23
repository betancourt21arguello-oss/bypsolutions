// ============================================================================
// rooster-internos · lista de referidores internos (tabla rooster_interno).
// Solo expone email + nombre, que es lo que el formulario necesita para el
// select de "¿Quién te refirió?".
// ============================================================================

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ALLOWED_ORIGIN = Deno.env.get("ONBOARDING_ALLOWED_ORIGIN") || "https://bypsolutionsbpo.com";
const corsHeaders = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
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
  if (req.method !== "GET") return json({ error: "metodo no permitido" }, 405);
  if (req.headers.get("origin") !== ALLOWED_ORIGIN) return json({ error: "origen no permitido" }, 403);
  if (!SUPABASE_URL || !SERVICE_ROLE) return json({ error: "servicio no configurado" }, 503);

  try {
    const db = createClient(SUPABASE_URL, SERVICE_ROLE, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await db
      .from("rooster_interno")
      .select("email, nombre")
      .not("email", "is", null)
      .order("nombre", { ascending: true });

    if (error) {
      console.error("rooster-internos:", error);
      return json({ error: "no se pudo leer el rooster" }, 500);
    }

    const referrers = (data ?? [])
      .map((r: any) => ({
        email: String(r.email || "").trim().toLowerCase(),
        nombre: String(r.nombre || r.email || "").trim(),
      }))
      .filter((r) => r.email);

    return json({ referrers });
  } catch (e) {
    console.error("rooster-internos error:", e);
    return json({ error: "error interno" }, 500);
  }
});
