// ============================================================================
// fieldmotion-tasks · lista publica de tareas de Field Motion por entorno.
// Sin tarifas, comisiones ni IDs internos. Cache separado por tipo.
//
// GET /functions/v1/fieldmotion-tasks?type=residential|commercial
// ============================================================================

import { getFieldMotionAccessToken } from "../_shared/fieldmotion.ts";

const VENDOR_ID =
  Deno.env.get("FIELDMOTION_VENDOR_ID") ?? "eb10f3d5-0971-4e34-9ef4-76f54547d65b";
const FM_BASE = "https://admin.fieldmotion.ai/api/vendor-portal";
const COUNTRY = "VE";
const ALLOWED_ORIGIN = Deno.env.get("ONBOARDING_ALLOWED_ORIGIN") ?? "https://bypsolutionsbpo.com";
const TTL_MS = 5 * 60_000;
const TYPES = ["residential", "commercial"] as const;
type WorkType = (typeof TYPES)[number];

type FmTask = {
  id: string;
  name: string;
  description?: string;
  category?: string;
  workType?: string;
};

export type PublicTask = {
  id: string;
  name: string;
  description: string;
  category: string;
};

// Caché separado por tipo: si no, la primera consulta llenaría la lista para ambos.
const cache = new Map<WorkType, { at: number; tasks: PublicTask[] }>();

async function loadTasks(type: WorkType): Promise<PublicTask[]> {
  const token = await getFieldMotionAccessToken();
  const url = new URL(`${FM_BASE}/workspace-pricing`);
  url.searchParams.set("country", COUNTRY);
  url.searchParams.set("vendor", VENDOR_ID);

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`fieldmotion ${res.status}`);

  const data = await res.json();
  const raw: FmTask[] = Array.isArray(data?.tasks) ? data.tasks : [];

  return raw
    .filter((t) => String(t.workType ?? "").toLowerCase() === type)
    .filter((t) => !String(t.id).startsWith("capture:"))
    .map((t) => ({
      id: t.id,
      name: t.name,
      description: t.description ?? "",
      category: t.category ?? "",
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function corsHeaders(): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    Vary: "Origin",
  };
}

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(), "Content-Type": "application/json", ...extra },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders() });
  if (req.method !== "GET") return json({ error: "method_not_allowed" }, 405);

  const type = (new URL(req.url).searchParams.get("type") ?? "residential").toLowerCase();
  if (!(TYPES as readonly string[]).includes(type)) return json({ error: "invalid_type" }, 400);
  const key = type as WorkType;

  try {
    const hit = cache.get(key);
    if (!hit || Date.now() - hit.at > TTL_MS) {
      cache.set(key, { at: Date.now(), tasks: await loadTasks(key) });
    }
    return json(
      { tasks: cache.get(key)!.tasks },
      200,
      { "Cache-Control": "public, max-age=300" },
    );
  } catch (err) {
    console.error("fieldmotion-tasks:", err);
    return json({ error: "tasks_unavailable" }, 502);
  }
});
