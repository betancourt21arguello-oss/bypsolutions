// ============================================================================
// tier2-approve · worker de aprobacion Tier 2 (ejecutado por pg_cron)
//
// El portal ya NO llama a esta funcion para aprobar: solo encola con la RPC
// `tier2_solicitar_aprobacion`. Un cron cada minuto hace POST `{action:"work"}`.
//
// El worker:
//   1. valida `x-sync-secret` contra TTAI_SYNC_SECRET,
//   2. reclama una fila de forma atomica con `tier2_worker_claim`,
//   3. crea la cuenta de Minute con clave generada y guarda la credencial,
//   4. solo si la credencial existe, agrega el correo al roster de TTAI,
//   5. guarda el resultado con `tier2_worker_finish`.
//
// Se usa fetch crudo a PostgREST con AbortController porque supabase-js no
// permite un timeout por llamada y el wall clock del worker es limitado.
// El gateway sigue validando el JWT (verify_jwt = true); el cron manda el anon
// key, que es un JWT valido.
// ============================================================================

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-sync-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

const TTAI_BASE_URL = (Deno.env.get("TTAI_BASE_URL") || "https://partners.trainthemai.com").replace(/\/+$/, "");
const TTAI_API_KEY = Deno.env.get("TTAI_API_KEY") || "";
const TTAI_SYNC_SECRET = Deno.env.get("TTAI_SYNC_SECRET") || "";

const MINUTE_API_BASE = (Deno.env.get("MINUTE_API_BASE") ||
  "https://minute-api-production.nicebush-c949d8c8.eastus2.azurecontainerapps.io").replace(/\/+$/, "");
const MINUTE_REGISTER_CODE = Deno.env.get("MINUTE_REGISTER_CODE") || "4NQ58WDW";
const MINUTE_REGISTER_CODE_COMMERCIAL =
  Deno.env.get("MINUTE_REGISTER_CODE_COMMERCIAL") || "FWAQ8EY4";

function minuteRegisterCode(environmentType: string | null | undefined): string {
  return environmentType === "commercial" ? MINUTE_REGISTER_CODE_COMMERCIAL : MINUTE_REGISTER_CODE;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

interface HttpResult {
  ok: boolean;
  status: number;
  body: any;
  networkError?: boolean;
  timedOut?: boolean;
}

async function httpJson(url: string, init: RequestInit, timeoutMs = 15000): Promise<HttpResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    const text = await res.text();
    let body: any = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = { raw: text };
    }
    return { ok: res.ok, status: res.status, body };
  } catch (e) {
    const timedOut = (e as Error)?.name === "AbortError";
    return {
      ok: false,
      status: 0,
      body: { error: timedOut ? `timeout tras ${timeoutMs}ms` : (e instanceof Error ? e.message : String(e)) },
      networkError: true,
      timedOut,
    };
  } finally {
    clearTimeout(timer);
  }
}

function restRpc(name: string, params: Record<string, unknown>, timeoutMs = 10000): Promise<HttpResult> {
  return httpJson(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      apikey: SERVICE_ROLE,
      Authorization: `Bearer ${SERVICE_ROLE}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(params),
  }, timeoutMs);
}

function ttai(path: string, init: RequestInit = {}, timeoutMs = 15000): Promise<HttpResult> {
  if (!TTAI_API_KEY) {
    return Promise.resolve({ ok: false, status: 0, body: { error: "TTAI_API_KEY no configurada" } });
  }
  return httpJson(`${TTAI_BASE_URL}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${TTAI_API_KEY}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  }, timeoutMs);
}

/** Guarda la credencial de Minute de inmediato (best effort). */
function saveMinuteCredentials(equipoId: string, email: string, password: string): Promise<HttpResult> {
  return httpJson(`${SUPABASE_URL}/rest/v1/minute_credentials?on_conflict=equipo_tier2_id`, {
    method: "POST",
    headers: {
      apikey: SERVICE_ROLE,
      Authorization: `Bearer ${SERVICE_ROLE}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify([{
      equipo_tier2_id: equipoId,
      email,
      password,
      created_at: new Date().toISOString(),
      error: null,
    }]),
  }, 10000);
}

/** Clave sencilla y fácil de recordar en español: ByP + sílabas + números */
function generatePassword(): string {
  const consonantes = "bcdfghjklmnpqrstvwxyz";
  const vocales = "aeiou";
  const digitos = "23456789";
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const pick = (set: string, b: number) => set[b % set.length];
  let out = "ByP";
  // Patrón silábico español: CV + CV + NN
  out += pick(vocales, bytes[0]);
  out += pick(consonantes, bytes[1]);
  out += pick(vocales, bytes[2]);
  out += pick(consonantes, bytes[3]);
  out += pick(digitos, bytes[4]);
  out += pick(digitos, bytes[5]);
  return out;
}

async function addToRoster(row: any): Promise<{ ok: boolean; status: string; error?: string; retryable?: boolean }> {
  if (row.ttai_roster_status === "added" || row.ttai_roster_status === "duplicate") {
    return { ok: true, status: row.ttai_roster_status };
  }

  const name = String(row.full_name || "").trim();
  if (!name) {
    return { ok: false, status: "invalid", error: "La solicitud no tiene nombre." };
  }

  const res = await ttai("/api/v1/partner/roster", {
    method: "POST",
    body: JSON.stringify({ name, email: row.email }),
  });
  const code = res.body?.code as string | undefined;

  if (res.status === 200 && res.body?.ok) {
    return { ok: true, status: "added" };
  }
  if (res.status === 409 && code === "email_on_another_org") {
    return {
      ok: false,
      status: "email_on_another_org",
      error: "El correo ya está registrado en otra organización de Train Them AI.",
    };
  }
  if (res.status === 409) {
    return { ok: true, status: "duplicate" };
  }
  if ([400, 401, 403].includes(res.status)) {
    return { ok: false, status: "invalid", error: res.body?.error || `HTTP ${res.status}` };
  }

  return {
    ok: false,
    status: "error",
    error: res.body?.error || `HTTP ${res.status}`,
    retryable: true,
  };
}

async function handleWork(req: Request) {
  if (!TTAI_SYNC_SECRET) {
    return json({ ok: false, error: "TTAI_SYNC_SECRET no configurada" }, 500);
  }
  const secret = req.headers.get("x-sync-secret") || "";
  if (secret !== TTAI_SYNC_SECRET) {
    return json({ ok: false, error: "no autorizado" }, 401);
  }
  if (!SUPABASE_URL || !SERVICE_ROLE) {
    return json({ ok: false, error: "falta SUPABASE_URL o SERVICE_ROLE" }, 500);
  }

  const claim = await restRpc("tier2_worker_claim", { p_max_intentos: 5 }, 10000);
  if (!claim.ok) {
    return json({
      ok: false,
      stage: "claim",
      error: claim.body?.message || claim.body?.error || `HTTP ${claim.status}`,
    }, 502);
  }

  const row = claim.body;
  if (!row || row.claimed !== true) {
    return json({ ok: true, processed: 0 });
  }

  const pendingId = String(row.pending_id);
  const equipoId = String(row.equipo_tier2_id);

  // ------------------------------------------------------------------
  // 1. Minute PRIMERO. Sin credencial guardada no se toca el roster.
  // ------------------------------------------------------------------
  let minuteStatus = "skipped";
  let minuteEmail: string | null = null;
  let minutePassword: string | null = null;
  let minuteError: string | null = null;
  let minuteReady = row.has_minute === true;
  let minuteRetry = false;

  if (minuteReady) {
    minuteStatus = "existing";
  } else {
    const email = String(row.email || "").trim().toLowerCase();
    if (!email) {
      minuteStatus = "invalid";
      minuteError = "sin correo";
    } else if (!MINUTE_REGISTER_CODE) {
      minuteStatus = "error";
      minuteError = "MINUTE_REGISTER_CODE no configurado";
      minuteRetry = true;
    } else {
      const password = generatePassword();
      const res = await httpJson(`${MINUTE_API_BASE}/api/v1/auth/web-register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, code: minuteRegisterCode(row.environment_type) }),
      }, 15000);

      if (res.ok) {
        const saved = await saveMinuteCredentials(equipoId, email, password);
        if (saved.ok) {
          minuteStatus = "created";
          minuteEmail = email;
          minutePassword = password;
          minuteReady = true;
        } else {
          minuteStatus = "error";
          minuteError = `No se pudieron guardar las credenciales de Minute: ${
            saved.body?.message || saved.body?.error || `HTTP ${saved.status}`
          }`;
          minuteRetry = true;
        }
      } else {
        const detail = JSON.stringify(res.body || {}).toLowerCase();
        const alreadyExists = res.status === 409 ||
          detail.includes("already registered") ||
          detail.includes("ya existe") ||
          detail.includes("ya está registrad");

        minuteStatus = "error";
        if (alreadyExists) {
          minuteError =
            "La cuenta de Minute ya existe para este correo, pero no hay credenciales guardadas. Revisión manual requerida.";
          minuteRetry = false;
        } else {
          minuteError = String(res.body?.detail || res.body?.error || `HTTP ${res.status}`);
          minuteRetry = res.networkError === true ||
            res.status === 0 ||
            res.status === 429 ||
            res.status >= 500;
        }
      }
    }
  }

  // ------------------------------------------------------------------
  // 2. Roster solo si la cuenta de Minute quedo creada y guardada.
  // ------------------------------------------------------------------
  let roster = { ok: false, status: "", error: undefined as string | undefined };
  let rosterRetry = false;

  if (minuteReady) {
    roster = await addToRoster(row);
    const rosterTerminal = roster.status === "invalid" || roster.status === "email_on_another_org";
    rosterRetry = !roster.ok && !rosterTerminal;
  }

  const retry = minuteRetry || rosterRetry;
  const errorMsg = [minuteError, roster.error].filter(Boolean).join(" · ") || null;
  const minuteOk = minuteReady;

  const finish = await restRpc("tier2_worker_finish", {
    p_pending_id: pendingId,
    p_equipo_id: equipoId,
    p_roster_status: minuteReady ? roster.status : "",
    p_minute_status: minuteStatus,
    p_minute_email: minuteEmail,
    p_minute_password: minutePassword,
    p_error: errorMsg,
    p_retry: retry,
  }, 10000);

  if (!finish.ok) {
    return json({
      ok: false,
      stage: "finish",
      roster: { ok: roster.ok, status: roster.status, error: roster.error },
      minute: { ok: minuteOk, status: minuteStatus, error: minuteError },
      error: finish.body?.message || finish.body?.error || `HTTP ${finish.status}`,
    }, 502);
  }

  return json({
    ok: minuteOk && roster.ok,
    processed: 1,
    intentos: row.intentos,
    roster: { ok: roster.ok, status: roster.status, error: roster.error },
    minute: { ok: minuteOk, status: minuteStatus, error: minuteError },
    retry,
  });
}

// ============================================================================
// manual_register — registro directo sin cola, para admin
// ============================================================================
async function handleManualRegister(req: Request, body: any) {
  const adminKey = (req.headers.get("x-admin-key") || "").trim();
  if (!adminKey) {
    return json({ ok: false, error: "x-admin-key faltante" }, 401);
  }
  // Valida la llave probando una tabla privada: solo una llave privilegiada
  // (service_role / secret key) puede leer minute_credentials.
  const probe = await httpJson(
    `${SUPABASE_URL}/rest/v1/minute_credentials?select=equipo_tier2_id&limit=1`,
    {
      method: "GET",
      headers: { apikey: adminKey, Authorization: `Bearer ${adminKey}` },
    },
    8000,
  );
  if (!probe.ok) {
    return json({ ok: false, error: "x-admin-key inválida" }, 401);
  }

  const email = String(body?.email || "").trim().toLowerCase();
  if (!email || !email.includes("@")) {
    return json({ ok: false, error: "email requerido" }, 400);
  }
  const name = String(body?.name || "").trim() || null;

  if (!SUPABASE_URL || !SERVICE_ROLE) {
    return json({ ok: false, error: "falta SUPABASE_URL o SERVICE_ROLE" }, 500);
  }

  // Buscar equipo_tier2 por email
  const lookup = await httpJson(
    `${SUPABASE_URL}/rest/v1/equipo_tier2?email=eq.${encodeURIComponent(email)}&select=id,full_name,email,ttai_roster_status&limit=1`,
    {
      method: "GET",
      headers: {
        apikey: SERVICE_ROLE,
        Authorization: `Bearer ${SERVICE_ROLE}`,
      },
    },
    10000,
  );

  let equipoId: string;
  let equipoName: string | null = name;

  if (lookup.ok && Array.isArray(lookup.body) && lookup.body.length > 0) {
    const row = lookup.body[0];
    equipoId = row.id;
    equipoName = equipoName || row.full_name;
  } else {
    // Crear registro mínimo en equipo_tier2
    const created = await httpJson(`${SUPABASE_URL}/rest/v1/equipo_tier2`, {
      method: "POST",
      headers: {
        apikey: SERVICE_ROLE,
        Authorization: `Bearer ${SERVICE_ROLE}`,
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify({
        email,
        full_name: equipoName || email,
        progress_step: 9,
        status: "complete",
        fuente: "manual_admin",
        ttai_roster_status: "pending",
      }),
    }, 10000);

    if (!created.ok || !Array.isArray(created.body) || created.body.length === 0) {
      return json({
        ok: false,
        stage: "create_equipo",
        error: created.body?.message || `HTTP ${created.status}`,
      }, 502);
    }
    equipoId = created.body[0].id;
  }

  // Verificar si ya tiene credenciales de Minute
  const credCheck = await httpJson(
    `${SUPABASE_URL}/rest/v1/minute_credentials?equipo_tier2_id=eq.${equipoId}&select=email&limit=1`,
    {
      method: "GET",
      headers: {
        apikey: SERVICE_ROLE,
        Authorization: `Bearer ${SERVICE_ROLE}`,
      },
    },
    10000,
  );

  let minuteResult: any = { status: "skipped" };
  let minuteReady = false;

  if (credCheck.ok && Array.isArray(credCheck.body) && credCheck.body.length > 0) {
    minuteResult = { status: "existing", email: credCheck.body[0].email };
    minuteReady = true;
  } else {
    const password = generatePassword();
    const regRes = await httpJson(`${MINUTE_API_BASE}/api/v1/auth/web-register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, code: minuteRegisterCode(body?.environment_type) }),
    }, 15000);

    if (regRes.ok) {
      const saved = await saveMinuteCredentials(equipoId, email, password);
      if (saved.ok) {
        minuteResult = { status: "created", email, password };
        minuteReady = true;
      } else {
        return json({
          ok: false,
          stage: "save_credentials",
          equipo_tier2_id: equipoId,
          minute: { status: "created_but_not_saved", email, password },
          error: saved.body?.message || `HTTP ${saved.status}`,
        }, 502);
      }
    } else {
      const detail = JSON.stringify(regRes.body || {}).toLowerCase();
      const reason = String((regRes.body as any)?.reason || "").toLowerCase();
      const alreadyExists = regRes.status === 409 ||
        reason === "email_exists" ||
        detail.includes("email_exists") ||
        detail.includes("already registered") ||
        detail.includes("ya existe") ||
        detail.includes("ya está registrad");

      if (alreadyExists) {
        // La cuenta ya existe en Minute pero no tenemos su clave (se creó en
        // otro flujo). No se guarda una credencial falsa; sí se agrega al
        // roster porque la cuenta es válida.
        minuteResult = {
          status: "existing_on_minute",
          email,
          note: "La cuenta ya existía en Minute; no se pudo obtener la contraseña.",
        };
        minuteReady = true;
      } else {
        return json({
          ok: false,
          stage: "minute_register",
          error: regRes.body?.detail || regRes.body?.error || `HTTP ${regRes.status}`,
        }, 502);
      }
    }
  }

  // Roster
  let rosterResult: any = { status: "skipped", reason: "sin_minute" };

  if (minuteReady) {
    const rosterRow = {
      email,
      full_name: equipoName || email,
      ttai_roster_status: "pending",
    };
    const roster = await addToRoster(rosterRow);
    rosterResult = roster;

    if (roster.ok) {
      // Actualizar ttai_roster_status en equipo_tier2
      await httpJson(`${SUPABASE_URL}/rest/v1/equipo_tier2?id=eq.${equipoId}`, {
        method: "PATCH",
        headers: {
          apikey: SERVICE_ROLE,
          Authorization: `Bearer ${SERVICE_ROLE}`,
          "Content-Type": "application/json",
          Prefer: "return=minimal",
        },
        body: JSON.stringify({ ttai_roster_status: roster.status }),
      }, 10000);
    }
  }

  return json({
    ok: minuteReady,
    equipo_tier2_id: equipoId,
    email,
    minute: minuteResult,
    roster: rosterResult,
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, error: "método no permitido" }, 405);

  try {
    const text = await req.text();
    const body = text ? JSON.parse(text) : {};
    const action = String(body?.action || "");

    if (action === "health") {
      return json({
        ok: true,
        hasServiceRole: Boolean(SERVICE_ROLE),
        hasTtaiKey: Boolean(TTAI_API_KEY),
        hasSyncSecret: Boolean(TTAI_SYNC_SECRET),
        minuteBase: MINUTE_API_BASE,
        minuteCode: Boolean(MINUTE_REGISTER_CODE),
      });
    }
    if (action === "work") return await handleWork(req);
    if (action === "manual_register") return await handleManualRegister(req, body);

    return json({ ok: false, error: "acción desconocida" }, 400);
  } catch (e) {
    console.error("tier2-approve error:", e);
    return json(
      { ok: false, stage: "unhandled", error: e instanceof Error ? e.message : "error interno" },
      500
    );
  }
});
