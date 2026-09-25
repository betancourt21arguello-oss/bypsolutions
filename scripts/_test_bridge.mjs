// Banco de pruebas del bridge: ejecuta el bridge real contra un DOM simulado
// y comprueba que la rama 'prefill' rellena los campos. No sustituye a una
// prueba en navegador, pero atrapa el fallo si el mapeo de IDs esta roto.
import fs from "fs";

const src = fs.readFileSync(new URL("../aitrainer/apply/assistant/bridge.ts", import.meta.url), "utf8");
const m = src.match(/String\.raw`([\s\S]*?)`;/);
if (!m) { console.error("no se pudo extraer BRIDGE_SOURCE"); process.exit(1); }
let code = m[1].split("'${BRIDGE_CHANNEL}'").join("'byp-assist'");

// OJO: cada campo debe ser un OBJETO { value }. Si fuera un string
// primitivo, 'el.value = x' se asignaria a un temporal y se perderia:
// el test "pasaria" con exito aunque el bridge no rellenara nada.
const FIELDS = {};
const FIELD_IDS = [
  "pnom", "pape", "sape", "email", "cedula", "telefono",
  "direccion", "unidad", "referencia", "parroquia", "ciudad",
  "departamento", "nacDia", "nacMes", "nacAnio", "pais", "entorno",
  // Campos que el bridge NO debe tocar:
  "password", "aceptaPolitica",
];
for (const id of FIELD_IDS) FIELDS[id] = { value: "", dispatchEvent() {} };

const listeners = [];
const sentToParent = [];
const fakeDoc = {
  readyState: "complete",
  getElementById: (id) =>
    id === "msg" ? { className: "", textContent: "" } : (id in FIELDS ? FIELDS[id] : null),
  querySelector: () => null,
  addEventListener: (t, fn) => { if (t === "DOMContentLoaded") fn(); },
};
const fakeWin = {
  addEventListener: (t, fn) => { if (t === "message") listeners.push(fn); },
  setInterval: () => 0,
  clearInterval: () => {},
  MutationObserver: function () { return { observe() {} }; },
};
const sandbox = {
  window: fakeWin,
  document: fakeDoc,
  parent: { postMessage: (msg) => sentToParent.push(msg) },
  getComputedStyle: () => ({ display: "block", visibility: "visible", opacity: "1" }),
  Event: function () {},
  MutationObserver: function () { return { observe() {} }; },
  Object,
  Array,
  String,
  JSON,
  location: { origin: "https://x.test", pathname: "/empowerlink/registro.html", search: "" },
  setTimeout,
  setInterval: () => 0,
  clearInterval: () => {},
  console,
};
sandbox.globalThis = sandbox;
const fn = new Function(...Object.keys(sandbox), code);
fn(...Object.values(sandbox));

console.log("bridge ejecutado. listeners de 'message':", listeners.length);

// El padre responde al 'ready' con un prefill.
const values = {
  pnom: "MARIA", pape: "RODRIGUEZ", sape: "PEREZ LOPEZ",
  email: "test@ejemplo.com", cedula: "19276400", telefono: "4128913842",
  direccion: "CALLE 1", unidad: "APT 2", referencia: "PORTAL AZUL",
  parroquia: "BIRUACA", ciudad: "BIRUACA", departamento: "APURE",
  nacDia: "1", nacMes: "1", nacAnio: "1989", pais: "VE", entorno: "residencial",
};
listeners.forEach((l) =>
  l({ origin: "https://x.test", data: { channel: "byp-assist", kind: "prefill", values } })
);

console.log("\n--- campos rellenos ---");
let bad = 0;
for (const [id, expected] of Object.entries(values)) {
  const got = FIELDS[id].value; // el campo es { value }, hay que leer .value
  const ok = got === expected;
  if (!ok) bad++;
  console.log(`${ok ? "[OK]  " : "[FALLO]"} ${id} = ${JSON.stringify(got)}`);
}
console.log("\npassword intacto:", FIELDS.password.value === "" ? "[OK]  no se toco" : "[FALLO] se escribio");
console.log("aceptaPolitica intacto:", FIELDS.aceptaPolitica.value === "" ? "[OK]  no se toco" : "[FALLO] se toco");
console.log("bridge aviso prefilled:", sentToParent.some((m) => m.kind === "prefilled") ? "[OK]" : "[FALLO]");
console.log(bad === 0 ? "\nRESULTADO: prefill correcto" : `\nRESULTADO: ${bad} campo(s) fallan`);
