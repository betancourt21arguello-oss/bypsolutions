/**
 * Sonda temporal: comprueba en un navegador real que la ayuda de la contrasena
 * se inyecta bajo el campo del portal y que las marcas reaccionan. Se borra al
 * terminar.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const BASE = process.env.E2E_BASE || "http://127.0.0.1:8788";
const PAGINA = `${BASE}/empowerlink/registro.html`;
const PUERTO = Number(process.env.E2E_CDP_PORT || 9460);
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

const perfil = fs.mkdtempSync(path.join(os.tmpdir(), "sonda-pw-"));
const child = spawn(
  CHROME,
  [
    "--headless=new",
    `--remote-debugging-port=${PUERTO}`,
    `--user-data-dir=${perfil}`,
    "--no-first-run",
    "--no-sandbox",
    "--disable-gpu",
    "about:blank",
  ],
  { stdio: "ignore", windowsHide: true }
);

let wsUrl = "";
for (let i = 0; i < 100 && !wsUrl; i++) {
  try {
    const r = await fetch(`http://127.0.0.1:${PUERTO}/json/list`);
    const t = await r.json();
    wsUrl = (t.find((x) => x.type === "page" && x.webSocketDebuggerUrl) || {}).webSocketDebuggerUrl || "";
  } catch {
    /* esperando */
  }
  if (!wsUrl) await sleep(300);
}

const ws = new WebSocket(wsUrl);
await new Promise((res) => ws.addEventListener("open", res, { once: true }));
let seq = 0;
const pending = new Map();
const errores = [];
ws.addEventListener("message", (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    const { resolve, reject } = pending.get(m.id);
    pending.delete(m.id);
    m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result);
    return;
  }
  if (m.method === "Runtime.exceptionThrown") errores.push(String(m.params.exceptionDetails?.text || ""));
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") {
    errores.push(m.params.args.map((a) => a.value ?? a.description ?? "").join(" "));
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
  if (r.exceptionDetails) return "JS-ERROR: " + r.exceptionDetails.text;
  return r.result?.value;
};
const esperar = async (expr, ms) => {
  const limite = Date.now() + ms;
  while (Date.now() < limite) {
    const v = await js(expr);
    if (v) return v;
    await sleep(200);
  }
  return null;
};
const escribirClave = (valor) =>
  js(`(() => {
    const el = document.getElementById('password');
    if (!el) return 'sin-campo';
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ${JSON.stringify(valor)});
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return el.value.length;
  })()`);
const marcas = () =>
  js(`(() => {
    const m = [...document.querySelectorAll('#byp-pw-hint li span')].map((s) => s.textContent);
    return { marcas: m, estado: (document.getElementById('byp-pw-estado') || {}).textContent || '' };
  })()`);

try {
  await send("Runtime.enable");
  await send("Page.enable");
  await send("Page.navigate", { url: PAGINA });
  const aparecio = await esperar(`document.getElementById('byp-pw-hint') !== null`, 15000);
  ok("el hint aparece junto al campo", Boolean(aparecio));

  const forma = await js(`(() => {
    const inp = document.getElementById('password');
    const hint = document.getElementById('byp-pw-hint');
    if (!inp || !hint) return 'falta';
    return {
      pegado: inp.nextElementSibling === hint,
      descritos: inp.getAttribute('aria-describedby'),
      items: hint.querySelectorAll('li').length,
      texto: hint.textContent.replace(/\\s+/g, ' '),
    };
  })()`);
  ok("el hint va justo despues del campo", forma?.pegado === true);
  ok("el campo lo describe para lectores de pantalla", forma?.descritos === "byp-pw-hint", String(forma?.descritos));
  ok("lista los 5 requisitos", forma?.items === 5, String(forma?.items));
  ok("incluye el ejemplo", /entrenar\.AI2026\*/.test(String(forma?.texto)));
  ok("advierte de las contrasenas comunes", /123456/.test(String(forma?.texto)));

  // Vacio: no se cumple nada, y no debe anunciarlo como bueno.
  await escribirClave("");
  await sleep(400);
  const vacia = await marcas();
  ok("sin escribir no se marca nada", (vacia?.marcas || []).every((m) => m === "•"), JSON.stringify(vacia?.marcas));
  ok("sin escribir no dice que cumple", vacia?.estado === "", vacia?.estado);

  // 'abc123': larga de mas? no. Trae minúscula y numero, que si existen.
  await escribirClave("abc123");
  await sleep(400);
  const parcial = await marcas();
  ok(
    "'abc123' marca solo lo que cumple (minuscula y numero)",
    JSON.stringify(parcial?.marcas) === JSON.stringify(["•", "•", "✓", "✓", "•"]),
    JSON.stringify(parcial?.marcas)
  );
  ok("'abc123' no dice que cumple", parcial?.estado === "", parcial?.estado);

  // Con la clave buena: las cinco marcas.
  await escribirClave("entrenar.AI2026*");
  await sleep(400);
  const fuerte = await marcas();
  ok("con la clave buena se marcan las 5", (fuerte?.marcas || []).every((m) => m === "✓"), JSON.stringify(fuerte?.marcas));
  ok("confirma que cumple los requisitos", /Cumple los requisitos/.test(String(fuerte?.estado)), fuerte?.estado);
  ok("el campo conserva lo que escribio el usuario", (await js('document.getElementById("password").value')) === "entrenar.AI2026*");
  ok("sin errores en consola", errores.length === 0, errores.slice(0, 2).join(" | "));
} catch (e) {
  fallos++;
  console.log("FAIL  la sonda se corto: " + e.message);
} finally {
  try {
    ws.close();
  } catch {
    /* ya cerrado */
  }
  child.kill();
}

console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLOS`);
process.exit(fallos === 0 ? 0 : 1);

