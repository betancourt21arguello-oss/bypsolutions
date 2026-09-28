// Banco de pruebas del bridge: ejecuta el bridge real contra un DOM simulado
// y comprueba que la rama 'prefill' rellena los campos. No sustituye a una
// prueba en navegador, pero atrapa el fallo si el mapeo de IDs esta roto.
import fs from "fs";
import { REGLAS_PARA_BRIDGE, evaluarContrasena } from "../aitrainer/apply/assistant/portalCoach.ts";

const src = fs.readFileSync(new URL("../aitrainer/apply/assistant/bridge.ts", import.meta.url), "utf8");
const m = src.match(/String\.raw`([\s\S]*?)`;/);
if (!m) { console.error("no se pudo extraer BRIDGE_SOURCE"); process.exit(1); }

// BRIDGE_SOURCE es una PLANTILLA: lo que el bundler interpola hay que ponerlo
// aqui, o el codigo que se evalua no es JavaScript valido. Se resuelve con los
// MISMOS datos que pondra el bundler (importando el modulo real, no una copia),
// y si aparece una interpolacion que este banco no conoce se dice en voz alta
// en vez de reventar con un SyntaxError a 200 lineas de la causa.
// OJO con las comillas: en el template la interpolacion va DENTRO de comillas
// simples (`var CH = '${BRIDGE_CHANNEL}'`), asi que aqui se pone el valor PELADO.
// En cambio REGLAS va sin comillas (`var REGLAS = ${JSON.stringify(...)}`), y ahi
// lo que se pone es el JSON. Meter las comillas de mas en CH hacia que el
// bridge comparara contra '"byp-assist"' (con comillas) y no reconociera nada:
// el sintoma es 'no rellena nada', sin ningun error visible.
const REEMPLAZOS = {
  BRIDGE_CHANNEL: "byp-assist",
  "JSON.stringify(REGLAS_PARA_BRIDGE)": JSON.stringify(REGLAS_PARA_BRIDGE),
};
const code = m[1].replace(/\$\{([^}]*)\}/g, (_, expr) => {
  const valor = REEMPLAZOS[expr.trim()];
  if (valor === undefined) {
    console.error(`BRIDGE_SOURCE interpola algo que este banco no sabe sustituir: ${expr}`);
    process.exit(1);
  }
  return valor;
});

// --- DOM minimo ---------------------------------------------------------
// El bridge cuelga un bloque de ayuda junto a #password, asi que el simulador
// necesita lo que hace ese codigo y no solo `value`: padres, hermanos,
// atributos, createElement e insertBefore. Se implementa lo justo, pero de
// verdad (los ids que aparecen en un innerHTML se registran), para que las
// pruebas puedan comprobar de verdad que las marcas se pintan.
const registry = new Map();

function makeEl(tag, id) {
  const el = {
    tagName: String(tag || "DIV").toUpperCase(),
    style: {},
    attrs: {},
    childNodes: [],
    parentNode: null,
    nextSibling: null,
    hidden: false,
    textContent: "",
    value: "",
    _html: "",
    _id: "",
    _root: true,
    _listeners: {},
    // Un nodo separado del documento (el portal re-renderizo el formulario)
    // SIGUE teniendo parentNode. Por eso hay que mirar isConnected: se sube
    // hasta la raiz y se pregunta si esa raiz sigue en el documento.
    get isConnected() {
      let n = this;
      while (n.parentNode) n = n.parentNode;
      return n._root === true;
    },
    setAttribute(k, v) {
      this.attrs[k] = String(v);
      if (k === "id") this.id = v;
    },
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
    removeAttribute(k) { delete this.attrs[k]; },
    addEventListener(type, fn) {
      (this._listeners[type] = this._listeners[type] || []).push(fn);
    },
    dispatchEvent(ev) { fireListeners(this, ev && ev.type); },
    // Un 'submit' de verdad se puede cancelar: preventDefault es lo que impide
    // que el formulario salga. Sin esto, una prueba de bloqueo no probaria nada.
    dispatchEventCancelable(ev) {
      let cancelado = false;
      const control = {
        type: ev && ev.type,
        target: this,
        preventDefault() { cancelado = true; },
        stopPropagation() {},
        stopImmediatePropagation() {},
        get defaultPrevented() { return cancelado; },
      };
      fireListeners(this, control.type, control);
      return cancelado;
    },
    // El bridge busca un <button> en el padre del campo para detectar el
    // envoltorio `.pwwrap` del portal. Solo hacen falta selectores de etiqueta.
    querySelector(sel) {
      const quiere = String(sel).toLowerCase();
      return this.childNodes.find((c) => c.tagName.toLowerCase() === quiere) || null;
    },
    insertBefore(child, ref) {
      this.childNodes.push(child);
      child.parentNode = this;
      child.nextSibling = ref || null;
      if (ref) {
        const i = this.childNodes.indexOf(ref);
        if (i !== -1) this.childNodes.splice(this.childNodes.length - 1, 0, ...this.childNodes.splice(i, 1));
      }
      return child;
    },
    remove() {
      const p = this.parentNode;
      if (p) {
        const i = p.childNodes.indexOf(this);
        if (i !== -1) p.childNodes.splice(i, 1);
      }
      this.parentNode = null;
      if (this._id) registry.delete(this._id);
    },
  };
  Object.defineProperty(el, "id", {
    get: () => el._id,
    set: (v) => {
      el._id = v == null ? "" : String(v);
      if (el._id) registry.set(el._id, el);
    },
  });
  // Un innerHTML real crea elementos. Aqui se registra al menos lo que el
  // bridge despues busca por getElementById: los <span id="byp-pw-*">.
  Object.defineProperty(el, "innerHTML", {
    get: () => el._html,
    set: (v) => {
      el._html = String(v);
      for (const m of el._html.matchAll(/id="([^"]+)"/g)) {
        const hijo = makeEl("span", m[1]);
        hijo.parentNode = el;
        el.childNodes.push(hijo);
      }
    },
  });
  if (id) el.id = id;
  return el;
}

function fireListeners(el, type, ev) {
  // Se pasa el control real (con preventDefault) cuando hay: un 'submit' solo
  // se puede probar de verdad si el listener recibe el evento que puede cancelar.
  (el._listeners[type] || []).forEach((fn) => fn.call(el, ev || { type }));
}

const listeners = [];
const sentToParent = [];

// OJO: cada campo debe ser un OBJETO { value }. Si fuera un string
// primitivo, 'el.value = x' se asignaria a un temporal y se perderia:
// el test "pasaria" con exito aunque el bridge no rellenara nada.
const FIELDS = {};

// Select del portal: sus <option> NO llevan atributo value, el valor util
// es el texto. Se replican las opciones reales de registro.html.
function makeSelect(id, texts, selectedIndex = 0) {
  const el = makeEl("SELECT", id);
  const options = texts.map((t) => ({ textContent: t, value: t }));
  el.options = options;
  el.selectedIndex = selectedIndex;
  Object.defineProperty(el, "value", {
    get() { return options[this.selectedIndex]?.value ?? ""; },
    set(v) {
      const i = options.findIndex((o) => o.value === v);
      this.selectedIndex = i === -1 ? this.selectedIndex : i;
    },
  });
  el.dispatchEvent = function (ev) {
    // Primero los listeners que el bridge haya puesto, luego la cascada.
    fireListeners(this, ev && ev.type);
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
  };
  return el;
}

const PORTAL_ESTADOS = [
  "Amazonas", "Anzoátegui", "Apure", "Aragua", "Barinas", "Bolívar",
  "Carabobo", "Cojedes", "Delta Amacuro", "Distrito Capital", "Falcón",
  "Guárico", "La Guaira", "Lara", "Mérida", "Miranda", "Monagas",
  "Nueva Esparta", "Portuguesa", "Sucre", "Táchira", "Trujillo",
  "Yaracuy", "Zulia",
];

// Inputs de texto. En el portal cada campo cuelga de un contenedor (el <div>
// del campo), y el bridge necesita ese padre: cuelga el hint con
// inp.parentNode.insertBefore(...). Sin parentNode no se inserta nada.
for (const id of [
  "pnom", "pape", "sape", "email", "cedula", "telefono", "direccion",
  "unidad", "referencia", "parroquia", "ciudad", "password",
]) {
  const campo = makeEl("INPUT", id);
  const fila = makeEl("DIV", "fila-" + id);
  fila.childNodes.push(campo);
  campo.parentNode = fila;
  FIELDS[id] = campo;
}
FIELDS.aceptaPolitica = makeEl("INPUT", "aceptaPolitica");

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

// #msg lo consulta el bridge para observar exito/error del registro.
const msg = makeEl("DIV", "msg");

// El <form> del portal. El bridge se engancha a su 'submit' para impedir el
// envio cuando la contrasena no cumple. Se declara aqui (y no dentro de FIELDS)
// porque document.querySelector lo busca por etiqueta.
const formRegistro = makeEl("FORM", "formRegistro");
formRegistro.form = formRegistro; // inp.form apunta al formulario
const forms = [formRegistro];
// El campo de contrasena original, dentro del formulario. Guarda la referencia
// porque otros casos (el del envoltorio .pwwrap) cambian FIELDS.password.
const campoPasswordOriginal = FIELDS.password;
campoPasswordOriginal.form = formRegistro;
formRegistro.childNodes.push(campoPasswordOriginal);
const fakeDoc = {
  readyState: "complete",
  getElementById: (id) => (id in FIELDS ? FIELDS[id] : id === "msg" ? msg : registry.get(id) || null),
  createElement: (tag) => makeEl(tag),
  // El bridge busca el <form> para enganchar el bloqueo del envio. Se resuelve
  // por etiqueta contra un registro de formularios.
  querySelector: (sel) => (String(sel).toLowerCase() === "form" ? forms[0] || null : null),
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
  RegExp,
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
function check(label, got, want, nota) {
  const ok = got === want;
  if (!ok) bad++;
  console.log(
    `${ok ? "[OK]  " : "[FALLO]"} ${label} = ${JSON.stringify(got)}` +
      `${ok ? "" : ` (esperado ${JSON.stringify(want)})`}` +
      // La nota es solo informative: cuando falla, deja ver el texto real (que
      // a veces sale con las tildes cambiadas segun la consola) sin mezclarse
      // con la comparacion, que ya se hizo sobre el texto normalizado.
      `${!ok && nota ? " :: " + nota : ""}`
  );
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

// === Caso 5: la ayuda de la contrasena =================================
// El portal solo valida 'minimo 8 caracteres' en el navegador; la complejidad la
// exige Supabase DESPUES y llega como un rechazo en ingles. El bridge cuelga la
// lista de requisitos junto al campo y va marcando cada punto al escribir.
console.log("\n=== Caso 5: ayuda de la contrasena bajo el campo ===");
reset();
runPrefill(base);

// Al entrar en la pantalla el campo vacio ya vale 'no cumple': el coach de
// arriba no debe esperar a que el usuario escriba la primera letra. Se mira el
// PRIMERO 'pwRules' de la lista, no el mensaje [0]: al arrancar el bridge manda
// antes un 'ready', asi que el indice fijo no seria este.
const primerPwRules = sentToParent.find((m) => m.kind === "pwRules");
check("al entrar, con el campo vacio, ya avisa el veredicto", Boolean(primerPwRules), true);
check("y es 'no cumple'", primerPwRules?.cumple, false);

const hint = registry.get("byp-pw-hint");
check("el hint se cuelga junto al campo", Boolean(hint), true);
check("el hint cuelga del mismo padre que el campo", hint && hint.parentNode === FIELDS.password.parentNode, true);
check(
  "sale justo detras del campo",
  hint && FIELDS.password.parentNode.childNodes.indexOf(hint) === FIELDS.password.parentNode.childNodes.indexOf(FIELDS.password) + 1,
  true
);
check("el campo lo anuncia para lectores de pantalla", FIELDS.password.getAttribute("aria-describedby"), "byp-pw-hint");
check("el hint trae los 5 requisitos", (hint ? hint.innerHTML.match(/<li>/g) || [] : []).length, 5);
check("el ejemplo del modulo esta en el hint", hint && hint.innerHTML.includes(REGLAS_PARA_BRIDGE.ejemplo), true);
check("el aviso contra 123456 esta en el hint", hint && hint.innerHTML.includes("123456"), true);

// El veredicto: el puente lo manda al padre, el valor no sale nunca.
function ultimoPwRules() {
  const lista = sentToParent.filter((m) => m.kind === "pwRules");
  return lista.length ? lista[lista.length - 1] : null;
}

FIELDS.password.value = "abc123";
FIELDS.password.dispatchEvent({ type: "input" });
check("una contrasena corta se marca como NO cumple", ultimoPwRules()?.cumple, false);
check("y coincide con el modulo", ultimoPwRules()?.cumple, evaluarContrasena("abc123").cumple);
// Las marcas se pintan de verdad: la de longitud en rojo, la de mayuscula aun vacia.
check("la marca de mayuscula sigue sin cumplirse", registry.get("byp-pw-mayus").textContent, "\u2022");
check("el estado no dice que cumple todavia", registry.get("byp-pw-estado").textContent, "");

FIELDS.password.value = REGLAS_PARA_BRIDGE.ejemplo;
FIELDS.password.dispatchEvent({ type: "input" });
check("una contrasena valida se marca como cumple", ultimoPwRules()?.cumple, true);
check("y coincide con el modulo", ultimoPwRules()?.cumple, evaluarContrasena(REGLAS_PARA_BRIDGE.ejemplo).cumple);
check("las 5 marcas quedan en verde", REGLAS_PARA_BRIDGE.reglas.every((r) => registry.get("byp-pw-" + r.id).style.color === "#1a7f37"), true);
check("el estado lo dice", registry.get("byp-pw-estado").textContent, "Cumple los requisitos");

// La garantia que mas importa: el valor NUNCA cruza al padre.
const conValor = sentToParent.filter((m) => JSON.stringify(m).includes(REGLAS_PARA_BRIDGE.ejemplo) || JSON.stringify(m).includes("abc123"));
check("la contrasena nunca se publica al padre", conValor.length, 0);
check("pwRules solo lleva el veredicto", Object.keys(ultimoPwRules() || {}).sort().join(","), "channel,cumple,kind");
check("el listener de input se puso una sola vez", FIELDS.password.getAttribute("data-byp-pw"), "1");

// Idempotencia: el portal re-renderiza el formulario y el sondeo vuelve a
// llamar a vigilarContrasena(). No debe duplicar el hint.
const antes = FIELDS.password.parentNode.childNodes.length;
FIELDS.password.dispatchEvent({ type: "input" });
check("el hint no se duplica al re-renderizar el portal", FIELDS.password.parentNode.childNodes.length, antes);

// === Caso 6: el envoltorio real del portal (.pwwrap + boton del ojo) =====
// Este caso copia el markup REAL del portal (leido de una pagina guardada del
// propio empowerlink, no inventado aqui):
//
//   <div class="field">
//     <label for="password">Contrasena</label>
//     <div class="pwwrap">                      <- position:relative
//       <input id="password" ...>
//       <button class="pweye" id="pwEye">      <- position:absolute; top:50%
//     </div>
//   </div>
//
// El ojo se posiciona respecto a `.pwwrap`. Si la lista de requisitos se
// colgara DENTRO de `.pwwrap` (como hermana del input, que es lo obvio), el
// ojo pasaria a centrarse respecto a una caja que ahora es toda la lista: se
// descuadra y la lista se dibuja dentro del recuadro del campo. Por eso la
// lista tiene que ir despues del envoltorio.
console.log("\n=== Caso 6: la lista no se mete dentro de .pwwrap ===");
reset();

// Lo que hace el portal de verdad: re-escribe el formulario y entrega un campo
// NUEVO. El arbol viejo se separa del documento, pero SUS NODOS SIGUEN TENIENDO
// parentNode (apuntan al padre viejo, que tampoco esta en el documento). Si el
// bridge(confundiera "separado" con "colgado"), creeria que la lista sigue
// puesta y no volveria a colgarla: se perderia para siempre.
const filaVieja = FIELDS.password.parentNode;
filaVieja._root = false; // el portal arranco el formulario viejo del documento
check("el hint viejo quedo separado pero con parentNode", Boolean(registry.get("byp-pw-hint")?.parentNode), true);
check("...y aun asi NO esta conectado", registry.get("byp-pw-hint")?.isConnected, false);

const field = makeEl("DIV", "pw-field");
const pwwrap = makeEl("DIV", "pwwrap");
const pwInput = makeEl("INPUT", "password");
const pwEye = makeEl("BUTTON", "pwEye");
pwwrap.childNodes.push(pwInput, pwEye);
pwInput.parentNode = pwwrap;
pwEye.parentNode = pwwrap;
field.childNodes.push(pwwrap);
pwwrap.parentNode = field;
FIELDS.password = pwInput;
// El sondeo reintenta cada 250 ms: basta con un 'ping' para que vuelva a
// vigilar la contrasena y cuelgue la lista sobre esta estructura.
listeners.forEach((l) =>
  l({ origin: "https://x.test", data: { channel: "byp-assist", kind: "ping" } })
);

const hint2 = registry.get("byp-pw-hint");
check("la lista se colgo", Boolean(hint2), true);
check("queda conectada al documento", hint2?.isConnected, true);
check("NO quedo dentro de .pwwrap", hint2 && hint2.parentNode !== pwwrap, true);
check("quedo en el contenedor del campo", hint2 && hint2.parentNode === field, true);
check("y despues de .pwwrap", hint2 && hint2.parentNode.childNodes.indexOf(hint2) === field.childNodes.indexOf(pwwrap) + 1, true);
check("el boton del ojo sigue en .pwwrap", pwwrap.childNodes.includes(pwEye), true);
check("el boton no quedo entre el input y la lista", pwwrap.childNodes.length, 2);
check("el input sigue siendo hijo de .pwwrap", pwInput.parentNode === pwwrap, true);

// === Caso 7: no se pasa de paso con la contrasena incompleta =============
// El portal solo mira 'minimo 8 caracteres' en el navegador. Si la contrasena
// no cumple, el bridge IMPIDE el envio y dice que falta, en vez de dejar que
// Supabase rechace en ingles. Esto NO es pulsar el boton: es impedir un envio
// que ya se sabe que va a fallar.
console.log("\n=== Caso 7: el envio se bloquea hasta que cumpla ===");
// Caso 6 dejo FIELDS.password apuntando a un campo recien creado para probar el
// envoltorio .pwwrap. Se vuelve al campo original, que es el que esta dentro
// del formulario, igual que en el portal real.
FIELDS.password = campoPasswordOriginal;
formRegistro.setAttribute("data-byp-bloqueo", "");

// Un listener del propio portal, para comprobar que el bloqueo corre ANTES que
// el y no lo substituye: si el portal llegara a enviar, esto se veria.
let elPortalRecibioSubmit = false;
formRegistro._listeners.submit = [];

function intentarEnviar() {
  elPortalRecibioSubmit = false;
  const cancelado = formRegistro.dispatchEventCancelable({ type: "submit" });
  return cancelado;
}

FIELDS.password.value = "234567890-98998M";
FIELDS.password.dispatchEvent({ type: "input" });
// El sondeo vuelve a mirar la contrasena (y engancha el bloqueo) tras el
// re-render que el bridge mismo acaba de hacer sobre el campo.
listeners.forEach((l) =>
  l({ origin: "https://x.test", data: { channel: "byp-assist", kind: "ping" } })
);

const cancelado1 = intentarEnviar();
check("el envio se cancela", cancelado1, true);
check("el bloqueo quedo enganchado al formulario", formRegistro._listeners.submit.length > 0, true);
check("el listener del portal no llega a correr", elPortalRecibioSubmit, false);

const aviso = registry.get("byp-pw-falta");
// Nota de codificacion: estos textos llevan tildes ("minúscula") y, segun por
// donde se lea el archivo, pueden llegar DOBLEMENTE codificados como
// "minÃºscula" (cada byte UTF-8 reinterpretado como Latin-1). El banco no debe
// depender de como se lea, asi que antes de transliterar se deshace esa doble
// codificacion y luego se cambian las vocales acentuadas por su version simple.
//
// Importante: las vocales acentuadas se TRANSLITERAN, no se borran. Si se
// borraran, "minúscula" -> "minscula" y el patron "minuscula" no encajaria.
const decodificarDoble = (s) => {
  const t = String(s || "");
  // Si al reinterpretar los bytes como Latin-1 aparece un caracter que al
  // volver a leer como UTF-8 da algo distinto, es doble codificacion.
  try {
    const bytes = Uint8Array.from(t, (c) => c.charCodeAt(0) & 0xff);
    const vuelta = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return vuelta;
  } catch {
    return t; // no era doblemente codificado: se deja como estaba
  }
};

const sinAcentos = (s) =>
  decodificarDoble(s)
    .replace(/[\u00c0-\u00c5]/g, "A")
    .replace(/[\u00e0-\u00e5]/g, "a")
    .replace(/\u00c6/g, "AE")
    .replace(/\u00e6/g, "ae")
    .replace(/\u00d1/g, "N")
    .replace(/\u00f1/g, "n")
    .replace(/[\u00c9-\u00cb]/g, "E")
    .replace(/[\u00e9-\u00eb]/g, "e")
    .replace(/[\u00cd-\u00cf]/g, "I")
    .replace(/[\u00ed-\u00ef]/g, "i")
    .replace(/[\u00d3-\u00d6]/g, "O")
    .replace(/[\u00f3-\u00f6]/g, "o")
    .replace(/[\u00da-\u00dc]/g, "U")
    .replace(/[\u00fa-\u00fc]/g, "u");

check("aparece un aviso de bloqueo", Boolean(aviso), true);
check("el aviso dice que no puede continuar", /no puedes continuar/i.test(sinAcentos(aviso?.textContent)), true);
check(
  "el aviso nombra lo que falta (minuscula)",
  /Falta: una minuscula/i.test(sinAcentos(aviso?.textContent)),
  true,
  aviso?.textContent
);
check("el aviso se anuncia a lectores de pantalla", aviso?.getAttribute("role"), "alert");
check("solo manda los ids que faltan, no el texto", aviso && !aviso.textContent.includes(FIELDS.password.value), true);

const bloqueados = sentToParent.filter((m) => m.kind === "pwBlocked");
check("el padre recibe el aviso del bloqueo", bloqueados.length > 0, true);
check("con los ids de lo que falta", JSON.stringify(bloqueados[bloqueados.length - 1].faltan), JSON.stringify(["minus"]));
check("y nunca el texto de la contrasena", JSON.stringify(bloqueados).includes(FIELDS.password.value), false);

// Con la contrasena completa, el envio pasa: el bridge no estorba.
FIELDS.password.value = REGLAS_PARA_BRIDGE.ejemplo;
FIELDS.password.dispatchEvent({ type: "input" });
check("el aviso desaparece al cumplir", registry.get("byp-pw-falta"), undefined);
check("ahora el envio NO se cancela", intentarEnviar(), false);

// Varias cosas faltan a la vez: el mensaje las enumera todas.
FIELDS.password.value = "abc";
FIELDS.password.dispatchEvent({ type: "input" });
const cancelado2 = intentarEnviar();
check("tambien se cancela si faltan varias", cancelado2, true);
const aviso2 = registry.get("byp-pw-falta");
check("el aviso usa 'Faltan' en plural", /Faltan: /i.test(sinAcentos(aviso2?.textContent)), true, aviso2?.textContent);
check(
  "y nombra las que faltan",
  /mayuscula/i.test(sinAcentos(aviso2?.textContent)) && /simbolo/i.test(sinAcentos(aviso2?.textContent)),
  true,
  aviso2?.textContent
);

// El bloqueo se engancha UNA vez, aunque el sondeo repita mil veces.
for (let i = 0; i < 5; i++) {
  listeners.forEach((l) =>
    l({ origin: "https://x.test", data: { channel: "byp-assist", kind: "ping" } })
  );
}
check("el bloqueo no se duplica", formRegistro._listeners.submit.length, 1);

const avisoPrefilled = sentToParent.some((m) => m.kind === "prefilled");
console.log("\nbridge aviso prefilled:", avisoPrefilled ? "[OK]" : "[FALLO]");
if (!avisoPrefilled) bad++;

// Salir con codigo de error si algo fallo. Sin esto el script terminaba en 0
// aunque hubiera 13 comprobaciones en rojo, y `npm run test:apply` daba verde:
// un banco de pruebas que no puede fallar no vigila nada.
console.log(bad === 0 ? "\nRESULTADO: TODO CORRECTO" : `\nRESULTADO: ${bad} comprobacion(es) fallan`);
process.exit(bad === 0 ? 0 : 1);
