/**
 * Prueba del REGISTRO COMPLETO del formulario de postulacion, de punta a punta.
 *
 * Corre contra lo que se le pase en E2E_BASE:
 *   - el servidor local de Pages:  set E2E_BASE=http://127.0.0.1:8788
 *   - la pagina ya publicada:       set E2E_BASE=https://bypsolutionsbpo.com
 *
 * Conduce Chromium por CDP (sin dependencias, como scripts/e2e-ingreso-live.mjs):
 * escribe la cedula, deja que el padron la rellene, pasa correo, dispositivo,
 * datos, ubicacion, ZOOM y metodo de pago, y comprueba que la postulacion se
 * guardo y que el asistente de EmpowerLink levanto su iframe.
 *
 * Los datos de contacto son de prueba y estan marcados como tales. La cedula es
 * la que se pase por E2E_CEDULA para poder verificar el relleno del padron.
 *
 * Uso:
 *   node scripts/tmp-registro-live.mjs
 *   set E2E_BASE=http://127.0.0.1:8788; node scripts/tmp-registro-live.mjs
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const BASE = process.env.E2E_BASE || "https://bypsolutionsbpo.com";
const CEDULA = process.env.E2E_CEDULA || "19276400";
const CORREO = process.env.E2E_CORREO || `prueba.registro.${Date.now()}@example.com`;
const WHATSAPP = "+584140000000";
const NACIMIENTO = "1990-01-01";
const DIRECCION = "PRUEBA AUTOMATICA, no enviar nada a esta direccion";
const BINANCE = "123456789";
const PUERTO = Number(process.env.E2E_CDP_PORT || 9447);
const ES_LOCAL = /127\.0\.0\.1|localhost/.test(BASE);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fallos = [];
const ok = (msg, cond, extra = "") => {
  if (!cond) fallos.push(msg);
  console.log(`${cond ? "PASS" : "FAIL"}  ${msg}${extra ? " :: " + extra : ""}`);
};
const info = (msg) => console.log(`  · ${msg}`);

const CHROME = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No hay Chrome/Edge instalado.");

const perfil = fs.mkdtempSync(path.join(os.tmpdir(), "e2e-registro-"));
const child = spawn(
  CHROME,
  [
    "--headless=new",
    `--remote-debugging-port=${PUERTO}`,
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

async function socketDePagina() {
  const limite = Date.now() + 30000;
  while (Date.now() < limite) {
    try {
      const res = await fetch(`http://127.0.0.1:${PUERTO}/json/list`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
      if (page) return page.webSocketDebuggerUrl;
    } catch {
      /* reintentar */
    }
    await sleep(300);
  }
  throw new Error("El navegador no expuso una pestana que depurar.");
}

const ws = new WebSocket(await socketDePagina());
await new Promise((res, rej) => {
  ws.addEventListener("open", res, { once: true });
  ws.addEventListener("error", () => rej(new Error("Fallo el WebSocket CDP")), { once: true });
});

let seq = 0;
const pending = new Map();
const consola = [];
const respuestas = [];

ws.addEventListener("message", (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    const { resolve, reject } = pending.get(m.id);
    pending.delete(m.id);
    m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result);
    return;
  }
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") {
    consola.push(
      "console.error: " + m.params.args.map((a) => a.value ?? a.description ?? "").join(" ")
    );
  }
  if (m.method === "Runtime.exceptionThrown") {
    consola.push(
      "excepcion: " +
        (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text || "")
    );
  }
  if (m.method === "Network.responseReceived") {
    const r = m.params.response;
    respuestas.push({ id: m.params.requestId, url: r.url, status: r.status });
  }
});

const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

async function js(expression) {
  const r = await send("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (r.exceptionDetails) return `JS-ERROR: ${r.exceptionDetails.text}`;
  return r.result?.value;
}

const cuerpo = () => js("document.body.innerText");

async function esperar(expr, ms, etiqueta) {
  const limite = Date.now() + ms;
  let ultimo;
  while (Date.now() < limite) {
    ultimo = await js(expr);
    if (ultimo) return ultimo;
    await sleep(250);
  }
  throw new Error(`Timeout esperando ${etiqueta} (${ms} ms). Ultimo: ${String(ultimo).slice(0, 140)}`);
}

/** Escribe en un input/select como lo haria el usuario (setter nativo + eventos). */
async function escribir(selector, valor) {
  return js(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return "sin-elemento";
    const proto = el.tagName === "SELECT"
      ? HTMLSelectElement.prototype
      : (el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype);
    const d = Object.getOwnPropertyDescriptor(proto, "value");
    d && d.set ? d.set.call(el, ${JSON.stringify(valor)}) : (el.value = ${JSON.stringify(valor)});
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return el.value;
  })()`);
}

/** Elige la primera opcion con valor de un <select> (los de ubicacion y ZOOM). */
async function elegirPrimera(selector) {
  return js(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return "sin-elemento";
    const opt = [...el.options].find((o) => o.value && o.value.trim());
    if (!opt) return "sin-opciones";
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(el, opt.value);
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return opt.value;
  })()`);
}

async function clic(selector) {
  return js(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return "sin-elemento";
    if (el.disabled) return "deshabilitado";
    el.scrollIntoView({ block: "center" });
    el.click();
    return "click";
  })()`);
}

async function clicPorTexto(etiqueta, contenedor = "button") {
  return js(`(() => {
    const el = [...document.querySelectorAll(${JSON.stringify(contenedor)})].find(
      (b) => (b.textContent || "").includes(${JSON.stringify(etiqueta)}) && !b.disabled
    );
    if (!el) return "sin-elemento";
    el.scrollIntoView({ block: "center" });
    el.click();
    return "click";
  })()`);
}

const ultimaRespuesta = (fragmento) => {
  const r = respuestas.filter((x) => x.url.includes(fragmento));
  return r.length ? r[r.length - 1] : null;
};
