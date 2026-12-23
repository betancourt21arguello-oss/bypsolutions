// ============================================================================
// fieldmotion-tasks · lista publica de tareas de Field Motion por entorno.
// Sin tarifas, comisiones ni IDs internos.
//
// GET /functions/v1/fieldmotion-tasks?type=residencial|comercial
//     (tambien acepta residential|commercial)
//
// Lee /workspace-pricing por el MCP oficial de Field Motion (mismo OAuth que
// fieldmotion-onboarding-start/-status: refresh token guardado en la BD via
// fieldmotion_mcp_get_secret / fieldmotion_mcp_set_secret). Una sola lectura
// trae las tareas de ambos entornos; se cachea 30 min por instancia para no
// pedir tokens en cada visita.
// ============================================================================

import { createClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const CLIENT_ID = Deno.env.get("FIELD_MOTION_MCP_CLIENT_ID") ?? "";
const REFRESH_TOKEN = Deno.env.get("FIELD_MOTION_MCP_REFRESH_TOKEN") ?? "";
const VENDOR_ID = Deno.env.get("FIELD_MOTION_VENDOR_ID") ?? "";
const ORIGIN = Deno.env.get("ONBOARDING_ALLOWED_ORIGIN") ?? "https://bypsolutionsbpo.com";
const TOKEN_URL = "https://admin.fieldmotion.ai/mcp/token";
const MCP_URL = "https://admin.fieldmotion.ai/mcp";
const COUNTRY = "VE";
const TTL_MS = 30 * 60_000;

type WorkType = "residential" | "commercial";
const TYPE_ALIASES: Record<string, WorkType> = {
  residential: "residential",
  residencial: "residential",
  commercial: "commercial",
  comercial: "commercial",
};

type PublicTask = { id: string; name: string; description: string; category: string };
type CachedTask = PublicTask & { workType: string };

const headers = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info",
  "Access-Control-Max-Age": "86400",
  Vary: "Origin",
};
const json = (value: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(value), { status, headers: { ...headers, "Content-Type": "application/json", ...extra } });

// Cliente perezoso: si falta configuracion, el preflight OPTIONS sigue respondiendo.
let dbSingleton: ReturnType<typeof createClient> | null = null;
const db = () => (dbSingleton ??= createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } }));

async function getRefreshToken(): Promise<string> {
  const { data, error } = await db().rpc("fieldmotion_mcp_get_secret");
  if (!error && typeof data === "string" && data) return data;
  return REFRESH_TOKEN;
}

async function saveRefreshToken(token: string) {
  if (!token || token === REFRESH_TOKEN) return;
  const { error } = await db().rpc("fieldmotion_mcp_set_secret", { p_secret: token });
  if (error) console.error("No se pudo guardar el refresh token del MCP:", error.message);
}

async function readWorkspacePricing(): Promise<any> {
  const currentRefresh = await getRefreshToken();
  const tokenRes = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", client_id: CLIENT_ID, refresh_token: currentRefresh }),
  });
  if (!tokenRes.ok) throw new Error(`OAuth refresh failed (${tokenRes.status})`);
  const tokenData = await tokenRes.json();
  if (tokenData.refresh_token && tokenData.refresh_token !== currentRefresh) await saveRefreshToken(tokenData.refresh_token);

  const res = await fetch(MCP_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${tokenData.access_token}`,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: crypto.randomUUID(),
      method: "tools/call",
      params: { name: "read", arguments: { path: "/workspace-pricing", query: { vendor: VENDOR_ID, country: COUNTRY } } },
    }),
  });
  if (!res.ok) throw new Error(`MCP /workspace-pricing failed (${res.status})`);
  const rpc: any = await res.json();
  if (rpc?.error || rpc?.result?.isError) throw new Error(String(rpc?.error?.message ?? rpc?.result?.content?.[0]?.text ?? "MCP read failed"));
  const text = rpc?.result?.content?.find((x: any) => x?.type === "text")?.text;
  if (typeof text !== "string") throw new Error("MCP /workspace-pricing sin contenido");
  return JSON.parse(text);
}

let cache: { at: number; tasks: CachedTask[] } | null = null;
let inflight: Promise<CachedTask[]> | null = null;

async function loadAllTasks(): Promise<CachedTask[]> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.tasks;
  if (!inflight) {
    inflight = readWorkspacePricing()
      .then((data) => {
        const raw: any[] = Array.isArray(data?.tasks) ? data.tasks : [];
        const tasks = raw
          .filter((t) => t && typeof t.name === "string" && !String(t.id ?? "").startsWith("capture:"))
          .map((t) => ({
            id: String(t.task_id ?? t.id),
            name: String(t.name),
            description: String(t.description ?? ""),
            category: String(t.category ?? ""),
            workType: String(t.workType ?? "").toLowerCase(),
          }));
        cache = { at: Date.now(), tasks };
        return tasks;
      })
      .finally(() => { inflight = null; });
  }
  try {
    return await inflight;
  } catch (err) {
    // Si Field Motion falla, se sirve la ultima lista buena (aunque este vencida).
    if (cache) return cache.tasks;
    throw err;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  if (!SUPABASE_URL || !SERVICE_KEY || !CLIENT_ID || !VENDOR_ID) return json({ error: "tasks_not_configured" }, 503);

  const rawType = (new URL(req.url).searchParams.get("type") ?? "residential").trim().toLowerCase();
  const type = TYPE_ALIASES[rawType];
  if (!type) return json({ error: "invalid_type" }, 400);

  try {
    const tasks: PublicTask[] = (await loadAllTasks())
      .filter((t) => t.workType === type)
      .map(({ id, name, description, category }) => ({ id, name, description, category }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return json({ tasks }, 200, { "Cache-Control": "public, max-age=300" });
  } catch (err) {
    console.error("fieldmotion-tasks:", err instanceof Error ? err.message : err);
    return json({ error: "tasks_unavailable" }, 502);
  }
});
