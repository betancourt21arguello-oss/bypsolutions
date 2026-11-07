// ============================================================================
// tier1-informe-diario · sincroniza snapshots diarios de TTAI con Supabase
// para el Informe Diario de Tier 1 (EmpowerLink).
//
// POR QUE UNA EDGE FUNCTION Y NO EL NAVEGADOR
//   La API de TTAI se autentica con clave de partner. Si se llamara desde
//   el bundle de informediario, la clave viajaria al cliente.
//
// QUE HACE
//   Consume GET /api/v1/partner/contributors/daily y guarda cada snapshot
//   en informediario_ttai con upsert (email_agente, fecha).
//
//   login_activo = true cuando submitted_hours > 0.
//
// PARAMETROS (via query string en GET, o body en POST)
//   fecha  · YYYY-MM-DD (opcional, default hoy en America/Caracas).
//            Sincroniza SOLO ese dia (from=fecha, to=fecha).
//   desde  · YYYY-MM-DD (opcional, default fecha).
//   hasta  · YYYY-MM-DD (opcional, default fecha).
//   Si se omite todo, sincroniza solo el dia de hoy.
//
// CRON
//   Programado cada 60 min via pg_cron (migracion separada). Sin params
//   sincroniza hoy; como la API es sparse, las llamadas extras son no-op.
//
// PRUEBA MANUAL
//   curl -X GET "https://<project>.supabase.co/functions/v1/tier1-informe-diario?fecha=2026-11-06"
//   curl -X POST "https://<project>.supabase.co/functions/v1/tier1-informe-diario" \
//     -H "Authorization: Bearer <anon>" \
//     -H "Content-Type: application/json" \
//     -d '{"desde":"2026-10-01","hasta":"2026-11-06"}'
// ============================================================================

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const TTAI_BASE_URL = (
  Deno.env.get("TTAI_BASE_URL") || "https://partners.trainthemai.com"
).replace(/\/+$/, "");
const TTAI_API_KEY = Deno.env.get("TTAI_API_KEY") || "";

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

// ---------------------------------------------------------------------------
// Fechas en America/Caracas (UTC-4)
// ---------------------------------------------------------------------------
function hoyCaracas(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Caracas",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

// ---------------------------------------------------------------------------
// Consulta a TTAI
// ---------------------------------------------------------------------------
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

// ---------------------------------------------------------------------------
// Obtener roster completo (email -> nombre)
// ---------------------------------------------------------------------------
async function fetchRoster(): Promise<Map<string, string>> {
  const mapa = new Map<string, string>();
  const pageSize = 5000;
  let offset = 0;

  for (let guard = 0; guard < 100; guard++) {
    const r = await ttai(
      `/api/v1/partner/contributors?limit=${pageSize}&offset=${offset}`
    );
    if (!r.ok) break;

    const page = Array.isArray(r.body?.contributors) ? r.body.contributors : [];
    for (const c of page) {
      const email = String(c?.email || "").trim().toLowerCase();
      const nombre = String(c?.name || "").trim();
      if (email && nombre) mapa.set(email, nombre);
    }

    const total = Number(r.body?.total ?? page.length);
    offset += page.length;
    if (page.length === 0 || offset >= total) break;
  }

  return mapa;
}

// ---------------------------------------------------------------------------
// Sincronizar daily snapshots
// ---------------------------------------------------------------------------
async function syncDaily(desde: string, hasta: string) {
  const url = `/api/v1/partner/contributors/daily?from=${desde}&to=${hasta}`;
  const r = await ttai(url);

  if (!r.ok) {
    return {
      ok: false,
      error: `TTAI daily HTTP ${r.status}: ${JSON.stringify(r.body).slice(0, 300)}`,
    };
  }

  const snapshots = Array.isArray(r.body?.snapshots) ? r.body.snapshots : [];
  if (snapshots.length === 0) {
    return { ok: true, synced: 0, skipped: 0, total_snapshots: 0 };
  }

  // Obtener nombres del roster para enriquecer
  const roster = await fetchRoster();

  // Construir filas para upsert
  const rows: Record<string, unknown>[] = [];
  const seen = new Set<string>();

  for (const s of snapshots) {
    const fecha = String(s?.date || "").slice(0, 10);
    if (!fecha || fecha < desde || fecha > hasta) continue;

    const email = String(s?.email || "").trim().toLowerCase();
    if (!email) continue;

    // La API es dispersa: misma persona puede aparecer varias veces
    // en distintas paginas. Se toma el primer snapshot del dia.
    const key = `${email}|${fecha}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const submitted = s?.submitted_hours;
    const submittedNum = typeof submitted === "number"
      ? submitted
      : parseFloat(String(submitted ?? ""));

    rows.push({
      email_agente: email,
      nombre: roster.get(email) || null,
      fecha,
      login_activo: Number.isFinite(submittedNum) && submittedNum > 0,
      horas_enviadas: Number.isFinite(submittedNum) ? submittedNum : null,
      horas_aprobadas: s?.approved_hours ?? null,
      horas_acumuladas: s?.cumulative_uploaded_hours ?? null,
      horas_pendientes: s?.pending_hours ?? null,
      horas_rechazadas: s?.rejected_hours ?? null,
      uploads: s?.uploads ?? null,
      synced_at: new Date().toISOString(),
    });
  }

  if (rows.length === 0) {
    return { ok: true, synced: 0, skipped: snapshots.length, total_snapshots: snapshots.length };
  }

  // Upsert en lotes para evitar payloads gigantes
  const batchSize = 500;
  let synced = 0;
  const errors: string[] = [];

  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize);
    const { error } = await db
      .from("informediario_ttai")
      .upsert(batch, { onConflict: "email_agente,fecha" });

    if (error) {
      errors.push(`lote ${Math.floor(i / batchSize)}: ${error.message}`);
    } else {
      synced += batch.length;
    }
  }

  return {
    ok: true,
    synced,
    skipped: snapshots.length - rows.length,
    total_snapshots: snapshots.length,
    errors: errors.length ? errors.slice(0, 10) : undefined,
  };
}

// ---------------------------------------------------------------------------
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    // Extraer parametros
    let desde: string, hasta: string;

    if (req.method === "GET") {
      const url = new URL(req.url);
      const f = url.searchParams.get("fecha") || "";
      desde = url.searchParams.get("desde") || f || hoyCaracas();
      hasta = url.searchParams.get("hasta") || f || hoyCaracas();
    } else if (req.method === "POST") {
      const text = await req.text();
      const body = text ? JSON.parse(text) : {};
      const f = String(body?.fecha || "");
      desde = String(body?.desde || f || hoyCaracas());
      hasta = String(body?.hasta || f || hoyCaracas());
    } else {
      return json({ ok: false, error: "metodo no permitido" }, 405);
    }

    // Validar formato YYYY-MM-DD
    const iso = /^\d{4}-\d{2}-\d{2}$/;
    if (!iso.test(desde) || !iso.test(hasta)) {
      return json({ ok: false, error: "fecha debe ser YYYY-MM-DD" }, 400);
    }

    if (desde > hasta) {
      return json({ ok: false, error: "desde no puede ser mayor que hasta" }, 400);
    }

    const result = await syncDaily(desde, hasta);

    return json({
      ...result,
      desde,
      hasta,
    });
  } catch (e) {
    console.error("tier1-informe-diario error:", e);
    return json(
      { ok: false, error: e instanceof Error ? e.message : "error interno" },
      500
    );
  }
});
