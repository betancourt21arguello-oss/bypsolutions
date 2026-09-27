/**
 * Prueba temporal del formulario de postulacion (aitrainer/apply) contra el
 * servidor local de Pages (`wrangler pages dev dist --port 8788`).
 *
 * Comprueba los tres fallos reportados:
 *   1. /cedula-ve devuelve JSON (no el HTML de la landing) y la consola no
 *      muestra "Unexpected token '<' ... is not valid JSON".
 *   2. Elegir equipo valido avanza SOLO al paso de datos personales.
 *   3. Al llegar a datos personales, la cedula del paso 0 ya esta en el estado,
 *      asi que el aviso NO es "Este campo es obligatorio".
 *
 * Se borra al terminar.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const BASE = process.env.E2E_BASE || "http://127.0.0.1:8788";
const PORT = Number(process.env.E2E_CDP_PORT || 9444);
const UA_ANDROID =
  "Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";
const CEDULA = process.env.E2E_CEDULA || "99999998";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fallos = 0;
const ok = (msg, cond, extra = "") => {
  if (!cond) fallos++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${msg}${extra ? " :: " + extra : ""}`);
};

const CHROME = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No hay Chrome/Edge instalado.");

const perfil = fs.mkdtempSync(path.join(os.tmpdir(), "e2e-apply-"));
const child = spawn(
  CHROME,
  [
    "--headless=new",
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${perfil}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--disable-gpu",
    "--no-sandbox",
    "--window-size=430,900",
    "about:blank",
  ],
  { stdio: "ignore", windowsHide: true }
);

async function esperarDevtools() {
  const limite = Date.now() + 25000;
  while (Date.now() < limite) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (res.ok) return;
    } catch {
      /* todavia no escucha */
    }
    await sleep(300);
  }
  throw new Error("El navegador no expuso el puerto de depuracion.");
}

async function socketDePagina() {
  const limite = Date.now() + 15000;
  while (Date.now() < limite) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
      if (page) return page.webSocketDebuggerUrl;
    } catch {
      /* reintentar */
    }
    await sleep(200);
  }
  throw new Error("No hay pestana que depurar.");
}

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.seq = 0;
    this.pending = new Map();
    this.events = [];
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        msg.error ? reject(new Error(`CDP ${msg.error.message}`)) : resolve(msg.result);
        return;
      }
      this.events.push(msg);
    });
  }
  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve, { once: true });
      ws.addEventListener("error", () => reject(new Error("Fallo el WebSocket CDP")), { once: true });
    });
    return new Cdp(ws);
  }
  send(method, params = {}) {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Timeout CDP: ${method}`));
      }, 30000);
      this.pending.set(id, {
        resolve: (v) => {
          clearTimeout(t);
          resolve(v);
        },
        reject: (e) => {
          clearTimeout(t);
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

async function js(cdp, expression) {
  const res = await cdp.send("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (res.exceptionDetails) throw new Error(`JS en la pagina fallo: ${res.exceptionDetails.text}`);
  return res.result?.value;
}

async function esperar(cdp, expresion, ms, etiqueta) {
  const limite = Date.now() + ms;
  let ultimo;
  while (Date.now() < limite) {
    ultimo = await js(cdp, expresion);
    if (ultimo) return ultimo;
    await sleep(250);
  }
  throw new Error(`Timeout esperando ${etiqueta} (${ms} ms). Ultimo: ${JSON.stringify(ultimo)}`);
}

const texto = (cdp) => js(cdp, "document.body.innerText");

async function escribir(cdp, selector, valor) {
  return js(
    cdp,
    `(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return "sin-elemento";
      const d = Object.getOwnPropertyDescriptor(el.constructor.prototype, "value");
      d && d.set ? d.set.call(el, ${JSON.stringify(valor)}) : (el.value = ${JSON.stringify(valor)});
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return el.value;
    })()`
  );
}

async function clicPorTexto(cdp, etiqueta, contenedor = "button") {
  return js(
    cdp,
    `(() => {
      const el = [...document.querySelectorAll(${JSON.stringify(contenedor)})].find(
        (b) => (b.textContent || "").includes(${JSON.stringify(etiqueta)}) && !b.disabled
      );
      if (!el) return "sin-elemento";
      el.scrollIntoView({ block: "center" });
      el.click();
      return "click";
    })()`
  );
}

// ------------------------------------------------------------------ prueba --
try {
  await esperarDevtools();
  const cdp = await Cdp.connect(await socketDePagina());
  await cdp.send("Runtime.enable");
  await cdp.send("Page.enable");
  await cdp.send("Network.enable");
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 430,
    height: 900,
    deviceScaleFactor: 2,
    mobile: true,
  });
  await cdp.send("Emulation.setUserAgentOverride", {
    userAgent: UA_ANDROID,
    platform: "Android",
  });

  await cdp.send("Page.navigate", { url: `${BASE}/aitrainer/apply/` });
  await sleep(2500);
  await esperar(cdp, `document.body.innerText.includes("Cédula de identidad")`, 20000, "el paso 0");

  // --- Paso 0: cedula -----------------------------------------------------
  const escrito = await escribir(cdp, 'input[enterkeyhint="search"]', CEDULA);
  ok("paso 0: se escribio la cedula", escrito === CEDULA, String(escrito));

  await clicPorTexto(cdp, "Continuar");
  const destino = await esperar(
    cdp,
    `(() => {
      const t = document.body.innerText;
      if (t.includes("¿Cuál es tu email?")) return "correo";
      if (t.includes("Crea tu cuenta en EmpowerLink")) return "empowerlink";
      return "";
    })()`,
    45000,
    "el paso siguiente al 0"
  );
  ok(
    `paso 0 -> paso 1 (cedula nueva) llega al correo`,
    destino === "correo",
    destino === "correo" ? "" : `la cedula ${CEDULA} ya tiene postulacion (${destino})`
  );

  const cuerpo1 = await texto(cdp);
  ok("paso 0: saludo visible", cuerpo1.includes("Hola"), cuerpo1.split("\n").slice(0, 8).join(" | "));
  ok("paso 0: sin 'Este campo es obligatorio'", !cuerpo1.includes("Este campo es obligatorio"));

  const respuestas = cdp.events
    .filter((e) => e.method === "Network.responseReceived")
    .filter((e) => String(e.params?.response?.url || "").includes("/cedula-ve"));
  ok("red: el navegador pidio /cedula-ve", respuestas.length > 0, `respuestas=${respuestas.length}`);
  for (const r of respuestas) {
    const tipo = Object.entries(r.params.response.headers || {}).find(
      ([k]) => k.toLowerCase() === "content-type"
    )?.[1];
    ok(
      "red: /cedula-ve contesta JSON (no el HTML de la landing)",
      /application\/json/i.test(String(tipo || "")),
      `status=${r.params.response.status} type=${tipo}`
    );
  }

  const excepciones = cdp.events
    .filter((e) => e.method === "Runtime.exceptionThrown")
    .map(
      (e) =>
        e.params?.exceptionDetails?.exception?.description ||
        e.params?.exceptionDetails?.text ||
        ""
    );
  const syntaxError = excepciones.find(
    (t) => t.includes("Unexpected token") || t.includes("is not valid JSON")
  );
  ok("consola: sin SyntaxError de JSON", !syntaxError, syntaxError || "sin excepciones de ese tipo");

  // --- Paso 1: correo ----------------------------------------------------
  const correo = `prueba.cedula.${Date.now()}@example.com`;
  await escribir(cdp, "#email-step1", correo);
  await clicPorTexto(cdp, "Continuar");
  await esperar(cdp, `document.body.innerText.includes("Aviso de Dispositivo")`, 45000, "el paso 2 (dispositivo)");
  ok("paso 1 -> paso 2: avanzo al aviso de dispositivo", true);

  // --- Paso 2: dispositivo ----------------------------------------------
  await js(cdp, 'document.querySelector(\'input[name="device_accept"]\').click()');
  await sleep(400);
  await clicPorTexto(cdp, "Galaxy");
  await sleep(3000);
  const cuerpo3 = await texto(cdp);
  ok(
    "paso 2: elegir un Galaxy valido avanza solo a Datos Personales",
    cuerpo3.includes("Datos Personales"),
    cuerpo3.split("\n").slice(0, 8).join(" | ")
  );
  ok("paso 2: sin aviso de bloqueo", !cuerpo3.includes("Estás entrando desde un computador"));

  // --- Paso 3: datos personales -----------------------------------------
  const cedulaEnPaso3 = await js(cdp, 'document.querySelectorAll("input.field")[1]?.value');
  ok("paso 3: el campo de cedula muestra la del paso 0", cedulaEnPaso3 === `V-${CEDULA}`, String(cedulaEnPaso3));

  const nombreEditable = await js(
    cdp,
    '(() => { const el = document.querySelectorAll("input")[0]; return !el.readOnly && !el.disabled; })()'
  );
  ok("paso 3: sin datos del padron, el nombre queda editable", nombreEditable === true);

  await escribir(cdp, "input.field", "Prueba Automatica");
  await clicPorTexto(cdp, "Continuar");
  await sleep(1500);
  const cuerpo4 = await texto(cdp);
  const aviso = cuerpo4
    .split("\n")
    .filter((l) => l.includes("obligatorio") || l.includes("Ingresa") || l.includes("+58"))
    .join(" | ");
  ok("paso 3: NO sale 'Este campo es obligatorio' (el bug reportado)", !cuerpo4.includes("Este campo es obligatorio"), aviso);
  ok("paso 3: sigue en datos personales (telefono pendiente)", cuerpo4.includes("Datos Personales"));

  cdp.close();
} catch (e) {
  fallos++;
  console.log(`FAIL  la prueba se corto: ${e.message}`);
} finally {
  try {
    child.kill();
  } catch {
    /* ya muerto */
  }
}

console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLOS`);
process.exit(fallos === 0 ? 0 : 1);
