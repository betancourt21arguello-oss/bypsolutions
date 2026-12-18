// ============================================================================
// Cloudflare Pages Function — API interna de /aitrainer/onboarding
// ----------------------------------------------------------------------------
// Stub limpio para conectar el CRM/API interna de ByP Solutions BPO.
// No llama a servicios externos ni automatiza terceros.
//
// Rutas:
//   GET  /aitrainer/onboarding/api/config
//        Devuelve { ok, inviteUrl } leyendo INVITE_LINK_URL del entorno de Pages.
//   POST /aitrainer/onboarding/api/pre-registro
//        Crea un registro con estado "pre_registrado".
//   POST /aitrainer/onboarding/api/confirmacion
//        Cambia el estado a "pendiente_verificacion" con timestamp.
//
// Variable de entorno del proyecto Pages (secret o variable):
//   INVITE_LINK_URL = enlace oficial de invitación que abre el botón
//                     "Ir a vincular mi cuenta" (no se guarda en el repo).
// ============================================================================

const BASE = "/aitrainer/onboarding";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^[+\d][\d\s().-]{5,24}$/;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function clean(value, max) {
  return String(value ?? "").trim().slice(0, max);
}

function isValidInviteUrl(value) {
  try {
    const url = new URL(String(value || "").trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch {
    return "";
  }
}

async function readJson(request) {
  try {
    const data = await request.json();
    return data && typeof data === "object" ? data : null;
  } catch {
    return null;
  }
}

function validatePreRegistro(body) {
  const errors = {};
  const nombre = clean(body.nombre, 120);
  const email = clean(body.email, 254).toLowerCase();
  const ciudad = clean(body.ciudad, 100);
  const pais = clean(body.pais, 80);
  const telefono = clean(body.telefono, 40);

  if (nombre.length < 2) errors.nombre = "Escribe tu nombre completo.";
  if (!EMAIL_RE.test(email) || email.length > 254) errors.email = "Escribe un correo válido.";
  if (ciudad.length < 2) errors.ciudad = "Escribe tu ciudad.";
  if (pais.length < 2) errors.pais = "Escribe tu país.";
  if (!PHONE_RE.test(telefono)) errors.telefono = "Escribe un teléfono de contacto válido.";
  if (body.acepta_condiciones !== true) {
    errors.acepta_condiciones = "Debes confirmar que eres mayor de 18 años y participas voluntariamente.";
  }

  return {
    errors,
    data: { nombre, email, ciudad, pais, telefono, acepta_condiciones: body.acepta_condiciones === true },
  };
}

// ---------------------------------------------------------------------------
// STUB INTERNO — conectar aquí el CRM/base de datos de ByP Solutions BPO.
// Debe crear el registro con estado "pre_registrado" y devolver su id.
// ---------------------------------------------------------------------------
async function crearPreRegistro(data, _env) {
  return {
    id: crypto.randomUUID(),
    estado: "pre_registrado",
    creadoEn: new Date().toISOString(),
    nombre: data.nombre,
    email: data.email,
    ciudad: data.ciudad,
    pais: data.pais,
    telefono: data.telefono,
  };
}

// ---------------------------------------------------------------------------
// STUB INTERNO — actualizar en el CRM/base de datos el registro indicado a
// estado "pendiente_verificacion" con fecha/hora.
// ---------------------------------------------------------------------------
async function confirmarRegistro({ registroId, email }, _env) {
  return {
    id: registroId,
    email,
    estado: "pendiente_verificacion",
    actualizadoEn: new Date().toISOString(),
  };
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);

  if (!url.pathname.startsWith(`${BASE}/api/`)) {
    return env.ASSETS.fetch(request);
  }

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204 });
  }

  const path = url.pathname.slice(`${BASE}/api`.length);

  if (request.method === "GET" && path === "/config") {
    return json({ ok: true, inviteUrl: isValidInviteUrl(env.INVITE_LINK_URL) });
  }

  if (request.method === "POST" && path === "/pre-registro") {
    const body = await readJson(request);
    if (!body) return json({ ok: false, code: "invalid_body", message: "Datos inválidos." }, 400);

    const { errors, data } = validatePreRegistro(body);
    if (Object.keys(errors).length) {
      return json(
        {
          ok: false,
          code: "validation_error",
          message: Object.values(errors)[0],
          errors,
        },
        400
      );
    }

    try {
      const registro = await crearPreRegistro(data, env);
      return json({ ok: true, registro });
    } catch {
      return json(
        { ok: false, code: "crm_unavailable", message: "No se pudo guardar el pre-registro. Intenta de nuevo." },
        502
      );
    }
  }

  if (request.method === "POST" && path === "/confirmacion") {
    const body = await readJson(request);
    if (!body) return json({ ok: false, code: "invalid_body", message: "Datos inválidos." }, 400);

    const registroId = clean(body.registroId, 100);
    const email = clean(body.email, 254).toLowerCase();
    if (!registroId || !EMAIL_RE.test(email)) {
      return json(
        { ok: false, code: "invalid_registration", message: "No encontramos tu pre-registro. Vuelve al paso 1." },
        400
      );
    }

    try {
      const registro = await confirmarRegistro({ registroId, email }, env);
      return json({ ok: true, registro });
    } catch {
      return json(
        { ok: false, code: "crm_unavailable", message: "No se pudo actualizar el estado. Intenta de nuevo." },
        502
      );
    }
  }

  return json({ ok: false, code: "not_found", message: "No encontrado." }, 404);
}
