// Banco de pruebas del coach del portal de EmpowerLink (assistant/portalCoach.ts).
//
// Por que existe: el portal responde en ingles y esconde la causa real entre
// parentesis. El caso que motivo esto (2026-09-27):
//
//   "No pudimos crear tu cuenta en este momento. Intenta de nuevo en unos
//    minutos; si sigue igual, escribenos por WhatsApp. (Detalle: Password is
//    known to be weak and easy to guess, please choose a different one.)"
//
// O sea: el usuario ve "intenta de nuevo" y no tiene forma de saber que el
// problema era la complejidad de la contrasena. Estas pruebas fijan que:
//   1. ese texto (y el ingles crudo) se traducen a algo accionable,
//   2. un texto desconocido NO se inventa: se devuelve null y la interfaz
//      muestra el original,
//   3. las reglas que se inyectan en el iframe son las mismas que usa la
//      traduccion, y compilan como expresion regular,
//   4. el script que el proxy mete en el portal es JS valido y trae la ayuda.
//
// Uso: node scripts/_test_portal_coach.mjs
import fs from "node:fs";
import {
  AVISO_CONTRASENA,
  EJEMPLO_CONTRASENA,
  LONGITUD_MINIMA,
  REGLAS_CONTRASENA,
  REGLAS_PARA_BRIDGE,
  evaluarContrasena,
  explicarErrorPortal,
  idsPendientes,
  mensajeFaltante,
  requisitosPendientes,
  textosDe,
} from "../aitrainer/apply/assistant/portalCoach.ts";

let fallos = 0;
const ok = (nombre, cond, extra = "") => {
  if (!cond) fallos++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${nombre}${extra ? " :: " + extra : ""}`);
};

// --- 1. El error que motivo esto -------------------------------------
const DEL_PORTAL =
  "No pudimos crear tu cuenta en este momento. Intenta de nuevo en unos minutos; si sigue igual, escribenos por WhatsApp. (Detalle: Password is known to be weak and easy to guess, please choose a different one.)";

const r1 = explicarErrorPortal(DEL_PORTAL);
ok("traduce el mensaje completo del portal", Boolean(r1), r1 ? r1.titulo : "null");
ok(
  "traduce tambien el ingles crudo",
  Boolean(explicarErrorPortal("Password is known to be weak and easy to guess, please choose a different one."))
);
ok("no le importa la mayuscula", Boolean(explicarErrorPortal("PASSWORD IS KNOWN TO BE WEAK AND EASY TO GUESS")));
ok("el titulo habla de la contrasena, no del portal", /contraseña/i.test(r1?.titulo || ""), r1?.titulo);
ok("el ejemplo es el acordado", r1?.ejemplo === EJEMPLO_CONTRASENA, r1?.ejemplo);
ok("el ejemplo cumple las 5 reglas", evaluarContrasena(r1?.ejemplo || "").cumple);
ok(
  "los pasos que pide son los requisitos",
  (r1?.pasos.length || 0) === REGLAS_CONTRASENA.length,
  `${r1?.pasos.length} pasos`
);
ok("cada paso dice algo util", (r1?.pasos || []).every((p) => p && p.length > 6));

// --- 2. Otros errores conocidos --------------------------------------
const corta = explicarErrorPortal("La contraseña debe tener al menos 8 caracteres.");
ok(
  "el aviso corto del portal se completa con la complejidad",
  Boolean(corta) && (corta?.ejemplo === EJEMPLO_CONTRASENA || corta?.pasos.length === REGLAS_CONTRASENA.length),
  corta?.titulo || "null"
);
ok("correo ya registrado", /ya tiene una cuenta/i.test(explicarErrorPortal("User already registered")?.titulo || ""));
ok("correo sin confirmar", /confirmar/i.test(explicarErrorPortal("Email not confirmed")?.titulo || ""));
ok("intentos de mas", /intentos/i.test(explicarErrorPortal("Too many requests")?.titulo || ""));
ok("seccion caducada", /vieja/i.test(explicarErrorPortal("Token has expired or is invalid")?.titulo || ""));
ok("sin conexion", /conexión/i.test(explicarErrorPortal("TypeError: Failed to fetch")?.titulo || ""));

// --- 3. Lo que NO se traduce -----------------------------------------
// Un mensaje que el portal ya escribe en espanol y que se entiende: dejarlo
// como esta es mejor que inventarle una causa.
const yaClaro = "Ese correo ya tiene una cuenta. Si es tuya, inicia sesión; si olvidaste la contraseña, usa ¿Olvidaste tu contraseña?.";
ok("un texto en espanol y claro no se inventa", explicarErrorPortal(yaClaro) === null);
ok("texto vacio -> null", explicarErrorPortal("") === null);
ok("sin mensaje -> null", explicarErrorPortal(null) === null);

// --- 4. Las reglas de la contrasena ----------------------------------
ok("5 requisitos", REGLAS_CONTRASENA.length === 5, String(REGLAS_CONTRASENA.length));
ok(
  "todos los patrones compilan",
  REGLAS_CONTRASENA.every((r) => {
    try {
      new RegExp(r.patron);
      return true;
    } catch {
      return false;
    }
  })
);
ok("el ejemplo de la ayuda cumple", evaluarContrasena(EJEMPLO_CONTRASENA).cumple);
ok("el aviso menciona lo de 123456", /123456/.test(AVISO_CONTRASENA));

// [contrasena, se espera que la acepte]
const casos = [
  ["entrenar.AI2026*", true],
  ["Entrenar.AI2026*", true],
  ["abc123", false], // corta, sin mayuscula ni simbolo
  ["Abcdefgh", false], // sin numero ni simbolo
  ["ABCDEFG1!", false], // sin minuscula
  ["Corta1!", false], // menos de 8
  ["contrasena", false], // solo minusculas
  ["CONTRASENA1*", false], // sin minuscula
  ["", false],
];
for (const [valor, esperado] of casos) {
  const r = evaluarContrasena(valor);
  ok(`contrasena "${valor}" -> ${esperado ? "acepta" : "rechaza"}`, r.cumple === esperado);
}
ok(
  `el minimo son ${LONGITUD_MINIMA} caracteres`,
  evaluarContrasena("Ab1!defg").cumple === true && evaluarContrasena("Ab1!def").cumple === false
);
ok("con tildes cuenta como mayuscula y minuscula", evaluarContrasena("Ñandú2026!").cumple);

// --- 5. Lo que se manda al bridge ------------------------------------
// bridge.ts no se importa: usa imports sin extension (convención del repo,
// resuelta por el bundler) y Node no los resuelve. Lo que importa aqui es que
// el SCRIPT que el proxy inyecta en el portal:
//   - traiga las reglas de portalCoach (una sola fuente de verdad),
//   - inserte la ayuda junto al campo y avise del veredicto,
//   - NO publique jamas el valor de la contrasena,
//   - sea JavaScript valido (un backtick de mas aqui parte el build, asi que se
//     comprueba de verdad, no de palabra).
ok("las reglas viajan al bridge", REGLAS_PARA_BRIDGE.reglas.length === REGLAS_CONTRASENA.length);
ok("el ejemplo viaja al bridge", REGLAS_PARA_BRIDGE.ejemplo === EJEMPLO_CONTRASENA);
ok("el aviso viaja al bridge", REGLAS_PARA_BRIDGE.aviso === AVISO_CONTRASENA);

const fuente = fs.readFileSync(
  new URL("../aitrainer/apply/assistant/bridge.ts", import.meta.url),
  "utf8"
);
ok("el bridge recibe las reglas del modulo", /\$\{JSON\.stringify\(REGLAS_PARA_BRIDGE\)\}/.test(fuente));
ok("el bridge inserta el hint del campo", fuente.includes("byp-pw-hint"));
ok("el bridge avisa cuando la contrasena cumple", fuente.includes("pwRules"));
ok("el bridge reporta la pantalla de la contrasena", fuente.includes("screenPassword"));
ok("el bridge enlaza el hint con el campo", fuente.includes('aria-describedby'));

// --- 6. El mensaje de bloqueo: que le falta, en concreto ----------------
// La puerta del formulario se apoya en esto. Se fija que:
//   1. con una contrasena incompleta dice QUE falta, no "no vale",
//   2. acierta en singular y en plural,
//   3. y que el texto sale de este modulo, para que el coach de arriba y el
//      hint del portal no puedan decir cosas distintas.
const sinAcentos = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");

ok("sin pendientes no hay mensaje", mensajeFaltante([]) === "");
ok("una contrasena completa no tiene pendientes", requisitosPendientes(EJEMPLO_CONTRASENA).length === 0);
ok("ni ids pendientes", idsPendientes(EJEMPLO_CONTRASENA).length === 0);

// "234567890-98998M" es la cedula de la captura del caso real: larga, con
// mayuscula, numero y simbolo, pero SIN minuscula. Solo falla una cosa, asi que
// el mensaje tiene que poder decir CUAL.
const CEDULA = "234567890-98998M";
ok("la cedula solo falla la minuscula", JSON.stringify(idsPendientes(CEDULA)), JSON.stringify(["minus"]));
ok("lo dice en singular", /^Falta: una m/i.test(mensajeFaltante(idsPendientes(CEDULA))), mensajeFaltante(idsPendientes(CEDULA)));
ok("no dice 'Faltan' en singular", !/Faltan/.test(mensajeFaltante(idsPendientes(CEDULA))));

const cortas = idsPendientes("abc");
ok("'abc' deja varias cosas", cortas.length > 1, String(cortas.length));
ok("y lo dice en plural", /^Faltan: /.test(mensajeFaltante(cortas)), mensajeFaltante(cortas));
ok("el mensaje no se queda corto", sinAcentos(mensajeFaltante(cortas)).length > 20);
ok("cada pendiente tiene su texto", textosDe(cortas).length === cortas.length);
ok(
  "los textos van en el orden de la lista",
  textosDe(["simbolo", "largo"])[0].startsWith("al menos"),
  JSON.stringify(textosDe(["simbolo", "largo"]))
);
ok("bajan la mayuscula inicial para encajar en la frase", textosDe(["minus"])[0].startsWith("una"), JSON.stringify(textosDe(["minus"])));
ok("un id inexistente no inventa texto", textosDe(["no-existe"]).length === 0);
ok("y su mensaje queda vacio", mensajeFaltante(["no-existe"]) === "");
ok("requisitosPendientes devuelve la regla entera", requisitosPendientes("abc")[0].patron.length > 0);

const crudo = fuente.slice(
  fuente.indexOf("String.raw`") + "String.raw`".length,
  fuente.lastIndexOf("`;")
);
const sinInterpolaciones = crudo.replace(/\$\{[^}]*\}/g, "[]");
let puenteValido = true;
let detalle = "";
try {
  new Function(sinInterpolaciones);
} catch (e) {
  puenteValido = false;
  detalle = String(e.message).slice(0, 120);
}
ok("el script que se inyecta en el portal es JS valido", puenteValido, detalle);

// Un backtick de mas DENTRO del String.raw cierra la plantilla antes de tiempo
// y parte el build en error de sintaxis. Los comentarios del script (se leen en
// el .ts pero se copian tal cual al portal) son la via facil de colarlo. Se
// comprueba que no quede ninguno dentro del cuerpo de la plantilla.
ok(
  "no hay backticks sueltos dentro de la plantilla",
  (crudo.match(/`/g) || []).length === 0,
  `encontrados: ${(crudo.match(/`/g) || []).length}`
);
ok(
  "el bridge no publica el valor de la contrasena",
  !/kind:\s*'pwRules',\s*(valor|clave|pass)/i.test(sinInterpolaciones)
);
ok("el bridge sigue sin tocar #password", !/\$\('password'\)\.value\s*=/.test(sinInterpolaciones));
ok("el bridge sigue sin pulsar el boton", !/\$\('btn'\)\.click\(/.test(sinInterpolaciones));

console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLOS`);
process.exit(fallos === 0 ? 0 : 1);


