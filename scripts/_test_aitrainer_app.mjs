import assert from "node:assert/strict";
import { calcularPagoPodio } from "../aitrainer/podio/src/utils/podioPayout.js";
import { pendingSyncHours } from "../aitrainer/shared/hoursSummary.ts";
import {
  buildFinanceSummary,
  buildValidation,
  monthWindowForKey,
  onRequest,
  parseMonthKey,
  resolveAgentRate,
  sessionReviewState,
  round2,
  round4,
  summarizeMinute,
  summarizeTtai,
} from "../functions/aitrainer/app/api/[[path]].js";

let passed = 0;
async function test(name, fn) {
  await fn();
  passed++;
  console.log(`PASS: ${name}`);
}

const TARIFAS = [
  { scope_type: "organization", scope_value: "commercial", organization: "*", tarifa_usd: 4, etiqueta: "Comercial", activo: true },
  { scope_type: "organization", scope_value: "residential", organization: "*", tarifa_usd: 2, etiqueta: "TTAI Residencial", activo: true },
  { scope_type: "default", scope_value: "*", organization: "*", tarifa_usd: 2, etiqueta: "TTAI Base", activo: true },
];

const BLEYMER_TTAI = [
  { id: "ns_1123", collector_norm: "bleymerjoseperdomo+amador@gmail.com", recorded_date: "2026-12-14", recorded_at: "2026-12-14T18:00:00Z", accepted_at: "2026-12-14T21:46:09Z", hours: 0.5899, status: "accepted", organization: "commercial", invite_code: "M5JTMH35", workplace: "Auto Services", task: "Vehicle Service & Repair", rate_usd: 9, amount_usd: 5.31, raw: { secret: true }, synced_at: "2026-12-17T22:27:44Z" },
  { id: "ns_1940", collector_norm: "bleymerjoseperdomo+amador@gmail.com", recorded_date: "2026-12-14", recorded_at: "2026-12-14T20:00:00Z", accepted_at: "2026-12-15T01:59:14Z", hours: 0.5297, status: "accepted", organization: "commercial", invite_code: "M5JTMH35", workplace: "Auto Services", task: "Vehicle Service & Repair", rate_usd: 9, amount_usd: 4.77, synced_at: "2026-12-17T22:27:44Z" },
  { id: "ns_0435", collector_norm: "bleymerjoseperdomo+amador@gmail.com", recorded_date: "2026-12-16", recorded_at: "2026-12-16T19:00:00Z", accepted_at: "2026-12-16T23:31:04Z", hours: 0.1613, status: "accepted", organization: "commercial", invite_code: "M5JTMH35", workplace: "Auto Services", task: "Vehicle Service & Repair", rate_usd: 9, amount_usd: 1.45, synced_at: "2026-12-17T22:27:44Z" },
  { id: "ns_1d83", collector_norm: "bleymerjoseperdomo+amador@gmail.com", recorded_date: "2026-12-16", recorded_at: "2026-12-16T20:00:00Z", accepted_at: "2026-12-17T00:01:08Z", hours: 0.7033, status: "accepted", organization: "commercial", invite_code: "M5JTMH35", workplace: "Auto Services", task: "Vehicle Service & Repair", rate_usd: 9, amount_usd: 6.33, synced_at: "2026-12-17T22:27:44Z" },
  { id: "ns_0350", collector_norm: "bleymerjoseperdomo+amador@gmail.com", recorded_date: "2026-12-16", recorded_at: "2026-12-16T21:00:00Z", accepted_at: "2026-12-16T23:19:49Z", hours: 0.4047, status: "accepted", organization: "commercial", invite_code: "M5JTMH35", workplace: "Auto Services", task: "Vehicle Service & Repair", rate_usd: 9, amount_usd: 3.64, synced_at: "2026-12-17T22:27:44Z" },
];

const BLEYMER_MANUAL = [
  { id: "m-1", email_norm: "bleymerjoseperdomo+amador@gmail.com", mes: "2026-12", fecha: "2026-12-17", horas: 2.5, tarifa_usd: 3, concepto: "Horas previas registradas manualmente", nota: "Carga manual inicial" },
];

await test("resolveAgentRate: solo TTAI commercial cobra $4/h, residential queda en $2/h", () => {
  assert.equal(resolveAgentRate("bleymerjoseperdomo+amador@gmail.com", "commercial", TARIFAS).rate_usd, 4);
  assert.equal(resolveAgentRate("otro@gmail.com", "commercial", TARIFAS).rate_usd, 4);
  assert.equal(resolveAgentRate("otro@gmail.com", "residential", TARIFAS).rate_usd, 2);
  assert.equal(resolveAgentRate("otro@gmail.com", "commercial", []).rate_usd, 4);
  assert.equal(resolveAgentRate("otro@gmail.com", "residential", []).rate_usd, 2);
});

await test("resolveAgentRate: override por email tiene prioridad y respeta activo=false", () => {
  const custom = [
    ...TARIFAS,
    { scope_type: "email", scope_value: "vip@byp.com", organization: "residential", tarifa_usd: 3.5, etiqueta: "VIP", activo: true },
    { scope_type: "email", scope_value: "inactivo@byp.com", organization: "*", tarifa_usd: 99, etiqueta: "Off", activo: false },
  ];
  assert.equal(resolveAgentRate("VIP@byp.com", "residential", custom).rate_usd, 3.5);
  assert.equal(resolveAgentRate("vip@byp.com", "commercial", custom).rate_usd, 4);
  assert.equal(resolveAgentRate("inactivo@byp.com", "residential", custom).rate_usd, 2);
});

await test("Bleymer exacto: 2.3889 h TTAI ($9.56) + 2.5 h manual ($7.50) = $17.06", () => {
  const ttai = summarizeTtai(BLEYMER_TTAI, "bleymerjoseperdomo+amador@gmail.com", TARIFAS);
  assert.equal(ttai.approved_hours, 2.3889);
  assert.equal(ttai.approved_sessions, 5);
  assert.equal(ttai.pending_hours, 0);
  assert.equal(ttai.breakdown.length, 1);
  assert.equal(ttai.breakdown[0].amount_usd, 9.56);

  const fin = buildFinanceSummary(ttai, BLEYMER_MANUAL);
  assert.equal(fin.ttai_amount_usd, 9.56);
  assert.equal(fin.manual_hours, 2.5);
  assert.equal(fin.manual_amount_usd, 7.5);
  assert.equal(fin.payable_hours, 4.8889);
  assert.equal(fin.total_usd, 17.06);
  assert.equal(fin.breakdown.length, 2);
});

await test("summarizeTtai nunca expone rate_usd, amount_usd ni raw del partner", () => {
  const ttai = summarizeTtai(BLEYMER_TTAI, "bleymerjoseperdomo+amador@gmail.com", TARIFAS);
  const serialized = JSON.stringify(ttai);
  assert.equal(serialized.includes('"rate_usd":9'), false);
  assert.equal(serialized.includes('"amount_usd":5.31'), false);
  assert.equal(serialized.includes('"secret"'), false);
  assert.equal(ttai.sessions[0].agent_rate_usd, 4);
  assert.equal("raw" in ttai.sessions[0], false);
  assert.equal("rate_usd" in ttai.sessions[0], false);
});

await test("buildValidation cubre matched, pending_sync, ttai_ahead, minute_offline y reviewing", () => {
  const matched = buildValidation(
    { recorded_hours: 2.3889, approved_hours: 2.3889, pending_hours: 0, rejected_hours: 0 },
    { approved_hours: 2.3889, pending_hours: 0 },
    true,
    "2026-12-17T22:27:44Z",
  );
  assert.equal(matched.status, "matched");
  assert.equal(matched.diff_approved_hours, 0);

  const pendingSync = buildValidation(
    { recorded_hours: 3, approved_hours: 3, pending_hours: 0, rejected_hours: 0 },
    { approved_hours: 2, pending_hours: 0 },
    true,
    null,
  );
  assert.equal(pendingSync.status, "pending_sync");
  assert.equal(pendingSync.diff_approved_hours, 1);

  const ahead = buildValidation(
    { recorded_hours: 1, approved_hours: 1, pending_hours: 0, rejected_hours: 0 },
    { approved_hours: 2.5, pending_hours: 0 },
    true,
    null,
  );
  assert.equal(ahead.status, "ttai_ahead");

  const offline = buildValidation(
    { recorded_hours: 0, approved_hours: 0, pending_hours: 0, rejected_hours: 0 },
    { approved_hours: 2, pending_hours: 0 },
    false,
    null,
  );
  assert.equal(offline.status, "minute_offline");

  const reviewing = buildValidation(
    { recorded_hours: 1, approved_hours: 0, pending_hours: 1, rejected_hours: 0 },
    { approved_hours: 0, pending_hours: 0.5 },
    true,
    null,
  );
  assert.equal(reviewing.status, "reviewing");
});

await test("En revisión suma la diferencia positiva de sincronización al QA pendiente", () => {
  assert.equal(pendingSyncHours(79.19, 76.30), 2.89);
  assert.equal((1.25 + pendingSyncHours(79.19, 76.30)).toFixed(2), "4.14");
  assert.equal(pendingSyncHours(76.32, 76.30), 0);
  assert.equal(pendingSyncHours(76, 77), 0);
});

await test("summarizeMinute clasifica approved, pending y rejected", () => {
  const win = monthWindowForKey("2026-12");
  const nowMs = Date.parse("2026-12-17T23:00:00Z");
  const s = summarizeMinute(
    [
      { id: "1", recordedAt: "2026-12-16T15:00:00Z", totalDurationMs: 3600000, fileCount: 2, reviewStatus: "accepted" },
      { id: "2", recordedAt: "2026-12-16T16:00:00Z", totalDurationMs: 1800000, fileCount: 1, reviewStatus: "pending", flag: { flaggedVideoCount: 1 } },
      { id: "3", recordedAt: "2026-12-16T17:00:00Z", totalDurationMs: 900000, fileCount: 1, reviewStatus: "pending" },
      { id: "4", recordedAt: "2026-11-30T10:00:00Z", totalDurationMs: 7200000, fileCount: 4, reviewStatus: "accepted" }, // otro mes
    ],
    win.start,
    win.end,
    nowMs,
  );
  assert.equal(s.recorded_hours, 1.75);
  assert.equal(s.approved_hours, 1);
  assert.equal(s.rejected_hours, 0.5);
  assert.equal(s.pending_hours, 0.25);
  assert.equal(s.videos, 4);
  assert.equal(s.sessions, 3);
});

await test("sessionReviewState reconoce estados en inglés y español en ambos campos", () => {
  assert.equal(sessionReviewState({ reviewStatus: "APPROVED" }), "approved");
  assert.equal(sessionReviewState({ review_status: "PENDING" }), "pending");
  assert.equal(sessionReviewState({ status: "REJECTED" }), "rejected");
  assert.equal(sessionReviewState({ reviewStatus: "APROBADO" }), "approved");
  assert.equal(sessionReviewState({ status: "pendiente" }), "pending");
  assert.equal(sessionReviewState({ status: "rechazado" }), "rejected");
});

await test("parseMonthKey valida formato YYYY-MM", () => {
  const ref = new Date("2026-12-17T22:00:00Z");
  assert.equal(parseMonthKey("2026-11", ref), "2026-11");
  assert.equal(parseMonthKey("2026-13", ref), "2026-12");
  assert.equal(parseMonthKey("invalid", ref), "2026-12");
});

await test("onRequest: Minute sessions, snapshots privados, modo offline, refresh y anti-spoof", async () => {
  const origFetch = globalThis.fetch;
  const writes = [];
  let minuteOnline = true;
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    const method = (init.method || "GET").toUpperCase();
    if (u.includes("/rest/v1/rpc/minute_app_sessions_sync")) {
      const body = JSON.parse(init.body);
      writes.push({ path: "minute_app_sessions_sync", body });
      return new Response(JSON.stringify(2), { status: 200 });
    }
    if (u.includes("/rest/v1/podio_minute_monthly")) {
      writes.push({ path: "podio_minute_monthly", body: JSON.parse(init.body) });
      return new Response(null, { status: 201 });
    }
    if (u.includes("/rest/v1/rpc/minute_app_sessions_read")) {
      return new Response(JSON.stringify([{
        id: "cached-1", recorded_at: "2026-12-18T19:00:00Z", recorded_date: "2026-12-18",
        task: "Saved session", workplace: "Org", organization: "EmpowerLink",
        duration_seconds: 3600, videos: 2, status: "approved", synced_at: "2026-12-18T20:00:00Z",
      }]), { status: 200 });
    }
    if (u.includes("/rest/v1/rpc/get_podio_ttai_daily")) {
      return new Response(JSON.stringify([]), { status: 200 });
    }
    if (u.includes("/rest/v1/rpc/get_podio_fieldmotion_daily")) {
      return new Response(JSON.stringify([]), { status: 200 });
    }
    if (u.includes("/rest/v1/daily_podio")) {
      return new Response(JSON.stringify([]), { status: 200 });
    }
    if (u.includes("supabase.co") && method !== "GET") writes.push({ u, method });

    if (u.includes("accounts:signInWithPassword")) {
      const body = JSON.parse(init.body);
      if (body.password !== "ok-pass") {
        return new Response(JSON.stringify({ error: { message: "INVALID_LOGIN_CREDENTIALS" } }), { status: 400 });
      }
      return new Response(JSON.stringify({ email: body.email, idToken: "tok-1", refreshToken: "ref-1", localId: "u1", expiresIn: "3600" }), { status: 200 });
    }
    if (u.includes("accounts:lookup")) {
      const body = JSON.parse(init.body);
      if (body.idToken === "expired") {
        return new Response(JSON.stringify({ error: { message: "INVALID_ID_TOKEN" } }), { status: 400 });
      }
      return new Response(JSON.stringify({ users: [{ email: "bleymerjoseperdomo+amador@gmail.com", localId: "u1" }] }), { status: 200 });
    }
    if (u.includes("securetoken.googleapis.com/v1/token")) {
      return new Response(JSON.stringify({ id_token: "tok-2", refresh_token: "ref-2", expires_in: "3600" }), { status: 200 });
    }
    if (u.includes("/rest/v1/eod_agent_aliases")) {
      return new Response(JSON.stringify([{ minute_email: "bleymerjoseperdomo+amador@gmail.com", podio_agent: "Bleymer Jose Amador Perdomo", empresa: null, telefono: null, note: null }]), { status: 200 });
    }
    if (u.includes("/rest/v1/ttai_new_codes_sessions")) {
      // Verifica que nunca pedimos rate_usd/amount_usd/raw en el SELECT.
      assert.equal(u.includes("rate_usd"), false);
      assert.equal(u.includes("amount_usd"), false);
      assert.equal(u.includes("raw"), false);
      return new Response(JSON.stringify(BLEYMER_TTAI), { status: 200 });
    }
    if (u.includes("/rest/v1/app_horas_manuales")) {
      return new Response(JSON.stringify(BLEYMER_MANUAL), { status: 200 });
    }
    if (u.includes("/rest/v1/app_tarifas")) {
      return new Response(JSON.stringify(TARIFAS), { status: 200 });
    }
    if (u.includes("/api/v1/users/me")) {
      if (!minuteOnline) return new Response(JSON.stringify({ error: "Minute offline" }), { status: 503 });
      return new Response(JSON.stringify({ organizations: [{ resourceKey: "org-1", name: "Commercial" }] }), { status: 200 });
    }
    if (u.includes("/api/v1/organizations/org-1/sessions")) {
      if (!minuteOnline) return new Response(JSON.stringify({ error: "Minute offline" }), { status: 503 });
      return new Response(JSON.stringify({
        sessions: [
          { sessionId: "m1", recordedAt: "2026-12-14T18:00:00Z", totalDurationMs: Math.round(1.1196 * 3600000), fileCount: 3, reviewStatus: "accepted", taskName: "Recording A", raw: { private: true } },
          { sessionId: "m2", recordedAt: "2026-12-16T19:00:00Z", totalDurationMs: Math.round(1.2693 * 3600000), fileCount: 4, reviewStatus: "accepted", taskName: "Recording B" },
          { sessionId: "old", recordedAt: "2026-11-30T19:00:00Z", totalDurationMs: 3600000, fileCount: 1, reviewStatus: "accepted" },
        ],
      }), { status: 200 });
    }
    return new Response("not found", { status: 404 });
  };

  const env = { SUPABASE_URL: "https://example.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "srv-key" };
  try {
    const h = await onRequest({ request: new Request("https://bypsolutionsbpo.com/aitrainer/app/api/health"), env });
    assert.equal(h.status, 200);
    assert.equal((await h.json()).supabase, true);

    const bad = await onRequest({
      request: new Request("https://bypsolutionsbpo.com/aitrainer/app/api/login", {
        method: "POST",
        body: JSON.stringify({ email: "bleymerjoseperdomo+amador@gmail.com", password: "wrong" }),
      }),
      env,
    });
    assert.equal(bad.status, 401);

    const ok = await onRequest({
      request: new Request("https://bypsolutionsbpo.com/aitrainer/app/api/login", {
        method: "POST",
        body: JSON.stringify({ email: "BleymerJosePerdomo+amador@gmail.com", password: "ok-pass", month: "2026-12" }),
      }),
      env,
    });
    assert.equal(ok.status, 200);
    const payload = await ok.json();
    assert.equal(payload.data.user.first_name, "Bleymer");
    assert.equal(payload.data.user.full_name, "Bleymer Jose Amador Perdomo");
    assert.equal(payload.data.finance.total_usd, 17.06);
    assert.equal(payload.data.validation.status, "matched");
    assert.equal(payload.data.minute.month.videos, 7);
    assert.equal(payload.data.minute.sessions.length, 2);
    assert.equal(payload.data.minute.sessions[0].task, "Recording B");
    assert.equal(payload.data.minute.sessions[1].status, "approved");
    assert.equal("raw" in payload.data.minute.sessions[1], false);
    assert.equal(payload.data.minute.sessions_truncated, false);
    assert.equal(payload.data.minute.sessions_source, "live");
    assert.equal(round2(payload.data.minute.month.recorded_hours), 2.39);
    assert.equal(round4(payload.data.ttai.month.approved_hours), 2.3889);
    assert.equal("password" in payload.session, false);
    assert.equal(writes.length, 2);
    assert.equal(writes[0].path, "minute_app_sessions_sync");
    assert.equal(writes[0].body.p_email, "bleymerjoseperdomo+amador@gmail.com");
    assert.equal(JSON.stringify(writes[0].body).includes("private"), false);
    assert.deepEqual(writes[1], { path: "podio_minute_monthly", body: {
      nombre: "bleymer jose amador perdomo",
      mes: "2026-12-01",
      recorded_hours: 2.3889,
      approved_hours: 2.3889,
      rejected_hours: 0,
      pending_hours: 0,
      synced_at: payload.data.generated_at,
    } });

    // Si Minute no responde, se puede mostrar el último snapshot de sesiones
    // sin presentarlo como un total de horas válido.
    minuteOnline = false;
    const offline = await onRequest({
      request: new Request("https://bypsolutionsbpo.com/aitrainer/app/api/dashboard", {
        method: "POST",
        headers: { Authorization: "Bearer tok-1" },
        body: JSON.stringify({ month: "2026-12" }),
      }),
      env,
    });
    assert.equal(offline.status, 200);
    const offlinePayload = await offline.json();
    assert.equal(offlinePayload.data.minute.ok, false);
    assert.equal(offlinePayload.data.minute.sessions_source, "cached");
    assert.equal(offlinePayload.data.minute.sessions[0].task, "Saved session");
    assert.equal(offlinePayload.data.minute.month.recorded_hours, 0);
    minuteOnline = true;

    // Token expirado -> rota via refreshToken y rechaza email falso en body.
    const ref = await onRequest({
      request: new Request("https://bypsolutionsbpo.com/aitrainer/app/api/dashboard", {
        method: "POST",
        headers: { Authorization: "Bearer expired" },
        body: JSON.stringify({ email: "victima@otro.com", refreshToken: "ref-1", month: "2026-12" }),
      }),
      env,
    });
    assert.equal(ref.status, 200);
    const refPayload = await ref.json();
    assert.equal(refPayload.session.idToken, "tok-2");
    assert.equal(refPayload.data.user.email, "bleymerjoseperdomo+amador@gmail.com");

    // Sin token -> 401.
    const unauth = await onRequest({
      request: new Request("https://bypsolutionsbpo.com/aitrainer/app/api/dashboard", {
        method: "POST",
        body: JSON.stringify({}),
      }),
      env,
    });
    assert.equal(unauth.status, 401);

    // Las consultas offline y sin autorización no pisan el resumen de Podio.
    assert.deepEqual(writes.map((write) => write.path), [
      "minute_app_sessions_sync", "podio_minute_monthly",
      "minute_app_sessions_sync", "podio_minute_monthly",
    ]);
  } finally {
    globalThis.fetch = origFetch;
  }
});

await test("El pago de onboarding usa solo el roster por correo de sesión", async () => {
  const origFetch = globalThis.fetch;
  const calls = [];
  let active = true;
  let saved = null;
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u.includes("accounts:lookup")) {
      return Response.json({ users: [{ email: "minute@example.com", localId: "u10" }] });
    }
    assert.ok(u.endsWith("/rest/v1/rpc/onboarding_pago_roster"), u);
    const body = JSON.parse(init.body);
    calls.push(body);
    if (active && body.p_binance_id) saved = body.p_binance_id;
    return Response.json([{ activo: active, binance_id: saved }]);
  };
  const env = { SUPABASE_URL: "https://example.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "srv-key" };
  const payment = (id) => onRequest({ env, request: new Request("https://bypsolutionsbpo.com/aitrainer/app/api/payment", {
    headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
    ...(id ? { method: "POST", body: JSON.stringify({ binance_id: id, email: "otro@example.com" }) } : {}),
  }) });
  try {
    assert.equal((await (await payment()).json()).payment.falta, true);
    const res = await payment("1234-5678");
    assert.equal(res.status, 200);
    assert.equal((await res.json()).payment.source, "rooster_interno");
    assert.equal((await (await payment()).json()).payment.binance_id, "12345678");
    active = false;
    assert.equal((await payment("12345679")).status, 403);
    assert.deepEqual(calls.map((c) => c.p_minute_email), Array(4).fill("minute@example.com"));
    assert.deepEqual(calls.map((c) => c.p_binance_id), [null, "12345678", null, "12345679"]);
  } finally {
    globalThis.fetch = origFetch;
  }
});

await test("POST /payment legado crea la ficha y la vincula cuando no existe", async () => {
  const origFetch = globalThis.fetch;
  const writes = [];
  let createdRow = null;
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    const method = (init.method || "GET").toUpperCase();
    if (u.includes("accounts:lookup")) {
      return new Response(
        JSON.stringify({ users: [{ email: "nuevo.agente@example.com", localId: "u9" }] }),
        { status: 200 },
      );
    }
    if (u.includes("/api/v1/users/me")) {
      return new Response(JSON.stringify({ displayName: "Nuevo Agente" }), { status: 200 });
    }
    if (u.includes("supabase.co")) {
      if (method !== "GET") writes.push({ u, method, prefer: (init.headers || {}).Prefer || "" });
      if (u.includes("/rest/v1/leads_empresas_ia")) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (u.includes("/rest/v1/rpc/eod_identity_names")) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (u.includes("/rest/v1/eod_agent_aliases")) {
        if (method === "POST") return new Response(null, { status: 201 });
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (u.includes("/rest/v1/ttai_collector_alias")) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (u.includes("/rest/v1/recruits")) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (u.includes("/rest/v1/equipo_tier2")) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (u.includes("/rest/v1/equipo_empowerlink")) {
        if (method === "POST") {
          const body = JSON.parse(init.body);
          createdRow = {
            nombre: body.nombre,
            email: body.email,
            id: null,
            participante_id: null,
            correo_institucional: null,
            binance_id: null,
            status: body.status,
            skipped: false,
            locked: false,
            updated_at: "2026-12-19T21:00:00Z",
          };
          return new Response(JSON.stringify([createdRow]), { status: 201 });
        }
        if (method === "PATCH") {
          const body = JSON.parse(init.body);
          createdRow = { ...createdRow, ...body };
          return new Response(JSON.stringify([createdRow]), { status: 200 });
        }
        return new Response(JSON.stringify([]), { status: 200 });
      }
      return new Response(JSON.stringify([]), { status: 200 });
    }
    return new Response("not found", { status: 404 });
  };
  const env = { SUPABASE_URL: "https://example.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "srv-key" };
  try {
    const res = await onRequest({
      request: new Request("https://bypsolutionsbpo.com/aitrainer/app/api/payment", {
        method: "POST",
        headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
        body: JSON.stringify({ binance_id: "1234-5678" }),
      }),
      env,
    });
    assert.equal(res.status, 200);
    const payload = await res.json();
    assert.equal(payload.ok, true);
    assert.equal(payload.payment.binance_id, "12345678");
    assert.equal(payload.payment.source, "equipo_empowerlink");

    const insert = writes.find((w) => w.u.includes("/rest/v1/equipo_empowerlink") && w.method === "POST");
    assert.ok(insert, "debe crear la ficha en equipo_empowerlink");
    assert.ok(insert.prefer.includes("return=representation"));

    const patch = writes.find((w) => w.u.includes("/rest/v1/equipo_empowerlink") && w.method === "PATCH");
    assert.ok(patch);
    assert.ok(patch.u.includes("nombre=eq."));

    const alias = writes.find((w) => w.u.includes("/rest/v1/eod_agent_aliases") && w.method === "POST");
    assert.ok(alias, "debe crear el alias para vincular el correo");
    assert.ok(alias.prefer.includes("ignore-duplicates"));
  } finally {
    globalThis.fetch = origFetch;
  }
});

await test("pago residencial Podio: combina fuentes, tier, ajuste y referido exacto", () => {
  const payout = calcularPagoPodio({
    period: "2026-12",
    targetEmail: "residencial@example.com",
    targetName: "Rosa Agente",
    members: [
      { id: "referrer-id", nombre: "Rosa Agente", email: "residencial@example.com", emails: [], tier: 2, horas_aprobadas: "0" },
      { id: "referred-id", nombre: "Recluta Exacta", email: "recluta@example.com", emails: [], tier: 1, horas_aprobadas: "0" },
    ],
    monthRows: [
      { nombre: "Rosa Agente", horas_aprobadas_mes: 45 },
      { nombre: "Recluta Exacta", horas_aprobadas_mes: 55 },
    ],
    tierRows: [
      { mes: "2026-12", nombre: "Rosa Agente", tier: 2, rango: "base" },
      { mes: "2026-12", nombre: "Recluta Exacta", tier: 1, rango: "base" },
    ],
    tier2Rows: [{ nombre: "Rosa Agente", email: "residencial@example.com", fecha: "2026-12-05", approved_hours: 5 }],
    ttaiRows: [{ nombre: "Rosa Agente", email: "residencial@example.com", fecha: "2026-12-06", approved_hours: 10 }],
    adjustments: [{ nombre: "Rosa Agente", ajuste_manual_monto: 0, ajuste_manual_dolares: 10, ajuste_manual_fecha: "2026-12-12" }],
    recruits: [
      { id: "referrer-id", full_name: "Rosa Agente", refer_id: null },
      { id: "referred-id", full_name: "Recluta Exacta", refer_id: "referrer-id" },
    ],
  });
  assert.equal(payout.status, "matched");
  assert.equal(payout.horas, 60);
  assert.equal(payout.tarifa_usd, 2.5);
  assert.equal(payout.pago_horas_usd, 160);
  assert.equal(payout.bono_referidos_usd, 11);
  assert.equal(payout.total_usd, 171);
});

await test("pago residencial Podio respeta tarifa por tier y mes", () => {
  const base = {
    targetEmail: "agente@example.com",
    members: [{ id: "agent-id", nombre: "Agente Podio", email: "agente@example.com", tier: 1, horas_aprobadas: "0" }],
    tierRows: [{ mes: "2026-12", nombre: "Agente Podio", tier: 1, rango: "base" }],
  };
  const diciembre = calcularPagoPodio({
    ...base,
    period: "2026-12",
    monthRows: [{ nombre: "Agente Podio", horas_aprobadas_mes: 105 }],
  });
  assert.equal(diciembre.tarifa_usd, 2.5);
  assert.equal(diciembre.pago_horas_usd, 266.65);

  const noviembre = calcularPagoPodio({
    ...base,
    period: "2026-11",
    members: [{ ...base.members[0], tier: 2 }],
    tierRows: [{ mes: "2026-11", nombre: "Agente Podio", tier: 2, rango: "base" }],
    monthRows: [{ nombre: "Agente Podio", horas_aprobadas_mes: 60 }],
  });
  assert.equal(noviembre.tarifa_usd, 3);
  assert.equal(noviembre.pago_horas_usd, 180);
});

await test("bono de referido no une una persona por un nombre parecido", () => {
  const payout = calcularPagoPodio({
    period: "2026-12",
    targetName: "Agente Referidor",
    members: [
      { id: "referrer-id", nombre: "Agente Referidor", email: "referrer@example.com", tier: 1 },
      { id: "member-id", nombre: "Recluta Nombre Completo", email: "member@example.com", tier: 1 },
    ],
    monthRows: [
      { nombre: "Agente Referidor", horas_aprobadas_mes: 0 },
      { nombre: "Recluta Nombre Completo", horas_aprobadas_mes: 60 },
    ],
    tierRows: [
      { mes: "2026-12", nombre: "Agente Referidor", tier: 1 },
      { mes: "2026-12", nombre: "Recluta Nombre Completo", tier: 1 },
    ],
    recruits: [
      { id: "referrer-id", full_name: "Agente Referidor" },
      { id: "referral-id", full_name: "Recluta" , refer_id: "referrer-id" },
    ],
  });
  assert.equal(payout.bono_referidos_usd, 0);
});

await test("ajuste horario Tier 1 no califica un referido antes de estar aprobado", () => {
  const payout = calcularPagoPodio({
    period: "2026-12",
    targetName: "Agente Referidor",
    members: [
      { id: "referrer-id", nombre: "Agente Referidor", email: "referrer@example.com", tier: 1 },
      { id: "referred-id", nombre: "Recluta Exacta", email: "referred@example.com", tier: 1 },
    ],
    monthRows: [
      { nombre: "Agente Referidor", horas_aprobadas_mes: 0 },
      { nombre: "Recluta Exacta", horas_aprobadas_mes: 40 },
    ],
    tierRows: [
      { mes: "2026-12", nombre: "Agente Referidor", tier: 1 },
      { mes: "2026-12", nombre: "Recluta Exacta", tier: 1 },
    ],
    adjustments: [{ nombre: "Recluta Exacta", ajuste_manual_monto: 20, ajuste_manual_dolares: 0 }],
    recruits: [
      { id: "referrer-id", full_name: "Agente Referidor" },
      { id: "referred-id", full_name: "Recluta Exacta", refer_id: "referrer-id" },
    ],
  });
  assert.equal(payout.bono_referidos_usd, 0);
});

await test("pago Podio usa alias de correo explícito y tier forzado compartido", () => {
  const payout = calcularPagoPodio({
    period: "2026-12",
    targetEmail: "yoscarymata09@gmail.com",
    members: [{ nombre: "Tayron Alvarez Mata", email: "principal@example.com", emails: [], tier: 1, horas_aprobadas: "0" }],
    monthRows: [{ nombre: "Tayron Alvarez Mata", horas_aprobadas_mes: 51 }],
    tierRows: [{ mes: "2026-12", nombre: "Tayron Alvarez Mata", tier: 1, rango: "base" }],
  });
  assert.equal(payout.status, "matched");
  assert.equal(payout.tier, 2);
  assert.equal(payout.tarifa_usd, 2.5);
  assert.equal(payout.total_usd, 127.5);
});

await test("pago residencial Podio no inventa cifra si falta el tier autoritativo", () => {
  const payout = calcularPagoPodio({
    period: "2026-12",
    targetEmail: "residencial@example.com",
    members: [{ id: "m1", nombre: "Rosa Agente", email: "residencial@example.com", tier: 1 }],
  });
  assert.equal(payout.status, "tier_unavailable");
});

console.log(`\nALL ${passed} TESTS PASSED`);
