import { createClient } from "jsr:@supabase/supabase-js@2";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const CLIENT_ID = Deno.env.get("FIELD_MOTION_MCP_CLIENT_ID") ?? "";
const REFRESH_TOKEN = Deno.env.get("FIELD_MOTION_MCP_REFRESH_TOKEN") ?? "";
const VENDOR_ID = Deno.env.get("FIELD_MOTION_VENDOR_ID") ?? "";
const ORIGIN = Deno.env.get("ONBOARDING_ALLOWED_ORIGIN") ?? "https://bypsolutionsbpo.com";
const RATE_LIMIT_SALT = Deno.env.get("ONBOARDING_RATE_LIMIT_SALT") ?? "";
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
const encoder = new TextEncoder();
function decodeBase64url(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}
async function isValidStatusToken(token: string, externalId: string): Promise<boolean> {
  if (!RATE_LIMIT_SALT) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  try {
    const key = await crypto.subtle.importKey("raw", encoder.encode(RATE_LIMIT_SALT), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    const signature = decodeBase64url(parts[1]);
    const validSignature = await crypto.subtle.verify("HMAC", key, signature, encoder.encode(parts[0]));
    if (!validSignature) return false;
    const payload = JSON.parse(new TextDecoder().decode(decodeBase64url(parts[0])));
    return payload?.aud === "fieldmotion-onboarding-status" && payload?.external_id === externalId && Number(payload?.exp) > Math.floor(Date.now() / 1000);
  } catch { return false; }
}

function rowsFromMcp(data: any): Array<Record<string, unknown>> | null {
  const rows = Array.isArray(data) ? data : Array.isArray(data?.rows) ? data.rows
    : Array.isArray(data?.members) ? data.members : Array.isArray(data?.invitations) ? data.invitations
      : Array.isArray(data?.items) ? data.items : Array.isArray(data?.data) ? data.data : null;
  return rows as Array<Record<string, unknown>> | null;
}

function emailFromMcp(item: Record<string, unknown>): string {
  return String(item.email ?? item.email_address ?? item.emailAddress ?? item.invitee_email ?? item.inviteeEmail ?? item.recipient_email ?? item.recipientEmail ?? "").trim().toLowerCase();
}

function isOnRoster(member: Record<string, unknown> | null, status: string): boolean {
  if (!member) return false;
  const flag = member.on_roster;
  if (flag !== undefined && flag !== null) {
    return flag === true || flag === 1 || String(flag).trim() === "1" || String(flag).trim().toLowerCase() === "true";
  }
  // `worker` is a role, not evidence of roster membership. Only use an
  // explicit active/member status as a fallback when on_roster is absent.
  return ["active", "member", "owner"].includes(status);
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

function searchMemberForEmail(data: any, email: string): Record<string, unknown> | null {
  const rows = rowsFromMcp(data);
  if (!rows) {
    if (data && typeof data === "object" && !Array.isArray(data)) {
      const item = data as Record<string, unknown>;
      const itemEmail = emailFromMcp(item);
      if (!itemEmail || itemEmail === email) return item;
    }
    return null;
  }
  // A single row without email is attributable because the MCP search was
  // filtered by the exact email. Multiple rows require an exact email match.
  if (rows.length === 1) {
    const itemEmail = emailFromMcp(rows[0]);
    return !itemEmail || itemEmail === email ? rows[0] : null;
  }
  return rows.find((item) => emailFromMcp(item) === email) ?? null;
}

async function readFieldMotion(email: string) {
  const currentRefresh = await getRefreshToken();
  const tokenRes = await fetch(TOKEN_URL, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "refresh_token", client_id: CLIENT_ID, refresh_token: currentRefresh }) });
  if (!tokenRes.ok) throw new Error(`OAuth refresh failed (${tokenRes.status})`);
  const tokenData = await tokenRes.json();
  if (tokenData.refresh_token && tokenData.refresh_token !== currentRefresh) await saveRefreshToken(tokenData.refresh_token);

  // Field Motion exposes invitation state on /members. The unfiltered list is
  // used for roster matching; the exact-email search returns the invitation row
  // for accounts whose /members row does not expose the email field.
  const [memberResult, searchResult] = await Promise.allSettled([
    readMcpResource(String(tokenData.access_token), "/members", { vendor: VENDOR_ID }),
    readMcpResource(String(tokenData.access_token), "/members", { vendor: VENDOR_ID, search: email }),
  ]);
  if (memberResult.status === "rejected") throw memberResult.reason;
  const members = rowsFromMcp(memberResult.value);
  if (!members) throw new Error("Unrecognized /members response; refusing to infer roster status");
  const searchRead = searchResult.status === "fulfilled";
  const searchData = searchRead ? searchResult.value : null;
  if (searchResult.status === "rejected") {
    console.warn("[fieldmotion-onboarding-status] filtered member lookup unavailable:", searchResult.reason instanceof Error ? searchResult.reason.message : "unknown error");
  }
  return { members, searchData, searchRead, accessToken: String(tokenData.access_token), memberData: memberResult.value };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);
  if (req.headers.get("origin") !== ORIGIN) return json({ error: "Origin not allowed" }, 403);
  const externalId = new URL(req.url).searchParams.get("external_id")?.trim() ?? "";
  if (!/^byp_[0-9a-f-]{36}$/i.test(externalId)) return json({ error: "Invalid request" }, 400);
  const statusToken = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!(await isValidStatusToken(statusToken, externalId))) return json({ error: "Verificación requerida para consultar este estado." }, 401);
  const { data: row, error } = await DB.from("onboarding_fieldmotion").select("external_id,email,nombre,estado,invite_url,invitation_id").eq("external_id", externalId).maybeSingle();
  if (error) return json({ error: "Database error" }, 500);
  if (!row) return json({ error: "Not found" }, 404);
  if (row.estado === "en_roster") return json({ external_id: row.external_id, estado: row.estado, en_roster: true, invite_url: row.invite_url ?? undefined, invited: 0, invite_complete: true, invitation_status: "en_roster", checked_at: new Date().toISOString() });
  try {
    const normalizedEmail = String(row.email).trim().toLowerCase();
    const { members, searchData, searchRead, accessToken, memberData } = await readFieldMotion(normalizedEmail);
    // Exact normalized email only. Do not equate Gmail dots/+ aliases: Field Motion
    // account identity and explicit invitation acceptance must not be misattributed.
    const member = members.find((m) => emailFromMcp(m) === normalizedEmail)
      ?? searchMemberForEmail(searchData, normalizedEmail);
    const memberStatus = String(member?.status ?? member?.state ?? "").trim().toLowerCase();
    const nestedInvitation = (member?.invitation ?? member?.invite ?? {}) as Record<string, unknown>;
    const invitationStatus = String(
      member?.invitation_status ?? member?.invite_status ?? nestedInvitation.status ?? nestedInvitation.state ?? ""
    ).trim().toLowerCase();
    const invitedFromSearch = searchData ? invitedValueFromMcp(searchData, normalizedEmail, row.invitation_id ?? null, true) : undefined;
    const invitedFromMember = member ? invitedValueFromMcp(member, normalizedEmail, null, true) : undefined;
    if (new URL(req.url).searchParams.get("debug") === "1") {
      const searchRows = rowsFromMcp(searchData);
      const variants: Array<{ name: string; path: string; query: Record<string, string> }> = [
        { name: "members_email", path: "/members", query: { vendor: VENDOR_ID, email: normalizedEmail } },
        { name: "members_q", path: "/members", query: { vendor: VENDOR_ID, q: normalizedEmail } },
        { name: "members_search_test1", path: "/members", query: { vendor: VENDOR_ID, search: "test1" } },
        { name: "invitations_email", path: "/invitations", query: { vendor: VENDOR_ID, email: normalizedEmail } },
        { name: "members_search_novendor", path: "/members", query: { search: normalizedEmail } },
        { name: "members_empty", path: "/members", query: {} },
        { name: "invitations_novendor", path: "/invitations", query: { email: normalizedEmail } },
        { name: "member_by_id", path: "/members/28fe53ae-a543-4277-ab78-8d75210ee3a7", query: { vendor: VENDOR_ID } },
        { name: "members_search_name", path: "/members", query: { vendor: VENDOR_ID, search: "Test one" } },
        { name: "members_search_display", path: "/members", query: { vendor: VENDOR_ID, search: "test1" } },
      ];
      const diag: Record<string, unknown> = {};
      for (const v of variants) {
        try {
          const d = await readMcpResource(accessToken, v.path, v.query);
          const rr = rowsFromMcp(d);
          diag[v.name] = {
            keys: d && typeof d === "object" ? Object.keys(d).slice(0, 15) : null,
            rows: rr ? rr.length : null,
            total: d && typeof d === "object" ? d.total ?? null : null,
            offset: d && typeof d === "object" ? d.offset ?? null : null,
            hasMore: d && typeof d === "object" ? d.hasMore ?? null : null,
            firstKeys: rr && rr[0] ? Object.keys(rr[0]).slice(0, 30) : null,
            firstInvited: rr && rr[0] ? rr[0].invited ?? null : null,
            firstOnRoster: rr && rr[0] ? rr[0].on_roster ?? null : null,
            firstHasEmail: rr && rr[0] ? Boolean(emailFromMcp(rr[0])) : null,
          };
        } catch (e) {
          diag[v.name] = { error: e instanceof Error ? e.message : String(e) };
        }
      }
      return json({
        debug: {
          vendorId: VENDOR_ID,
          memberEmails: members.map((m) => emailFromMcp(m)),
          searchRead,
          searchDataType: Array.isArray(searchData) ? "array" : typeof searchData,
          searchDataKeys: searchData && typeof searchData === "object" ? Object.keys(searchData).slice(0, 20) : null,
          searchRowsCount: searchRows ? searchRows.length : null,
          unfilteredTotal: memberData && typeof memberData === "object" ? memberData.total ?? null : null,
          unfilteredOffset: memberData && typeof memberData === "object" ? memberData.offset ?? null : null,
          unfilteredHasMore: memberData && typeof memberData === "object" ? memberData.hasMore ?? null : null,
          membersCount: members.length,
          memberMatchByEmail: members.some((m) => emailFromMcp(m) === normalizedEmail),
          memberMatchBySearch: Boolean(searchMemberForEmail(searchData, normalizedEmail)),
          invitedFromSearch: invitedFromSearch ?? null,
          invitedFromMember: invitedFromMember ?? null,
          variants: diag,
        },
      });
    }
    const invited = invitedFromSearch ?? invitedFromMember ?? member?.invited ?? nestedInvitation.invited ?? null;
    const inviteComplete = invited === 0 || (typeof invited === "string" && invited.trim() === "0");
    const onRoster = isOnRoster(member ?? null, memberStatus);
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
      invitation_lookup: invited !== null && invited !== undefined ? "found" : searchRead ? "no_invited_value" : "unavailable",
      invitation_status: invitationStatus || null,
      fieldmotion_status: memberStatus || null,
      checked_at: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[fieldmotion-onboarding-status] check failed:", error instanceof Error ? error.message : "unknown error");
    return json({ external_id: row.external_id, estado: row.estado, en_roster: false, invite_url: row.invite_url ?? undefined, retry: true, message: "No pudimos consultar Field Motion en este momento." }, 200);
  }
});
