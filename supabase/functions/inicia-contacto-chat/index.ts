import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const allowedOrigin = Deno.env.get("ONBOARDING_ALLOWED_ORIGIN") || "https://bypsolutionsbpo.com";
const headers = {
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Headers": "content-type, apikey, authorization",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });

Deno.serve(async (req) => {
  if (req.headers.get("origin") !== allowedOrigin) return json({ error: "origen_no_autorizado" }, 403);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return json({ error: "metodo_no_permitido" }, 405);

  try {
    const text = await req.text();
    if (text.length > 4096) return json({ error: "datos_demasiado_largos" }, 413);
    const input = JSON.parse(text);
    if (typeof input?.id !== "string" || typeof input.nombre !== "string" ||
        typeof input.telefono !== "string" || typeof input.pregunta !== "string") {
      return json({ error: "datos_invalidos" }, 400);
    }
    const id = input.id;
    const nombre = input.nombre.trim().replace(/\s+/g, " ");
    const telefono = input.telefono.replace(/[ .()-]/g, "");
    const pregunta = input.pregunta.trim().replace(/\s+/g, " ");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id) ||
        nombre.length < 2 || nombre.length > 100 || !/^\+[1-9]\d{7,14}$/.test(telefono) ||
        pregunta.length < 5 || pregunta.length > 600) {
      return json({ error: "datos_invalidos" }, 400);
    }

    const url = Deno.env.get("SUPABASE_URL");
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !key) return json({ error: "servicio_no_disponible" }, 503);
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await db.rpc("inicia_contactar_asesor", {
      p_id: id, p_nombre: nombre, p_telefono: telefono, p_pregunta: pregunta,
    });
    if (error) {
      console.error("inicia_contactar_asesor:", error.code);
      return json({ error: "servicio_no_disponible" }, 503);
    }
    if (data?.estado === "pendiente") return json({ estado: "pendiente" });
    if (data?.estado === "limite") return json({ error: "limite" }, 429);
    if (data?.estado === "conflicto") return json({ error: "conflicto" }, 409);
    if (data?.estado !== "asignado" || !/^[1-9]\d{7,14}$/.test(data.whatsapp)) {
      return json({ error: "servicio_no_disponible" }, 503);
    }

    const mensaje = `Hola, tengo una consulta sobre Inicia de ByP Solutions BPO.\nNombre: ${nombre}\nTeléfono: ${telefono}\nPregunta: ${pregunta}`;
    const whatsappUrl = new URL(`https://wa.me/${data.whatsapp}`);
    whatsappUrl.searchParams.set("text", mensaje);
    return json({ estado: "asignado", whatsappUrl: whatsappUrl.toString() });
  } catch (error) {
    if (error instanceof SyntaxError) return json({ error: "datos_invalidos" }, 400);
    console.error("inicia-contacto-chat: error inesperado");
    return json({ error: "servicio_no_disponible" }, 503);
  }
});
