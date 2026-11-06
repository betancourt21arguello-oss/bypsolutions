/**
 * Prueba end-to-end real del formulario público de Oferta Laboral
 * (https://bypsolutionsbpo.com/ingreso) contra la página YA publicada.
 *
 * ¿Por qué existe? El formulario vive en Cloudflare Pages como un único archivo
 * (React + Supabase JS) y escribe con la llave anónima; la única forma de
 * comprobar de verdad que "el enlace del reclutador funciona" es abrir la página
 * publicada, esperar el pre-llenado de la Google Sheet, llenar lo que falte,
 * firmar el canvas con eventos de mouse reales y enviar el formulario.
 *
 * Cómo funciona (sin dependencias: solo Node >= 21):
 *   1. Lanza Chrome/Edge headless con --remote-debugging-port.
 *   2. Se conecta al objetivo de página por CDP con el WebSocket nativo de Node.
 *   3. Navega a /ingreso?reclutador=..., espera el pre-llenado desde la hoja
 *      (reintentando la carga: gviz es un servicio vivo) y reporta qué campos
 *      llegaron, con el aviso de "faltantes" si la hoja no trae todo.
 *   4. Completa cédula, dirección, método de pago (Binance) y firma.
 *   5. Envía y exige una respuesta 2xx en el INSERT a /rest/v1/agentes_activos_bpo.
 *   6. Verifica la fila con la Management API de Supabase y la BORRA (la prueba
 *      nunca deja datos personales falsos en producción).
 *
 * Uso:
 *   node scripts/e2e-ingreso-live.mjs
 *   E2E_RECLUTADOR="Valeria Barcelo" node scripts/e2e-ingreso-live.mjs   # ejercicio de pre-llenado
 *   E2E_RECLUTADOR="Nadie" E2E_INTENTOS_HOJA=1 node scripts/e2e-ingreso-live.mjs  # sin fila en la hoja
 *   E2E_URL="https://bypsolutionsbpo.com/ingreso/?reclutador=Valeria%20Barcelo" node scripts/e2e-ingreso-live.mjs
 *
 * Requiere en .env: SUPABASE_ACCESS_TOKEN y VITE_SUPABASE_URL (para el project ref).
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

/**
 * Reclutador del enlace. Debe coincidir con la columna A ("Nombre") de la hoja
 * de reclutamiento: con un nombre que no exista en la hoja se ejercita el camino
 * sin registro (sheet_row null y nombre tomado del parámetro del enlace).
 */
const RECLUTADOR = process.env.E2E_RECLUTADOR || "Valeria Barcelo";
const URL_INGRESO =
  process.env.E2E_URL ||
  `https://bypsolutionsbpo.com/ingreso/?reclutador=${encodeURIComponent(RECLUTADOR)}`;
const PORT = Number(process.env.E2E_PORT || 9333);
const CEDULA_TEST = "99999999";
const DIRECCION_TEST = "Av. Prueba Automatica, Torre E2E, piso 4, Caracas";
const SALARIO_TEST = "500 USD (prueba E2E)";
const FECHA_TEST = "01/10/2026";
const FRECUENCIA_TEST = "Quincenal (prueba E2E)";
const CARGO_TEST = "Agente de soporte (prueba E2E)";
const BINANCE_TEST = "123456789";
/** Reintentos de carga si la hoja no devuelve la fila del enlace (gviz es un servicio vivo). */
const INTENTOS_HOJA = Math.max(1, Number(process.env.E2E_INTENTOS_HOJA) || 3);
const SHOT = process.env.E2E_SHOT || path.join(os.tmpdir(), "e2e-ingreso-live.png");

// ---------------------------------------------------------------- .env -----
const envLines = fs
  .readFileSync(new URL("../.env", import.meta.url), "utf8")
  .replace(/^\uFEFF/, "")
  .split(/\r?\n/);
const readEnv = (key) =>
  envLines
    .find((l) => l.startsWith(`${key}=`))
    ?.split("=")
    .slice(1)
    .join("=")
    .trim()
    .replace(/^["']|["']$/g, "");

const TOKEN = readEnv("SUPABASE_ACCESS_TOKEN");
const SUPABASE_URL = readEnv("VITE_SUPABASE_URL");
const PROJECT_REF = (SUPABASE_URL?.match(/https?:\/\/([a-z0-9]+)\.supabase\.co/i) || [])[1];
const API = `https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`;

async function sql(query) {
  const res = await fetch(API, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Management API HTTP ${res.status}: ${text.slice(0, 400)}`);
  return text ? JSON.parse(text) : [];
}

// ------------------------------------------------------------- helpers -----
function step(msg) {
  console.log(`\n▸ ${msg}`);
}
function ok(msg) {
  console.log(`  ✔ ${msg}`);
}
function info(msg) {
  console.log(`  · ${msg}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const CHROME_PATHS = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
];

function findBrowser() {
  const found = CHROME_PATHS.find((p) => fs.existsSync(p));
  if (!found) throw new Error("No se encontró Chrome/Edge para la prueba E2E.");
  return found;
}

/** Lanza el navegador headless y espera el puerto de depuración. */
async function launchBrowser() {
  const exe = findBrowser();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "e2e-ingreso-"));
  const child = spawn(
    exe,
    [
      "--headless=new",
      `--remote-debugging-port=${PORT}`,
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--disable-background-networking",
      "--disable-gpu",
      "--no-sandbox",
      "--window-size=1280,900",
      "about:blank",
    ],
    { stdio: "ignore", windowsHide: true }
  );

  const deadline = Date.now() + 25000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (res.ok) {
        const j = await res.json();
        ok(`${path.basename(exe)} · ${j.Browser}`);
        return { child, profile };
      }
    } catch {
      /* el puerto todavía no escucha */
    }
    await sleep(300);
  }
  child.kill();
  throw new Error("El navegador no expuso el puerto de depuración.");
}

/** URL WebSocket del objetivo de página (pestaña) del navegador. */
async function pageSocketUrl() {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      if (res.ok) {
        const targets = await res.json();
        const page = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
        if (page) return page.webSocketDebuggerUrl;
      }
    } catch {
      /* reintentar */
    }
    await sleep(200);
  }
  throw new Error("No se encontró una pestaña que depurar.");
}

// ------------------------------------------------------------------ CDP ----
/** Cliente CDP mínimo sobre el WebSocket nativo de Node (sin dependencias). */
class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.seq = 0;
    this.pending = new Map();
    this.events = [];
    ws.addEventListener("message", (ev) => this.onMessage(ev.data));
  }

  static async connect(wsUrl) {
    const ws = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve, { once: true });
      ws.addEventListener("error", () => reject(new Error("Falló el WebSocket CDP")), {
        once: true,
      });
    });
    return new Cdp(ws);
  }

  onMessage(raw) {
    const msg = JSON.parse(raw);
    if (msg.id && this.pending.has(msg.id)) {
      const { resolve, reject } = this.pending.get(msg.id);
      this.pending.delete(msg.id);
      if (msg.error) reject(new Error(`CDP ${msg.error.message}`));
      else resolve(msg.result);
      return;
    }
    this.events.push(msg);
  }

  send(method, params = {}) {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Timeout CDP: ${method}`));
      }, 30000);
      this.pending.set(id, {
        resolve: (v) => {
          clearTimeout(timer);
          resolve(v);
        },
        reject: (e) => {
          clearTimeout(timer);
          reject(e);
        },
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    try {
      this.ws.close();
    } catch {
      /* ya cerrado */
    }
  }
}

/** Búsqueda en los eventos ya recibidos (Network, Runtime...). */
const eventos = (cdp, method) => cdp.events.filter((e) => e.method === method);

/** Lee una cabecera sin depender de mayúsculas/minúsculas. */
function cabecera(headers, nombre) {
  const clave = Object.keys(headers || {}).find(
    (k) => k.toLowerCase() === nombre.toLowerCase()
  );
  return clave ? headers[clave] : undefined;
}

/**
 * Respuestas de las peticiones POST contra la tabla de agentes.
 *
 * Se cruza con requestWillBeSent porque el mismo URL también recibe el preflight
 * CORS (OPTIONS, HTTP 200): quedarse con la primera respuesta que coincida haría
 * que la prueba leyera el preflight en vez del INSERT real.
 */
function respuestasTabla(cdp) {
  const metodos = new Map();
  for (const e of eventos(cdp, "Network.requestWillBeSent")) {
    metodos.set(e.params.requestId, String(e.params.request?.method || "").toUpperCase());
  }
  return eventos(cdp, "Network.responseReceived")
    .filter((e) =>
      String(e.params?.response?.url || "").includes("/rest/v1/agentes_activos_bpo")
    )
    .map((e) => ({
      requestId: e.params.requestId,
      response: e.params.response,
      metodo: metodos.get(e.params.requestId) || "",
    }));
}

const respuestasInsert = (cdp) => respuestasTabla(cdp).filter((e) => e.metodo === "POST");

// ------------------------------------------------------------ página -------
/** Ejecuta JS en la página y devuelve el valor (byValue). */
async function js(cdp, expression) {
  const res = await cdp.send("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (res.exceptionDetails) {
    throw new Error(`JS en la página falló: ${res.exceptionDetails.text}`);
  }
  return res.result?.value;
}

/** Espera a que una expresión devuelva algo "truthy" (o lanza al agotarse). */
async function waitUntil(cdp, expression, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  let ultimo;
  while (Date.now() < deadline) {
    ultimo = await js(cdp, expression);
    if (ultimo) return ultimo;
    await sleep(200);
  }
  throw new Error(`Timeout esperando ${label} (${timeoutMs} ms). Último valor: ${ultimo}`);
}

/** Navega a una URL y espera el evento de carga (o 30 s). */
async function cargarPagina(cdp, url) {
  const previos = eventos(cdp, "Page.loadEventFired").length;
  const deadline = Date.now() + 30000;
  await cdp.send("Page.navigate", { url });
  while (Date.now() < deadline) {
    if (eventos(cdp, "Page.loadEventFired").length > previos) return;
    await sleep(100);
  }
}

/**
 * Lee el pre-llenado que la página ya renderizó.
 *
 * El aviso "La hoja todavía no tiene estos datos" solo se pinta con
 * status === "listo", así que verlo (o ver un campo con valor) significa que la
 * lectura de la hoja ya terminó. Si el registro del enlace no está en la hoja,
 * los cinco campos aparecen como faltantes: es un estado válido, no un error.
 */
async function leerPrellenado(cdp) {
  return js(
    cdp,
    `(() => {
       const val = (id) => (document.getElementById(id)?.value || "").trim();
       const texto = ${sinAcentos("document.body.innerText")};
       return {
         errorHoja:
           texto.includes("No se pudo leer la hoja") ||
           texto.includes("Revisa el enlace interno"),
         listo:
           texto.includes("no tiene estos datos") ||
           Boolean(document.getElementById("nombreCompleto")?.value) ||
           Boolean(document.querySelector("#firma canvas")),
         campos: {
           nombreCompleto: val("nombreCompleto"),
           cargo: val("cargo"),
           salario: val("salario"),
           fechaInicio: val("fechaInicio"),
           frecuenciaPago: val("frecuenciaPago"),
         },
         aviso: (texto.match(/no tiene estos datos:[^.]*\\./) || [""])[0].trim(),
         firmaVisible: Boolean(document.querySelector("#firma canvas")),
       };
     })()`
  );
}

/** Diagnóstico del fetch a la hoja: estado HTTP y filas que devolvió gviz. */
async function diagnosticoHoja(cdp) {
  const respuestas = eventos(cdp, "Network.responseReceived").filter((e) =>
    String(e.params?.response?.url || "").includes("docs.google.com/spreadsheets")
  );
  const ultima = respuestas[respuestas.length - 1];
  if (!ultima) return "la página no pidió la hoja";
  let detalle = "?";
  try {
    const cuerpo = await cdp.send("Network.getResponseBody", {
      requestId: ultima.params.requestId,
    });
    const texto = cuerpo.base64Encoded
      ? Buffer.from(cuerpo.body, "base64").toString("utf8")
      : cuerpo.body;
    const json = JSON.parse(texto.substring(texto.indexOf("{"), texto.lastIndexOf("}") + 1));
    const cols = (json?.table?.cols || []).map((c) => String(c?.label || "")).join("|");
    const filas = (json?.table?.rows || [])
      .slice(0, 4)
      .map(
        (f) =>
          `[${(f?.c || [])
            .map((c) => String(c?.f ?? c?.v ?? ""))
            .slice(0, 3)
            .join("|")
            .slice(0, 70)}]`
      )
      .join(" ");
    detalle = `cols=${cols || "(sin etiquetas)"} · filas=${filas || "(vacía)"}`;
  } catch (e) {
    detalle = `no legible (${e.message.slice(0, 60)})`;
  }
  return `gviz HTTP ${ultima.params.response.status} · ${detalle}`;
}

/**
 * Escribe en un input/textarea controlado por React: hay que usar el setter
 * nativo y luego disparar "input" (asignar .value directamente no notifica a React).
 */
async function escribir(cdp, id, valor) {
  const escrito = await js(
    cdp,
    `(() => {
       const el = document.getElementById(${JSON.stringify(id)});
       if (!el) return false;
       const proto = el.tagName === "TEXTAREA"
         ? HTMLTextAreaElement.prototype
         : HTMLInputElement.prototype;
       Object.getOwnPropertyDescriptor(proto, "value").set.call(el, ${JSON.stringify(valor)});
       el.dispatchEvent(new Event("input", { bubbles: true }));
       return el.value;
     })()`
  );
  if (escrito !== valor) throw new Error(`No se pudo escribir en #${id} (quedó "${escrito}")`);
}

/** Clic nativo (respeta el bubbling de React). */
async function clic(cdp, expression, label) {
  const hecho = await js(
    cdp,
    `(() => {
       const el = ${expression};
       if (!el) return false;
       el.scrollIntoView({ block: "center" });
       el.click();
       return true;
     })()`
  );
  if (!hecho) throw new Error(`No se encontró el elemento para clicar: ${label}`);
}

/** Dibuja una firma con eventos de mouse reales sobre el canvas. */
async function firmar(cdp) {
  const rect = await js(
    cdp,
    `(() => {
       const c = document.querySelector("#firma canvas") || document.querySelector("canvas");
       if (!c) return null;
       c.scrollIntoView({ block: "center" });
       const r = c.getBoundingClientRect();
       return { x: r.left, y: r.top, w: r.width, h: r.height };
     })()`
  );
  if (!rect) throw new Error("No se encontró el canvas de la firma.");

  const punto = (fx, fy) => ({
    x: Math.round(rect.x + rect.w * fx),
    y: Math.round(rect.y + rect.h * fy),
  });
  const raton = (type, p, extra = {}) =>
    cdp.send("Input.dispatchMouseEvent", {
      type,
      x: p.x,
      y: p.y,
      button: "left",
      clickCount: 1,
      ...extra,
    });

  const trazos = [
    [
      [0.12, 0.65],
      [0.25, 0.3],
      [0.38, 0.7],
      [0.5, 0.35],
    ],
    [
      [0.55, 0.4],
      [0.68, 0.72],
      [0.82, 0.32],
    ],
  ];

  for (const trazo of trazos) {
    const [primero, ...resto] = trazo.map(([fx, fy]) => punto(fx, fy));
    await raton("mousePressed", primero, { buttons: 1 });
    // React re-registra los listeners tras setIsDrawing(true): hay que ceder el turno.
    await sleep(120);
    for (const p of resto) {
      await raton("mouseMoved", p, { buttons: 1 });
      await sleep(40);
    }
    await sleep(120); // stopDrawing lee "isEmpty" del render más reciente
    await raton("mouseReleased", resto[resto.length - 1] || primero, { buttons: 0 });
    await sleep(80);
  }

  const largo = await js(
    cdp,
    `(() => {
       const c = document.querySelector("#firma canvas") || document.querySelector("canvas");
       return c ? c.toDataURL("image/png").length : 0;
     })()`
  );
  if (largo < 2000) throw new Error(`La firma quedó vacía (data URL de ${largo} caracteres).`);
  return largo;
}

// ------------------------------------------------------------ principal ----
const sinAcentos = (expr) =>
  `String(${expr}).normalize("NFD").replace(/[\\u0300-\\u036f]/g, "")`;

async function main() {
  if (!TOKEN || !PROJECT_REF) {
    info("Sin SUPABASE_ACCESS_TOKEN/VITE_SUPABASE_URL: se omite la verificación en la base.");
  }

  step("Lanzando navegador headless");
  const navegador = await launchBrowser();
  const wsUrl = await pageSocketUrl();
  const cdp = await Cdp.connect(wsUrl);
  let folio = null;

  try {
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");
    await cdp.send("Log.enable");
    info("CDP conectado a la pestaña");

    step(`Abriendo ${URL_INGRESO}`);
    await cargarPagina(cdp, URL_INGRESO);
    ok("Página cargada");

    const titulo = await js(cdp, "document.title");
    const h1 = await js(cdp, "document.querySelector('h1')?.textContent?.trim() || ''");
    info(`title="${titulo}" · h1="${h1}"`);
    if (!/Oferta Laboral/i.test(h1)) {
      throw new Error(`La página no es la Oferta Laboral (h1="${h1}").`);
    }

    step("Esperando el pre-llenado desde la Google Sheet");
    let prellenado = null;
    for (let intento = 1; intento <= INTENTOS_HOJA; intento++) {
      const fin = await waitUntil(
        cdp,
        `(() => {
           const texto = ${sinAcentos("document.body.innerText")};
           if (texto.includes("No se pudo leer la hoja")) return "ERROR_HOJA";
           const nombre = (document.getElementById("nombreCompleto")?.value || "").trim();
           return Boolean(nombre || texto.includes("no tiene estos datos"));
         })()`,
        45000,
        `el pre-llenado desde la hoja (intento ${intento}/${INTENTOS_HOJA})`
      );
      if (fin === "ERROR_HOJA") {
        throw new Error("La página no pudo leer la hoja de reclutamiento (error visible en pantalla).");
      }

      prellenado = await leerPrellenado(cdp);
      info(
        `Intento ${intento}/${INTENTOS_HOJA} · pre-llenado=${JSON.stringify(prellenado.campos)}`
      );
      if (prellenado.campos.nombreCompleto) break;

      info(`La hoja no trajo la fila del enlace (${await diagnosticoHoja(cdp)}).`);
      if (intento < INTENTOS_HOJA) {
        info("Recargando para reintentar la lectura de la hoja...");
        await cargarPagina(cdp, URL_INGRESO);
      }
    }

    prellenado.encontroFila = Boolean(prellenado.campos.nombreCompleto);
    if (prellenado.aviso) info(`Aviso de la página: "${prellenado.aviso}"`);
    if (!prellenado.firmaVisible) throw new Error("No se renderizó el canvas de la firma.");
    if (!prellenado.encontroFila) {
      info(
        "⚠ La hoja no devolvió la fila del enlace en ningún intento: se continúa y se " +
          "validará el camino sin registro (sheet_row null, nombre = parámetro del enlace)."
      );
      info(
        `   Si la columna A ("Nombre") de la hoja cambió, vuelve a correr con ` +
          `E2E_RECLUTADOR="<el nombre exacto de la hoja>".`
      );
    }
    ok("Formulario listo (sin error de lectura de la hoja)");

    step("Completando la oferta y los datos del agente");
    for (const [id, valor] of [
      ["nombreCompleto", "E2E Prueba Automatica"],
      ["cargo", CARGO_TEST],
      ["salario", SALARIO_TEST],
      ["fechaInicio", FECHA_TEST],
      ["frecuenciaPago", FRECUENCIA_TEST],
      ["cedula", CEDULA_TEST],
      ["direccion", DIRECCION_TEST],
    ]) {
      await escribir(cdp, id, valor);
    }
    ok("Oferta, cédula y dirección escritas");

    step("Seleccionando el método de pago Binance");
    await clic(
      cdp,
      `[...document.querySelectorAll("button[type=button]")].find((b) =>
         [...b.querySelectorAll("span")].some((s) => s.textContent.trim() === "Binance"))`,
      "botón Binance"
    );
    await waitUntil(cdp, `Boolean(document.getElementById("binanceId"))`, 8000, "el campo Binance ID");
    await escribir(cdp, "binanceId", BINANCE_TEST);
    ok("Método Binance seleccionado y Binance ID escrito");

    step("Firmando el canvas con eventos de mouse reales");
    const firmaLargo = await firmar(cdp);
    ok(`Firma dibujada (data URL PNG de ${firmaLargo} caracteres)`);

    step("Aceptando la cláusula y enviando el formulario");
    await clic(cdp, `document.getElementById("acepto")`, "checkbox de la cláusula");
    const marcado = await js(cdp, `document.getElementById("acepto").checked`);
    if (marcado !== true) throw new Error("No se pudo marcar la casilla de aceptación.");

    await clic(
      cdp,
      `document.querySelector("#form-oferta button[type=submit]")`,
      "botón Firmar y aceptar oferta"
    );

    step("Esperando el INSERT anónimo en Supabase (respuesta 2xx)");
    const espera = Date.now() + 45000;
    let insertResp = null;
    while (Date.now() < espera) {
      insertResp = respuestasInsert(cdp)[0] || null;
      if (insertResp) break;
      await sleep(200);
    }
    const alerta = () =>
      js(cdp, `document.querySelector('[role="alert"]')?.textContent?.trim() || ""`);
    if (!insertResp) {
      throw new Error(`No hubo petición a Supabase. Alerta en pantalla: "${await alerta()}"`);
    }
    const resp = insertResp.response;
    const peticion = eventos(cdp, "Network.requestWillBeSent").find(
      (e) => e.params?.requestId === insertResp.requestId
    );
    const headers = peticion?.params?.request?.headers;
    info(`POST ${String(resp.url).replace(/\?.*$/, "")} → HTTP ${resp.status}`);
    info(
      `Cabeceras: prefer="${cabecera(headers, "Prefer") || "(sin Prefer)"}" · ` +
        `apikey presente=${Boolean(cabecera(headers, "apikey"))}`
    );
    info(
      `Peticiones a la tabla: ${respuestasTabla(cdp)
        .map((r) => `${r.metodo || "?"}→${r.response.status}`)
        .join(", ")}`
    );
    // PostgREST responde 2xx cuando la fila se insertó; la prueba real de que
    // quedó guardada es la fila que se verifica más abajo en la tabla.
    if (!(resp.status >= 200 && resp.status < 300)) {
      throw new Error(`El INSERT devolvió HTTP ${resp.status}. Alerta: "${await alerta()}"`);
    }
    ok(`INSERT aceptado con HTTP ${resp.status} (RLS anónima OK)`);

    step("Confirmando la pantalla de éxito y el folio");
    await waitUntil(
      cdp,
      `document.body.innerText.includes("Oferta aceptada")`,
      20000,
      "la pantalla de éxito"
    );
    folio = await waitUntil(
      cdp,
      `(document.body.innerText.match(/BYP-\\d{8}-[A-Z0-9]{10}/) || [null])[0]`,
      10000,
      "el folio en pantalla"
    );
    if (!/^BYP-\d{8}-[A-Z0-9]{10}$/.test(folio)) {
      throw new Error(`El folio mostrado no cumple el formato: "${folio}"`);
    }
    ok(`Folio mostrado al agente: ${folio}`);

    const captura = await cdp.send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(SHOT, Buffer.from(captura.data, "base64"));
    ok(`Captura de pantalla: ${SHOT}`);

    const excepciones = eventos(cdp, "Runtime.exceptionThrown").map(
      (e) => e.params?.exceptionDetails?.text || "excepción desconocida"
    );
    const erroresLog = eventos(cdp, "Log.entryAdded")
      .filter((e) => e.params?.entry?.level === "error")
      .map((e) => e.params.entry.text);
    info(
      `Consola: ${excepciones.length} excepción(es), ${erroresLog.length} error(es)` +
        (excepciones.length || erroresLog.length
          ? ` → ${JSON.stringify([...excepciones, ...erroresLog].slice(0, 4))}`
          : "")
    );

    if (TOKEN && PROJECT_REF) {
      step("Verificando la fila en public.agentes_activos_bpo");
      const filas = await sql(
        `select folio, nombre, nombre_completo, cargo, salario, fecha_inicio, frecuencia_pago,
                cedula, direccion, metodo_pago, binance_id, usdt_wallet, pm_celular, pm_banco,
                pm_cedula, acepto_terminos, reclutador_param, sheet_row, fuente,
                left(user_agent, 40) as user_agent, left(firma_data_url, 22) as firma_inicio,
                length(firma_data_url) as firma_largo, created_at
           from public.agentes_activos_bpo
          where folio = '${folio}'`
      );
      if (!filas.length) {
        throw new Error(`La página mostró el folio ${folio}, pero no hay fila en Supabase.`);
      }
      const fila = filas[0];
      ok("Fila encontrada en Supabase:");
      console.log(JSON.stringify(fila, null, 2));

      const controles = [
        [String(fila.folio) === String(folio), "el folio guardado es el que mostró la página"],
        [
          String(fila.reclutador_param) === RECLUTADOR,
          `reclutador_param = ${RECLUTADOR} (de ?reclutador=)`,
        ],
        [
          String(fila.nombre_completo) === "E2E Prueba Automatica",
          "nombre_completo enviado por el formulario",
        ],
        [String(fila.cargo) === CARGO_TEST, "cargo enviado por el formulario"],
        [String(fila.salario) === SALARIO_TEST, "salario enviado por el formulario"],
        [String(fila.fecha_inicio) === FECHA_TEST, "fecha_inicio enviada por el formulario"],
        [String(fila.frecuencia_pago) === FRECUENCIA_TEST, "frecuencia_pago enviada por el formulario"],
        [String(fila.cedula) === CEDULA_TEST, "cédula guardada"],
        [String(fila.direccion) === DIRECCION_TEST, "dirección guardada"],
        [String(fila.metodo_pago) === "binance", "metodo_pago = binance"],
        [String(fila.binance_id) === BINANCE_TEST, "binance_id guardado"],
        [
          [fila.usdt_wallet, fila.pm_celular, fila.pm_banco, fila.pm_cedula].every((v) => v === null),
          "los campos de los otros métodos quedaron en null",
        ],
        [fila.acepto_terminos === true, "acepto_terminos = true"],
        [String(fila.fuente) === "ingreso", "fuente = ingreso"],
        [
          String(fila.firma_inicio).startsWith("data:image/"),
          "la firma se guardó como data URL de imagen",
        ],
        [Number(fila.firma_largo) > 2000, "la firma PNG llegó completa"],
        [String(fila.user_agent || "").length > 0, "se registró el user_agent del navegador"],
      ];

      // El nombre y la fila de la hoja dependen de si la hoja trajo el registro del
      // enlace: con registro, la página pre-llena y manda sheet_row; sin registro,
      // nombre cae al parámetro ?reclutador= y sheet_row va en null (App.tsx).
      if (prellenado.encontroFila) {
        controles.push([
          Number(fila.sheet_row) > 0,
          `sheet_row = ${fila.sheet_row} (la hoja trajo la fila y la página la pre-llenó)`,
        ]);
      } else {
        controles.push([
          fila.sheet_row === null,
          "sheet_row = null (la hoja no trajo la fila del enlace)",
        ]);
      }
      controles.push([
        String(fila.nombre) === RECLUTADOR,
        `nombre = ${JSON.stringify(fila.nombre)} (${
          prellenado.encontroFila ? "columna A de la hoja" : "parámetro ?reclutador=, sin fila en la hoja"
        })`,
      ]);

      for (const [pasa, texto] of controles) {
        if (!pasa) throw new Error(`Verificación fallida: ${texto}`);
        ok(texto);
      }
    }
  } finally {
    if (TOKEN && PROJECT_REF) {
      step("Limpieza: borrando la fila de prueba");
      try {
        const borradas = await sql(
          `delete from public.agentes_activos_bpo
            where cedula = '${CEDULA_TEST}'${folio ? ` or folio = '${folio}'` : ""}
            returning folio`
        );
        ok(`Filas de prueba eliminadas: ${borradas.length}`);
        const restantes = await sql(
          `select count(*)::int as n from public.agentes_activos_bpo where cedula = '${CEDULA_TEST}'`
        );
        ok(`Filas de prueba restantes: ${restantes[0].n}`);
        if (restantes[0].n !== 0) throw new Error("quedaron filas de prueba en la tabla");
      } catch (e) {
        console.error(`  ⚠ No se pudo limpiar la fila de prueba: ${e.message}`);
        process.exitCode = 1;
      }
    }
    cdp.close();
    try {
      navegador.child.kill();
    } catch {
      /* ya terminó */
    }
    try {
      fs.rmSync(navegador.profile, { recursive: true, force: true });
    } catch {
      /* perfil en uso */
    }
  }
  return folio;
}

main()
  .then((folio) => {
    console.log(`\n✅ E2E /ingreso OK — folio verificado y limpiado: ${folio}`);
    process.exit(0);
  })
  .catch((e) => {
    console.error(`\n❌ E2E /ingreso FALLÓ: ${e.message}`);
    process.exit(1);
  });
