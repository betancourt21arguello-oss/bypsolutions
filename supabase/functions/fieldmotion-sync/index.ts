// ============================================================================
// fieldmotion-sync · sincroniza horas de FieldMotion (MCP admin) a Supabase
// ----------------------------------------------------------------------------
// Corre cada hora via pg_cron (migración 20261218000000_fieldmotion_mcp.sql).
// Usa el MCP oficial de FieldMotion con OAuth (refresh token guardado en los
// secretos de Supabase) y SOLO llama a la herramienta de lectura `read`.
// No scrapea, no automatiza, no escribe en FieldMotion.
//
// Escribe snapshots diarios por email y fecha America/Caracas en
// public.equipo_fieldmotion:
//   - approved_hours / approved_seconds: grabaciones review_status=approved
//   - pending_hours / pending_seconds: pending + flagged
//   - rejected_hours / rejected_seconds: rejected
//
// Modos:
//   - Cron horario (sin `days`): consulta `/recordings?period=30` (ventana
//     móvil de 30 días, 1 request paginado) y rehace los días completos.
//   - Backfill manual (body.days = 1..180): consulta día UTC por día con
//     reintentos; útil una sola vez para cargar historial.
//
// Secretos de la Edge Function:
//   FIELD_MOTION_MCP_CLIENT_ID      client_id OAuth del MCP
//   FIELD_MOTION_MCP_REFRESH_TOKEN  refresh token OAuth del MCP
//   FIELD_MOTION_VENDOR_ID          workspace id de ByP Solutions BPO
//   FIELD_MOTION_SYNC_SECRET        mismo valor que el vault fieldmotion_sync_secret
//   SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY (los inyecta Supabase)
// ============================================================================

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-sync-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const FM_MCP_URL = "https://admin.fieldmotion.ai/mcp";
const FM_TOKEN_URL = "https://admin.fieldmotion.ai/mcp/token";

const CLIENT_ID = Deno.env.get("FIELD_MOTION_MCP_CLIENT_ID") || "";
const REFRESH_TOKEN = Deno.env.get("FIELD_MOTION_MCP_REFRESH_TOKEN") || "";
const VENDOR_ID =
  Deno.env.get("FIELD_MOTION_VENDOR_ID") || "eb10f3d5-0971-4e34-9ef4-76f54547d65b";
const SYNC_SECRET = Deno.env.get("FIELD_MOTION_SYNC_SECRET") || "";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

const db = createClient(SUPABASE_URL, SERVICE_ROLE, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const numero = (v: unknown): number => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
};

const round = (n: number, digits: number): number => {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
};

/** Fecha 'YYYY-MM-DD' en America/Caracas. */
function fechaCaracas(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Caracas",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function fechaCaracasDesdeIso(iso: unknown): string | null {
  if (!iso) return null;
  const d = new Date(String(iso));
  if (Number.isNaN(d.getTime())) return null;
  return fechaCaracas(d);
}

function sumarDias(ymd: string, dias: number): string {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

async function fetchTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// OAuth MCP (refresh token -> access token de 1 h)
// ---------------------------------------------------------------------------
async function obtenerAccessToken(): Promise<string> {
  if (!CLIENT_ID || !REFRESH_TOKEN) {
    throw new Error("Faltan FIELD_MOTION_MCP_CLIENT_ID / FIELD_MOTION_MCP_REFRESH_TOKEN");
  }
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: REFRESH_TOKEN,
    client_id: CLIENT_ID,
  });
  const res = await fetchTimeout(
    FM_TOKEN_URL,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body,
    },
    20000
  );
  const text = await res.text();
  if (!res.ok) throw new Error(`MCP token HTTP ${res.status}: ${text.slice(0, 200)}`);
  const data = JSON.parse(text);
  if (!data?.access_token) throw new Error("MCP token sin access_token");
  return String(data.access_token);
}

interface McpAuth {
  token: string;
}

function parseMcpBody(text: string): any {
  try {
    return JSON.parse(text);
  } catch {
    // Streamable HTTP puede responder SSE con lineas "data: {...}".
    const lineas = text
      .split(/\r?\n/)
      .filter((l) => l.startsWith("data:"))
      .map((l) => l.slice(5).trim())
      .filter(Boolean);
    if (lineas.length) {
      try {
        return JSON.parse(lineas[lineas.length - 1]);
      } catch {
        /* fallthrough */
      }
    }
    throw new Error(`Respuesta MCP no JSON: ${text.slice(0, 200)}`);
  }
}

async function mcpReadOnce(
  auth: McpAuth,
  path: string,
  query: Record<string, unknown>
): Promise<any> {
  const call = async (token: string) => {
    return await fetchTimeout(
      FM_MCP_URL,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: "read", arguments: { path, query } },
        }),
      },
      30000
    );
  };

  let res = await call(auth.token);
  if (res.status === 401) {
    auth.token = await obtenerAccessToken();
    res = await call(auth.token);
  }
  const text = await res.text();
  if (!res.ok) throw new Error(`MCP read ${path} HTTP ${res.status}: ${text.slice(0, 200)}`);
  const data = parseMcpBody(text);
  if (data?.error) throw new Error(`MCP error: ${JSON.stringify(data.error).slice(0, 200)}`);
  if (data?.result?.isError) {
    throw new Error(
      `MCP tool error: ${String(data.result?.content?.[0]?.text || "").slice(0, 200)}`
    );
  }
  const content = data?.result?.content?.[0]?.text;
  if (!content) throw new Error("MCP sin contenido");
  try {
    return JSON.parse(content);
  } catch {
    return content;
  }
}

/** Reintenta lecturas MCP: el servidor devuelve a veces 503 "service is busy" o 500. */
async function mcpRead(
  auth: McpAuth,
  path: string,
  query: Record<string, unknown>,
  intentos = 4
): Promise<any> {
  let ultimo: unknown;
  for (let i = 0; i < intentos; i++) {
    try {
      return await mcpReadOnce(auth, path, query);
    } catch (e) {
      ultimo = e;
      if (i < intentos - 1) await sleep(700 * (i + 1) * (i + 1));
    }
  }
  throw ultimo instanceof Error ? ultimo : new Error(String(ultimo));
}

async function fetchAllPages(
  auth: McpAuth,
  baseQuery: Record<string, unknown>
): Promise<any[]> {
  const rows: any[] = [];
  let offset = 0;
  const limit = 100;
  for (let page = 0; page < 500; page++) {
    const data = await mcpRead(auth, "/recordings", {
      ...baseQuery,
      limit,
      offset,
      sort: "submitted",
      direction: "asc",
      total: "1",
    });
    const batch = Array.isArray(data?.rows) ? data.rows : [];
    rows.push(...batch);
    if (!data?.hasMore || batch.length === 0) break;
    offset += batch.length;
  }
  return rows;
}

const fetchRecordingsPeriod = (auth: McpAuth, period: string) =>
  fetchAllPages(auth, { vendor: VENDOR_ID, period });

const fetchRecordingsDay = (auth: McpAuth, day: string) =>
  fetchAllPages(auth, { vendor: VENDOR_ID, day });

async function conLimite<T>(
  items: T[],
  limite: number,
  fn: (item: T) => Promise<void>
): Promise<void> {
  let i = 0;
  const workers = Array.from({ length: Math.min(limite, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      await fn(items[idx]);
    }
  });
  await Promise.all(workers);
}

interface Bucket {
  email: string;
  nombre: string | null;
  fecha: string;
  approved_seconds: number;
  pending_seconds: number;
  rejected_seconds: number;
  approved_count: number;
  pending_count: number;
  rejected_count: number;
  total_recordings: number;
}

function agregarFilas(
  buckets: Map<string, Bucket>,
  rows: any[],
  start: string,
  end: string
) {
  for (const row of rows) {
    const email = String(row?.email || "").trim().toLowerCase();
    if (!email) continue;
    const fecha = fechaCaracasDesdeIso(row?.submitted_at);
    if (!fecha || fecha < start || fecha > end) continue;
    const status = String(row?.review_status || "").toLowerCase();
    const sec = Math.max(0, numero(row?.duration_seconds));
    const key = `${email}|${fecha}`;
    let b = buckets.get(key);
    if (!b) {
      b = {
        email,
        nombre: null,
        fecha,
        approved_seconds: 0,
        pending_seconds: 0,
        rejected_seconds: 0,
        approved_count: 0,
        pending_count: 0,
        rejected_count: 0,
        total_recordings: 0,
      };
      buckets.set(key, b);
    }
    if (!b.nombre && row?.display_name) b.nombre = String(row.display_name);
    b.total_recordings += 1;
    if (status === "approved") {
      b.approved_seconds += sec;
      b.approved_count += 1;
    } else if (status === "rejected") {
      b.rejected_seconds += sec;
      b.rejected_count += 1;
    } else {
      // pending y flagged: aun no aprobadas
      b.pending_seconds += sec;
      b.pending_count += 1;
    }
  }
}

async function guardarBuckets(buckets: Map<string, Bucket>, start: string, end: string) {
  const syncStartedAt = new Date().toISOString();
  const filas = [...buckets.values()].map((b) => ({
    email: b.email,
    nombre: b.nombre,
    fecha: b.fecha,
    approved_seconds: round(b.approved_seconds, 3),
    pending_seconds: round(b.pending_seconds, 3),
    rejected_seconds: round(b.rejected_seconds, 3),
    approved_hours: round(b.approved_seconds / 3600, 4),
    pending_hours: round(b.pending_seconds / 3600, 4),
    rejected_hours: round(b.rejected_seconds / 3600, 4),
    approved_count: b.approved_count,
    pending_count: b.pending_count,
    rejected_count: b.rejected_count,
    total_recordings: b.total_recordings,
    synced_at: syncStartedAt,
  }));

  let upserted = 0;
  for (let i = 0; i < filas.length; i += 500) {
    const lote = filas.slice(i, i + 500);
    const { error } = await db
      .from("equipo_fieldmotion")
      .upsert(lote, { onConflict: "email,fecha" });
    if (error) throw new Error(`upsert equipo_fieldmotion: ${error.message}`);
    upserted += lote.length;
  }

  // Podar filas del rango que ya no aparecen en el MCP (grabaciones borradas o
  // cambiadas de fecha). Las filas upserted llevan synced_at = syncStartedAt.
  const { error: pruneError, count: pruned } = await db
    .from("equipo_fieldmotion")
    .delete({ count: "exact" })
    .gte("fecha", start)
    .lte("fecha", end)
    .lt("synced_at", syncStartedAt);
  if (pruneError) throw new Error(`prune equipo_fieldmotion: ${pruneError.message}`);

  return { upserted, pruned: pruned ?? 0 };
}

/** Modo horario: una sola ventana móvil de 30 días. */
async function syncPeriod(auth: McpAuth) {
  const now = new Date();
  const hoy = fechaCaracas(now);
  // Ventana conservadora: el servidor entrega 30 días móviles; solo rehacemos
  // fechas Caracas completas (el día del borde podría venir parcial).
  const borde = fechaCaracas(new Date(now.getTime() - 29 * 86_400_000));
  let start = sumarDias(borde, 1);
  const end = hoy;
  if (start > end) start = end;

  let rows: any[];
  try {
    rows = await fetchRecordingsPeriod(auth, "30");
  } catch (e) {
    return json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 502);
  }

  const buckets = new Map<string, Bucket>();
  agregarFilas(buckets, rows, start, end);

  try {
    const saved = await guardarBuckets(buckets, start, end);
    return json({
      ok: true,
      source: "fieldmotion_mcp",
      mode: "period30",
      from: start,
      to: end,
      rows_fetched: rows.length,
      buckets: buckets.size,
      ...saved,
    });
  } catch (e) {
    return json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 500);
  }
}

/** Backfill manual: un GET por día UTC (fecha Caracas D abarca UTC D y D+1). */
async function syncDays(auth: McpAuth, daysRaw: number) {
  const days = Math.min(180, Math.max(1, Number.isFinite(daysRaw) ? Math.floor(daysRaw) : 31));
  const hoy = fechaCaracas();
  const start = sumarDias(hoy, -(days - 1));
  const end = hoy;

  const utcDays: string[] = [];
  for (let d = start; d <= sumarDias(end, 1); d = sumarDias(d, 1)) utcDays.push(d);

  const buckets = new Map<string, Bucket>();
  const errors: string[] = [];

  await conLimite(utcDays, 3, async (day) => {
    try {
      const rows = await fetchRecordingsDay(auth, day);
      agregarFilas(buckets, rows, start, end);
    } catch (e) {
      errors.push(`${day}: ${e instanceof Error ? e.message : String(e)}`);
    }
  });

  if (errors.length > 0) {
    // No escribir datos parciales: se conserva el snapshot anterior.
    return json({ ok: false, error: "fallo leyendo MCP", errors: errors.slice(0, 20) }, 502);
  }

  try {
    const saved = await guardarBuckets(buckets, start, end);
    return json({
      ok: true,
      source: "fieldmotion_mcp",
      mode: "days",
      days,
      from: start,
      to: end,
      days_queried: utcDays.length,
      buckets: buckets.size,
      ...saved,
    });
  } catch (e) {
    return json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 500);
  }
}

async function handleSync(body: any) {
  let auth: McpAuth;
  try {
    auth = { token: await obtenerAccessToken() };
  } catch (e) {
    return json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 502);
  }
  if (body?.days != null) return await syncDays(auth, Number(body.days));
  return await syncPeriod(auth);
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, error: "método no permitido" }, 405);

  const secret = req.headers.get("x-sync-secret") || "";
  if (!SYNC_SECRET || secret !== SYNC_SECRET) {
    return json({ ok: false, error: "no autorizado" }, 401);
  }

  try {
    const text = await req.text();
    const body = text ? JSON.parse(text) : {};
    const action = String(body?.action || "sync");
    if (action !== "sync") return json({ ok: false, error: "acción desconocida" }, 400);
    return await handleSync(body);
  } catch (e) {
    console.error("fieldmotion-sync error:", e);
    return json(
      { ok: false, error: e instanceof Error ? e.message : "error interno" },
      500
    );
  }
});
