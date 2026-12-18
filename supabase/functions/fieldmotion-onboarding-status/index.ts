import { createClient } from "jsr:@supabase/supabase-js@2";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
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

const headers = { "Access-Control-Allow-Origin": ORIGIN, "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info", "Cache-Control": "no-store" };
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { ...headers, "Content-Type": "application/json" } });
const TOKEN_URL = "https://admin.fieldmotion.ai/mcp/token";
const MCP_URL = "https://admin.fieldmotion.ai/mcp";

async function readMembers() {
  const currentRefresh = await getRefreshToken();
  const tokenRes = await fetch(TOKEN_URL, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "refresh_token", client_id: CLIENT_ID, refresh_token: currentRefresh }) });
  if (!tokenRes.ok) throw new Error(`OAuth refresh failed (${tokenRes.status})`);
  const tokenData = await tokenRes.json();
  if (tokenData.refresh_token && tokenData.refresh_token !== currentRefresh) await saveRefreshToken(tokenData.refresh_token);
  const response = await fetch(MCP_URL, { method: "POST", headers: { Authorization: `Bearer ${tokenData.access_token}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: crypto.randomUUID(), method: "tools/call", params: { name: "read", arguments: { path: "/members", query: { vendor: VENDOR_ID } } } }) });
  if (!response.ok) throw new Error(`MCP /members failed (${response.status})`);
  const rpc: any = await response.json();
  if (rpc?.error) throw new Error(rpc.error.message ?? "MCP read failed");
  const text = rpc?.result?.content?.find((x: any) => x?.type === "text")?.text;
  const data = typeof text === "string" ? JSON.parse(text) : rpc?.result ?? {};
  const members = Array.isArray(data) ? data : Array.isArray(data.rows) ? data.rows : Array.isArray(data.members) ? data.members : Array.isArray(data.items) ? data.items : null;
  if (!members) throw new Error("Unrecognized /members response; refusing to infer roster status");
  return members as Array<Record<string, unknown>>;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);
  if (req.headers.get("origin") !== ORIGIN) return json({ error: "Origin not allowed" }, 403);
  const externalId = new URL(req.url).searchParams.get("external_id")?.trim() ?? "";
  if (!/^byp_[0-9a-f-]{36}$/i.test(externalId)) return json({ error: "Invalid external_id" }, 400);
  const { data: row, error } = await DB.from("onboarding_fieldmotion").select("external_id,email,nombre,estado,invite_url").eq("external_id", externalId).maybeSingle();
  if (error) return json({ error: "Database error" }, 500);
  if (!row) return json({ error: "Not found" }, 404);
  if (row.estado === "en_roster") return json({ external_id: row.external_id, estado: row.estado, en_roster: true, invite_url: row.invite_url ?? undefined, checked_at: new Date().toISOString() });
  try {
    const normalizedEmail = String(row.email).trim().toLowerCase();
    const members = await readMembers();
    // Exact normalized email only. Do not equate Gmail dots/+ aliases: Field Motion
    // account identity and explicit invitation acceptance must not be misattributed.
    const member = members.find((m) => typeof m.email === "string" && m.email.trim().toLowerCase() === normalizedEmail);
    const status = String(member?.status ?? member?.state ?? "").trim().toLowerCase();
    const onRoster = Boolean(member && (
      member.on_roster === true || ["active", "member", "worker", "owner"].includes(status)
    ));
    if (onRoster) {
      const { error: updateError } = await DB.from("onboarding_fieldmotion").update({ estado: "en_roster", updated_at: new Date().toISOString(), last_error: null }).eq("external_id", externalId);
      if (updateError) throw new Error("Could not persist roster status");
      // Do not overwrite an existing name/email mapping in Podio; an admin can
      // resolve collisions separately. New alias is inserted only when absent.
      await DB.from("eod_agent_aliases").upsert({ minute_email: normalizedEmail, podio_agent: row.nombre, note: "Field Motion onboarding" }, { onConflict: "minute_email", ignoreDuplicates: true });
    }
    return json({ external_id: row.external_id, estado: onRoster ? "en_roster" : row.estado, en_roster: onRoster, invite_url: row.invite_url ?? undefined, fieldmotion_status: status || null, checked_at: new Date().toISOString() });
  } catch {
    return json({ external_id: row.external_id, estado: row.estado, en_roster: false, invite_url: row.invite_url ?? undefined, retry: true, message: "No pudimos consultar Field Motion en este momento." }, 200);
  }
});
