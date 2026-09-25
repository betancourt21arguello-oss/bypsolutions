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

// Select del portal: sus <option> NO llevan atributo value, el valor util
// es el texto. Se replican las opciones reales de registro.html.
function makeSelect(id, texts, selectedIndex = 0) {
  const options = texts.map((t) => ({ textContent: t, value: t }));
  return {
    id,
    tagName: "SELECT",
    options,
    selectedIndex,
    get value() { return options[this.selectedIndex]?.value ?? ""; },
    set value(v) {
      const i = options.findIndex((o) => o.value === v);
      this.selectedIndex = i === -1 ? this.selectedIndex : i;
    },
    dispatchEvent(ev) {
      // El portal encadena los selects: change en `pais` repuebla
      // departamento, y change en departamento repuebla ciudadSel.
      if (ev.type !== "change") return;
      if (id === "pais") {
        const esVE = this.value === "VE";
        FIELDS.departamento.options.length = 0;
        (esVE ? PORTAL_ESTADOS : ["Bogota D.C.", "Medellin"]).forEach((t) =>
          FIELDS.departamento.options.push({ textContent: t, value: t })
        );
        FIELDS.departamento.selectedIndex = 0;
      } else if (id === "departamento") {
        FIELDS.ciudadSel.options.length = 0;
        (this.value === "Apure"
          ? ["Biruaca", "Achaguas", "Pao de San Juan Bautista"]
          : ["Municipio 1", "Municipio 2"]
        ).forEach((t) => FIELDS.ciudadSel.options.push({ textContent: t, value: t }));
        FIELDS.ciudadSel.selectedIndex = 0;
      }
    },
  };
}

const PORTAL_ESTADOS = [
  "Amazonas", "Anzoátegui", "Apure", "Aragua", "Barinas", "Bolívar",
  "Carabobo", "Cojedes", "Delta Amacuro", "Distrito Capital", "Falcón",
  "Guárico", "La Guaira", "Lara", "Mérida", "Miranda", "Monagas",
  "Nueva Esparta", "Portuguesa", "Sucre", "Táchira", "Trujillo",
  "Yaracuy", "Zulia",
];

// Inputs de texto.
for (const id of [
  "pnom", "pape", "sape", "email", "cedula", "telefono", "direccion",
  "unidad", "referencia", "parroquia", "ciudad", "password",
]) {
  FIELDS[id] = { tagName: "INPUT", value: "", dispatchEvent() {} };
}
FIELDS.aceptaPolitica = { tagName: "INPUT", value: "", dispatchEvent() {} };

// Selects, con el estado inicial real del portal: pais = Colombia.
// OJO: el `value` real de las <option> de `pais` es el CODIGO (CO, VE, PE),
// no el texto visible. Por eso aqui value !== textContent, al reves que en
// departamento/ciudadSel, donde el portal genera <option>Nombre</option>.
FIELDS.pais = makeSelect("pais", ["Colombia (+57)", "Venezuela (+58)", "Perú (+51)"], 0);
FIELDS.pais.options[0].value = "CO";
FIELDS.pais.options[1].value = "VE";
FIELDS.pais.options[2].value = "PE";
FIELDS.departamento = makeSelect("departamento", ["Selecciona"], 0);
FIELDS.ciudadSel = makeSelect("ciudadSel", ["Selecciona"], 0);
FIELDS.entorno = makeSelect(
  "entorno",
  ["Residencial (hogar)", "Comercial (negocio / local)"],
  0
);
FIELDS.nacDia = makeSelect("nacDia", ["1", "2", "3", "4"], 0);
FIELDS.nacMes = makeSelect("nacMes", ["1", "2", "3"], 0);
FIELDS.nacAnio = makeSelect("nacAnio", ["1989", "1990"], 0);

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
  // OJO: el shim de Event TIENE que guardar el type, si no el change del
  // select no se ve y la cascada del portal no se dispara.
  Event: function (type) { this.type = type; this.bubbles = true; },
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

function runPrefill(values) {
  listeners.forEach((l) =>
    l({ origin: "https://x.test", data: { channel: "byp-assist", kind: "prefill", values } })
  );
}
function reset() {
  for (const id of Object.keys(FIELDS)) {
    if (FIELDS[id].tagName === "SELECT") { FIELDS[id].selectedIndex = 0; FIELDS[id].options.length = 0; }
    else FIELDS[id].value = "";
  }
  // Estado inicial real del portal.
  FIELDS.pais = makeSelect("pais", ["Colombia (+57)", "Venezuela (+58)", "Perú (+51)"], 0);
  FIELDS.pais.options[0].value = "CO";
  FIELDS.pais.options[1].value = "VE";
  FIELDS.pais.options[2].value = "PE";
  FIELDS.departamento = makeSelect("departamento", ["Selecciona"], 0);
  FIELDS.ciudadSel = makeSelect("ciudadSel", ["Selecciona"], 0);
  FIELDS.entorno = makeSelect("entorno", ["Residencial (hogar)", "Comercial (negocio / local)"], 0);
  FIELDS.nacDia = makeSelect("nacDia", ["1", "2", "3", "4"], 0);
  FIELDS.nacMes = makeSelect("nacMes", ["1", "2", "3"], 0);
  FIELDS.nacAnio = makeSelect("nacAnio", ["1989", "1990"], 0);
}

const base = {
  pnom: "MARIA", pape: "RODRIGUEZ", sape: "PEREZ LOPEZ",
  email: "test@ejemplo.com", cedula: "19276400", telefono: "4128913842",
  direccion: "CALLE 1", unidad: "APT 2", referencia: "PORTAL AZUL",
  parroquia: "BIRUACA", ciudad: "Biruaca", departamento: "Apure",
  nacDia: "1", nacMes: "1", nacAnio: "1989", pais: "VE", entorno: "residencial",
};

let bad = 0;
function check(label, got, want) {
  const ok = got === want;
  if (!ok) bad++;
  console.log(`${ok ? "[OK]  " : "[FALLO]"} ${label} = ${JSON.stringify(got)}${ok ? "" : ` (esperado ${JSON.stringify(want)})`}`);
}

console.log("\n=== Caso 1: Apure / Biruaca (cascada completa) ===");
reset();
runPrefill(base);
check("pnom", FIELDS.pnom.value, "MARIA");
check("email", FIELDS.email.value, "test@ejemplo.com");
check("cedula", FIELDS.cedula.value, "19276400");
check("telefono", FIELDS.telefono.value, "4128913842");
check("pais (de Colombia a Venezuela)", FIELDS.pais.value, "VE");
check("departamento", FIELDS.departamento.value, "Apure");
check("ciudadSel (poblado por la cascada)", FIELDS.ciudadSel.value, "Biruaca");
check("entorno", FIELDS.entorno.value, "Residencial (hogar)");
check("password intacto", FIELDS.password.value, "");
check("aceptaPolitica intacto", FIELDS.aceptaPolitica.value, "");

console.log("\n=== Caso 2: estado 'Vargas' -> debe caer en 'La Guaira' ===");
reset();
runPrefill({ ...base, departamento: "La Guaira", ciudad: "Vargas", parroquia: "Maiquetía" });
check("departamento", FIELDS.departamento.value, "La Guaira");
check("parroquia (con tilde)", FIELDS.parroquia.value, "Maiquetía");

console.log("\n=== Caso 3: tildes y mayusculas en el estado ===");
reset();
runPrefill({ ...base, departamento: "ANZOÁTEGUI", ciudad: "Barcelona" });
check("departamento", FIELDS.departamento.value, "Anzoátegui");
// "Barcelona" no esta en la lista del mock para Anzoategui, asi que el
// select no puede elegirla y queda en su primera opcion. Lo que si
// debe pasar es que el input de texto reciba el valor.
check("ciudadSel sin opcion que coincida", FIELDS.ciudadSel.value, "Municipio 1");
check("ciudad (input) recibe el valor", FIELDS.ciudad.value, "Barcelona");

console.log("\n=== Caso 4: no pisa lo que ya escribio el usuario ===");
reset();
FIELDS.pnom.value = "JUAN";
runPrefill(base);
check("pnom intacto", FIELDS.pnom.value, "JUAN");
check("pais si cambia", FIELDS.pais.value, "VE");

console.log("\nbridge aviso prefilled:", sentToParent.some((m) => m.kind === "prefilled") ? "[OK]" : "[FALLO]");
console.log(bad === 0 ? "\nRESULTADO: TODO CORRECTO" : `\nRESULTADO: ${bad} comprobacion(es) fallan`);
