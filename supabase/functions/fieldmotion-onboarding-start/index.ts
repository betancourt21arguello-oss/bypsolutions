import { createClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const MCP_URL = "https://admin.fieldmotion.ai/mcp";
const TOKEN_URL = "https://admin.fieldmotion.ai/mcp/token";
const CLIENT_ID = Deno.env.get("FIELD_MOTION_MCP_CLIENT_ID") ?? "";
const REFRESH_TOKEN = Deno.env.get("FIELD_MOTION_MCP_REFRESH_TOKEN") ?? "";
const VENDOR_ID = Deno.env.get("FIELD_MOTION_VENDOR_ID") ?? "";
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

function parseMcp(rpc: any): Record<string, any> {
  if (rpc?.error) throw new Error(`MCP error: ${rpc.error.message ?? "request failed"}`);
  const text = rpc?.result?.content?.find((x: any) => x?.type === "text")?.text;
  if (typeof text === "string") {
    try { return JSON.parse(text); } catch { throw new Error(`Unrecognized MCP response payload: ${text.slice(0, 1000)}`); }
  }
  return rpc?.result ?? {};
}
function getInviteUrl(value: Record<string, any>): string | null {
  const inv = value.invitation ?? {};
  for (const item of [value.inviteUrl, value.invite_url, value.url, value.link, inv.url, inv.inviteUrl, inv.invite_url, inv.link]) {
    if (typeof item === "string") {
      try { const parsed = new URL(item); if (parsed.protocol === "https:") return parsed.toString(); } catch { /* reject malformed URL */ }
    }
  }
  return null;
}
async function mcpCall(name: "write", endpoint: string, body: unknown) {
  const currentRefresh = await getRefreshToken();
  const tokenResponse = await fetch(TOKEN_URL, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "refresh_token", client_id: CLIENT_ID, refresh_token: currentRefresh }) });
  if (!tokenResponse.ok) throw new Error(`MCP OAuth failed (${tokenResponse.status})`);
  const tokenData = await tokenResponse.json();
  if (tokenData.refresh_token && tokenData.refresh_token !== currentRefresh) await saveRefreshToken(tokenData.refresh_token);
  const response = await fetch(MCP_URL, { method: "POST", headers: { Authorization: `Bearer ${tokenData.access_token}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: crypto.randomUUID(), method: "tools/call", params: { name, arguments: { path: endpoint, query: { vendor: VENDOR_ID }, body } } }) });
  if (!response.ok) throw new Error(`MCP invitation failed (${response.status})`);
  return parseMcp(await response.json());
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (req.headers.get("origin") !== ORIGIN) return json({ error: "Origin not allowed" }, 403);
  if (!SUPABASE_URL || !SERVICE_KEY || !CLIENT_ID || !REFRESH_TOKEN || !VENDOR_ID) return json({ error: "Onboarding service is not configured" }, 503);

  let input: { nombre?: unknown; email?: unknown; website?: unknown };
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
  const { data: allowed, error: limitError } = await DB.rpc("fieldmotion_onboarding_rate_limit", { p_ip_hash: ipHash, p_window_seconds: 900, p_max_attempts: 8 });
  if (limitError || allowed !== true) return json({ error: "Demasiados intentos. Espera unos minutos y vuelve a probar." }, 429);

  // Claim the email before contacting Field Motion, so simultaneous submits do not
  // create multiple invitations. Email matching is exact after trim/lowercase;
  // no Gmail dot/plus rewriting is performed.
  const externalId = `byp_${crypto.randomUUID()}`;
  const { data: inserted, error: insertError } = await DB.from("onboarding_fieldmotion").insert({ external_id: externalId, email, nombre, estado: "creando_invitacion" }).select("external_id, estado, invite_url").maybeSingle();
  if (insertError) {
    const { data: existing } = await DB.from("onboarding_fieldmotion").select("external_id, estado, invite_url").eq("email", email).maybeSingle();
    if (!existing) return json({ error: "No se pudo guardar la solicitud. Intenta nuevamente." }, 500);
    if (existing.estado === "en_roster") return json({ external_id: existing.external_id, estado: existing.estado, en_roster: true });
    if (existing.invite_url) return json({ external_id: existing.external_id, estado: existing.estado, invite_url: existing.invite_url });
    if (existing.estado === "creando_invitacion") return json({ external_id: existing.external_id, estado: "procesando" }, 202);
    // Failed attempts are not automatically replayed: the earlier request may
    // have created an invitation before its response was lost.
    return json({ external_id: existing.external_id, estado: "requiere_revision", error: "Ya existe una solicitud para este correo. Contacta a BYP para evitar invitaciones duplicadas." }, 409);
  }
  if (!inserted) return json({ error: "No se pudo iniciar la solicitud." }, 500);

  try {
    const result = await mcpCall("write", "/invitations", { email, role: "worker", sendEmail: false });
    const inviteUrl = getInviteUrl(result);
    if (!inviteUrl) throw new Error("Invitation created but MCP response did not include a usable URL");
    const invitationId = String(result.invitationId ?? result.invitation_id ?? result.id ?? result.invitation?.id ?? "") || null;
    const { error: updateError } = await DB.from("onboarding_fieldmotion").update({ estado: "invitado", invite_url: inviteUrl, invitation_id: invitationId, updated_at: new Date().toISOString(), last_error: null }).eq("external_id", externalId);
    if (updateError) throw new Error("Invitation created; could not save its status. Contact BYP before retrying.");
    return json({ external_id: externalId, estado: "invitado", invite_url: inviteUrl, en_roster: false });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "MCP request failed";
    // Keep the claim so a retry cannot silently duplicate a possibly-created invite.
    await DB.from("onboarding_fieldmotion").update({ estado: "fallido", last_error: detail.slice(0, 500), updated_at: new Date().toISOString() }).eq("external_id", externalId);
    return json({ external_id: externalId, estado: "fallido", error: "No pudimos confirmar la invitación. No vuelvas a enviarla; contacta a BYP para verificar el estado." }, 502);
  }
});
