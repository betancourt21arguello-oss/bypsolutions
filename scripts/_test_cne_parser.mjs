// Banco de pruebas del lector de la tabla del CNE de `functions/cedula-ve.js`.
//
// Por que existe: la consulta de cedula del CNE devuelve HTML y el proxy lo lee
// con expresiones regulares (en el runtime de Workers no hay DOM). Ese parseo es
// la parte que puede romperse en silencio: si el CNE cambia la maquetacion, el
// formulario simplemente deja de autocompletar y nadie se entera. Estas pruebas
// fijan lo que SI sabemos de esa tabla:
//
//   1. Con etiquetas ("Nombre y Apellido", "Estado", ...) encuentra a la persona
//      y limpia los prefijos con los que el CNE abrevia (EDO., MP., PARROQUIA).
//   2. Sin etiquetas cae a la posicion historica de los valores, pero solo si la
//      cedula de la pagina coincide: un cambio de orden no puede devolver los
//      datos de otra persona.
//   3. Una cedula fuera del padron devuelve null (no es un error).
//   4. El nombre partido en los cuatro campos vuelve a armar el texto original.
//
// Uso: node scripts/_test_cne_parser.mjs
import {
  datosDeCNE,
  partirNombre,
  sinPrefijo,
  decodificar,
  onRequest,
} from "../functions/cedula-ve.js";

let fallos = 0;
const ok = (nombre, cond, extra = "") => {
  if (!cond) fallos++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${nombre}${extra ? " :: " + extra : ""}`);
};

// --- 1. Pagina con etiquetas ------------------------------------------
const conEtiquetas = `<html><body><table>
<tr><td>Datos Personales</td></tr>
<tr><td>Cédula</td><td>V-20.077.927</td></tr>
<tr><td>Nombre y Apellido</td><td>ALFREDO JOSE SANCHEZ PACHECO</td></tr>
<tr><td>Estado</td><td>EDO. GUARICO</td></tr>
<tr><td>Municipio</td><td>MP. JUAN GERMAN ROSCIO</td></tr>
<tr><td>Parroquia</td><td>PARROQUIA SAN JUAN DE LOS MORROS</td></tr>
<tr><td>Centro</td><td>E.B. FRANCISCO ANTONIO RODRIGUEZ</td></tr>
</table></body></html>`;

const a = datosDeCNE(conEtiquetas, "20077927");
ok("etiquetas: encuentra a la persona", Boolean(a));
ok("etiquetas: nombre completo", a?.nombre === "ALFREDO JOSE SANCHEZ PACHECO", a?.nombre);
ok("etiquetas: estado sin EDO.", a?.estado === "GUARICO", a?.estado);
ok("etiquetas: municipio sin MP.", a?.municipio === "JUAN GERMAN ROSCIO", a?.municipio);
ok("etiquetas: parroquia sin PARROQUIA", a?.parroquia === "SAN JUAN DE LOS MORROS", a?.parroquia);
ok("etiquetas: centro", a?.centro === "E.B. FRANCISCO ANTONIO RODRIGUEZ", a?.centro);

// --- 2. Sin etiquetas: posicion historica -----------------------------
const historicas = Array.from({ length: 24 }, (_, i) => `<td>ruido ${i}</td>`);
historicas[11] = "<td>V-20.077.927</td>";
historicas[13] = "<td>MARIA DE LOS ANGELES RODRIGUEZ PEREZ</td>";
historicas[15] = "<td>EDO. LARA</td>";
historicas[17] = "<td>MP. IRIBARREN</td>";
historicas[19] = "<td>PARROQUIA CONCEPCION</td>";
historicas[21] = "<td>U.E. ANDRES ELOY BLANCO</td>";
const sinEtiquetas = `<table><tr>${historicas.join("")}</tr></table>`;

const b = datosDeCNE(sinEtiquetas, "20077927");
ok("historico: encuentra a la persona", Boolean(b));
ok("historico: nombre", b?.nombre === "MARIA DE LOS ANGELES RODRIGUEZ PEREZ", b?.nombre);
ok("historico: estado", b?.estado === "LARA", b?.estado);
ok("historico: municipio", b?.municipio === "IRIBARREN", b?.municipio);

// La cedula de la pagina NO es la buscada: no se puede usar la posicion.
ok("historico: cedula distinta -> null", datosDeCNE(sinEtiquetas, "12345678") === null);

// --- 3. Cedula fuera del padron ---------------------------------------
const sinRegistro =
  '<table><tr><td colspan="2">El ciudadano no se encuentra en el Registro Electoral</td></tr></table>';
ok("sin registro -> null", datosDeCNE(sinRegistro, "20077927") === null);

// --- 4. Entidades HTML y acentos --------------------------------------
const conEntidades =
  "<table><tr><td>Nombre y Apellido</td><td>JOS&Eacute;  MAR&Iacute;A  PE&Ntilde;A</td></tr>" +
  "<tr><td>Estado</td><td>EDO.&nbsp;MIRANDA</td></tr></table>";
const c = datosDeCNE(conEntidades, "20077927");
ok("entidades: nombre con acentos", c?.nombre === "JOSÉ MARÍA PEÑA", c?.nombre);
ok("entidades: estado", c?.estado === "MIRANDA", c?.estado);
ok("decodificar: entidad numerica", decodificar("ANA &#209;") === "ANA Ñ", decodificar("ANA &#209;"));

// --- 5. sinPrefijo ----------------------------------------------------
ok("sinPrefijo: DISTRITO CAPITAL intacto", sinPrefijo("DISTRITO CAPITAL") === "DISTRITO CAPITAL");
ok("sinPrefijo: MUNICIPIO no pierde MUN", sinPrefijo("MUNICIPIO LIBERTADOR") === "LIBERTADOR");
ok("sinPrefijo: MUN. X", sinPrefijo("MUN. X") === "X");
ok("sinPrefijo: palabra ajena intacta", sinPrefijo("PARACOTO") === "PARACOTO");
ok("sinPrefijo: vacio", sinPrefijo("") === "");

// --- 6. partirNombre --------------------------------------------------
const n4 = partirNombre("ALFREDO JOSE SANCHEZ PACHECO");
ok(
  "nombre 4 partes",
  n4.primer_nombre === "ALFREDO" &&
    n4.segundo_nombre === "JOSE" &&
    n4.primer_apellido === "SANCHEZ" &&
    n4.segundo_apellido === "PACHECO",
  JSON.stringify(n4)
);
const n3 = partirNombre("MARIA RODRIGUEZ PEREZ");
ok(
  "nombre 3 partes",
  n3.primer_nombre === "MARIA" &&
    n3.segundo_nombre === "" &&
    n3.primer_apellido === "RODRIGUEZ" &&
    n3.segundo_apellido === "PEREZ",
  JSON.stringify(n3)
);
const n2 = partirNombre("JUAN PEREZ");
ok("nombre 2 partes", n2.primer_nombre === "JUAN" && n2.primer_apellido === "PEREZ", JSON.stringify(n2));
const n5 = partirNombre("MARIA DE LOS ANGELES GOMEZ");
ok(
  "nombre 5 partes",
  n5.primer_nombre === "MARIA" &&
    n5.segundo_nombre === "DE" &&
    n5.primer_apellido === "LOS ANGELES" &&
    n5.segundo_apellido === "GOMEZ",
  JSON.stringify(n5)
);

// --- 7. El formulario vuelve a unir los cuatro campos en ese orden ----
const unido = [n4.primer_nombre, n4.segundo_nombre, n4.primer_apellido, n4.segundo_apellido]
  .filter(Boolean)
  .join(" ");
ok("ida y vuelta del nombre", unido === "ALFREDO JOSE SANCHEZ PACHECO", unido);

// --------------------------------------------------------------------------
// 8. La Function completa, con `fetch` simulado
// --------------------------------------------------------------------------
// Aqui no hay red: se reemplaza `fetch` por una version que responde lo que cada
// caso necesita y se llama a `onRequest` como lo llamaria Pages. Es lo que fija
// el orden de las fuentes (CNE primero), el apagado cuando el CNE no esta, y el
// contrato de la respuesta -que en produccion se comprobo el 2026-09-27: el
// navegador recibia el HTML de la landing en vez de JSON porque `_routes.json`
// no incluyo la ruta, y por eso `res.json()` reventaba con
// "Unexpected token '<' ... is not valid JSON".
const PAGINA_CNE = `<table>
<tr><td>Cédula</td><td>V-19276400</td></tr>
<tr><td>Nombre y Apellido</td><td>RAUL EDUARDO BETANCOURT ARGUELLO</td></tr>
<tr><td>Estado</td><td>DISTRITO CAPITAL</td></tr>
<tr><td>Municipio</td><td>MP. CHACAO</td></tr>
<tr><td>Parroquia</td><td>PARROQUIA CHACAO</td></tr>
</table>`;

const RESPUESTA_CEDULAVE = {
  error: false,
  data: {
    primer_nombre: "RAUL",
    segundo_nombre: "EDUARDO",
    primer_apellido: "BETANCOURT",
    segundo_apellido: "ARGUELLO",
    rif: "V192764005",
    cne: { estado: "DISTRITO CAPITAL", municipio: "CHACAO", parroquia: "CHACAO", centro_electoral: "CENTRO X" },
  },
};

const pedir = (cedula, env = {}, ip = "203.0.113.9") =>
  onRequest({
    request: new Request(`https://sitio.local/cedula-ve?nacionalidad=V&cedula=${cedula}`, {
      headers: { "CF-Connecting-IP": ip },
    }),
    env,
  });

let llamadas = [];
const cneLlamadas = () => llamadas.filter((u) => u.includes("cne.")).length;

// a) CNE vivo: gana el CNE y no se toca la cuota de la API.
globalThis.fetch = async (url) => {
  llamadas.push(String(url));
  return new Response(PAGINA_CNE, { status: 200, headers: { "content-type": "text/html" } });
};
llamadas = [];
let cuerpo = await (await pedir("19276400")).json();
ok("funcion: con el CNE vivo responde found:true", cuerpo.found === true, JSON.stringify(cuerpo));
ok("funcion: marca que la fuente es el CNE", cuerpo.fuente === "cne", cuerpo.fuente);
ok(
  "funcion: parte el nombre y limpia los prefijos",
  cuerpo.primer_nombre === "RAUL" &&
    cuerpo.segundo_nombre === "EDUARDO" &&
    cuerpo.primer_apellido === "BETANCOURT" &&
    cuerpo.segundo_apellido === "ARGUELLO" &&
    cuerpo.cne.municipio === "CHACAO" &&
    cuerpo.cne.estado === "DISTRITO CAPITAL",
  JSON.stringify(cuerpo.cne)
);
ok("funcion: con el CNE vivo no llama a la API", llamadas.length === 1, `llamadas=${llamadas.length}`);

// b) CNE caido y credenciales puestas: cae a CedulaVE y mapea su respuesta.
globalThis.fetch = async (url) => {
  const u = String(url);
  llamadas.push(u);
  if (u.includes("cne.")) throw new Error("DNS: no such host");
  return new Response(JSON.stringify(RESPUESTA_CEDULAVE), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
};
llamadas = [];
cuerpo = await (
  await pedir("19276400", { CEDULA_APP_ID: "app", CEDULA_TOKEN: "tok" }, "203.0.113.10")
).json();
ok("funcion: con el CNE caido usa CedulaVE", cuerpo.found === true && cuerpo.rif === "V192764005", JSON.stringify(cuerpo));
ok("funcion: la respuesta de CedulaVE no lleva 'fuente'", !("fuente" in cuerpo));
ok("funcion: primero se intento el CNE", llamadas[0]?.includes("cne."), llamadas[0]);

// c) Cortocircuito: la consulta siguiente ya no gasta 5,5 s preguntando.
const antes = cneLlamadas();
cuerpo = await (
  await pedir("19276401", { CEDULA_APP_ID: "app", CEDULA_TOKEN: "tok" }, "203.0.113.10")
).json();
ok("funcion: la segunda consulta no vuelve a preguntar al CNE", cneLlamadas() === antes, `antes=${antes} ahora=${cneLlamadas()}`);
ok("funcion: y aun asi contesta", cuerpo.found === true, JSON.stringify(cuerpo));

// d) CNE caido y sin credenciales: motivo claro, sin inventar datos.
cuerpo = await (await pedir("19276402", {}, "203.0.113.11")).json();
ok(
  "funcion: sin CNE ni credenciales -> sin_configuracion",
  cuerpo.found === false && cuerpo.reason === "sin_configuracion",
  JSON.stringify(cuerpo)
);

// e) Cedula corta y nacionalidad rara: se cortan antes de tocar la red.
cuerpo = await (await pedir("12")).json();
ok("funcion: cedula corta -> cedula_invalida", cuerpo.reason === "cedula_invalida", JSON.stringify(cuerpo));
cuerpo = await (
  await onRequest({
    request: new Request("https://sitio.local/cedula-ve?nacionalidad=X&cedula=19276400", {
      headers: { "CF-Connecting-IP": "203.0.113.12" },
    }),
    env: {},
  })
).json();
ok("funcion: nacionalidad desconocida -> nacionalidad_invalida", cuerpo.reason === "nacionalidad_invalida", JSON.stringify(cuerpo));

console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLOS`);
process.exit(fallos === 0 ? 0 : 1);
