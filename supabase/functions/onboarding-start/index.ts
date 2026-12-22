// ============================================================================
// onboarding-start · crea (o reutiliza) la fila del lead y devuelve el token
// que usa el popup de Field Motion y la creacion de la cuenta de Minute.
//
// Body: { nombre, email, cedula, nacionalidad, telefono, fechaNacimiento,
//         referidoPor, equipo, equipoVerificacion, entorno }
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
    const db = createClient(SUPABASE_URL, SERVICE_ROLE, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const nombre = String(body?.nombre || "").trim();
    const email = String(body?.email || "").trim().toLowerCase();
    const cedula = String(body?.cedula || "").replace(/\D/g, "").slice(0, 8);
    const nacionalidad = String(body?.nacionalidad || "").toUpperCase();
    const telefono = String(body?.telefono || "").trim();
    const fechaNacimiento = String(body?.fechaNacimiento || "");
    const referidoPor = String(body?.referidoPor || "").trim();
    const equipo = String(body?.equipo || "");
    const equipoVerificacion = String(body?.equipoVerificacion || "no_verificable");
    const entorno = String(body?.entorno || "");

    if (nombre.length < 2) return json({ error: "Escribe tu nombre completo." }, 400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Escribe un correo valido." }, 400);
    if (!/^\d{6,8}$/.test(cedula)) return json({ error: "Escribe una cedula valida." }, 400);
    if (!["V", "E"].includes(nacionalidad)) return json({ error: "Selecciona tu nacionalidad." }, 400);
    if (telefono.length < 7) return json({ error: "Escribe un telefono valido." }, 400);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaNacimiento)) return json({ error: "Escribe tu fecha de nacimiento." }, 400);
    if (!["iphone", "samsung", "pixel"].includes(equipo)) return json({ error: "Selecciona tu equipo." }, 400);
    if (!["verificado", "no_verificable", "bloqueado"].includes(equipoVerificacion)) {
      return json({ error: "No se pudo verificar el equipo." }, 400);
    }
    if (!["comercial", "residencial"].includes(entorno)) return json({ error: "Selecciona un entorno." }, 400);

    const { data, error } = await db.rpc("onboarding_start", {
      p_nombre: nombre,
      p_email: email,
      p_cedula: cedula,
      p_nacionalidad: nacionalidad,
      p_telefono: telefono,
      p_fecha_nacimiento: fechaNacimiento,
      p_referido_por: referidoPor || null,
      p_equipo: equipo,
      p_equipo_verificacion: equipoVerificacion,
      p_entorno: entorno,
    });

    if (error) {
      if (/correo ya registrado/i.test(error.message)) {
        return json({ error: "Ese correo ya tiene una solicitud. Revisa tu correo o contacta a ByP." }, 409);
      }
      console.error("onboarding_start RPC:", error);
      return json({ error: "No pudimos crear tu solicitud. Intenta nuevamente." }, 500);
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row?.id || !row?.token) return json({ error: "No pudimos crear tu solicitud." }, 500);

    return json({ id: row.id, token: row.token, email });
  } catch (e) {
    console.error("onboarding-start error:", e);
    return json({ error: "No pudimos crear tu solicitud. Intenta nuevamente." }, 500);
  }
});
