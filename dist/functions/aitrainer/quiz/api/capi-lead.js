// ============================================================
// Quiz "Entrena la IA" · Meta Conversions API
// POST /aitrainer/quiz/api/capi-lead
//
// Recibe SOLO el id del lead y los ids de evento que ya generó el navegador.
// El value se recalcula aquí desde `tier_evaluacion` (nunca se acepta el value
// del cliente) y los datos personales se hashean con SHA-256 antes de salir.
//
// Seguridad
// ---------
//   - service_role vive únicamente en el Worker.
//   - No se loguea PII ni el access token.
//   - Kill switch: META_CAPI_ENABLED=false.
//   - Dedupe navegador ↔ servidor por (lead_id, event_name, event_id) y por el
//     mismo event_id que ya envió fbq.
// ============================================================

const TABLE = "formulario-aitrainer";
const MAX_BODY_BYTES = 4096;

function config(env) {
  return {
    supabaseUrl: (env.SUPABASE_URL || env.VITE_SUPABASE_URL || "").replace(/\/+$/, ""),
    serviceKey: env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY || "",
    pixelId: env.META_PIXEL_ID || "1759633331739589",
    token: env.META_CAPI_TOKEN || "",
    apiVersion: env.META_API_VERSION || "v23.0",
    testEventCode: env.META_TEST_EVENT_CODE || "",
    enabled: env.META_CAPI_ENABLED !== "false",
    values: {
      tier1: Number(env.META_VALUE_TIER1 || 50),
      tier2_pendiente: Number(env.META_VALUE_TIER2_PENDIENTE || 75),
      tier2_verificado: Number(env.META_VALUE_TIER2_VERIFICADO || 100),
    },
  };
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function originAllowed(request) {
  const raw = request.headers.get("Origin") || request.headers.get("Referer") || "";
  if (!raw) return false;
  try {
    const host = new URL(raw).hostname.toLowerCase();
    return (
      host === "bypsolutionsbpo.com" ||
      host.endsWith(".bypsolutionsbpo.com") ||
      host === "localhost" ||
      host === "127.0.0.1"
    );
  } catch {
    return false;
  }
}

async function sb(cfg, path, { method = "GET", body = null, prefer = null } = {}) {
  const headers = {
    apikey: cfg.serviceKey,
    Authorization: "Bearer " + cfg.serviceKey,
    "Content-Type": "application/json",
  };
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(cfg.supabaseUrl + "/rest/v1/" + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(8000),
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { ok: res.ok, status: res.status, data };
}

async function sha256(value) {
  if (!value) return null;
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function normalizeName(raw) {
  return String(raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function splitName(raw) {
  const clean = normalizeName(raw);
  if (!clean) return { fn: null, ln: null };
  const parts = clean.split(" ");
  return { fn: parts[0] || null, ln: parts.slice(1).join(" ") || null };
}

function normalizePhone(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("0")) return "58" + digits.slice(1);
  return digits;
}

function normalizeId(raw) {
  return String(raw || "").toUpperCase().replace(/\s+/g, "").trim() || null;
}

function tierValue(cfg, tier) {
  if (tier === "tier2_verificado") return cfg.values.tier2_verificado;
  if (tier === "tier2_pendiente") return cfg.values.tier2_pendiente;
  return cfg.values.tier1;
}

export async function onRequest(context) {
  const { request, env } = context;
  const cfg = config(env);

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": request.headers.get("Origin") || "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Max-Age": "86400",
      },
    });
  }

  if (request.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  if (!originAllowed(request)) return json({ ok: false, error: "forbidden_origin" }, 403);
  if (!cfg.enabled) return json({ ok: true, skipped: "capi_disabled" }, 200);
  if (!cfg.token) return json({ ok: true, skipped: "capi_not_configured" }, 200);
  if (!cfg.supabaseUrl || !cfg.serviceKey) {
    return json({ ok: true, skipped: "supabase_not_configured" }, 200);
  }

  let body;
  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) return json({ ok: false, error: "payload_too_large" }, 413);
    body = JSON.parse(raw);
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400);
  }

  const eventName = body && body.eventName;
  const eventId = body && body.eventId;
  const leadId = body && body.leadId;

  if (eventName !== "Lead" && eventName !== "CompleteRegistration") {
    return json({ ok: false, error: "unsupported_event" }, 400);
  }
  if (typeof eventId !== "string" || eventId.length < 8 || eventId.length > 128) {
    return json({ ok: false, error: "invalid_event_id" }, 400);
  }
  if (typeof leadId !== "string" || !/^[0-9a-f-]{16,64}$/i.test(leadId)) {
    return json({ ok: false, error: "invalid_lead_id" }, 400);
  }

  let eventSourceUrl = "https://bypsolutionsbpo.com/aitrainer/quiz/";
  if (typeof body.eventSourceUrl === "string") {
    try {
      const candidate = new URL(body.eventSourceUrl);
      if (candidate.hostname.toLowerCase().endsWith("bypsolutionsbpo.com")) {
        eventSourceUrl = candidate.toString();
      }
    } catch {
      /* usa el default */
    }
  }

  // Dedupe local: el mismo evento ya auditado no se reenvía.
  try {
    const existing = await sb(
      cfg,
      "meta_capi_events?select=id&lead_id=eq." +
        encodeURIComponent(leadId) +
        "&event_name=eq." +
        encodeURIComponent(eventName) +
        "&event_id=eq." +
        encodeURIComponent(eventId) +
        "&limit=1",
    );
    if (existing.ok && Array.isArray(existing.data) && existing.data.length > 0) {
      return json({ ok: true, deduped: true });
    }
  } catch {
    /* si falla la consulta, sigue: el unique constraint protege la auditoría */
  }

  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  let lead;
  try {
    const r = await sb(
      cfg,
      encodeURIComponent(TABLE) +
        "?select=id,email,whatsapp,nombre,id_number,tier_evaluacion,created_at,fbclid,fbc,fbp" +
        "&id=eq." +
        encodeURIComponent(leadId) +
        "&origen=eq.quiz-aitrainer" +
        "&created_at=gte." +
        encodeURIComponent(since) +
        "&limit=1",
    );
    lead = r.ok && Array.isArray(r.data) ? r.data[0] : null;
  } catch {
    return json({ ok: false, error: "lookup_failed" }, 502);
  }

  if (!lead) return json({ ok: false, error: "lead_not_found" }, 404);

  const tier = lead.tier_evaluacion || "tier1";
  const value = tierValue(cfg, tier);
  const { fn, ln } = splitName(lead.nombre);
  const createdAtMs = lead.created_at ? Date.parse(lead.created_at) : Date.now();
  const fbc =
    lead.fbc ||
    (lead.fbclid ? `fb.1.${Number.isFinite(createdAtMs) ? createdAtMs : Date.now()}.${lead.fbclid}` : null);

  const userData = {};
  const em = lead.email ? lead.email.trim().toLowerCase() : null;
  const ph = normalizePhone(lead.whatsapp);
  const externalId = normalizeId(lead.id_number);

  const [emHash, phHash, fnHash, lnHash, extHash] = await Promise.all([
    sha256(em),
    sha256(ph),
    sha256(fn),
    sha256(ln),
    sha256(externalId),
  ]);

  if (emHash) userData.em = emHash;
  if (phHash) userData.ph = phHash;
  if (fnHash) userData.fn = fnHash;
  if (lnHash) userData.ln = lnHash;
  if (extHash) userData.external_id = extHash;
  if (fbc) userData.fbc = fbc;
  if (lead.fbp) userData.fbp = lead.fbp;
  const clientIp = request.headers.get("cf-connecting-ip") || "";
  const userAgent = request.headers.get("user-agent") || "";
  if (clientIp) userData.client_ip_address = clientIp;
  if (userAgent) userData.client_user_agent = userAgent;

  const payload = {
    data: [
      {
        event_name: eventName,
        event_time: Math.floor(Date.now() / 1000),
        event_id: eventId,
        event_source_url: eventSourceUrl,
        action_source: "website",
        user_data: userData,
        custom_data: {
          value,
          currency: "USD",
          content_name: "Entrena la IA · Quiz",
          content_type: "quiz",
          tier,
        },
      },
    ],
  };
  if (cfg.testEventCode) payload.test_event_code = cfg.testEventCode;

  let metaStatus = "error";
  let metaResponse = null;
  try {
    const res = await fetch(
      `https://graph.facebook.com/${cfg.apiVersion}/${cfg.pixelId}/events?access_token=${encodeURIComponent(cfg.token)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(8000),
      },
    );
    const text = await res.text();
    try {
      metaResponse = text ? JSON.parse(text) : null;
    } catch {
      metaResponse = { raw: String(text).slice(0, 300) };
    }
    metaStatus = res.ok ? "ok" : "error";
    if (!res.ok) {
      // Auditoría del error, sin PII ni token.
      await sb(cfg, "meta_capi_events?on_conflict=lead_id,event_name,event_id", {
        method: "POST",
        prefer: "resolution=merge-duplicates,return=minimal",
        body: [
          {
            lead_id: leadId,
            event_name: eventName,
            event_id: eventId,
            status: "error",
            response: { status: res.status, error: metaResponse && metaResponse.error ? metaResponse.error.message : null },
          },
        ],
      }).catch(() => {});
      return json({ ok: false, error: "meta_error", status: res.status }, 502);
    }
  } catch {
    return json({ ok: false, error: "meta_unreachable" }, 502);
  }

  try {
    await sb(cfg, "meta_capi_events?on_conflict=lead_id,event_name,event_id", {
      method: "POST",
      prefer: "resolution=merge-duplicates,return=minimal",
      body: [
        {
          lead_id: leadId,
          event_name: eventName,
          event_id: eventId,
          status: metaStatus,
          response: {
            events_received: metaResponse && metaResponse.events_received,
            fbtrace_id: metaResponse && metaResponse.fbtrace_id,
          },
        },
      ],
    });
  } catch {
    /* la auditoría no bloquea la respuesta */
  }

  return json({ ok: true, tier, value });
}
