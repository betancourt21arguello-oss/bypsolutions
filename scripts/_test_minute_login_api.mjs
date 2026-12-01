/**
 * Prueba de integración del endpoint /aitrainer/login/api/sync con `fetch`
 * simulado: no llama a Supabase ni a Minute de verdad.
 *
 * Que cubre:
 *   - Token requerido y token inválido.
 *   - Lectura de credenciales y ventana operativa correcta.
 *   - Login OK + sesión dentro de la ventana => logged_in / confiable.
 *   - Login fallido => error, confiable=false, no se cuenta como "sin login".
 *   - Guardado por lote (RPC) y next_offset.
 *
 * Uso: node scripts/_test_minute_login_api.mjs
 */
import { buildSync } from "esbuild";

const salida = buildSync({
  entryPoints: ["functions/aitrainer/login/api/[[path]].js"],
  bundle: true,
  format: "esm",
  platform: "neutral",
  target: "es2022",
  write: false,
  logLevel: "silent",
}).outputFiles[0].text;

const mod = await import(
  "data:text/javascript;base64," + Buffer.from(salida).toString("base64")
);
const { onRequest, operatingDay } = mod;

let fallos = 0;
const ok = (nombre, cond, extra = "") => {
  if (!cond) fallos++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${nombre}${extra ? " :: " + extra : ""}`);
};
const eq = (nombre, a, b) =>
  ok(nombre, JSON.stringify(a) === JSON.stringify(b), `esperado ${JSON.stringify(b)}, obtenido ${JSON.stringify(a)}`);

const win = operatingDay(new Date());
const dentro = new Date(win.startMs + 2 * 3600000).toISOString(); // +2h de la apertura
const fueraAntes = new Date(win.startMs - 3600000).toISOString();
const fueraDespues = new Date(win.endMs + 3600000).toISOString();

/* --------------------------------------------------------------- mock fetch */

function respuesta(status, body, headers = {}) {
  return new Response(body == null ? "" : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

let llamadas = [];
globalThis.fetch = async (url, options = {}) => {
  const u = String(url);
  llamadas.push({ url: u, method: options.method || "GET" });

  if (u.includes("/rest/v1/minute_credenciales")) {
    return respuesta(200, [
      {
        email_minute: "ok@test.com",
        clave_minute: "secreta",
        agente_nombre: "Agente OK",
        origen: "tier1",
        verificado: true,
      },
      {
        email_minute: "bad@test.com",
        clave_minute: "mala",
        agente_nombre: "Agente Malo",
        origen: "tier2",
        verificado: false,
      },
    ]);
  }

  if (u.includes("/rest/v1/minute_login_dia")) {
    return respuesta(200, []);
  }

  if (u.includes("/rest/v1/rpc/minute_login_sync_save")) {
    return respuesta(200, { ok: true, saved: 2 });
  }

  if (u.includes("identitytoolkit")) {
    const body = JSON.parse(options.body || "{}");
    if (body.email === "ok@test.com" && body.password === "secreta") {
      return respuesta(200, { idToken: "id-ok", localId: "uid-ok", email: body.email });
    }
    return respuesta(400, { error: { message: "INVALID_PASSWORD" } });
  }

  if (u.includes("/api/v1/users/me")) {
    return respuesta(200, {
      resourceKey: "user-ok",
      organizations: [{ resourceKey: "org1", name: "Org 1", role: "member" }],
    });
  }

  if (u.includes("/api/v1/organizations/org1/sessions")) {
    return respuesta(200, {
      sessions: [
        // dentro: una sesión de 2 minutos
        { sessionId: "s1", recordedAt: dentro, totalDurationMs: 120000, fileCount: 3, taskId: "t1" },
        // antes: NO debe contar
        { sessionId: "s2", recordedAt: fueraAntes, totalDurationMs: 600000, fileCount: 1, taskId: "t1" },
        // después: NO debe contar
        { sessionId: "s3", recordedAt: fueraDespues, totalDurationMs: 600000, fileCount: 1, taskId: "t1" },
      ],
    });
  }

  return respuesta(404, { error: "mock no configurado: " + u });
};

/* ------------------------------------------------------------------ helpers */

function request(path, token, method = "POST") {
  const headers = token ? { "x-login-token": token } : {};
  return new Request("https://portal.test/aitrainer/login/api" + path, { method, headers });
}

const env = {
  SUPABASE_URL: "https://sb.test",
  SUPABASE_SERVICE_ROLE_KEY: "svc",
  MINUTE_API_KEY: "fb",
  MINUTE_LOGIN_TOKEN: "token-test",
  MINUTE_LOGIN_MIN_INTERVAL_MS: "1",
  MINUTE_LOGIN_JITTER_MS: "0",
  MINUTE_LOGIN_SKIP_MINUTES: "0",
  MINUTE_LOGIN_BATCH: "2",
};

/* -------------------------------------------------------------------- casos */

// 1. Health sin token.
{
  const res = await onRequest({ request: request("", null, "GET"), env });
  const j = await res.json();
  eq("health responde 200", res.status, 200);
  eq("health no exige token para leer estado", j.ok, true);
  eq("health reporta fecha operativa", j.fecha_operativa, win.fecha);
}

// 2. Token inválido.
{
  llamadas = [];
  const res = await onRequest({ request: request("/sync", "otro"), env });
  eq("token inválido -> 401", res.status, 401);
  eq("token inválido no toca Supabase", llamadas.length, 0);
}

// 3. Sin MINUTE_LOGIN_TOKEN configurado -> falla cerrado.
{
  const res = await onRequest({
    request: request("/sync", "token-test"),
    env: { ...env, MINUTE_LOGIN_TOKEN: "" },
  });
  eq("sin token configurado -> 500", res.status, 500);
}

// 4. Sync real (mock): un login OK con sesión dentro de la ventana y uno fallido.
{
  llamadas = [];
  const res = await onRequest({ request: request("/sync", "token-test"), env });
  const j = await res.json();
  eq("sync responde 200", res.status, 200);
  eq("procesa las 2 credenciales", j.batch.processed, 2);
  eq("next_offset avanza", j.next_offset, 2);
  eq("un login confirmado", j.resumen.con_login, 1);
  eq("el login fallido NO se pinta como sin login", j.resumen.sin_login, 0);
  eq("el login fallido queda como sin dato", j.resumen.sin_dato, 1);

  const okRow = j.results.find((r) => r.email === "ok@test.com");
  const badRow = j.results.find((r) => r.email === "bad@test.com");
  eq("agente OK: logged_in", okRow.logged_in, true);
  eq("agente OK: confiable", okRow.confiable, true);
  eq("agente OK: minutos de la ventana", okRow.minutos, 2);
  eq("agente OK: 1 sesión", okRow.sesiones, 1);
  eq("agente malo: logged_in false", badRow.logged_in, false);
  eq("agente malo: confiable false", badRow.confiable, false);
  ok("agente malo: error de login", String(badRow.error || "").includes("login"));

  ok(
    "se guardó por RPC",
    llamadas.some((c) => c.url.includes("/rpc/minute_login_sync_save")),
  );
  ok(
    "no se llamó al detalle de sesión (menos huella)",
    !llamadas.some((c) => /\/sessions\/[^/]+$/.test(c.url)),
  );
  ok(
    "no se pidió tasks/uploads (menos huella)",
    !llamadas.some((c) => c.url.includes("/tasks") || c.url.includes("/uploads")),
  );
}

// 5. dry=1 no llama a Minute y no escribe.
{
  llamadas = [];
  const res = await onRequest({
    request: request("/sync?dry=1", "token-test"),
    env,
  });
  const j = await res.json();
  eq("dry responde 200", res.status, 200);
  eq("dry anuncia las credenciales", j.credenciales.length, 2);
  ok("dry no llama a Minute", !llamadas.some((c) => c.url.includes("identitytoolkit")));
  ok("dry no escribe en Supabase", !llamadas.some((c) => c.method === "POST"));
}

// 6. Lote corto: si la consulta devuelve menos que el límite, termina.
{
  llamadas = [];
  const res = await onRequest({ request: request("/sync?limit=2", "token-test"), env });
  const j = await res.json();
  eq("lote de 2 termina", j.next_offset, 2);
}

console.log(fallos === 0 ? "\nTodo OK" : `\n${fallos} fallo(s)`);
process.exit(fallos === 0 ? 0 : 1);
