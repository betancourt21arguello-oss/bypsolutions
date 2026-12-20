import { createClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const MCP_URL = "https://admin.fieldmotion.ai/mcp";
const TOKEN_URL = "https://admin.fieldmotion.ai/mcp/token";
const CLIENT_ID = Deno.env.get("FIELD_MOTION_MCP_CLIENT_ID") ?? "";
const REFRESH_TOKEN = Deno.env.get("FIELD_MOTION_MCP_REFRESH_TOKEN") ?? "";
const VENDOR_ID = Deno.env.get("FIELD_MOTION_VENDOR_ID") ?? "";
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const FROM_EMAIL = Deno.env.get("FROM_EMAIL") ?? "BYP Solutions <no-reply@bypsolutionsbpo.com>";
const RATE_LIMIT_SALT = Deno.env.get("ONBOARDING_RATE_LIMIT_SALT") ?? "";
const ORIGIN = Deno.env.get("ONBOARDING_ALLOWED_ORIGIN") ?? "https://bypsolutionsbpo.com";
const DB = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

async function getRefreshToken(): Promise<string> {
  const { data, error } = await DB.rpc('fieldmotion_mcp_get_secret');
  if (!error && typeof data === 'string' && data) return data;
  return REFRESH_TOKEN;
}

async function saveRefreshToken(token: string) {
  if (!token || token === REFRESH_TOKEN) return;
  const { error } = await DB.rpc('fieldmotion_mcp_set_secret', { p_secret: token });
  if (error) console.error('No se pudo guardar el refresh token del MCP:', error.message);
}

const headers = { "Access-Control-Allow-Origin": ORIGIN, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info", "Cache-Control": "no-store" };
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { ...headers, "Content-Type": "application/json" } });
const encoder = new TextEncoder();
function base64url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
async function hmac(value: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(RATE_LIMIT_SALT), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
}
async function verificationHash(email: string, code: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", encoder.encode(`${RATE_LIMIT_SALT}:${email}:${code}`));
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
async function createStatusToken(externalId: string): Promise<string> {
  const payload = base64url(encoder.encode(JSON.stringify({ aud: "fieldmotion-onboarding-status", external_id: externalId, exp: Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60 })));
  return `${payload}.${base64url(await hmac(payload))}`;
}
async function verifiedJson(value: Record<string, unknown>, externalId: string, status = 200) {
  return json({ ...value, status_token: await createStatusToken(externalId) }, status);
}
async function sendVerificationCode(email: string, code: string): Promise<boolean> {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: FROM_EMAIL,
      to: [email],
      subject: "Código para continuar con BYP Solutions",
      text: `Tu código de verificación es ${code}. Vence en 10 minutos. Si no solicitaste este código, ignora este correo.`,
      html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#182033"><h2>BYP Solutions</h2><p>Usa este código para continuar con tu registro:</p><p style="font-size:30px;font-weight:700;letter-spacing:8px">${code}</p><p>Vence en 10 minutos. Si no solicitaste este código, ignora este correo.</p></div>`,
    }),
  });
  if (!response.ok) console.error("[fieldmotion-onboarding-start] verification email delivery failed", response.status);
  return response.ok;
}

function parseMcp(rpc: any): Record<string, any> {
  const text = rpc?.result?.content?.find((x: any) => x?.type === "text")?.text;
  if (rpc?.error || rpc?.result?.isError) {
    const message = String(rpc?.error?.message ?? text ?? "MCP request failed");
    const error = new Error(message) as Error & { status?: number; payload?: Record<string, any> };
    if (/409|conflict|already exists|already invited|duplicate/i.test(message)) error.status = 409;
    error.payload = rpc?.result ?? rpc?.error ?? {};
    throw error;
  }
  if (typeof text === "string") {
    try { return JSON.parse(text); } catch { return { message: text }; }
  }
  return rpc?.result ?? {};
}
function getInviteUrl(value: Record<string, any>): string | null {
  const queue: unknown[] = [value];
  const seen = new Set<object>();
  while (queue.length) {
    const current = queue.shift();
    if (typeof current === "string") {
      const candidates = [current, ...(current.match(/https:\/\/[^\s"'<>]+/gi) ?? []).map((url) => url.replace(/[),.;]+$/, ""))];
      for (const candidate of candidates) {
        try {
          const parsed = new URL(candidate);
          if (parsed.protocol === "https:" && (parsed.hostname === "fieldmotion.ai" || parsed.hostname.endsWith(".fieldmotion.ai"))) return parsed.toString();
        } catch { /* not a URL */ }
      }
      if (/^\s*[\[{]/.test(current)) {
        try { queue.push(JSON.parse(current)); } catch { /* plain text */ }
      }
    } else if (current && typeof current === "object" && !seen.has(current)) {
      seen.add(current);
      queue.push(...Object.values(current as Record<string, unknown>));
    }
  }
  return null;
}
async function mcpCall(name: "read" | "write", endpoint: string, body?: unknown) {
  const currentRefresh = await getRefreshToken();
  const tokenResponse = await fetch(TOKEN_URL, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "refresh_token", client_id: CLIENT_ID, refresh_token: currentRefresh }) });
  if (!tokenResponse.ok) throw new Error(`MCP OAuth failed (${tokenResponse.status})`);
  const tokenData = await tokenResponse.json();
  if (tokenData.refresh_token && tokenData.refresh_token !== currentRefresh) await saveRefreshToken(tokenData.refresh_token);
  const args: Record<string, unknown> = { path: endpoint, query: { vendor: VENDOR_ID } };
  if (name === "write") args.body = body;
  const response = await fetch(MCP_URL, { method: "POST", headers: { Authorization: `Bearer ${tokenData.access_token}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: crypto.randomUUID(), method: "tools/call", params: { name, arguments: args } }) });
  const raw = await response.text();
  let rpc: any;
  try { rpc = JSON.parse(raw); } catch { throw new Error(`MCP returned an unreadable response (${response.status})`); }
  if (!response.ok) {
    const error = new Error(`MCP request failed (${response.status})`) as Error & { status?: number; payload?: Record<string, any> };
    error.status = response.status;
    error.payload = rpc?.result ?? rpc;
    throw error;
  }
  return parseMcp(rpc);
}
function extractMembers(data: Record<string, any>): Array<Record<string, any>> {
  return Array.isArray(data) ? data : Array.isArray(data.rows) ? data.rows : Array.isArray(data.members) ? data.members : Array.isArray(data.items) ? data.items : [];
}
async function findMemberByEmail(email: string): Promise<Record<string, any> | null> {
  const data = await mcpCall("read", "/members");
  return extractMembers(data).find((member) => typeof member.email === "string" && member.email.trim().toLowerCase() === email) ?? null;
}
function memberIsOnRoster(member: Record<string, any> | null): boolean {
  if (!member) return false;
  const flag = member.on_roster;
  if (flag !== undefined && flag !== null) {
    return flag === true || flag === 1 || String(flag).trim() === "1" || String(flag).trim().toLowerCase() === "true";
  }
  const status = String(member.status ?? member.state ?? "").trim().toLowerCase();
  return ["active", "member", "owner"].includes(status);
}
async function savePodioAlias(email: string, nombre: string) {
  await DB.from("eod_agent_aliases").upsert({ minute_email: email, podio_agent: nombre, note: "Field Motion onboarding" }, { onConflict: "minute_email", ignoreDuplicates: true });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (req.headers.get("origin") !== ORIGIN) return json({ error: "Origin not allowed" }, 403);
  if (!SUPABASE_URL || !SERVICE_KEY || !CLIENT_ID || !REFRESH_TOKEN || !VENDOR_ID) return json({ error: "Onboarding service is not configured" }, 503);

  let input: { nombre?: unknown; email?: unknown; website?: unknown; verification_code?: unknown };
  try { input = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
  // Honeypot for basic bot suppression. Never use this field as user data.
  if (typeof input.website === "string" && input.website.trim()) return json({ ok: true, estado: "recibido" });
  const nombre = typeof input.nombre === "string" ? input.nombre.trim().replace(/\s+/g, " ") : "";
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  if (nombre.length < 2 || nombre.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return json({ error: "Escribe tu nombre y un correo válido." }, 400);

  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const salt = Deno.env.get("ONBOARDING_RATE_LIMIT_SALT") ?? "";
  if (!salt) return json({ error: "Onboarding service is not configured" }, 503);
  const ipHash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}:${forwarded}`)).then((buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join(""));
  const { data: allowed, error: limitError } = await DB.rpc("fieldmotion_onboarding_rate_limit", { p_ip_hash: ipHash, p_window_seconds: 900, p_max_attempts: 12 });
  if (limitError || allowed !== true) return json({ error: "Demasiados intentos. Espera unos minutos y vuelve a probar." }, 429);

  const verificationCode = typeof input.verification_code === "string" ? input.verification_code.trim() : "";
  if (!verificationCode) {
    if (!RESEND_API_KEY) return json({ error: "No pudimos iniciar la verificación. Intenta más tarde." }, 503);
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0");
    const codeHash = await verificationHash(email, code);
    const { data: issued, error: issueError } = await DB.rpc("fieldmotion_onboarding_issue_email_code", { p_email: email, p_nombre: nombre, p_code_hash: codeHash });
    if (issueError || issued !== true) {
      if (issueError) console.error("[fieldmotion-onboarding-start] could not issue email challenge", issueError.message);
      return json({ error: "No pudimos iniciar la verificación. Si ya solicitaste varios códigos, espera unos minutos." }, issueError ? 503 : 429);
    }
    const sent = await sendVerificationCode(email, code);
    if (!sent) return json({ error: "No pudimos enviar el código. Intenta de nuevo en unos minutos." }, 502);
    return json({ verification_required: true, message: "Si puedes recibir correo en esa dirección, te enviamos un código válido por 10 minutos." });
  }
  if (!/^\d{6}$/.test(verificationCode)) return json({ error: "El código debe tener 6 dígitos." }, 400);
  const submittedHash = await verificationHash(email, verificationCode);
  const { data: codeAccepted, error: verifyError } = await DB.rpc("fieldmotion_onboarding_consume_email_code", { p_email: email, p_nombre: nombre, p_code_hash: submittedHash });
  if (verifyError || codeAccepted !== true) return json({ error: "El código no es válido o venció. Solicita uno nuevo e inténtalo otra vez." }, 401);

  // Claim the email before contacting Field Motion, so simultaneous submits do not
  // create multiple invitations. Email matching is exact after trim/lowercase;
  // no Gmail dot/plus rewriting is performed.
  const externalId = `byp_${crypto.randomUUID()}`;
  const { data: inserted, error: insertError } = await DB.from("onboarding_fieldmotion").insert({ external_id: externalId, email, nombre, estado: "creando_invitacion" }).select("external_id, estado, invite_url").maybeSingle();
  if (insertError) {
    const { data: existing } = await DB.from("onboarding_fieldmotion").select("external_id, estado, invite_url, nombre").eq("email", email).maybeSingle();
    if (!existing) return json({ error: "No se pudo guardar la solicitud. Intenta nuevamente." }, 500);
    if (existing.estado === "en_roster") return verifiedJson({ external_id: existing.external_id, estado: existing.estado, en_roster: true, already_exists: true }, existing.external_id);
    if (existing.invite_url) {
      try {
        const remote = await findMemberByEmail(email);
        if (memberIsOnRoster(remote)) {
          await DB.from("onboarding_fieldmotion").update({ estado: "en_roster", updated_at: new Date().toISOString() }).eq("external_id", existing.external_id);
          await savePodioAlias(email, String(existing.nombre ?? ""));
          return verifiedJson({ external_id: existing.external_id, estado: "en_roster", en_roster: true, already_exists: true }, existing.external_id);
        }
        const remoteUrl = getInviteUrl(remote ?? {});
        if (remoteUrl) {
          await DB.from("onboarding_fieldmotion").update({ estado: "invitado", invite_url: remoteUrl, updated_at: new Date().toISOString() }).eq("external_id", existing.external_id);
          return verifiedJson({ external_id: existing.external_id, estado: "invitado", invite_url: remoteUrl, already_exists: true }, existing.external_id);
        }
      } catch { /* saved individual URL remains a safe retry path */ }
      return verifiedJson({ external_id: existing.external_id, estado: existing.estado, invite_url: existing.invite_url, already_exists: true }, existing.external_id);
    }
    if (existing.estado === "creando_invitacion") return verifiedJson({ external_id: existing.external_id, estado: "procesando", already_exists: true }, existing.external_id, 200);
    try {
      const remote = await findMemberByEmail(email);
      if (remote) {
        const onRoster = memberIsOnRoster(remote);
        const inviteUrl = getInviteUrl(remote);
        const nextState = onRoster ? "en_roster" : "invitado";
        await DB.from("onboarding_fieldmotion").update({ estado: nextState, ...(inviteUrl ? { invite_url: inviteUrl } : {}), updated_at: new Date().toISOString() }).eq("external_id", existing.external_id);
        if (onRoster) await savePodioAlias(email, String(existing.nombre ?? ""));
        return verifiedJson({ external_id: existing.external_id, estado: nextState, en_roster: onRoster, invite_url: inviteUrl ?? undefined, already_exists: true, invitation_pending: !onRoster }, existing.external_id);
      }
    } catch { /* fail closed to an idempotent response below */ }
    return verifiedJson({ external_id: existing.external_id, estado: "pendiente_verificacion", already_exists: true, invitation_pending: true, message: "Ya registramos tu solicitud. Estamos comprobando el enlace y el estado de tu invitación." }, existing.external_id, 200);
  }
  if (!inserted) return json({ error: "No se pudo iniciar la solicitud." }, 500);

  try {
    // Reuse an invitation/account already known by Field Motion before making
    // the write call. This makes retries idempotent and avoids MCP 409s.
    const remote = await findMemberByEmail(email);
    if (remote) {
      const onRoster = memberIsOnRoster(remote);
      const existingInviteUrl = getInviteUrl(remote);
      const nextState = onRoster ? "en_roster" : "invitado";
      await DB.from("onboarding_fieldmotion").update({ estado: nextState, ...(existingInviteUrl ? { invite_url: existingInviteUrl } : {}), updated_at: new Date().toISOString() }).eq("external_id", externalId);
      if (onRoster) await savePodioAlias(email, nombre);
      return verifiedJson({ external_id: externalId, estado: nextState, en_roster: onRoster, invite_url: existingInviteUrl ?? undefined, already_exists: true, invitation_pending: !onRoster }, externalId);
    }

    const result = await mcpCall("write", "/invitations", { email, role: "worker", sendEmail: false });
    const inviteUrl = getInviteUrl(result);
    if (!inviteUrl) throw new Error("Invitation created but MCP response did not include a usable URL");
    const invitationId = String(result.invitationId ?? result.invitation_id ?? result.id ?? result.invitation?.id ?? "") || null;
    const { error: updateError } = await DB.from("onboarding_fieldmotion").update({ estado: "invitado", invite_url: inviteUrl, invitation_id: invitationId, updated_at: new Date().toISOString(), last_error: null }).eq("external_id", externalId);
    if (updateError) throw new Error("Invitation created; could not save its status. Contact BYP before retrying.");
    return verifiedJson({ external_id: externalId, estado: "invitado", invite_url: inviteUrl, en_roster: false }, externalId);
  } catch (error) {
    const detail = error instanceof Error ? error.message : "MCP request failed";
    const typedError = error as Error & { status?: number; payload?: Record<string, any> };
    const duplicate = typedError.status === 409 || /already exists|already invited|duplicate|conflict|409/i.test(detail);
    if (duplicate) {
      let remote: Record<string, any> | null = null;
      try { remote = await findMemberByEmail(email); } catch { /* use the conflict response if it includes a link */ }
      const inviteUrl = getInviteUrl(typedError.payload ?? {}) ?? (remote ? getInviteUrl(remote) : null);
      const onRoster = memberIsOnRoster(remote);
      const nextState = onRoster ? "en_roster" : "invitado";
      await DB.from("onboarding_fieldmotion").update({ estado: nextState, ...(inviteUrl ? { invite_url: inviteUrl } : {}), last_error: null, updated_at: new Date().toISOString() }).eq("external_id", externalId);
      if (onRoster) await savePodioAlias(email, nombre);
      return verifiedJson({ external_id: externalId, estado: nextState, en_roster: onRoster, invite_url: inviteUrl ?? undefined, already_exists: true, invitation_pending: !onRoster }, externalId);
    }
    // Keep the claim so a retry cannot silently duplicate a possibly-created invite.
    await DB.from("onboarding_fieldmotion").update({ estado: "fallido", last_error: detail.slice(0, 500), updated_at: new Date().toISOString() }).eq("external_id", externalId);
    return json({ external_id: externalId, estado: "fallido", error: "No pudimos confirmar la invitación. No vuelvas a enviarla; contacta a BYP para verificar el estado." }, 502);
  }
});
