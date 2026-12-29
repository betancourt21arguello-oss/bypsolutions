// ============================================================================
// onboarding-progreso · registro reanudable del onboarding de aitrainer.
//
// Acciones (body.action):
//   iniciar       { nombre, email, cedula, nacionalidad }  -> { token, paso, estado }
//   guardar       { token, paso, datos }                   -> { ok, paso, estado }
//   buscar        { cedula, email }                        -> { token, paso, estado }
//   estado_cedula { cedula }                               -> { estado: "en_progreso" | "finalizado" | null }
//
// Las RPC solo las ejecuta service_role: esta funcion valida la entrada.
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

const PASOS = ["device", "details", "entorno", "popup", "creando", "headmount", "comprar", "comodato", "revision"];
const EQUIPOS = ["iphone", "samsung", "pixel"];
const VERIFICACIONES = ["verificado", "no_verificable", "bloqueado"];
const ENTORNOS = ["comercial", "residencial"];

const MSG_FINAL = "Tu solicitud ya fue enviada. Un reclutador te contactará por WhatsApp. Si necesitas ayuda, contacta a ByP.";
const MSG_OTRA_CEDULA = "Ese correo está registrado con otra cédula. Usa el correo con el que empezaste o contacta a ByP.";
const MSG_CEDULA_OTRO_CORREO = "Esa cédula ya tiene un registro en curso con otro correo. Usa el correo con el que empezaste o contacta a ByP.";
const MSG_NO_ENCONTRADO = "No encontramos un registro en curso con esa cédula y correo. Revisa los datos o contacta a ByP.";
const MSG_ERROR = "No pudimos guardar tu avance. Intenta nuevamente.";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

function soloDigitos(v: unknown, max: number): string {
  return String(v ?? "").replace(/\D/g, "").slice(0, max);
}

function texto(v: unknown, max: number): string {
  return String(v ?? "").trim().slice(0, max);
}

function errorDeRpc(message: string): { status: number; error: string } | null {
  if (/solicitud_final/.test(message)) return { status: 409, error: MSG_FINAL };
  if (/correo_otra_cedula/.test(message)) return { status: 409, error: MSG_OTRA_CEDULA };
  if (/cedula_con_otro_correo/.test(message)) return { status: 409, error: MSG_CEDULA_OTRO_CORREO };
  if (/token_invalido/.test(message)) return { status: 403, error: "Tu sesión ya no es válida. Vuelve a empezar tu registro." };
  if (/paso_invalido/.test(message)) return { status: 400, error: "Paso inválido." };
  return null;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "metodo no permitido" }, 405);
  if (req.headers.get("origin") !== ALLOWED_ORIGIN) return json({ error: "origen no permitido" }, 403);
  if (!SUPABASE_URL || !SERVICE_ROLE) return json({ error: "servicio no configurado" }, 503);

  const body = await req.json().catch(() => null);
  const action = String(body?.action || "");
  const db = createClient(SUPABASE_URL, SERVICE_ROLE, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    if (action === "iniciar") {
      const nombre = texto(body?.nombre, 120);
      const email = texto(body?.email, 254).toLowerCase();
      const cedula = soloDigitos(body?.cedula, 8);
      const nacionalidad = String(body?.nacionalidad || "").toUpperCase();
      if (nombre.length < 3) return json({ error: "Escribe tu nombre completo." }, 400);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json({ error: "Escribe un correo válido." }, 400);
      if (!/^\d{6,8}$/.test(cedula)) return json({ error: "Escribe una cédula válida." }, 400);
      if (!["V", "E"].includes(nacionalidad)) return json({ error: "Selecciona tu nacionalidad." }, 400);

      const { data, error } = await db.rpc("onboarding_iniciar", {
        p_nombre: nombre,
        p_email: email,
        p_cedula: cedula,
        p_nacionalidad: nacionalidad,
        p_paso: "device",
      });
      if (error) {
        const e = errorDeRpc(error.message);
        if (e) return json({ error: e.error }, e.status);
        console.error("onboarding_iniciar:", error);
        return json({ error: MSG_ERROR }, 500);
      }
      const row = Array.isArray(data) ? data[0] : data;
      if (!row?.token) return json({ error: MSG_ERROR }, 500);
      return json({ token: row.token, paso: row.paso, estado: row.estado });
    }

    if (action === "confirmar_compra_inicia") {
      const token = texto(body?.token, 64);
      const codigo = texto(body?.codigo, 32);
      if (!token) return json({ error: "Sesión requerida." }, 400);
      const { data, error } = await db.rpc("onboarding_inicia_confirmar_compra", {
        p_token: token,
        p_codigo: codigo,
      });
      if (error) {
        console.error("onboarding_inicia_confirmar_compra:", error.code);
        return json({ error: "No pudimos validar el código. Intenta nuevamente." }, 500);
      }
      return json(data);
    }

    if (action === "guardar") {
      const token = texto(body?.token, 64);
      const paso = String(body?.paso || "");
      if (!token) return json({ error: "Sesión requerida." }, 400);
      if (!PASOS.includes(paso) && paso !== "email") return json({ error: "Paso inválido." }, 400);

      const d = (body?.datos ?? {}) as Record<string, unknown>;
      const datos: Record<string, string> = {};
      if (d.nombre !== undefined) datos.nombre = texto(d.nombre, 120);
      if (d.telefono !== undefined) {
        const tel = texto(d.telefono, 28);
        if (tel && soloDigitos(tel, 28).length < 7) return json({ error: "Escribe un teléfono válido." }, 400);
        datos.telefono = tel;
      }
      if (d.fechaNacimiento !== undefined) {
        const f = texto(d.fechaNacimiento, 10);
        if (f && !/^\d{4}-\d{2}-\d{2}$/.test(f)) return json({ error: "Fecha de nacimiento inválida." }, 400);
        datos.fechaNacimiento = f;
      }
      if (d.referidoPor !== undefined) datos.referidoPor = texto(d.referidoPor, 200);
      if (d.minutePassword !== undefined) datos.minutePassword = String(d.minutePassword ?? "").slice(0, 128);
      if (d.equipo !== undefined) {
        const v = String(d.equipo);
        if (v && !EQUIPOS.includes(v)) return json({ error: "Equipo inválido." }, 400);
        datos.equipo = v;
      }
      if (d.equipoVerificacion !== undefined) {
        const v = String(d.equipoVerificacion);
        if (v && !VERIFICACIONES.includes(v)) return json({ error: "Verificación inválida." }, 400);
        datos.equipoVerificacion = v;
      }
      if (d.entorno !== undefined) {
        const v = String(d.entorno);
        if (v && !ENTORNOS.includes(v)) return json({ error: "Entorno inválido." }, 400);
        datos.entorno = v;
      }

      const { data, error } = await db.rpc("onboarding_guardar_paso", {
        p_token: token,
        p_paso: paso,
        p_datos: datos,
      });
      if (error) {
        const e = errorDeRpc(error.message);
        if (e) return json({ error: e.error }, e.status);
        console.error("onboarding_guardar_paso:", error);
        return json({ error: MSG_ERROR }, 500);
      }
      return json({ ok: true, ...(data as Record<string, unknown>) });
    }

    if (action === "buscar") {
      const cedula = soloDigitos(body?.cedula, 8);
      const email = texto(body?.email, 254).toLowerCase();
      if (!/^\d{6,8}$/.test(cedula) || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        return json({ error: MSG_NO_ENCONTRADO }, 404);
      }
      const { data, error } = await db.rpc("onboarding_buscar_progreso", { p_cedula: cedula, p_email: email });
      if (error) {
        console.error("onboarding_buscar_progreso:", error);
        return json({ error: MSG_ERROR }, 500);
      }
      const row = Array.isArray(data) ? data[0] : data;
      if (!row?.token) return json({ error: MSG_NO_ENCONTRADO }, 404);
      if (["revision", "aprobado", "rechazado", "eliminado"].includes(row.estado)) {
        return json({ error: MSG_FINAL, estado: row.estado }, 409);
      }
      return json({ token: row.token, paso: row.paso, estado: row.estado });
    }

    if (action === "estado_cedula") {
      const cedula = soloDigitos(body?.cedula, 8);
      if (!/^\d{6,8}$/.test(cedula)) return json({ estado: null });
      const { data, error } = await db.rpc("onboarding_estado_cedula", { p_cedula: cedula });
      if (error) {
        console.error("onboarding_estado_cedula:", error);
        return json({ error: MSG_ERROR }, 500);
      }
      return json({ estado: typeof data === "string" ? data : null });
    }

    return json({ error: "Acción inválida." }, 400);
  } catch (e) {
    console.error("onboarding-progreso error:", e);
    return json({ error: MSG_ERROR }, 500);
  }
});
