// ============================================================================
// tier2-partner · puente entre el formulario /aitrainer/registro y la API
// de Train Them AI (TTAI).
//
// POR QUE UNA EDGE FUNCTION Y NO EL NAVEGADOR
//   La API de TTAI se autentica con una clave de partner que da acceso a TODO
//   el roster y a las horas de todas las personas. Si la llamaramos desde el
//   formulario, la clave viajaria en el bundle y cualquiera podria leer el
//   roster completo. Aqui la clave vive en los secretos de Supabase.
//
// ACCIONES
//   check  · el candidato comprueba, antes de finalizar, si su email ya esta
//            en el roster. Se busca por el email GUARDADO en la fila, nunca
//            por uno que mande el cliente.
//   add    · agrega al contribuyente al roster cuando la solicitud quedo
//            completa. Idempotente: 409 duplicate se trata como exito.
//   sync   · tarea programada. Trae el roster paginado y las horas del mes de
//            cada contribuyente Tier 2. Solo se ejecuta con TTAI_SYNC_SECRET.
//
// SEGURIDAD
//   check/add validan `id + form_token` con service role. El email y el nombre
//   salen de la fila; jamas de lo que envie el cliente.
// ============================================================================

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-sync-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const TTAI_BASE_URL = (Deno.env.get("TTAI_BASE_URL") || "https://partners.trainthemai.com").replace(/\/+$/, "");
const TTAI_API_KEY = Deno.env.get("TTAI_API_KEY") || "";
const TTAI_SYNC_SECRET = Deno.env.get("TTAI_SYNC_SECRET") || "";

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

interface TtaiResult {
  ok: boolean;
  status: number;
  body: any;
  networkError?: boolean;
}

async function ttai(path: string, init: RequestInit = {}): Promise<TtaiResult> {
  if (!TTAI_API_KEY) {
    return { ok: false, status: 0, body: { error: "TTAI_API_KEY no configurada" } };
  }
  try {
    const res = await fetch(`${TTAI_BASE_URL}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${TTAI_API_KEY}`,
        "Content-Type": "application/json",
        ...(init.headers || {}),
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

async function loadRow(applicationId: string, token: string) {
  const { data, error } = await db
    .from("equipo_tier2")
    .select("*")
    .eq("id", applicationId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  if (String(data.form_token).toLowerCase() !== String(token).toLowerCase()) return null;
  return data;
}

async function patchRow(id: string, patch: Record<string, unknown>) {
  const { error } = await db.from("equipo_tier2").update(patch).eq("id", id);
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// check
// ---------------------------------------------------------------------------
async function handleCheck(body: any) {
  const row = await loadRow(body.application_id, body.token);
  if (!row) return json({ ok: false, reason: "invalid_link" }, 403);

  const result = await ttai(`/api/v1/partner/contributors?email=${encodeURIComponent(row.email)}`);

  if (result.status === 401 || result.status === 403) {
    return json({ ok: false, reason: "config_error" });
  }
  if (result.networkError || result.status >= 500) {
    // No se bloquea la fila: la comprobacion es una cortesia, no un requisito.
    return json({ ok: false, reason: "upstream_unavailable" });
  }
  if (!result.ok) {
    return json({ ok: false, reason: "upstream_unavailable" });
  }

  const contributors = Array.isArray(result.body?.contributors)
    ? result.body.contributors
    : [];
  const encontrado = contributors.some(
    (c: any) => String(c?.email || "").trim().toLowerCase() === String(row.email).trim().toLowerCase()
  );

  if (encontrado) {
    await patchRow(row.id, {
      status: "duplicate",
      ttai_roster_status: "duplicate",
      ttai_roster_error: "El correo ya está en el roster de Train Them AI.",
      ttai_roster_synced_at: new Date().toISOString(),
    });
    return json({ ok: false, reason: "already_on_roster" });
  }

  return json({ ok: true, found: false });
}

// ---------------------------------------------------------------------------
// add
// ---------------------------------------------------------------------------
async function handleAdd(body: any) {
  const row = await loadRow(body.application_id, body.token);
  if (!row) return json({ ok: false, reason: "invalid_link" }, 403);
  if (row.status !== "complete") {
    return json({ ok: false, reason: "not_complete", retryable: false });
  }

  // El roster solo se toca cuando un supervisor aprobo la solicitud. Un
  // cliente viejo que aun llame a `add` recibe exito (la solicitud ya quedo
  // encolada) para no mostrarle un error que no puede resolver.
  const { data: pending } = await db
    .from("pendiente_aprobar_tier2")
    .select("estado")
    .eq("equipo_tier2_id", row.id)
    .maybeSingle();

  if (!pending || pending.estado !== "aprobado") {
    return json({ ok: true, status: "pending_approval", retryable: false });
  }

  if (row.ttai_roster_status === "added" || row.ttai_roster_status === "duplicate") {
    return json({ ok: true, status: row.ttai_roster_status, retryable: false });
  }

  const name = String(row.full_name || "").trim();
  if (!name) {
    await patchRow(row.id, {
      ttai_roster_status: "invalid",
      ttai_roster_error: "La solicitud no tiene nombre.",
      ttai_roster_synced_at: new Date().toISOString(),
    });
    return json({ ok: false, status: "invalid", retryable: false });
  }

  const result = await ttai("/api/v1/partner/roster", {
    method: "POST",
    body: JSON.stringify({ name, email: row.email }),
  });

  const now = new Date().toISOString();
  const code = result.body?.code as string | undefined;

  if (result.status === 200 && result.body?.ok) {
    await patchRow(row.id, {
      ttai_roster_status: "added",
      ttai_roster_error: null,
      ttai_roster_synced_at: now,
    });
    return json({ ok: true, status: "added", retryable: false });
  }

  if (result.status === 409 && code === "email_on_another_org") {
    await patchRow(row.id, {
      ttai_roster_status: "email_on_another_org",
      ttai_roster_error: "El correo ya está registrado en otra organización de Train Them AI.",
      ttai_roster_synced_at: now,
    });
    return json({ ok: false, status: "email_on_another_org", retryable: false });
  }

  if (result.status === 409) {
    // Duplicado en el propio roster: el resultado deseado ya existe.
    await patchRow(row.id, {
      ttai_roster_status: "duplicate",
      ttai_roster_error: null,
      ttai_roster_synced_at: now,
    });
    return json({ ok: true, status: "duplicate", retryable: false });
  }

  if (result.status === 400 || result.status === 401 || result.status === 403) {
    await patchRow(row.id, {
      ttai_roster_status: "invalid",
      ttai_roster_error: result.body?.error || `HTTP ${result.status}`,
      ttai_roster_synced_at: now,
    });
    return json({ ok: false, status: "invalid", retryable: false });
  }

  await patchRow(row.id, {
    ttai_roster_status: "error",
    ttai_roster_error: result.body?.error || `HTTP ${result.status}`,
    ttai_roster_synced_at: now,
  });
  return json({ ok: false, status: "error", retryable: true });
}

// ---------------------------------------------------------------------------
// sync
// ---------------------------------------------------------------------------
function fechaCaracas(d: Date = new Date()): string {
  // en-CA produce YYYY-MM-DD. El mes del sync se define en America/Caracas
  // (UTC-4) porque el equipo y el corte operativo son venezolanos; la API de
  // TTAI habla UTC en sus semanas, pero el mes de pago que ve Podio es local.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Caracas",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function primerDiaMes(ymd: string): string {
  return `${ymd.slice(0, 8)}01`;
}

function sumarHorasMes(snapshots: any[]): number {
  let total = 0;
  for (const s of snapshots) {
    const v = Number(s?.approved_hours);
    if (Number.isFinite(v)) total += v;
  }
  // signed: TTAI puede revertir horas aprobadas. Se redondea para no guardar
  // 12.299999999 en una columna que se muestra tal cual.
  return Math.round(total * 100) / 100;
}

async function fetchAllContributors(): Promise<any[]> {
  const pageSize = 5000;
  let offset = 0;
  const todos: any[] = [];

  for (let guard = 0; guard < 100; guard++) {
    const r = await ttai(
      `/api/v1/partner/contributors?limit=${pageSize}&offset=${offset}`
    );
    if (!r.ok) throw new Error(`contributors HTTP ${r.status}: ${JSON.stringify(r.body).slice(0, 300)}`);

    const page = Array.isArray(r.body?.contributors) ? r.body.contributors : [];
    todos.push(...page);

    const total = Number(r.body?.total ?? todos.length);
    offset += page.length;
    if (page.length === 0 || offset >= total) break;
  }
  return todos;
}

async function conLimite<T>(items: T[], limite: number, fn: (item: T) => Promise<void>) {
  let i = 0;
  const workers = Array.from({ length: Math.min(limite, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      await fn(items[idx]);
    }
  });
  await Promise.all(workers);
}

async function handleSync(req: Request) {
  if (!TTAI_SYNC_SECRET) {
    return json({ ok: false, error: "TTAI_SYNC_SECRET no configurada" }, 500);
  }
  const secret = req.headers.get("x-sync-secret") || "";
  if (secret !== TTAI_SYNC_SECRET) {
    return json({ ok: false, error: "no autorizado" }, 401);
  }

  const hoy = fechaCaracas();
  const desde = primerDiaMes(hoy);

  let contributors: any[];
  try {
    contributors = await fetchAllContributors();
  } catch (e) {
    return json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 502);
  }

  const porEmail = new Map<string, any>();
  for (const c of contributors) {
    const email = String(c?.email || "").trim().toLowerCase();
    if (email) porEmail.set(email, c);
  }

  const { data: filas, error } = await db
    .from("equipo_tier2")
    .select("id, email, horas_aprobadas, no_aprobadas")
    .eq("status", "complete");
  if (error) return json({ ok: false, error: error.message }, 500);

  let updated = 0;
  let skipped = 0;
  const errors: string[] = [];
  const now = new Date().toISOString();

  await conLimite(filas || [], 5, async (fila: any) => {
    const email = String(fila.email || "").trim().toLowerCase();
    const c = porEmail.get(email);

    if (!c) {
      skipped++;
      await patchRow(fila.id, {
        ttai_last_sync_at: now,
        ttai_roster_status: "pending",
      });
      return;
    }

    const daily = await ttai(
      `/api/v1/partner/contributors/daily?email=${encodeURIComponent(email)}&from=${desde}&to=${hoy}`
    );

    const patch: Record<string, unknown> = {
      ttai_status: c.status ?? null,
      ttai_account_status: c.account_status ?? null,
      ttai_quality: c.quality ?? null,
      ttai_uploaded_hours: c.uploaded_hours ?? null,
      ttai_pending_hours: c.pending_hours ?? null,
      ttai_rejected_hours: c.rejected_hours ?? null,
      ttai_last_sync_at: now,
      ttai_roster_status: "added",
    };

    if (daily.ok && daily.body?.available !== false) {
      const snapshots = Array.isArray(daily.body?.snapshots) ? daily.body.snapshots : [];
      patch.horas_aprobadas = String(sumarHorasMes(snapshots));
      patch.no_aprobadas = String(Number(c.rejected_hours) || 0);
    } else if (!daily.ok) {
      errors.push(`${email}: daily HTTP ${daily.status}`);
    }

    await patchRow(fila.id, patch);
    updated++;
  });

  return json({ ok: true, updated, skipped, errors: errors.slice(0, 20) });
}

// ---------------------------------------------------------------------------
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, error: "método no permitido" }, 405);

  try {
    const text = await req.text();
    const body = text ? JSON.parse(text) : {};
    const action = String(body?.action || "");

    if (action === "check") return await handleCheck(body);
    if (action === "add") return await handleAdd(body);
    if (action === "sync") return await handleSync(req);

    return json({ ok: false, error: "acción desconocida" }, 400);
  } catch (e) {
    console.error("tier2-partner error:", e);
    return json(
      { ok: false, error: e instanceof Error ? e.message : "error interno" },
      500
    );
  }
});
