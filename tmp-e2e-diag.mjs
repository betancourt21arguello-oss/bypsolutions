/** Diagnostico temporal: paso 0 del formulario de postulacion. Se borra al terminar. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const BASE = process.env.E2E_BASE || "http://127.0.0.1:8788";
const PORT = Number(process.env.E2E_CDP_PORT || 9446);
const UA =
  "Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const CHROME = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
].find((p) => fs.existsSync(p));

const perfil = fs.mkdtempSync(path.join(os.tmpdir(), "diag-apply-"));
const child = spawn(
  CHROME,
  [
    "--headless=new",
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${perfil}`,
    "--no-first-run",
    "--no-sandbox",
    "--disable-gpu",
    "--window-size=430,900",
    "about:blank",
  ],
  { stdio: "ignore", windowsHide: true }
);

async function pageSocketUrl() {
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const targets = await r.json();
      const page = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
      if (page) return page.webSocketDebuggerUrl;
    } catch {
      /* reintentar */
    }
    await sleep(300);
  }
  throw new Error("sin pestana");
}

const ws = new WebSocket(await pageSocketUrl());
await new Promise((res, rej) => {
  ws.addEventListener("open", res, { once: true });
  ws.addEventListener("error", () => rej(new Error("ws")), { once: true });
});
let seq = 0;
const pending = new Map();
const logs = [];
ws.addEventListener("message", (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    const { resolve, reject } = pending.get(m.id);
    pending.delete(m.id);
    m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result);
    return;
  }
  if (m.method === "Runtime.consoleAPICalled") {
    logs.push(`console.${m.params.type}: ${m.params.args.map((a) => a.value ?? a.description ?? "").join(" ")}`);
  }
  if (m.method === "Runtime.exceptionThrown") {
    logs.push(`EXCEPCION: ${m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text}`);
  }
  if (m.method === "Network.responseReceived" && /supabase|cedula-ve/.test(m.params.response.url)) {
    logs.push(`RED ${m.params.response.status} ${m.params.response.url.slice(0, 110)}`);
  }
});
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
const js = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) return `JS-ERROR: ${r.exceptionDetails.text}`;
  return r.result?.value;
};

try {
  await send("Runtime.enable");
  await send("Page.enable");
  await send("Network.enable");
  await send("Emulation.setUserAgentOverride", { userAgent: UA, platform: "Android" });
  await send("Page.navigate", { url: `${BASE}/aitrainer/apply/` });
  await sleep(3000);
  console.log("1. titulo visible:", await js('document.body.innerText.includes("Cédula de identidad")'));

  // Escribir con teclado real (Input.insertText dispara el input como el usuario)
  await js('document.querySelector(\'input[enterkeyhint="search"]\').focus()');
  await send("Input.insertText", { text: "20077927" });
  await sleep(600);
  console.log("2. valor en el DOM:", await js('document.querySelector(\'input[enterkeyhint="search"]\').value'));
  console.log(
    "3. boton continuar:",
    await js(`(() => {
      const b = [...document.querySelectorAll("button")].find((x) => x.textContent.includes("Continuar"));
      return b ? { disabled: b.disabled, tipo: b.type, texto: b.textContent.trim() } : "sin boton";
    })()`)
  );

  await js(`(() => {
    const b = [...document.querySelectorAll("button")].find((x) => x.textContent.includes("Continuar"));
    if (b) { b.scrollIntoView({ block: "center" }); b.click(); }
    return b ? "click" : "sin boton";
  })()`);

  for (let i = 1; i <= 8; i++) {
    await sleep(4000);
    const estado = await js(
      `(() => ({ cuerpo: document.body.innerText.replace(/\\n+/g, " | ").slice(0, 220), botones: [...document.querySelectorAll("button")].map((b) => b.textContent.trim()).slice(0, 4) }))()`
    );
    console.log(`t+${i * 4}s:`, JSON.stringify(estado));
    if (String(estado?.cuerpo || "").includes("email")) break;
  }
  console.log("\n--- consola y red ---");
  console.log(logs.join("\n") || "(vacio)");
} catch (e) {
  console.log("FALLO:", e.message);
} finally {
  try {
    ws.close();
  } catch {
    /* ya cerrado */
  }
  child.kill();
}
