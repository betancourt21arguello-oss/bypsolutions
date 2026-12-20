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

function rowsFromMcp(data: any): Array<Record<string, unknown>> | null {
  const rows = Array.isArray(data) ? data : Array.isArray(data?.rows) ? data.rows
    : Array.isArray(data?.members) ? data.members : Array.isArray(data?.invitations) ? data.invitations
      : Array.isArray(data?.items) ? data.items : Array.isArray(data?.data) ? data.data : null;
  return rows as Array<Record<string, unknown>> | null;
}

function emailFromMcp(item: Record<string, unknown>): string {
  return String(item.email ?? item.email_address ?? item.emailAddress ?? item.invitee_email ?? item.inviteeEmail ?? item.recipient_email ?? item.recipientEmail ?? "").trim().toLowerCase();
}

function invitedValueFromMcp(data: any, email: string, invitationId: string | null, responseFilteredToEmail = false): unknown {
  const topRows = rowsFromMcp(data);
  // A single row without email is attributable when the MCP request itself was
  // filtered by the exact email (or when the row is already matched by email).
  // Preserve exact email/id matching whenever a response contains multiple rows.
  const allowSingleUnidentified = topRows ? topRows.length === 1 : responseFilteredToEmail;
  const pending: unknown[] = topRows ? [...topRows] : data && typeof data === "object" ? [data] : [];
  const seen = new Set<object>();
  let singleUnidentified: unknown = undefined;
  while (pending.length) {
    const value = pending.shift();
    if (!value || typeof value !== "object" || seen.has(value as object)) continue;
    seen.add(value as object);
    if (Array.isArray(value)) {
      pending.push(...value);
      continue;
    }
    const item = value as Record<string, unknown>;
    const itemEmail = emailFromMcp(item);
    const itemId = String(item.id ?? item.invitation_id ?? item.invitationId ?? "");
    if (Object.prototype.hasOwnProperty.call(item, "invited")) {
      if ((itemEmail && itemEmail === email) || (invitationId && itemId === invitationId)) return item.invited;
      if (allowSingleUnidentified && !itemEmail && singleUnidentified === undefined) singleUnidentified = item.invited;
    }
    pending.push(...Object.values(item));
  }
  return singleUnidentified;
}

async function readMcpResource(accessToken: string, path: string, query: Record<string, string>) {
  const response = await fetch(MCP_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: crypto.randomUUID(), method: "tools/call", params: { name: "read", arguments: { path, query } } }),
  });
  if (!response.ok) throw new Error(`MCP ${path} failed (${response.status})`);
  const rpc: any = await response.json();
  if (rpc?.error || rpc?.result?.isError) throw new Error(String(rpc?.error?.message ?? rpc?.result?.content?.[0]?.text ?? `MCP ${path} read failed`));
  const text = rpc?.result?.content?.find((x: any) => x?.type === "text")?.text;
  if (typeof text === "string") {
    try { return JSON.parse(text); } catch { throw new Error(`MCP ${path} returned invalid JSON`); }
  }
  return rpc?.result ?? {};
}

async function readFieldMotion(email: string) {
  const currentRefresh = await getRefreshToken();
  const tokenRes = await fetch(TOKEN_URL, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "refresh_token", client_id: CLIENT_ID, refresh_token: currentRefresh }) });
  if (!tokenRes.ok) throw new Error(`OAuth refresh failed (${tokenRes.status})`);
  const tokenData = await tokenRes.json();
  if (tokenData.refresh_token && tokenData.refresh_token !== currentRefresh) await saveRefreshToken(tokenData.refresh_token);

  // Invitation state may change before Field Motion publishes a roster member.
  // Read invitations first-class, but retain /members as the definitive roster check.
  const [invitationResult, memberResult] = await Promise.allSettled([
    // Filter this read to the current person so single-record MCP responses that
    // only expose `{ invited: 0 }` can be safely attributed to the pending form.
    readMcpResource(String(tokenData.access_token), "/invitations", { vendor: VENDOR_ID, email }),
    readMcpResource(String(tokenData.access_token), "/members", { vendor: VENDOR_ID }),
  ]);
  if (memberResult.status === "rejected") throw memberResult.reason;
  const members = rowsFromMcp(memberResult.value);
  if (!members) throw new Error("Unrecognized /members response; refusing to infer roster status");
  const invitationRead = invitationResult.status === "fulfilled";
  const invitationData = invitationRead ? invitationResult.value : null;
  if (invitationResult.status === "rejected") {
    console.warn("[fieldmotion-onboarding-status] filtered invitation lookup unavailable:", invitationResult.reason instanceof Error ? invitationResult.reason.message : "unknown error");
  }
  const invitations = invitationData ? rowsFromMcp(invitationData) ?? [] : [];
  return { members, invitations, invitationData, invitationRead };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);
  if (req.headers.get("origin") !== ORIGIN) return json({ error: "Origin not allowed" }, 403);
  const externalId = new URL(req.url).searchParams.get("external_id")?.trim() ?? "";
  if (!/^byp_[0-9a-f-]{36}$/i.test(externalId)) return json({ error: "Invalid external_id" }, 400);
  const { data: row, error } = await DB.from("onboarding_fieldmotion").select("external_id,email,nombre,estado,invite_url,invitation_id").eq("external_id", externalId).maybeSingle();
  if (error) return json({ error: "Database error" }, 500);
  if (!row) return json({ error: "Not found" }, 404);
  if (row.estado === "en_roster") return json({ external_id: row.external_id, estado: row.estado, en_roster: true, invite_url: row.invite_url ?? undefined, invited: 0, invite_complete: true, invitation_status: "en_roster", checked_at: new Date().toISOString() });
  try {
    const normalizedEmail = String(row.email).trim().toLowerCase();
    const { members, invitations, invitationData, invitationRead } = await readFieldMotion(normalizedEmail);
    // Match the invitation by stable id when available, then by exact normalized
    // email. Never infer roster membership from invitation state alone.
    const invitation = invitations.find((item) => {
      const id = String(item.id ?? item.invitation_id ?? item.invitationId ?? "");
      const email = emailFromMcp(item);
      return (row.invitation_id && id === String(row.invitation_id)) || email === normalizedEmail;
    });
    // Exact normalized email only. Do not equate Gmail dots/+ aliases: Field Motion
    // account identity and explicit invitation acceptance must not be misattributed.
    const member = members.find((m) => emailFromMcp(m) === normalizedEmail);
    const memberStatus = String(member?.status ?? member?.state ?? "").trim().toLowerCase();
    const nestedInvitation = (member?.invitation ?? member?.invite ?? {}) as Record<string, unknown>;
    const invitationStatus = String(
      invitation?.status ?? invitation?.state ?? invitation?.invitation_status ?? invitation?.invite_status ?? invitation?.acceptance_status ?? invitation?.stage ??
      member?.invitation_status ?? member?.invite_status ?? nestedInvitation.status ?? nestedInvitation.state ?? ""
    ).trim().toLowerCase();
    const invitedFromInvitation = invitationData ? invitedValueFromMcp(invitationData, normalizedEmail, row.invitation_id ?? null, true) : undefined;
    // `member` is already matched by exact normalized email above, so fields
    // nested under its Field Motion id are safe to read even if the nested
    // response omits the email property.
    const invitedFromMember = member ? invitedValueFromMcp(member, normalizedEmail, null, true) : undefined;
    const invited = invitedFromInvitation ?? invitedFromMember ?? invitation?.invited ?? member?.invited ?? nestedInvitation.invited ?? null;
    const inviteComplete = invited === 0 || (typeof invited === "string" && invited.trim() === "0");
    const onRoster = Boolean(member && (
      member.on_roster === true || ["active", "member", "worker", "owner"].includes(memberStatus)
    ));
    if (onRoster) {
      const { error: updateError } = await DB.from("onboarding_fieldmotion").update({ estado: "en_roster", updated_at: new Date().toISOString(), last_error: null }).eq("external_id", externalId);
      if (updateError) throw new Error("Could not persist roster status");
      // Do not overwrite an existing name/email mapping in Podio; an admin can
      // resolve collisions separately. New alias is inserted only when absent.
      await DB.from("eod_agent_aliases").upsert({ minute_email: normalizedEmail, podio_agent: row.nombre, note: "Field Motion onboarding" }, { onConflict: "minute_email", ignoreDuplicates: true });
    }
    return json({
      external_id: row.external_id,
      estado: onRoster ? "en_roster" : row.estado,
      en_roster: onRoster,
      invite_url: row.invite_url ?? undefined,
      invited,
      invite_complete: inviteComplete,
      invitation_lookup: invited !== null && invited !== undefined ? "found" : invitationRead ? "no_invited_value" : "unavailable",
      invitation_status: invitationStatus || null,
      fieldmotion_status: memberStatus || null,
      checked_at: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[fieldmotion-onboarding-status] check failed:", error instanceof Error ? error.message : "unknown error");
    return json({ external_id: row.external_id, estado: row.estado, en_roster: false, invite_url: row.invite_url ?? undefined, retry: true, message: "No pudimos consultar Field Motion en este momento." }, 200);
  }
});
