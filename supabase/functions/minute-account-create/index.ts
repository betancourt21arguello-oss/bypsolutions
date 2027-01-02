// ============================================================================
// minute-account-create · crea la cuenta de Minute del lead en el flujo de
// onboarding (y en otros flujos, usando un flow distinto).
//
// Dos modos, segun el body:
//
// 1) Onboarding (flujo historico, sin cambios): el codigo de registro NO viaja
//    desde el navegador. El cliente envia un `token` de onboarding y un `flow`
//    opaco ("residential" / "commercial" / ...); el servidor resuelve el
//    codigo secreto desde MINUTE_REGISTER_CODES (JSON en secretos de
//    Supabase). Asi el mismo edge function sirve a todos los flujos sin
//    exponer los codigos.
//
// 2) Directo ("create-account"): portal publico /aitrainer/create-account.
//    El cliente envia { mode: "direct", email, password, code }, donde `code`
//    es el codigo de organizacion que la persona escribio en el formulario.
//    El servidor lo resuelve contra MINUTE_REGISTER_CODES: acepta tanto la
//    clave del mapa (p. ej. "residential") como uno de sus valores (el codigo
//    tal cual). Si no coincide con ninguno, usa el valor ingresado tal cual y
//    deja que Minute lo valide (un codigo inexistente lo rechaza la API de
//    Minute). No hay token ni fila de onboarding: la credencial creada se
//    guarda en minute_credenciales con origen "create-account:<flow>".
//    La password es OPCIONAL en modo directo: si el cliente no la envia
//    (portal /aitrainer/colaboradores/vincular, que solo pide el correo), el
//    servidor genera una y la devuelve en la respuesta para que la persona
//    pueda iniciar sesion; queda guardada igual en minute_credenciales.
//
// 3) Cuenta existente (onboarding): si web-register responde que el correo ya
//    tiene cuenta, el cliente pide la clave que ya tenia la persona y llama
//    con mode "login": el servidor inicia sesion en Firebase, llama a
//    /auth/ensure y a /organizations/join con el codigo del flow, de modo que
//    la organizacion se agrega a la MISMA cuenta. mode "reset" envia el correo
//    de Minute para restablecer la clave.
//
// 4) Cuenta con sufijo ("suffix-*"): portal /aitrainer/create-account. Para un
//    correo que ya esta en minute_credenciales crea usuario+sufijo@dominio con
//    la misma clave, lo vincula en eod_agent_aliases y deja el caso pendiente
//    en /portal-app/admin -> Relacionar. La clave nunca sale del servidor.
//      { mode: "suffix-orgs" }                          -> { ok, orgs }
//      { mode: "suffix-lookup", email }                 -> { ok, found }
//      { mode: "suffix-create", email, suffix, code }   -> { ok, status, email, linked }
//    El portal anterior (modo directo) vive en /aitrainer/create-account/new.
//
// Body onboarding: { token, email, password, flow }
//    Admite tambien `org_camino` (o `camino`) = vanguardia | overclock | striker:
//    el servidor elige la organizacion desde minute-orgs por type
//    (ttai-residential / empowerlink / fieldmotion-residential). Es la misma
//    equivalencia que usa el boton "Firmar contrato" de la app, asi la org y el
//    contrato coinciden; el flujo de Inicia ya decidio el camino en el
//    laboratorio y de eso depende todo lo demas.
// Body login:      { mode: "login", token, email, password, flow?, camino? }
// Body reset:      { mode: "reset", token, email }
// Body directo:    { mode?, email, password?, code }
// Body directo con camino: { mode?, email, password?, camino } (sin `code`).
//    camino = vanguardia | overclock | striker. El servidor elige la org de
//    minute-orgs por type (vanguardia->ttai-residential, overclock->empowerlink,
//    striker->fieldmotion-residential). Sin `camino` el flujo es el de siempre.
// Body directo login (cuenta existente): { mode: "direct-login", email, password, code }
// Respuesta: { ok, status: "created" | "already_exists" | "joined" | "invalid_credentials" | "error", email, password }
// ============================================================================

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const MINUTE_API_BASE = (Deno.env.get("MINUTE_API_BASE") ||
  "https://minute-api-production.nicebush-c949d8c8.eastus2.azurecontainerapps.io").replace(/\/+$/, "");

type Codes = Record<string, string>;

function registerCode(flow: string): string {
  const raw = Deno.env.get("MINUTE_REGISTER_CODES") || "";
  try {
    const map = JSON.parse(raw) as Codes;
    const code = map[flow] ?? map.default;
    if (code) return code;
  } catch {
    // JSON invalido: se maneja abajo como falta de configuracion.
  }
  if (flow === "residential") return Deno.env.get("MINUTE_REGISTER_CODE_RESIDENTIAL") || "Y265GFR4";
  return Deno.env.get("MINUTE_REGISTER_CODE") || "";
}

// Resuelve el codigo de organizacion del flujo de onboarding. Con `camino`
// (vanguardia | overclock | striker) la organizacion sale de minute-orgs en el
// servidor — unica fuente de verdad, la misma que usa el enlace de contrato de
// la app; sin camino se conserva el comportamiento historico por flow.
async function codigoOnboarding(flow: string, camino = ""): Promise<string> {
  if (camino && CAMINO_TO_ORG_TYPE[camino]) return await orgCodeForCamino(camino);
  return registerCode(flow);
}

// Resuelve el codigo de organizacion escrito en el portal create-account.
// Acepta, case-insensitive (en este orden):
//   1. una clave de MINUTE_REGISTER_CODES (p. ej. "residential") -> su valor;
//   2. un valor de MINUTE_REGISTER_CODES (el codigo tal cual) -> ese valor;
//   3. uno de los codigos legacy por variable de entorno -> ese valor.
// Si no coincide con nada configurado, devuelve el valor ingresado tal cual
// (flow "direct") y la API de Minute decide si el codigo es valido.
function resolveEnteredCode(entered: string): { code: string; flow: string } {
  const wanted = entered.trim();
  const wantedUpper = wanted.toUpperCase();

  let map: Codes = {};
  try {
    const parsed = JSON.parse(Deno.env.get("MINUTE_REGISTER_CODES") || "{}");
    if (parsed && typeof parsed === "object") map = parsed as Codes;
  } catch {
    map = {};
  }

  for (const [flow, value] of Object.entries(map)) {
    if (String(flow).toUpperCase() === wantedUpper && value) {
      return { code: String(value), flow };
    }
  }
  for (const [flow, value] of Object.entries(map)) {
    if (value && String(value).toUpperCase() === wantedUpper) {
      return { code: String(value), flow };
    }
  }

  const legacy: Array<[string, string]> = [
    ["residential", Deno.env.get("MINUTE_REGISTER_CODE_RESIDENTIAL") || "Y265GFR4"],
    ["commercial", Deno.env.get("MINUTE_REGISTER_CODE_COMMERCIAL") || ""],
    ["default", Deno.env.get("MINUTE_REGISTER_CODE") || ""],
  ];
  for (const [flow, value] of legacy) {
    if (value && value.toUpperCase() === wantedUpper) return { code: String(value), flow };
  }

  return { code: wanted, flow: "direct" };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

// Cliente perezoso: crearlo al arrancar el modulo hacia que cualquier fallo
// de config tumbara la funcion entera (incluido el preflight CORS OPTIONS,
// que el navegador necesita antes del POST). Asi el OPTIONS siempre
// responde y el 503 de "servicio no configurado" se devuelve como JSON.
let dbSingleton: ReturnType<typeof createClient> | null = null;
function db() {
  if (!dbSingleton) {
    dbSingleton = createClient(SUPABASE_URL, SERVICE_ROLE, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return dbSingleton;
}

async function saveCredentials(row: {
  email_minute: string;
  clave_minute: string;
  agente_nombre: string | null;
  origen: string;
}) {
  const { data: existing, error: selectError } = await db()
    .from("minute_credenciales")
    .select("email_minute, clave_minute")
    .eq("email_minute", row.email_minute)
    .maybeSingle();

  if (selectError) throw selectError;

  if (existing?.clave_minute) {
    // La cuenta ya tenia clave: no la reemplazamos con la del lead.
    return { ok: true as const, status: "already_exists" as const, existing: true };
  }

  const { error } = await db().from("minute_credenciales").upsert(
    {
      email_minute: row.email_minute,
      clave_minute: row.clave_minute,
      agente_nombre: row.agente_nombre,
      origen: row.origen,
      verificado: false,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "email_minute" }
  );
  if (error) throw error;
  return { ok: true as const, status: "created" as const, existing: false };
}

async function registerMinuteAccount(email: string, password: string, code: string, agentName: string) {
  const res = await fetch(`${MINUTE_API_BASE}/api/v1/auth/web-register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, code }),
  });

  const text = await res.text();
  let body: any = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text }; }

  if (res.ok) return { ok: true as const, status: "created" as const };

  const detail = JSON.stringify(body || {}).toLowerCase();
  const alreadyExists =
    res.status === 409 ||
    detail.includes("already registered") ||
    detail.includes("ya existe") ||
    detail.includes("ya está registrad") ||
    detail.includes("email_exists");

  return {
    ok: false as const,
    status: "error" as const,
    alreadyExists,
    error: body?.detail || body?.error || `HTTP ${res.status}`,
    raw: body,
    agentName,
  };
}

// ---------------------------------------------------------------------------
// Cuenta existente (solo onboarding): la persona ya tenia cuenta en Minute.
// En vez de crear otra, inicia sesion con su clave (Firebase) y se une a la
// organizacion del flujo con el mismo codigo que usaria web-register.
// ---------------------------------------------------------------------------
const FIREBASE_KEY = Deno.env.get("MINUTE_FIREBASE_API_KEY") || "AIzaSyD1wdhw0mNPRIWA7ZALPnbZu4Lg7Lax5uE";
const IDENTITY_HOST = "https://identitytoolkit.googleapis.com";

type LoginResult =
  | { ok: true; idToken: string }
  | { ok: false; reason: "invalid_credentials" | "too_many_attempts" | "disabled" | "error"; error: string };

async function firebaseSignIn(email: string, password: string): Promise<LoginResult> {
  const res = await fetch(`${IDENTITY_HOST}/v1/accounts:signInWithPassword?key=${FIREBASE_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  const body: any = await res.json().catch(() => null);
  if (res.ok && body?.idToken) return { ok: true, idToken: String(body.idToken) };
  const code = String(body?.error?.message || `HTTP ${res.status}`).toUpperCase();
  if (code.includes("INVALID_LOGIN_CREDENTIALS") || code.includes("INVALID_PASSWORD") || code.includes("EMAIL_NOT_FOUND")) {
    return { ok: false, reason: "invalid_credentials", error: "La clave no coincide con tu cuenta de Minute. Revisala e intenta de nuevo." };
  }
  if (code.includes("TOO_MANY_ATTEMPTS")) {
    return { ok: false, reason: "too_many_attempts", error: "Demasiados intentos. Espera unos minutos o restablece tu clave." };
  }
  if (code.includes("USER_DISABLED")) {
    return { ok: false, reason: "disabled", error: "Tu cuenta de Minute esta deshabilitada. Escribenos para ayudarte." };
  }
  return { ok: false, reason: "error", error: "No pudimos iniciar sesion en Minute. Intenta de nuevo." };
}

async function minutePost(idToken: string, path: string, payload?: unknown) {
  const res = await fetch(`${MINUTE_API_BASE}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${idToken}`, "Content-Type": "application/json" },
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });
  const text = await res.text();
  let body: any = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text }; }
  return { ok: res.ok, status: res.status, body };
}

async function handleExistingLogin(token: string, email: string, password: string, flow: string, camino = "") {
  if (!token) return json({ ok: false, error: "token requerido" }, 400);
  if (!password) return json({ ok: false, status: "invalid_credentials", error: "Escribe la clave de tu cuenta de Minute." });

  const code = await codigoOnboarding(flow, camino);
  if (!code) return json({ ok: false, error: "flujo sin codigo de registro configurado" }, 503);

  const { data: lead, error: leadError } = await db()
    .from("onboarding_leads")
    .select("id, email, nombre")
    .eq("token", token)
    .maybeSingle();
  if (leadError) throw leadError;
  if (!lead) return json({ ok: false, error: "token invalido" }, 403);
  if (lead.email.toLowerCase() !== email) return json({ ok: false, error: "correo no coincide con la solicitud" }, 403);

  const login = await firebaseSignIn(email, password);
  if (!login.ok) return json({ ok: false, status: login.reason, error: login.error });

  // Asegura el usuario en la BD de Minute (idempotente) y lo une a la organizacion.
  await minutePost(login.idToken, "/api/v1/auth/ensure").catch(() => null);
  const joined = await minutePost(login.idToken, "/api/v1/organizations/join", { code });
  if (!joined.ok) {
    console.error("minute join error:", joined.status, JSON.stringify(joined.body).slice(0, 300));
    await db().from("onboarding_leads").update({
      minute_error: `join ${joined.status}: ${JSON.stringify(joined.body).slice(0, 400)}`,
      actualizado_at: new Date().toISOString(),
    }).eq("token", token);
    return json({ ok: false, status: "join_error", error: "Iniciaste sesion, pero no pudimos agregar la organizacion a tu cuenta. Intenta de nuevo." });
  }

  // La clave quedo verificada con Minute: se guarda como la credencial vigente.
  const { error: credError } = await db().from("minute_credenciales").upsert(
    {
      email_minute: email,
      clave_minute: password,
      agente_nombre: lead.nombre,
      origen: `onboarding-login:${flow}`,
      verificado: true,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "email_minute" },
  );
  if (credError) console.error("minute_credenciales upsert:", credError.message);

  await db().from("onboarding_leads").update({
    minute_email: email,
    minute_password: password,
    minute_created_at: new Date().toISOString(),
    minute_error: null,
    actualizado_at: new Date().toISOString(),
  }).eq("token", token);
  await db().from("onboarding_leads").update({ estado: "headmount_pregunta" })
    .eq("token", token)
    .in("estado", ["en_popup", "cuenta_creada"]);

  return json({ ok: true, status: "joined", email, password, organization: joined.body?.organization?.name ?? null });
}

// Envia el correo de Minute para restablecer la clave (Firebase). Siempre
// responde ok para no revelar si el correo existe.
async function handlePasswordReset(token: string, email: string) {
  if (!token) return json({ ok: false, error: "token requerido" }, 400);
  const { data: lead } = await db().from("onboarding_leads").select("email").eq("token", token).maybeSingle();
  if (!lead || lead.email.toLowerCase() !== email) return json({ ok: false, error: "token invalido" }, 403);
  const res = await fetch(`${IDENTITY_HOST}/v1/accounts:sendOobCode?key=${FIREBASE_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ requestType: "PASSWORD_RESET", email }),
  });
  if (!res.ok) console.error("minute reset error:", res.status, (await res.text()).slice(0, 200));
  return json({ ok: true, status: "reset_sent", email });
}

// Clave sencilla y facil de recordar en espanol (mismo patron que
// tier1-minute): "ByP" + silabas + numeros. Se usa solo cuando el portal
// no pidio contraseña (vincular): el servidor la genera, la usa en Minute,
// la guarda en minute_credenciales y la devuelve una sola vez en la
// respuesta para que la persona pueda iniciar sesion.
function generatePassword(): string {
  const consonantes = "bcdfghjklmnpqrstvwxyz";
  const vocales = "aeiou";
  const digitos = "23456789";
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const pick = (set: string, b: number) => set[b % set.length];
  let out = "ByP";
  out += pick(vocales, bytes[0]);
  out += pick(consonantes, bytes[1]);
  out += pick(vocales, bytes[2]);
  out += pick(consonantes, bytes[3]);
  out += pick(digitos, bytes[4]);
  out += pick(digitos, bytes[5]);
  return out;
}

// Modo directo (portales /aitrainer/create-account y
// /aitrainer/colaboradores/vincular): sin token de onboarding.
// Crea la cuenta en Minute con el codigo de organizacion ingresado (resuelto
// contra MINUTE_REGISTER_CODES) y guarda la credencial en
// minute_credenciales, igual que el flujo de onboarding pero sin tocar
// onboarding_leads.
async function handleDirectAccount(email: string, password: string, enteredCode: string, camino = "") {
  if (camino && !CAMINO_TO_ORG_TYPE[camino]) return json({ ok: false, error: "camino invalido" }, 400);
  if (!camino && !enteredCode) return json({ ok: false, error: "el codigo de organizacion es requerido" }, 400);
  if (enteredCode.length > 128) return json({ ok: false, error: "codigo de organizacion invalido" }, 400);
  if (password && password.length < 8) {
    return json({ ok: false, error: "la contrasena debe tener al menos 8 caracteres" }, 400);
  }
  const effectivePassword = password || generatePassword();

  // Con camino: la org sale de minute-orgs (servidor). Sin camino: flujo historico.
  const { code, flow } = camino
    ? { code: await orgCodeForCamino(camino), flow: `camino:${camino}` }
    : resolveEnteredCode(enteredCode);
  if (!code) return json({ ok: false, error: "servicio no configurado" }, 503);

  const result = await registerMinuteAccount(email, effectivePassword, code, "");

  if (result.ok) {
    const saved = await saveCredentials({
      email_minute: email,
      clave_minute: effectivePassword,
      agente_nombre: null,
      origen: `create-account:${flow}`,
    });

    if (saved.existing) {
      return json({
        ok: true,
        status: "already_exists",
        email,
        note: "Ya existia una cuenta con este correo y se conservo su clave previa.",
      });
    }

    return json({ ok: true, status: "created", email, password: effectivePassword, ...(camino ? { camino } : {}) });
  }

  if (result.alreadyExists) {
    return json({
      ok: false,
      status: "already_exists",
      email,
      error: "Ese correo ya tiene cuenta en Minute. Inicia sesion con la clave que ya tenias.",
    }, 409);
  }

  const detail = String(result.error || "").toLowerCase();
  const invalidCode =
    detail.includes("codigo") || detail.includes("código") || detail.includes("code");

  return json({
    ok: false,
    status: "error",
    reason: invalidCode ? "invalid_code" : "minute_error",
    error: result.error,
    retryable: true,
  }, invalidCode ? 400 : 502);
}

// Modo directo para cuentas de Minute que ya existen (portal vincular): valida
// la clave con Firebase, asegura el usuario y lo une a la organizacion del
// codigo ingresado. Solo responde "joined" si Minute confirmo la union.
async function handleDirectLogin(email: string, password: string, enteredCode: string) {
  if (!enteredCode) return json({ ok: false, error: "el codigo de organizacion es requerido" }, 400);
  if (!password) return json({ ok: false, status: "invalid_credentials", error: "Escribe la clave de tu cuenta de Minute." });

  const { code, flow } = resolveEnteredCode(enteredCode);
  if (!code) return json({ ok: false, error: "servicio no configurado" }, 503);

  const login = await firebaseSignIn(email, password);
  if (!login.ok) return json({ ok: false, status: login.reason, error: login.error });

  await minutePost(login.idToken, "/api/v1/auth/ensure").catch(() => null);
  const joined = await minutePost(login.idToken, "/api/v1/organizations/join", { code });
  if (!joined.ok) {
    console.error("minute join error (direct-login):", joined.status, JSON.stringify(joined.body).slice(0, 300));
    return json({
      ok: false,
      status: "join_error",
      error: "Revisamos tu clave, pero no pudimos agregar la organizacion a tu cuenta. Intenta de nuevo.",
    });
  }

  const { error: credError } = await db().from("minute_credenciales").upsert(
    {
      email_minute: email,
      clave_minute: password,
      agente_nombre: null,
      origen: `direct-login:${flow}`,
      verificado: true,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "email_minute" },
  );
  if (credError) console.error("minute_credenciales upsert (direct-login):", credError.message);

  return json({
    ok: true,
    status: "joined",
    email,
    organization: joined.body?.organization?.name ?? null,
  });
}

// ---------------------------------------------------------------------------
// Cuenta con sufijo (portal /aitrainer/create-account): abre otra cuenta de
// Minute para alguien que ya esta en minute_credenciales, con el correo
// usuario+sufijo@dominio y su misma clave. La clave se lee y se usa solo aqui:
// nunca viaja al navegador ni aparece en las respuestas.
// ---------------------------------------------------------------------------
const SUFFIX_RE = /^[a-z0-9]([a-z0-9._-]{0,28}[a-z0-9])?$/;

async function minuteOrgs(): Promise<Array<{ org: string; titulo: string }>> {
  const { data, error } = await db().from("minute-orgs").select("titulo, org").order("titulo");
  if (error) throw error;
  return (data || [])
    .map((o: any) => ({ org: String(o.org || "").trim(), titulo: String(o.titulo || "").trim() }))
    .filter((o) => o.org);
}

// Caminos de Inicia -> type de minute-orgs. Solo aqui (servidor); nunca en el bundle.
const CAMINO_TO_ORG_TYPE: Record<string, string> = {
  vanguardia: "ttai-residential",
  overclock: "empowerlink",
  striker: "fieldmotion-residential",
};

async function orgCodeForCamino(camino: string): Promise<string> {
  const type = CAMINO_TO_ORG_TYPE[camino];
  if (!type) return "";
  const { data, error } = await db()
    .from("minute-orgs")
    .select("org")
    .eq("type", type)
    .limit(1);
  if (error) throw error;
  return String(data?.[0]?.org || "").trim();
}

async function storedPassword(email: string): Promise<string> {
  const { data, error } = await db()
    .from("minute_credenciales")
    .select("clave_minute")
    .eq("email_minute", email)
    .maybeSingle();
  if (error) throw error;
  return String((data as any)?.clave_minute || "");
}

async function handleSuffixAccount(baseEmail: string, rawSuffix: string, org: string) {
  const suffix = rawSuffix.trim().toLowerCase().replace(/^\+/, "");
  if (!SUFFIX_RE.test(suffix)) {
    return json({ ok: false, reason: "invalid_suffix", error: "El sufijo solo puede tener letras sin acento, números, punto, guion o guion bajo." }, 400);
  }
  if (!(await minuteOrgs()).some((o) => o.org === org)) {
    return json({ ok: false, reason: "invalid_code", error: "Selecciona una organización de la lista." }, 400);
  }
  const password = await storedPassword(baseEmail);
  if (!password) {
    return json({ ok: false, reason: "not_found", error: "Ese correo no está registrado." }, 404);
  }

  const at = baseEmail.lastIndexOf("@");
  const email = `${baseEmail.slice(0, at)}+${suffix}${baseEmail.slice(at)}`;

  const result = await registerMinuteAccount(email, password, org, "");
  if (!result.ok) {
    if (!result.alreadyExists) {
      console.error("minute register error (sufijo):", JSON.stringify(result.raw ?? result.error).slice(0, 300));
      const detail = typeof result.error === "string" ? result.error : "";
      return json({ ok: false, status: "error", reason: "minute_error", error: detail, retryable: true }, 502);
    }
    // La cuenta ya estaba en Minute (p. ej. un intento anterior quedo a medias).
    // Solo se relaciona si abre con la misma clave, es decir, si es suya.
    const login = await firebaseSignIn(email, password);
    if (!login.ok) {
      return json({
        ok: false,
        status: "already_exists",
        email,
        error: login.reason === "invalid_credentials"
          ? `La cuenta ${email} ya existe en Minute con otra clave. Usa otro sufijo.`
          : login.error,
      }, 409);
    }
    await minutePost(login.idToken, "/api/v1/auth/ensure").catch(() => null);
    const joined = await minutePost(login.idToken, "/api/v1/organizations/join", { code: org });
    if (!joined.ok) {
      console.error("minute join error (sufijo):", joined.status, JSON.stringify(joined.body).slice(0, 300));
      return json({
        ok: false,
        status: "error",
        reason: "join_error",
        error: `La cuenta ${email} ya existía, pero Minute no permitió agregarle la organización.`,
        retryable: true,
      }, 502);
    }
  }

  const { data, error } = await db().rpc("minute_registrar_cuenta_sufijo", {
    p_base: baseEmail,
    p_sufijo: suffix,
    p_org: org,
  });
  if (error) {
    // La cuenta existe en Minute: repetir el envio completa el registro.
    console.error("minute_registrar_cuenta_sufijo:", error.message);
    return json({
      ok: false,
      status: "error",
      reason: "save_error",
      email,
      error: "La cuenta se creó en Minute, pero no se pudo guardar. Presiona «Crear cuenta» otra vez para completarla.",
      retryable: true,
    }, 500);
  }

  const row: any = Array.isArray(data) ? data[0] : data;
  return json({
    ok: true,
    status: result.ok ? "created" : "already_exists",
    email,
    linked: Boolean(row?.vinculada),
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, error: "metodo no permitido" }, 405);
  if (!SUPABASE_URL || !SERVICE_ROLE) return json({ ok: false, error: "servicio no configurado" }, 503);

  try {
    const body = await req.json().catch(() => null);
    const token = String(body?.token || "").trim();
    const email = String(body?.email || "").trim().toLowerCase();
    const password = String(body?.password || "");
    const flow = String(body?.flow || "residential").trim();
    const enteredCode = String(body?.code || "").trim();
    // `camino` es el modo directo de los portales; `org_camino` es el camino del
    // laboratorio de Inicia dentro del flujo de onboarding (con token).
    const camino = String(body?.org_camino || body?.camino || "").trim().toLowerCase();
    // El token manda: un envio de onboarding con `camino` sigue siendo flujo de
    // onboarding (crea la cuenta y guarda las credenciales en el lead). El modo
    // directo es el de los portales publicos, que no tienen token.
    const onboarding = token.length > 0 && !body?.mode;
    const direct = !onboarding && (body?.mode === "direct" || enteredCode.length > 0 || camino.length > 0);

    if (body?.mode === "suffix-orgs") return json({ ok: true, orgs: await minuteOrgs() });

    if (!email || !email.includes("@")) return json({ ok: false, error: "correo requerido" }, 400);

    // Cuenta con sufijo: la busqueda es exacta y solo dice si el correo existe.
    if (body?.mode === "suffix-lookup") return json({ ok: true, found: Boolean(await storedPassword(email)) });
    if (body?.mode === "suffix-create") return await handleSuffixAccount(email, String(body?.suffix || ""), enteredCode);

    // Onboarding con cuenta de Minute existente: iniciar sesion y unirse a la organizacion.
    if (body?.mode === "login") return handleExistingLogin(token, email, password, flow, camino);
    if (body?.mode === "reset") return handlePasswordReset(token, email);
    if (body?.mode === "direct-login") return handleDirectLogin(email, password, enteredCode);

    // Modo directo: la password es opcional (el servidor la genera si falta).
    if (direct) return handleDirectAccount(email, password, enteredCode, camino);

    const claveValida = password.length >= 8 && /[A-Z]/.test(password) && /[a-z]/.test(password) && /\d/.test(password) && !/\s/.test(password);
    if (!claveValida) {
      return json({ ok: false, error: "La contrasena debe tener minimo 8 caracteres, una mayuscula, una minuscula, un numero y no tener espacios." }, 400);
    }
    if (!token) return json({ ok: false, error: "token requerido" }, 400);

    const code = await codigoOnboarding(flow, camino);
    if (!code) return json({ ok: false, error: "flujo sin codigo de registro configurado" }, 503);
    const origen = camino ? `camino:${camino}` : `onboarding:${flow}`;

    const { data: lead, error: leadError } = await db()
      .from("onboarding_leads")
      .select("id, email, nombre, minute_email, minute_password, minute_created_at")
      .eq("token", token)
      .maybeSingle();

    if (leadError) throw leadError;
    if (!lead) return json({ ok: false, error: "token invalido" }, 403);
    if (lead.email.toLowerCase() !== email) return json({ ok: false, error: "correo no coincide con la solicitud" }, 403);
    if (lead.minute_created_at && lead.minute_password) {
      // La clave guardada puede estar desactualizada: se pide la clave vigente
      // (mode "login") en vez de mostrar la cuenta como recien creada.
      return json({
        ok: false,
        status: "already_exists",
        email,
        error: "Este correo ya tiene cuenta en Minute. Inicia sesion con tu clave.",
      });
    }

    const result = await registerMinuteAccount(email, password, code, lead.nombre);

if (result.ok) {
      const saved = await saveCredentials({
        email_minute: email,
        clave_minute: password,
        agente_nombre: lead.nombre,
        origen,
      });

      await db().rpc("onboarding_save_minute", {
        p_token: token,
        p_minute_email: email,
        p_minute_password: password,
        p_agente_nombre: lead.nombre,
      });

      if (saved.existing) {
        return json({
          ok: true,
          status: "already_exists",
          email,
          note: "Ya existia una cuenta con este correo y se conservo su clave previa.",
        });
      }

      return json({ ok: true, status: "created", email, password });
    }

    if (result.alreadyExists) {
      // No hay clave disponible. Se marca el lead para revision y se avisa al
      // usuario para que use la cuenta existente en lugar de crear otra.
      await db().from("onboarding_leads").update({
        minute_error: "La cuenta ya existia en Minute sin credenciales guardadas.",
        actualizado_at: new Date().toISOString(),
      }).eq("token", token);

      return json({
        ok: false,
        status: "already_exists",
        email,
        error: "Ese correo ya tiene cuenta en Minute. Inicia sesion con la clave que ya tenias.",
      });
    }

    await db().from("onboarding_leads").update({
      minute_error: String(result.error || "error").slice(0, 500),
      actualizado_at: new Date().toISOString(),
    }).eq("token", token);

    return json({
      ok: false,
      status: "error",
      error: result.error,
      retryable: true,
    });
  } catch (e) {
    console.error("minute-account-create error:", e);
    return json({ ok: false, error: e instanceof Error ? e.message : "error interno" }, 500);
  }
});
