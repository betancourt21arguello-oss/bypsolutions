// ============================================================================
// ttai-new-codes-sync · baja las sesiones de TTAI "New Codes" a Supabase.
//
// POR QUE UNA EDGE FUNCTION
//   La API de Train Them AI (partners.trainthemai.com) se autentica con la
//   clave de partner TTAI_API_KEY, que da acceso a TODAS las sesiones. Esa
//   clave no puede vivir en el bundle del podio. Esta función la usa desde
//   los secretos de Supabase y deja el dato en public.ttai_new_codes_sessions.
//
// SIN DEPENDENCIAS EXTERNAS
//   Va con Deno.serve + fetch nativo contra PostgREST (SUPABASE_URL +
//   SUPABASE_SERVICE_ROLE_KEY). No importa deno.land ni esm.sh: el deploy por
//   consola/API sin bundler no debe depender de descargar módulos al arrancar.
//
// ACCION
//   sync · tarea programada (pg_cron horario, ver migración 20261215120000).
//          Exige el header x-sync-secret === TTAI_SYNC_SECRET.
//
// DATOS
//   GET /api/v1/partner/new-codes/sessions?limit=500&offset=N&status=accepted|pending
//     → { total, next_offset, totals, sessions: [ { id, organization,
//         collector, invite_code, task, workplace, recorded_date,
//         uploaded_date, recorded_at, hours, status, rate_usd, amount_usd,
//         flag, accepted_at } ] }
//   `hours` es la duración de la sesión; una sesión pending puede pasar a
//   accepted en un sync posterior (accepted crece intraday), así que se hace
//   upsert por `id` cada vez y se refresca status/hours/accepted_at.
//   Las cuentas `deleted_*@anonymized.internal` se ignoran.
// ============================================================================

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-sync-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const TTAI_BASE_URL = (Deno.env.get("TTAI_BASE_URL") || "https://partners.trainthemai.com").replace(/\/+$/, "");
const TTAI_API_KEY = Deno.env.get("TTAI_API_KEY") || "";
const TTAI_SYNC_SECRET = Deno.env.get("TTAI_SYNC_SECRET") || "";

const SUPABASE_URL = (Deno.env.get("SUPABASE_URL") || "").replace(/\/+$/, "");
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

/** Cabeceras de service_role para PostgREST. */
const restHeaders = (extra: Record<string, string> = {}) => ({
  apikey: SERVICE_ROLE,
  Authorization: `Bearer ${SERVICE_ROLE}`,
  "Content-Type": "application/json",
  ...extra,
});

interface TtaiResult {
  ok: boolean;
  status: number;
  body: any;
  networkError?: boolean;
}

async function ttai(path: string): Promise<TtaiResult> {
  if (!TTAI_API_KEY) {
    return { ok: false, status: 0, body: { error: "TTAI_API_KEY no configurada" } };
  }
  try {
    const res = await fetch(`${TTAI_BASE_URL}${path}`, {
      headers: {
        Authorization: `Bearer ${TTAI_API_KEY}`,
        "Content-Type": "application/json",
      },
    });
    const text = await res.text();
    let body: any = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = { raw: text };
    }
    return { ok: res.ok, status: res.status, body };
  } catch (e) {
    return {
      ok: false,
      status: 0,
      body: { error: e instanceof Error ? e.message : String(e) },
      networkError: true,
    };
  }
}

const numero = (v: unknown): number => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
};

const fecha = (v: unknown): string | null => {
  const s = String(v ?? "").trim();
  if (!s) return null;
  return s.slice(0, 10);
};

/** Fecha/hora ISO o null (los timestamptz los acepta Postgres tal cual). */
const iso = (v: unknown): string | null => {
  const s = String(v ?? "").trim();
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

function esCuentaAnonima(collector: string): boolean {
  const c = collector.trim().toLowerCase();
  return c.startsWith("deleted_") && c.endsWith("@anonymized.internal");
}

/** Todas las páginas de un status (accepted | pending). */
async function fetchSesiones(status: "accepted" | "pending"): Promise<any[]> {
  const pageSize = 500;
  let offset = 0;
  const todas: any[] = [];
  for (let guard = 0; guard < 50; guard++) {
    const r = await ttai(
      `/api/v1/partner/new-codes/sessions?limit=${pageSize}&offset=${offset}&status=${status}`
    );
    if (!r.ok) {
      throw new Error(`new-codes/sessions (${status}) HTTP ${r.status}: ${JSON.stringify(r.body).slice(0, 300)}`);
    }
    const page = Array.isArray(r.body?.sessions) ? r.body.sessions : [];
    todas.push(...page);
    const next = r.body?.next_offset;
    if (page.length === 0) break;
    if (next == null || Number(next) <= offset) break;
    offset = Number(next);
  }
  return todas;
}

/** Upsert por lotes en PostgREST (`on_conflict=<col>` + merge-duplicates). */
async function upsertPorLotes(
  tabla: string,
  filas: Record<string, unknown>[],
  onConflict: string
): Promise<{ ok: number; error: string | null }> {
  let ok = 0;
  for (let i = 0; i < filas.length; i += 500) {
    const lote = filas.slice(i, i + 500);
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/${tabla}?on_conflict=${encodeURIComponent(onConflict)}`,
      {
        method: "POST",
        headers: restHeaders({
          Prefer: "resolution=merge-duplicates,return=minimal",
        }),
        body: JSON.stringify(lote),
      }
    );
    if (!res.ok) {
      const text = await res.text();
      return { ok, error: `${tabla}: HTTP ${res.status} ${text.slice(0, 300)}` };
    }
    ok += lote.length;
  }
  return { ok, error: null };
}

/** Borra las filas de la tabla cuyo synced_at sea anterior al inicio del sync. */
async function podarAnteriores(
  tabla: string,
  syncStartedAt: string
): Promise<{ podadas: number; error: string | null }> {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/${tabla}?synced_at=lt.${encodeURIComponent(syncStartedAt)}&select=id`,
    {
      method: "DELETE",
      headers: restHeaders({ Prefer: "return=representation" }),
    }
  );
  if (!res.ok) {
    const text = await res.text();
    return { podadas: 0, error: `${tabla} prune: HTTP ${res.status} ${text.slice(0, 300)}` };
  }
  const text = await res.text();
  let borradas: any = null;
  try {
    borradas = text ? JSON.parse(text) : null;
  } catch {
    borradas = null;
  }
  return { podadas: Array.isArray(borradas) ? borradas.length : 0, error: null };
}

async function handleSync(req: Request) {
  if (!TTAI_SYNC_SECRET) {
    return json({ ok: false, error: "TTAI_SYNC_SECRET no configurada" }, 500);
  }
  const secret = req.headers.get("x-sync-secret") || "";
  if (secret !== TTAI_SYNC_SECRET) {
    return json({ ok: false, error: "no autorizado" }, 401);
  }
  if (!SUPABASE_URL || !SERVICE_ROLE) {
    return json({ ok: false, error: "SUPABASE_URL / SERVICE_ROLE_KEY no configuradas" }, 500);
  }

  let aceptadas: any[];
  let pendientes: any[];
  try {
    [aceptadas, pendientes] = await Promise.all([
      fetchSesiones("accepted"),
      fetchSesiones("pending"),
    ]);
  } catch (e) {
    return json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 502);
  }

  const syncStartedAt = new Date().toISOString();
  const filas = new Map<string, Record<string, unknown>>();
  let ignoradas = 0;

  for (const s of [...aceptadas, ...pendientes]) {
    const id = String(s?.id || "").trim();
    if (!id) continue;
    const collector = String(s?.collector || "").trim().toLowerCase();
    if (!collector || esCuentaAnonima(collector)) {
      ignoradas++;
      continue;
    }
    const status = String(s?.status || (s?.accepted_at ? "accepted" : "pending")).toLowerCase();
    // Solo accepted/pending viajan; si la API devolviera otro status, se
    // guarda igual salvo que el CHECK de la tabla lo rechace → se normaliza.
    const statusNorm = status === "accepted" || status === "pending" ? status : "pending";
    filas.set(id, {
      id,
      status: statusNorm,
      hours: numero(s?.hours),
      accepted_at: iso(s?.accepted_at),
      collector,
      collector_norm: collector,
      organization: s?.organization ?? null,
      workplace: s?.workplace ?? null,
      task: s?.task ?? null,
      invite_code: s?.invite_code ?? null,
      recorded_date: fecha(s?.recorded_date),
      uploaded_date: fecha(s?.uploaded_date),
      recorded_at: iso(s?.recorded_at),
      rate_usd: s?.rate_usd != null ? numero(s.rate_usd) : null,
      amount_usd: s?.amount_usd != null ? numero(s.amount_usd) : null,
      flag: s?.flag ?? null,
      raw: s ?? null,
      synced_at: syncStartedAt,
    });
  }

  const errores: string[] = [];
  const res = await upsertPorLotes(
    "ttai_new_codes_sessions",
    [...filas.values()],
    "id"
  );
  if (res.error) errores.push(res.error);

  let podadas = 0;
  if (!res.error) {
    // Poda: filas que ya no vinieron en este sync (sesiones borradas, o que
    // salieron de accepted/pending).
    const poda = await podarAnteriores("ttai_new_codes_sessions", syncStartedAt);
    if (poda.error) errores.push(poda.error);
    else podadas = poda.podadas;
  }

  const byStatus = [...filas.values()].reduce(
    (acc: Record<string, { n: number; horas: number }>, f) => {
      const k = String(f.status);
      if (!acc[k]) acc[k] = { n: 0, horas: 0 };
      acc[k].n++;
      acc[k].horas += numero(f.hours);
      return acc;
    },
    {}
  );

  return json({
    ok: !res.error,
    total: filas.size,
    aceptadas: byStatus.accepted?.n ?? 0,
    aceptadas_horas: Math.round((byStatus.accepted?.horas ?? 0) * 10000) / 10000,
    pendientes: byStatus.pending?.n ?? 0,
    pendientes_horas: Math.round((byStatus.pending?.horas ?? 0) * 10000) / 10000,
    ignoradas_cuenta_anonima: ignoradas,
    upsert: res.ok,
    podadas,
    errors: errores.slice(0, 20),
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, error: "método no permitido" }, 405);

  try {
    const text = await req.text();
    const body = text ? JSON.parse(text) : {};
    const action = String(body?.action || "sync");
    if (action === "sync") return await handleSync(req);
    return json({ ok: false, error: "acción desconocida" }, 400);
  } catch (e) {
    console.error("ttai-new-codes-sync error:", e);
    return json(
      { ok: false, error: e instanceof Error ? e.message : "error interno" },
      500
    );
  }
});
