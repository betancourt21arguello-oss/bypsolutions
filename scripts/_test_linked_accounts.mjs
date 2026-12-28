/**
 * Cuentas vinculadas: entrar con cualquiera de los correos de una persona debe
 * dar el mismo panel en /aitrainer/eod y /aitrainer/app.
 *
 *   node scripts/_test_linked_accounts.mjs
 */
import assert from "node:assert/strict";
import { onRequest as eod } from "../functions/aitrainer/eod/api/[[path]].js";
import { onRequest as app } from "../functions/aitrainer/app/api/[[path]].js";
import { calcularPagoPodio } from "../aitrainer/podio/src/utils/podioPayout.js";
import { getEmailsAdicionales } from "../aitrainer/podio/src/utils/rosterAliases.js";

let passed = 0;
async function test(name, fn) {
  await fn();
  passed++;
  console.log("PASS: " + name);
}

const A = "ana.perez@gmail.com";
const B = "ana.perez+dos@gmail.com";
const BUZON = "ana.perez@empowerlinkbpo.net";
const NOMBRE = "Ana Maria Perez Diaz";
const PASS = { [A]: "clave-a", [B]: "clave-b" };
const now = new Date();
// Hace 5 minutos: siempre "hoy" salvo en los primeros 5 min del dia de Venezuela.
const ts = new Date(now.getTime() - 5 * 60000).toISOString();
const month = new Date(now.getTime() - 4 * 3600000).toISOString().slice(0, 7);

/** Backend simulado de Firebase + Minute + Supabase con filtros reales. */
function world(over = {}) {
  const w = {
    aliases: [
      { minute_email: A, podio_agent: NOMBRE, note: "tipo: Correo de registro", empresa: null, telefono: null },
      { minute_email: B, podio_agent: NOMBRE, note: "tipo: Relacionado", empresa: null, telefono: "0414" },
      { minute_email: BUZON, podio_agent: NOMBRE, note: "tipo: Buzón EmpowerLink", empresa: null, telefono: null },
    ],
    creds: [
      { email_minute: A, clave_minute: PASS[A] },
      { email_minute: B, clave_minute: PASS[B] },
    ],
    equipo: [{ nombre: NOMBRE, id: "eq-1", email: null, correo_institucional: null, binance_id: "111222333", supervisor: "Sup", nivel: "plata", status: "submitted" }],
    tier2: [{ id: "t2-1", full_name: "Ana Perez", email: B, binance_id: "999888777", status: "complete" }],
    metas: [],
    leads: [],
    podio: [{ nombre: NOMBRE, miembro_key: "t1:eq-1", tier: 1, email: null, emails: [A, B, BUZON], horas_aprobadas: "10" }],
    minutes: { [A]: 60, [B]: 30 },
    down: new Set(),
    writes: [],
    logins: [],
    count: 0,
    ...over,
  };
  const reply = (data, status = 200) => new Response(JSON.stringify(data), { status });
  const filtered = (rows, params) =>
    rows.filter((row) =>
      [...params].every(([k, v]) => {
        if (["select", "limit", "order", "on_conflict"].includes(k)) return true;
        const check = (col, expr) => {
          const val = String(row[col] ?? "").toLowerCase();
          if (expr.startsWith("eq.")) return val === expr.slice(3).toLowerCase();
          if (expr.startsWith("in.(")) {
            return [...expr.matchAll(/"([^"]*)"/g)].some((m) => m[1].toLowerCase() === val);
          }
          if (expr.startsWith("ilike.")) return val === expr.slice(6).toLowerCase();
          throw new Error("filtro no simulado: " + k + "=" + expr);
        };
        if (k === "or") {
          return [...v.matchAll(/(\w+)\.(in\.\([^)]*\)|eq\.[^,)]*)/g)].some((m) => check(m[1], m[2]));
        }
        return check(k, v);
      }),
    );

  globalThis.fetch = async (input, init = {}) => {
    w.count++;
    const url = new URL(String(input));
    const body = init.body ? JSON.parse(init.body) : null;
    if (url.pathname.endsWith("accounts:signInWithPassword")) {
      w.logins.push(body.email);
      return PASS[body.email] === body.password
        ? reply({ idToken: "tok:" + body.email, email: body.email, localId: "u", refreshToken: "r", expiresIn: "3600" })
        : reply({ error: { message: "INVALID_LOGIN_CREDENTIALS" } }, 400);
    }
    if (url.pathname.endsWith("accounts:lookup")) {
      return reply({ users: [{ email: body.idToken.slice(4), localId: "u" }] });
    }
    if (url.pathname.startsWith("/api/v1/")) {
      const who = String(init.headers.Authorization).replace("Bearer tok:", "");
      if (w.down.has(who)) return reply({ detail: "sin acceso" }, 403);
      if (url.pathname.endsWith("/users/me")) {
        const vacias = Array.from({ length: w.emptyOrgs || 0 }, (_, i) => ({ resourceKey: "vacia-" + i, name: "Vacia " + i }));
        return reply({ organizations: [...vacias, { resourceKey: "org-" + who, name: "Perle - Commercial" }] });
      }
      if (url.pathname.endsWith("/sessions")) {
        if (url.pathname.includes("/vacia-")) return reply({ sessions: [] });
        return reply({
          sessions: [{ sessionId: "s-" + who, totalDurationMs: w.minutes[who] * 60000, recordedAt: ts, fileCount: 1, taskId: "t", taskName: "T " + who, reviewStatus: "accepted" }],
        });
      }
      // El detalle solo se puede pedir con el token del dueño de la sesion.
      assert.ok(url.pathname.includes(encodeURIComponent("s-" + who)), "token ajeno en el detalle de sesion");
      return reply({ flag: null });
    }
    const table = url.pathname.replace("/rest/v1/", "");
    if ((init.method || "GET") !== "GET" && !table.startsWith("rpc/get_") && table !== "rpc/eod_identity_names") {
      w.writes.push({ table, body, query: url.searchParams });
    }
    if (table === "rpc/get_podio_equipo") return reply(w.podio);
    if (table === "rpc/eod_identity_names") return reply(body.p_email === B ? [{ nombre: "Ana Perez", prioridad: 1 }] : []);
    if (table === "eod_metas_usuario" && body) {
      w.metas = [body];
      return reply([]);
    }
    const source = {
      eod_agent_aliases: w.aliases, minute_credenciales: w.creds, equipo_empowerlink: w.equipo,
      equipo_tier2: w.tier2, eod_metas_usuario: w.metas, leads_empresas_ia: w.leads,
    }[table];
    if (init.method === "PATCH") return reply(filtered(source, url.searchParams).map((r) => ({ ...r, ...body })));
    if (source && !body) return reply(filtered(source, url.searchParams));
    return reply([]);
  };
  return w;
}

const env = {
  SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "k",
  MINUTE_QA_MIN_INTERVAL_MS: "0.001", MINUTE_QA_JITTER_MS: "0.001",
};
const call = async (handler, path, body, token) => {
  const res = await handler({
    env,
    request: new Request("https://byp.test/aitrainer/" + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
      body: JSON.stringify(body),
    }),
  });
  return { status: res.status, body: await res.json() };
};
const checkin = (email) => call(eod, "eod/api/checkin", { email, password: PASS[email] });
const login = (email) => call(app, "app/api/login", { email, password: PASS[email], month });
const sinCorreo = (value) =>
  JSON.parse(JSON.stringify(value, (k, v) => (["email", "generated_at", "updated_at", "synced_at"].includes(k) ? undefined : v)));

await test("EoD: mismo panel con cualquiera de los correos, sumando ambas cuentas", async () => {
  const wa = world();
  const a = await checkin(A);
  const wb = world();
  const b = await checkin(B);
  assert.equal(a.status, 200);
  assert.equal(a.body.daily.hours, 1.5);
  assert.equal(a.body.agent.nombre, NOMBRE);
  assert.equal(a.body.payment.binance_id, "111222333");
  assert.equal(a.body.linked_warning, null);
  assert.deepEqual(sinCorreo(a.body), sinCorreo(b.body));
  assert.ok(wa.count <= 41 && wb.count <= 41);
});

await test("EoD: cada snapshot guarda solo las horas de su cuenta (Podio no las suma dos veces)", async () => {
  for (const email of [A, B]) {
    const w = world();
    await checkin(email);
    const rows = w.writes.filter((x) => x.table === "eod_minute_residencial").flatMap((x) => x.body);
    const total = (e) => rows.filter((r) => r.email_minute === e).reduce((n, r) => n + r.horas_grabadas, 0);
    assert.equal(total(A), 1);
    assert.equal(total(B), 0.5);
    assert.ok(rows.every((r) => r.agente_nombre === NOMBRE));
    const keys = new Set(rows.map((r) => r.fecha + r.email_minute));
    assert.equal(keys.size, rows.length, "fila repetida en el upsert");
    assert.equal(JSON.stringify(w.writes.filter((x) => x.table !== "minute_credenciales")).includes("clave-"), false);
  }
});

await test("EoD: metas guardadas con un correo se ven con el otro", async () => {
  const w = world();
  await call(eod, "eod/api/goals", { email: B, password: PASS[B], meta_diaria: 7, meta_semanal: 30, meta_mensual: 90, usar_meta_personal: true });
  assert.equal(w.metas.length, 1);
  assert.equal((await checkin(A)).body.goals.daily, 7);
});

await test("EoD: el pago se edita en la misma ficha con cualquier correo", async () => {
  for (const email of [A, B]) {
    const w = world();
    const r = await call(eod, "eod/api/payment", { email, password: PASS[email], binance_id: "123456789" });
    assert.equal(r.status, 200);
    assert.deepEqual(w.writes.filter((x) => x.body.binance_id).map((x) => x.table), ["equipo_empowerlink"]);
  }
});

await test("EoD: el modo empresa vale para todos los correos de la persona", async () => {
  const w = () => {
    const x = world();
    x.aliases[1].note = "empresa-comodato";
    x.aliases[1].empresa = "Taller";
  };
  w();
  const a = await checkin(A);
  w();
  const b = await checkin(B);
  assert.equal(a.body.empresa_nombre, "Taller");
  assert.deepEqual(sinCorreo(a.body), sinCorreo(b.body));
});

await test("App: mismo panel con cualquiera de los correos", async () => {
  world();
  const a = await login(A);
  const w = world();
  const b = await login(B);
  assert.equal(a.status, 200);
  const da = a.body.data;
  assert.equal(da.minute.day.recorded_hours, 1.5);
  assert.equal(da.minute.sessions.length, 2);
  assert.equal(da.user.full_name, NOMBRE);
  assert.equal(da.user.telefono, "0414");
  assert.equal(da.minute.error, null);
  const orden = (d) => {
    const x = sinCorreo(d);
    x.minute.sessions.sort((p, q) => p.id.localeCompare(q.id));
    return x;
  };
  assert.deepEqual(orden(da), orden(b.body.data));
  const texto = JSON.stringify(b.body);
  assert.equal(texto.includes("clave-") || texto.includes("tok:" + A), false);
  const sync = w.writes.filter((x) => x.table === "rpc/minute_app_sessions_sync");
  assert.deepEqual(sync.map((x) => [x.body.p_email, x.body.p_rows.map((r) => r.id)]).sort(), [[A, ["s-" + A]], [B, ["s-" + B]]].sort());
  const monthly = w.writes.filter((x) => x.table === "podio_minute_monthly");
  assert.equal(monthly.length, 1);
  assert.equal(monthly[0].body.recorded_hours, 1.5);
  assert.equal(monthly[0].body.nombre, NOMBRE.toLowerCase());
});

await test("App: el metodo de pago es el mismo y se edita en la misma ficha", async () => {
  for (const email of [A, B]) {
    const w = world();
    const get = await app({ env, request: new Request("https://byp.test/aitrainer/app/api/payment", { headers: { Authorization: "Bearer tok:" + email } }) });
    assert.equal((await get.json()).payment.binance_id, "111222333");
    w.writes.length = 0;
    const r = await call(app, "app/api/payment", { binance_id: "123456789" }, "tok:" + email);
    assert.equal(r.status, 200);
    assert.deepEqual(w.writes.filter((x) => x.body.binance_id).map((x) => x.table), ["equipo_empowerlink"]);
  }
});

await test("Una cuenta vinculada que falla se avisa y no se guarda como 0 horas", async () => {
  const w = world({ down: new Set([B]) });
  const r = await checkin(A);
  assert.equal(r.body.daily.hours, 1);
  assert.match(r.body.linked_warning, /ana\.perez\+dos@gmail\.com/);
  const rows = w.writes.filter((x) => x.table === "eod_minute_residencial").flatMap((x) => x.body);
  assert.equal(rows.some((x) => x.email_minute === B), false);
  world({ down: new Set([B]) });
  assert.match((await login(A)).body.data.minute.error, /ana\.perez\+dos/);
});

await test("Entrar con la cuenta deshabilitada da lo mismo que entrar con la activa", async () => {
  const caida = () => world({ down: new Set([B]) });
  caida();
  const e1 = await checkin(A);
  const w = caida();
  const e2 = await checkin(B);
  assert.equal(e2.status, 200);
  assert.equal(e2.body.daily.hours, 1);
  assert.deepEqual(sinCorreo(e1.body), sinCorreo(e2.body));
  const rows = w.writes.filter((x) => x.table === "eod_minute_residencial").flatMap((x) => x.body);
  assert.equal(rows.some((x) => x.email_minute === B), false, "guardo 0 h de una cuenta ilegible");
  caida();
  const a1 = await login(A);
  caida();
  const a2 = await login(B);
  assert.equal(a2.body.data.minute.day.recorded_hours, 1);
  assert.deepEqual(sinCorreo(a1.body.data), sinCorreo(a2.body.data));
  // Si no se puede leer ninguna, es un error, nunca 0 horas.
  world({ down: new Set([A, B]) });
  assert.equal((await checkin(A)).status, 502);
  world({ down: new Set([A, B]) });
  assert.equal((await login(A)).body.data.minute.ok, false);
});

await test("Un alias automatico (nombre visible de Minute) no abre cuentas ajenas", async () => {
  const intruso = () => {
    const w = world();
    w.aliases[1].note = "aitrainer app";
    return w;
  };
  for (const enter of [checkin, login]) {
    let w = intruso();
    await enter(B); // el intruso no lee la cuenta de la persona
    assert.deepEqual(w.logins, [B]);
    w = intruso();
    await enter(A); // ni su cuenta se cuela en el panel de la persona
    assert.deepEqual(w.logins, [A]);
  }
});

await test("Se leen todas las organizaciones de cada cuenta (caso real: 5)", async () => {
  world({ emptyOrgs: 5 });
  assert.equal((await login(A)).body.data.minute.day.recorded_hours, 1.5);
  world({ emptyOrgs: 5 });
  assert.equal((await checkin(B)).body.daily.hours, 1.5);
});

await test("Una cuenta sin vinculos no consulta credenciales ni cambia de resultado", async () => {
  const w = world({ aliases: [] });
  const r = await checkin(A);
  assert.equal(r.body.daily.hours, 1);
  assert.deepEqual(w.logins, [A]);
});

await test("Hasta 5 cuentas con clave caben en el limite de subrequests", async () => {
  const extra = [1, 2, 3].map((n) => `ana${n}@gmail.com`);
  extra.forEach((e) => (PASS[e] = "clave-" + e));
  for (const enter of [checkin, login]) {
    const w = world();
    for (const e of extra) {
      w.aliases.push({ minute_email: e, podio_agent: NOMBRE, note: null });
      w.creds.push({ email_minute: e, clave_minute: PASS[e] });
      w.minutes[e] = 60;
    }
    const r = await enter(A);
    assert.equal(r.status, 200);
    const horas = r.body.daily ? r.body.daily.hours : r.body.data.minute.day.recorded_hours;
    assert.equal(horas, 4.5);
    assert.ok(w.count <= 43, "subrequests: " + w.count);
  }
});

await test("Pago Podio: ficha base + ficha Tier 2 de la misma persona se cobran juntas", () => {
  const base = {
    period: "2026-12",
    members: [
      { nombre: "Dennych Jose Pino Griman", miembro_key: "t1:1", tier: 1, email: null, emails: ["a@x.com", "t2@x.com"] },
      { nombre: "Dennych Pino", miembro_key: "t2:1", tier: 2, email: "t2@x.com", emails: null },
      { nombre: "Otra Persona", miembro_key: "t1:2", tier: 1, email: "otra@x.com" },
    ],
    monthRows: [{ nombre: "Dennych Jose Pino Griman", horas_aprobadas_mes: 44.3 }],
    tierRows: [{ mes: "2026-12", nombre: "Dennych Jose Pino Griman", tier: 2 }],
    tier2Rows: [{ nombre: "Dennych Pino", email: "t2@x.com", fecha: "2026-12-05", approved_hours: 10 }],
    targetName: "Dennych Jose Pino Griman",
    targetEmails: ["a@x.com", "t2@x.com"],
  };
  const a = calcularPagoPodio({ ...base, targetEmail: "a@x.com" });
  const b = calcularPagoPodio({ ...base, targetEmail: "t2@x.com" });
  assert.equal(a.status, "matched");
  assert.equal(a.horas, 54.3);
  assert.equal(a.tier, 2);
  assert.deepEqual(a, b);
  // Dos fichas base distintas siguen siendo ambiguas: nunca se inventa un pago.
  const dos = calcularPagoPodio({ ...base, targetEmail: "a@x.com", targetEmails: ["a@x.com", "otra@x.com"] });
  assert.equal(dos.status, "ambiguous");
});

await test("Podio: los tres correos de Mónica López se reconocen como la misma persona", () => {
  assert.deepEqual(
    getEmailsAdicionales("Mónica López").slice().sort(),
    ["mnicalopezluis+monica@gmail.com", "mnicalopezluis@gmail.com", "mnicaluis@gmail.com"].sort(),
  );
});

console.log(`\n${passed} pruebas OK`);
