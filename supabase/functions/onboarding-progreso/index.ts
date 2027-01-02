// ============================================================================
// onboarding-progreso · registro reanudable del onboarding de aitrainer.
//
// Acciones (body.action):
//   iniciar       { nombre, email, cedula, nacionalidad }  -> { token, paso, estado }
//   guardar       { token, paso, datos }                   -> { ok, paso, estado }
//   buscar        { cedula, email }                        -> { token, paso, estado }
//   estado_cedula { cedula }                               -> { estado: "en_progreso" | "finalizado" | null }
//   datos_cedula  { cedula }                               -> { estado, email, nombre, paso }
//   cambiar_email { token, email }                         -> { ok, email, token }
//   asegurar_cuenta { token }                              -> { ok, email, org, camino, ya_existe }
//
// Las RPC solo las ejecuta service_role: esta funcion valida la entrada.
//
// `datos` admite: nombre, telefono, fechaNacimiento, referidoPor,
// minutePassword (la clave con la que se crea la cuenta de Minute; se guarda en
// Vault via _onboarding_guardar_clave, nunca en la respuesta), equipo,
// equipoVerificacion, entorno y camino (vanguardia | overclock | striker).
// El `camino` es la fuente de verdad del enlace "Firmar contrato" de la app y
// de la organizacion de Minute (migration 20270102150000).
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
const CAMINOS = ["vanguardia", "overclock", "striker"];
const VERIFICACIONES = ["verificado", "no_verificable", "bloqueado"];
const ENTORNOS = ["comercial", "residencial"];

const MSG_FINAL = "Tu solicitud ya fue enviada. Un reclutador te contactará por WhatsApp. Si necesitas ayuda, contacta a ByP.";
const MSG_OTRA_CEDULA = "Ese correo está registrado con otra cédula. Usa el correo con el que empezaste o contacta a ByP.";
const MSG_CEDULA_OTRO_CORREO = "Esa cédula ya tiene un registro en curso con otro correo. Usa el correo con el que empezaste o contacta a ByP.";
const MSG_NO_ENCONTRADO =
  "Ese correo no coincide con el que usaste al empezar. Revísalo o cambia el correo guardado para continuar.";
const MSG_CORREO_EN_USO =
  "Ese correo ya está registrado con otra cédula. Usa un correo diferente o contacta a ByP.";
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
  // El origen bloquea al navegador ajeno; un llamador que trae la service key
  // es el propio backend (el Worker de la app), que no envia Origin.
  const portador = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const esServicio = portador.length > 0 && portador === SERVICE_ROLE;
  if (!esServicio && req.headers.get("origin") !== ALLOWED_ORIGIN) {
    return json({ error: "origen no permitido" }, 403);
  }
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
      // Camino asignado en el laboratorio (fuente de verdad del enlace de
      // contrato y de la organización de Minute). Se normaliza a minúsculas.
      if (d.camino !== undefined) {
        const v = String(d.camino).toLowerCase();
        if (v && !CAMINOS.includes(v)) return json({ error: "Camino inválido." }, 400);
        datos.camino = v;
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

    if (action === "datos_cedula") {
      const cedula = soloDigitos(body?.cedula, 8);
      if (!/^\d{6,8}$/.test(cedula)) return json({ estado: null });
      const { data, error } = await db.rpc("onboarding_datos_cedula", { p_cedula: cedula });
      if (error) {
        console.error("onboarding_datos_cedula:", error);
        return json({ error: MSG_ERROR }, 500);
      }
      const row = Array.isArray(data) ? data[0] : data;
      return json({
        estado: row?.estado ?? null,
        email: row?.email ?? null,
        nombre: row?.nombre ?? null,
        paso: row?.paso ?? null,
      });
    }

    if (action === "cambiar_email") {
      const token = texto(body?.token, 64);
      const email = texto(body?.email, 254).toLowerCase();
      if (!token) return json({ error: "Sesión requerida." }, 400);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        return json({ error: "Escribe un correo válido, por ejemplo nombre@correo.com" }, 400);
      }
      const { data, error } = await db.rpc("onboarding_cambiar_email", {
        p_token: token,
        p_email: email,
      });
      if (error) {
        if (/token_invalido/.test(error.message)) {
          return json(
            { error: "No pudimos cambiar el correo de tu registro. Usa el correo con el que empezaste o contacta a ByP." },
            409,
          );
        }
        const e = errorDeRpc(error.message);
        if (e) return json({ error: e.error }, e.status);
        if (/correo_en_uso/.test(error.message)) return json({ error: MSG_CORREO_EN_USO }, 409);
        if (/email_invalido/.test(error.message)) {
          return json({ error: "Escribe un correo válido, por ejemplo nombre@correo.com" }, 400);
        }
        console.error("onboarding_cambiar_email:", error);
        return json({ error: MSG_ERROR }, 500);
      }
      const row = (Array.isArray(data) ? data[0] : data) as { ok?: boolean; email?: string; token?: string } | null;
      return json({ ok: Boolean(row?.ok), email: row?.email ?? email, token: row?.token ?? token });
    }

    // ------------------------------------------------------------------
    // asegurar_cuenta { token } -> { ok, email, org, camino, ya_existe }
    //
    // Deja creada la cuenta de Minute del agente usando la clave que el propio
    // agente eligió en el registro (guardada en Vault) y la organización que
    // corresponde a su camino (minute-orgs). Es idempotente y nunca devuelve la
    // clave al navegador. Lo invocan: el panel de resultado de Inicia cuando el
    // alta no se completó (Minute caído), la app al mostrar el contrato y el
    // portal al aprobar del pool, para que el supervisor ya no tenga que
    // manejar contraseñas.
    // ------------------------------------------------------------------
    if (action === "asegurar_cuenta") {
      // Acepta el token de la sesión (Inicia) o el id del lead (portal al aprobar).
      const token = texto(body?.token, 64);
      const leadId = texto(body?.lead_id, 36);
      if (!token && !leadId) return json({ error: "Sesión requerida." }, 400);

      let query = db.from("onboarding_leads").select("id, email, minute_created_at, minute_org, estado, camino");
      query = token ? query.eq("token", token) : query.eq("id", leadId);
      const { data: leadData, error: leadError } = await query.maybeSingle();
      if (leadError) {
        console.error("asegurar_cuenta lead:", leadError);
        return json({ error: MSG_ERROR }, 500);
      }
      const lead = leadData as
        | { id?: string; email?: string; minute_created_at?: string | null; minute_org?: string | null; estado?: string; camino?: string | null }
        | null;
      if (!lead?.email) return json({ error: "No encontramos tu registro. Verifica tu cédula." }, 404);
      if (lead.estado === "revision") {
        return json({ ok: false, estado: lead.estado, error: "Tu solicitud está en revisión. Te avisaremos por WhatsApp cuando sea aprobada." }, 202);
      }
      if (!["aprobado", "activo"].includes(String(lead.estado))) {
        return json({ ok: true, estado: lead.estado ?? null, ya_existe: Boolean(lead.minute_created_at) });
      }

      const email = String(lead.email).toLowerCase();
      const { data: claveData, error: claveError } = await db.rpc("onboarding_minute_clave_por_email", {
        p_email: email,
      });
      if (claveError) {
        console.error("onboarding_minute_clave_por_email:", claveError);
        return json({ error: MSG_ERROR }, 500);
      }
      const fila = (Array.isArray(claveData) ? claveData[0] : null) as
        | { clave?: string | null; org?: string | null; camino?: string | null; minute_listo?: boolean }
        | null;
      const clave = String(fila?.clave || "");
      const org = String(fila?.org || "");

      const fnUrl = `${SUPABASE_URL}/functions/v1/minute-account-create`;
      const llamar = async (mode: string) => {
        const res = await fetch(fnUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode, email, password: clave, code: org }),
        });
        const txt = await res.text();
        try {
          return txt ? JSON.parse(txt) : null;
        } catch {
          return null;
        }
      };

      // La cuenta ya existe. Si coincide con la organizacion del camino (o no
      // hay camino que aplicar, como en los registros historicos), no hay nada
      // que hacer: es un exito idempotente, nunca un error para el cliente.
      if (fila?.minute_listo && (!org || lead.minute_org === org)) {
        return json({
          ok: true,
          email,
          org: org || lead.minute_org || null,
          camino: fila.camino ?? lead.camino ?? null,
          ya_existe: true,
        });
      }

      // La cuenta existe pero la organizacion anotada no es la del camino: se
      // agrega la organizacion correcta a ESA misma cuenta con la clave del
      // agente (direct-login). Idempotente: si Minute la rechaza se conserva el
      // estado y el modal del supervisor sigue siendo el respaldo.
      if (fila?.minute_listo && clave && org) {
        const unida = await llamar("direct-login");
        if (unida?.ok || unida?.status === "joined") {
          const { error: saveError } = await db.rpc("onboarding_guardar_minute_por_email", {
            p_email: email,
            p_password: clave,
            p_org: org,
          });
          if (saveError) console.error("onboarding_guardar_minute_por_email (realinear):", saveError);
          return json({ ok: true, email, org, camino: fila.camino ?? lead.camino ?? null, ya_existe: true, realineada: true });
        }
        return json({ ok: true, email, org: org || lead.minute_org || null, camino: fila.camino ?? lead.camino ?? null, ya_existe: true });
      }

      if (!clave) {
        return json({ error: "No pudimos recuperar tu contraseña de registro. Escríbenos a ByP para crear tu cuenta." }, 409);
      }
      if (!org) {
        return json({ error: "Tu registro aún no tiene camino asignado. Espera la aprobación de ByP." }, 409);
      }

      const directo = await llamar("direct");
      const creada = Boolean(directo?.ok) || directo?.status === "created";
      if (!creada) {
        // El correo ya tenía cuenta: se agrega la organización a esa cuenta.
        const unida = await llamar("direct-login");
        if (!(unida?.ok || unida?.status === "joined")) {
          console.error(
            "minute-account-create (asegurar_cuenta):",
            JSON.stringify(directo).slice(0, 200),
            JSON.stringify(unida).slice(0, 200),
          );
          return json({ error: "No pudimos crear tu cuenta de Minute. Intenta de nuevo en unos minutos o escribe a ByP." }, 502);
        }
      }

      const { error: saveError } = await db.rpc("onboarding_guardar_minute_por_email", {
        p_email: email,
        p_password: clave,
        p_org: org,
      });
      if (saveError) {
        console.error("onboarding_guardar_minute_por_email:", saveError);
        return json({ error: "Tu cuenta quedó creada, pero no pudimos guardarla. Escríbenos a ByP." }, 500);
      }

      return json({ ok: true, email, org, camino: fila?.camino ?? lead.camino ?? null, ya_existe: false });
    }

    return json({ error: "Acción inválida." }, 400);
  } catch (e) {
    console.error("onboarding-progreso error:", e);
    return json({ error: MSG_ERROR }, 500);
  }
});
