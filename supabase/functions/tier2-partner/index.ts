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
//   add    · compatible con bundles viejos. NO toca el roster: el worker de
//            tier2-approve crea Minute y luego agrega el correo.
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

  // El roster solo lo toca el worker de tier2-approve, despues de crear y
  // guardar la cuenta de Minute. `add` se mantiene por compatibilidad con
  // bundles viejos del registro: responde exito para no mostrar un error que
  // el candidato no puede resolver, pero nunca escribe en Train Them AI.
  return json({ ok: true, status: "pending_approval", retryable: false });
}

// ---------------------------------------------------------------------------
// trigger_approval
// ---------------------------------------------------------------------------
async function handleTriggerApproval(_body: any) {
  const workerUrl = `${SUPABASE_URL}/functions/v1/tier2-approve`;

  if (!TTAI_SYNC_SECRET) {
    return json({ ok: false, reason: "TTAI_SYNC_SECRET no configurada" }, 500);
  }

  try {
    const res = await fetch(workerUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": SERVICE_ROLE,
        "Authorization": `Bearer ${SERVICE_ROLE}`,
        "x-sync-secret": TTAI_SYNC_SECRET,
      },
      body: JSON.stringify({ action: "work" }),
    });
    const text = await res.text();
    let data: any = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
    return json(data, res.ok ? 200 : 502);
  } catch (e) {
    return json({
      ok: false,
      reason: "trigger_failed",
      error: e instanceof Error ? e.message : String(e),
    }, 502);
  }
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

function sumarDias(ymd: string, dias: number): string {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

const numero = (v: unknown): number => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
};

/**
 * Horas aprobadas del mes corriente.
 *
 * `approved_hours` es el delta del dia y es signed (TTAI puede revertir horas
 * aceptadas antes). En `history_since` el delta es null porque no hay estado
 * previo: ahi se usa `cumulative_accepted_hours` como horas de ese dia. Antes
 * se hacia `sum(approved_hours)` y ese primer dia se perdia en silencio
 * (Florimelda: 0.23h del 2026-11-04 desaparecian).
 */
function calcularHorasMes(
  snapshots: any[],
  historySince: string | null,
  desde: string,
  hasta: string
): number {
  let total = 0;
  for (const s of snapshots) {
    const fecha = String(s?.date || "").slice(0, 10);
    if (!fecha || fecha < desde || fecha > hasta) continue;

    const aprobadas = s?.approved_hours;
    if (aprobadas !== null && aprobadas !== undefined && aprobadas !== "") {
      total += numero(aprobadas);
    } else if (historySince && fecha === historySince) {
      total += numero(s?.cumulative_accepted_hours);
    }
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

/** Upsert en lotes de 500: el roster completo puede superar el limite de payload. */
async function upsertPorLotes(
  tabla: string,
  filas: Record<string, unknown>[],
  onConflict: string
): Promise<{ ok: number; error: string | null }> {
  let ok = 0;
  for (let i = 0; i < filas.length; i += 500) {
    const lote = filas.slice(i, i + 500);
    const { error } = await db.from(tabla).upsert(lote, { onConflict });
    if (error) return { ok, error: `${tabla}: ${error.message}` };
    ok += lote.length;
  }
  return { ok, error: null };
}

/**
 * Guarda el roster COMPLETO de TTAI (no solo los registrados por formulario) y
 * el detalle de clips rechazados. El Podio deja de llamar la API desde el
 * navegador: lee estas tablas via RPC.
 *
 * `syncStartedAt` se usa para podar filas que ya no vinieron en este sync
 * (corridas concurrentes: la ultima gana, que es el estado actual de la API).
 */
async function syncRosterYRechazados(
  contributors: any[],
  errors: string[],
  syncStartedAt: string
): Promise<{ roster: number; rejected: number }> {
  const roster = new Map<string, Record<string, unknown>>();
  for (const c of contributors) {
    const email = String(c?.email || "").trim().toLowerCase();
    if (!email) continue;
    roster.set(email, {
      email,
      nombre: String(c?.name || "").trim() || null,
      status: c?.status ?? null,
      quality: c?.quality ?? null,
      accepted_hours: numero(c?.accepted_hours),
      pending_hours: numero(c?.pending_hours),
      rejected_hours: numero(c?.rejected_hours),
      uploaded_hours: numero(c?.uploaded_hours),
      raw: c ?? null,
      synced_at: syncStartedAt,
    });
  }

  let rosterSynced = 0;
  if (roster.size > 0) {
    const res = await upsertPorLotes("ttai_contributors", [...roster.values()], "email");
    rosterSynced = res.ok;
    if (res.error) errors.push(res.error);
    else {
      const { error } = await db
        .from("ttai_contributors")
        .delete()
        .lt("synced_at", syncStartedAt);
      if (error) errors.push(`ttai_contributors prune: ${error.message}`);
    }
  }

  let rejectedSynced = 0;
  const rechazados = await ttai(`/api/v1/partner/rejected-recordings`);
  if (!rechazados.ok) {
    errors.push(`rejected-recordings HTTP ${rechazados.status}`);
    return { roster: rosterSynced, rejected: rejectedSynced };
  }

  const recordings = Array.isArray(rechazados.body?.recordings)
    ? rechazados.body.recordings
    : [];
  const clips = new Map<string, Record<string, unknown>>();
  for (const r of recordings) {
    const recordingId = String(r?.recording_id || "").trim();
    if (!recordingId) continue;
    const email = String(r?.email || "").trim().toLowerCase() || null;
    clips.set(recordingId, {
      recording_id: recordingId,
      email,
      file_name: r?.file_name ?? null,
      duration_seconds:
        r?.duration_seconds != null ? numero(r.duration_seconds) : null,
      duration_hours: r?.duration_hours != null ? numero(r.duration_hours) : null,
      rejection_reason: r?.rejection_reason ?? null,
      rejection_code: r?.rejection_code ?? null,
      reviewed_at: r?.reviewed_at ?? null,
      synced_at: syncStartedAt,
    });
  }

  if (clips.size > 0) {
    const res = await upsertPorLotes(
      "ttai_rejected_recordings",
      [...clips.values()],
      "recording_id"
    );
    rejectedSynced = res.ok;
    if (res.error) errors.push(res.error);
  }

  if (rejectedSynced > 0 || clips.size === 0) {
    const { error } = await db
      .from("ttai_rejected_recordings")
      .delete()
      .lt("synced_at", syncStartedAt);
    if (error) errors.push(`ttai_rejected_recordings prune: ${error.message}`);
  }

  return { roster: rosterSynced, rejected: rejectedSynced };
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
  const desdeMes = primerDiaMes(hoy);
  // 120 dias cubren de sobra la racha (8 semanas) y el mes corriente. El
  // endpoint devuelve snapshots dispersos, asi que el volumen es bajo.
  const desdeHistorial = sumarDias(hoy, -120);

  let contributors: any[];
  try {
    contributors = await fetchAllContributors();
  } catch (e) {
    return json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 502);
  }

  const syncStartedAt = new Date().toISOString();
  const errors: string[] = [];
  const extra = await syncRosterYRechazados(contributors, errors, syncStartedAt);

  // El roster de TTAI es la autoridad de Tier 2. No todo el roster paso por el
  // formulario /registro (hay gente legacy que Podio marca Tier 2 por nombre),
  // asi que se sincronizan los snapshots de TODOS los contribuyentes y solo se
  // actualiza equipo_tier2 para los que tienen fila registrada.
  const { data: filas, error } = await db
    .from("equipo_tier2")
    .select("id, email")
    .eq("status", "complete");
  if (error) return json({ ok: false, error: error.message }, 500);

  const registrados = new Map<string, any>();
  for (const fila of filas || []) {
    const email = String(fila?.email || "").trim().toLowerCase();
    if (email) registrados.set(email, fila);
  }

  let updated = 0;
  let skipped = 0;
  let dailySynced = 0;
  const now = new Date().toISOString();

  await conLimite(contributors, 5, async (c: any) => {
    const email = String(c?.email || "").trim().toLowerCase();
    if (!email) return;

    const daily = await ttai(
      `/api/v1/partner/contributors/daily?email=${encodeURIComponent(email)}&from=${desdeHistorial}&to=${hoy}`
    );

    let horasMes: number | null = null;
    if (daily.ok && daily.body?.available !== false) {
      const snapshots = Array.isArray(daily.body?.snapshots) ? daily.body.snapshots : [];
      const historySince = daily.body?.history_since
        ? String(daily.body.history_since).slice(0, 10)
        : null;

      if (snapshots.length) {
        const nombre = String(c?.name || "").trim() || null;
        const rows = snapshots.map((s: any) => ({
          email,
          nombre,
          fecha: String(s?.date || "").slice(0, 10),
          submitted_hours: s?.submitted_hours ?? null,
          approved_hours: s?.approved_hours ?? null,
          residential_approved_hours: s?.residential_approved_hours ?? null,
          commercial_approved_hours: s?.commercial_approved_hours ?? null,
          cumulative_uploaded_hours: s?.cumulative_uploaded_hours ?? null,
          cumulative_accepted_hours: s?.cumulative_accepted_hours ?? null,
          residential_accepted_hours: s?.residential_accepted_hours ?? null,
          commercial_accepted_hours: s?.commercial_accepted_hours ?? null,
          pending_hours: s?.pending_hours ?? null,
          rejected_hours: s?.rejected_hours ?? null,
          uploads: s?.uploads ?? null,
          history_since: historySince,
          synced_at: now,
        }));

        const { error: upsertError } = await db
          .from("equipo_tier2_daily")
          .upsert(rows, { onConflict: "email,fecha" });
        if (upsertError) {
          errors.push(`${email}: daily upsert ${upsertError.message}`);
        } else {
          dailySynced++;
        }
      }

      horasMes = calcularHorasMes(snapshots, historySince, desdeMes, hoy);
    } else if (!daily.ok) {
      errors.push(`${email}: daily HTTP ${daily.status}`);
    }

    const fila = registrados.get(email);
    if (!fila) {
      skipped++;
      return;
    }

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

    if (horasMes !== null) {
      patch.horas_aprobadas = String(horasMes);
      patch.no_aprobadas = String(Number(c.rejected_hours) || 0);
    }

    await patchRow(fila.id, patch);
    updated++;
  });

  return json({
    ok: true,
    updated,
    skipped,
    daily_synced: dailySynced,
    roster_synced: extra.roster,
    rejected_synced: extra.rejected,
    errors: errors.slice(0, 20),
  });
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
    if (action === "trigger_approval") return await handleTriggerApproval(body);

    return json({ ok: false, error: "acción desconocida" }, 400);
  } catch (e) {
    console.error("tier2-partner error:", e);
    return json(
      { ok: false, error: e instanceof Error ? e.message : "error interno" },
      500
    );
  }
});
