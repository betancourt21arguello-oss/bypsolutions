// ============================================================================
// empowerlink-register · alta de la cuenta de EmpowerLink desde el backend
// ----------------------------------------------------------------------------
// El navegador NUNCA ve ni envia la contrasena al portal. Flujo:
//
//   1. El postulante escribe su contrasena en TU formulario (paso 3).
//   2. El formulario llama a esta funcion: { recruit_id, password, org }.
//   3. Aqui se llama a POST /auth/v1/signUp del proyecto Supabase de
//      EmpowerLink (el mismo que usa registro.html), con el email del recruit.
//   4. La contrasena se cifra con AES-256-GCM (clave CREDENTIALS_ENC_KEY) y se
//      guarda en public.recruit_credentials (solo service_role).
//   5. Se marca empowerlink_account_created_at / status='created' en la fila
//      (recruits o recruits_sinaprobar).
//
// Seguridad:
//   - La contrasena NO se loguea nunca.
//   - La tabla recruit_credentials no es accesible desde anon/authenticated.
//   - La funcion es idempotente: si la cuenta ya esta marcada, responde ok.
//   - CORS: abierto (lo llama el navegador del postulante), pero no hace nada
//     sin un recruit_id valido y un recruit sin cuenta creada.
//
// Variables de entorno:
//   EMPOWERLINK_SUPABASE_URL   (default: https://hslkvkczkmewxzipyxdc.supabase.co)
//   EMPOWERLINK_PUBLISHABLE_KEY (default: la publishable key publica del portal)
//   EMPOWERLINK_APP_URL        (default: https://app.empowerlinkbpo.com)
//   CREDENTIALS_ENC_KEY        (64 hex chars = 32 bytes; si falta, no se guarda
//                               la contrasena, pero el alta SI se completa)
// ============================================================================

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

const EMPOWER_URL = (Deno.env.get("EMPOWERLINK_SUPABASE_URL") ||
  "https://hslkvkczkmewxzipyxdc.supabase.co").replace(/\/+$/, "");
const EMPOWER_KEY = Deno.env.get("EMPOWERLINK_PUBLISHABLE_KEY") ||
  "sb_publishable_fYyYqv0MJuUakZFOxhL6AA_mbg8wU64";
const EMPOWER_APP_URL = (Deno.env.get("EMPOWERLINK_APP_URL") ||
  "https://app.empowerlinkbpo.com").replace(/\/+$/, "");
const CREDENTIALS_ENC_KEY = Deno.env.get("CREDENTIALS_ENC_KEY") || "";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const db = createClient(SUPABASE_URL, SERVICE_ROLE, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// ---------------------------------------------------------------------------
// Cifrado AES-256-GCM de la contrasena antes de guardarla.
// ---------------------------------------------------------------------------
async function encryptPassword(plain: string): Promise<{ ciphertext: string; iv: string } | null> {
  const hex = CREDENTIALS_ENC_KEY.trim();
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) return null;
  const keyBytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) keyBytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "AES-GCM" }, false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(plain)
  );
  const b64 = (buf: ArrayBuffer | Uint8Array) =>
    btoa(String.fromCharCode(...new Uint8Array(buf)));
  return { ciphertext: b64(ciphertext), iv: b64(iv) };
}

// ---------------------------------------------------------------------------
// Split de nombre en partes, como hace registro.html del portal.
// ---------------------------------------------------------------------------
function splitName(full: string) {
  const parts = String(full || "").trim().split(/\s+/).filter(Boolean);
  return {
    pn: parts[0] || "",
    sn: parts.length > 3 ? parts[1] : "",
    pa: parts.length > 1 ? parts[parts.length > 3 ? 2 : 1] : "",
    sa: parts.length > 2 ? parts[parts.length - 1] : "",
  };
}

function e164(raw: string | null): string {
  const digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return "";
  return digits.startsWith("58") ? `+${digits}` : `+58${digits}`;
}

function validPassword(pw: string): string | null {
  if (pw.length < 8) return "La contraseña debe tener al menos 8 caracteres.";
  if (!/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/.test(pw)) return "La contraseña debe incluir al menos una letra.";
  if (!/[0-9]/.test(pw)) return "La contraseña debe incluir al menos un número.";
  return null;
}

interface RecruitRow {
  id: string;
  full_name: string | null;
  email: string | null;
  whatsapp: string | null;
  id_number: string | null;
  birth_date: string | null;
  address: string | null;
  estado: string | null;
  municipio: string | null;
  parroquia: string | null;
  business_name: string | null;
  referred_by: string | null;
  recruiter_id: string | null;
  device_brand: string | null;
  detected_device_model: string | null;
  empowerlink_registration_status: string | null;
  empowerlink_account_created_at: string | null;
  empowerlink_registration_attempts: number | null;
  table: "recruits" | "recruits_sinaprobar";
}

async function loadRecruit(recruitId: string): Promise<RecruitRow | null> {
  const cols =
    "id, full_name, email, whatsapp, id_number, birth_date, address, estado, municipio, parroquia, business_name, referred_by, recruiter_id, device_brand, detected_device_model, empowerlink_registration_status, empowerlink_account_created_at, empowerlink_registration_attempts";
  const r = await db.from("recruits").select(cols).eq("id", recruitId).maybeSingle();
  if (r.error) throw new Error(`recruits: ${r.error.message}`);
  if (r.data) return { ...(r.data as any), table: "recruits" } as RecruitRow;
  const s = await db.from("recruits_sinaprobar").select(
    "id, full_name, email, whatsapp, id_number, birth_date, address, estado, municipio, parroquia, business_name, referred_by, device_brand, detected_device_model, empowerlink_registration_status, empowerlink_account_created_at, empowerlink_registration_attempts"
  ).eq("id", recruitId).maybeSingle();
  if (s.error) throw new Error(`recruits_sinaprobar: ${s.error.message}`);
  if (s.data) return { ...(s.data as any), recruiter_id: null, table: "recruits_sinaprobar" } as RecruitRow;
  return null;
}

async function markStatus(
  recruitId: string,
  table: "recruits" | "recruits_sinaprobar",
  fields: Record<string, unknown>
) {
  const { error } = await db.from(table).update(fields).eq("id", recruitId);
  if (error) console.error(`markStatus(${table}) failed:`, error.message);
}

// Traduce los errores de GoTrue a mensajes utiles para el postulante.
function mapSignUpError(status: number, body: any): { code: string; message: string } {
  const raw = String(
    body?.error_code || body?.code || body?.error || body?.msg || body?.message || ""
  ).toLowerCase();
  const msg = String(body?.msg || body?.message || body?.error || "").trim();

  if (raw.includes("weak_password") || raw.includes("weak")) {
    return { code: "weak_password", message: "La contraseña es demasiado débil. Usa al menos 8 caracteres con letras y números." };
  }
  if (raw.includes("user_already_exists") || raw.includes("email_exists") || raw.includes("already")) {
    return { code: "email_exists", message: "Este correo ya tiene una cuenta de EmpowerLink." };
  }
  if (raw.includes("rate_limit") || status === 429) {
    return { code: "rate_limited", message: "Demasiados intentos. Espera unos minutos e inténtalo de nuevo." };
  }
  if (raw.includes("invalid") || status === 400) {
    return { code: "invalid_signup", message: msg || "El correo o la contraseña no son válidos." };
  }
  return { code: "signup_failed", message: msg || "No se pudo crear la cuenta de EmpowerLink." };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, code: "method", message: "Método no permitido" }, 405);

  try {
    const body = await req.json().catch(() => ({}));
    const recruitId = String(body?.recruit_id || "").trim();
    const password = String(body?.password || "");
    const org = String(body?.org || "").trim().toUpperCase().slice(0, 24);

    if (!recruitId || !/^[0-9a-fA-F-]{36}$/.test(recruitId)) {
      return json({ ok: false, code: "invalid_input", message: "Falta el identificador de la postulación." }, 400);
    }
    const pwError = validPassword(password);
    if (pwError) {
      return json({ ok: false, code: "weak_password", message: pwError }, 400);
    }

    const recruit = await loadRecruit(recruitId);
    if (!recruit) {
      return json({ ok: false, code: "recruit_not_found", message: "No encontramos tu postulación. Vuelve a empezar." }, 404);
    }

    // Idempotencia: si ya esta creada, no se vuelve a llamar a EmpowerLink.
    if (recruit.empowerlink_account_created_at) {
      return json({ ok: true, alreadyCreated: true, emailConfirmationRequired: null });
    }

    const email = String(recruit.email || "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return json({ ok: false, code: "invalid_email", message: "El correo de la postulación no es válido." }, 400);
    }

    // Marca "en proceso" para que un reintento sepa que hubo un intento.
    await markStatus(recruitId, recruit.table, {
      empowerlink_registration_status: "processing",
      empowerlink_registration_started_at: new Date().toISOString(),
      empowerlink_registration_attempts: (recruit.empowerlink_registration_attempts ?? 0) + 1,
      empowerlink_registration_org: org || null,
      empowerlink_registration_error: null,
    });

    // ---- Alta en EmpowerLink (mismo endpoint que usa registro.html) -------
    const nombres = splitName(recruit.full_name || "");
    const meta: Record<string, unknown> = {
      nombre: recruit.full_name || "",
      primer_nombre: nombres.pn,
      segundo_nombre: nombres.sn,
      primer_apellido: nombres.pa,
      segundo_apellido: nombres.sa,
      fecha_nacimiento: recruit.birth_date || "",
      telefono: e164(recruit.whatsapp),
      pais: "Venezuela",
      geografia: "Venezuela",
      departamento: recruit.estado || "",
      ciudad: recruit.municipio || "",
      direccion_linea: recruit.address || "",
      unidad: "",
      referencia: "",
      cedula: String(recruit.id_number || "").replace(/\D/g, ""),
      parroquia: recruit.parroquia || "",
      direccion_envio: recruit.address || "",
      entorno: "residencial",
      es_scout: false,
      scout_ref: "",
      celular_modelo: recruit.detected_device_model || recruit.device_brand || "",
      equipo_valido: true,
      fuente: "byp-apply",
      ref_codigo: recruit.referred_by || "",
      org_codigo: org || "",
      compromiso_50h: true,
      acepta_politica: true,
      politica_version: "registro-v1",
      politica_texto:
        "Acepto la Política de Tratamiento de Datos y autorizo el contacto por WhatsApp para coordinar mi participación.",
      politica_ua: (req.headers.get("user-agent") || "").slice(0, 300),
    };

    const redirectTo = `${EMPOWER_APP_URL}/app.html`;
    const resp = await fetch(`${EMPOWER_URL}/auth/v1/signup?redirect_to=${encodeURIComponent(redirectTo)}`, {
      method: "POST",
      headers: {
        "apikey": EMPOWER_KEY,
        "Authorization": `Bearer ${EMPOWER_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, password, data: meta }),
    });
    const signupBody = await resp.json().catch(() => ({}));

    if (!resp.ok) {
      const mapped = mapSignUpError(resp.status, signupBody);
      await markStatus(recruitId, recruit.table, {
        empowerlink_registration_status: "error",
        empowerlink_registration_error: `${mapped.code}: ${mapped.message}`.slice(0, 500),
      });
      if (mapped.code === "email_exists") {
        // En Supabase con confirmación de correo activada, signUp de un correo
        // ya registrado responde 200 con identities: [] (ver abajo). Si llega
        // aqui con error explicito, mandamos el enlace de recuperacion igual.
        try {
          await fetch(`${EMPOWER_URL}/auth/v1/recover`, {
            method: "POST",
            headers: {
              "apikey": EMPOWER_KEY,
              "Authorization": `Bearer ${EMPOWER_KEY}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ email, redirect_to: `${EMPOWER_APP_URL}/restablecer.html` }),
          });
        } catch (_) { /* no bloquear la respuesta por esto */ }
      }
      return json({ ok: false, code: mapped.code, message: mapped.message }, 200);
    }

    // signUp devuelve 200 aunque el correo ya exista (con confirmacion activada):
    // en ese caso identities viene vacio.
    const identities = Array.isArray(signupBody?.identities) ? signupBody.identities : null;
    if (identities && identities.length === 0) {
      await markStatus(recruitId, recruit.table, {
        empowerlink_registration_status: "error",
        empowerlink_registration_error: "email_exists: el correo ya tiene una cuenta",
      });
      try {
        await fetch(`${EMPOWER_URL}/auth/v1/recover`, {
          method: "POST",
          headers: {
            "apikey": EMPOWER_KEY,
            "Authorization": `Bearer ${EMPOWER_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ email, redirect_to: `${EMPOWER_APP_URL}/restablecer.html` }),
        });
      } catch (_) { /* best effort */ }
      return json({
        ok: false,
        code: "email_exists",
        message: "Este correo ya tiene una cuenta de EmpowerLink. Te enviamos un enlace para crear una nueva contraseña; revisa tu correo (y la carpeta de spam).",
      }, 200);
    }

    // ---- Alta exitosa: guardar credencial cifrada y marcar la fila ---------
    const enc = await encryptPassword(password);
    if (enc) {
      const { error: credError } = await db.from("recruit_credentials").upsert(
        {
          recruit_id: recruitId,
          credentials_ciphertext: enc.ciphertext,
          credentials_iv: enc.iv,
          org_code: org || null,
          created_at: new Date().toISOString(),
        },
        { onConflict: "recruit_id" }
      );
      if (credError) {
        // No fatal: la cuenta ya existe. Se registra para auditoria.
        console.error("recruit_credentials upsert failed:", credError.message);
        await markStatus(recruitId, recruit.table, {
          empowerlink_registration_error: `credentials_not_stored: ${credError.message}`.slice(0, 500),
        });
      }
    } else {
      console.error("CREDENTIALS_ENC_KEY no configurada o invalida: la contrasena NO se guardo cifrada.");
    }

    const confirmationRequired = !signupBody?.session;
    await markStatus(recruitId, recruit.table, {
      empowerlink_registration_status: "created",
      empowerlink_account_created_at: new Date().toISOString(),
      empowerlink_email_sent_at: confirmationRequired ? new Date().toISOString() : null,
      empowerlink_registration_error: null,
    });

    return json({
      ok: true,
      alreadyCreated: false,
      emailConfirmationRequired: confirmationRequired,
    });
  } catch (e) {
    console.error("empowerlink-register fatal:", e);
    return json({ ok: false, code: "internal", message: "Ocurrió un error inesperado. Inténtalo de nuevo." }, 500);
  }
});