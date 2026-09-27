// Prueba temporal del lector de la tabla del CNE. Se borra al terminar.
// Importa el archivo real (funciones/cedula-ve.js) por data URL, agregando
// exports para poder llamar las funciones internas sin tocar el modulo.
import fs from "node:fs";

const ruta = "d:/crm byp solutions/functions/cedula-ve.js";
const src =
  fs.readFileSync(ruta, "utf8") +
  "\nexport { datosDeCNE, partirNombre, sinPrefijo, decodificar, celdasDe, urlCNE };\n";

const mod = await import(
  "data:text/javascript;base64," + Buffer.from(src, "utf8").toString("base64")
);

let fallos = 0;
const ok = (nombre, cond, extra = "") => {
  if (!cond) fallos++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${nombre}${extra ? " :: " + extra : ""}`);
};

// --- 1. Pagina con etiquetas (maquetacion por defecto) -----------------
const paginaEtiquetas = `<html><body><table>
<tr><td>Datos Personales</td></tr>
<tr><td>Cédula</td><td>V-20.077.927</td></tr>
<tr><td>Nombre y Apellido</td><td>ALFREDO JOSE SANCHEZ PACHECO</td></tr>
<tr><td>Estado</td><td>EDO. GUARICO</td></tr>
<tr><td>Municipio</td><td>MP. JUAN GERMAN ROSCIO</td></tr>
<tr><td>Parroquia</td><td>PARROQUIA SAN JUAN DE LOS MORROS</td></tr>
<tr><td>Centro</td><td>E.B. FRANCISCO ANTONIO RODRIGUEZ</td></tr>
</table></body></html>`;

const a = mod.datosDeCNE(paginaEtiquetas, "20077927");
ok("etiquetas: encuentra la persona", Boolean(a));
ok("etiquetas: nombre completo", a?.nombre === "ALFREDO JOSE SANCHEZ PACHECO", a?.nombre);
ok("etiquetas: estado sin EDO.", a?.estado === "GUARICO", a?.estado);
ok("etiquetas: municipio sin MP.", a?.municipio === "JUAN GERMAN ROSCIO", a?.municipio);
ok("etiquetas: parroquia sin PARROQUIA", a?.parroquia === "SAN JUAN DE LOS MORROS", a?.parroquia);
ok("etiquetas: centro", a?.centro === "E.B. FRANCISCO ANTONIO RODRIGUEZ", a?.centro);

// --- 2. Pagina sin etiquetas: posicion historica -----------------------
const celdasHistoricas = Array.from({ length: 24 }, (_, i) => `<td>ruido ${i}</td>`);
celdasHistoricas[11] = "<td>V-20.077.927</td>";
celdasHistoricas[13] = "<td>MARIA DE LOS ANGELES RODRIGUEZ PEREZ</td>";
celdasHistoricas[15] = "<td>EDO. LARA</td>";
celdasHistoricas[17] = "<td>MP. IRIBARREN</td>";
celdasHistoricas[19] = "<td>PARROQUIA CONCEPCION</td>";
celdasHistoricas[21] = "<td>U.E. ANDRES ELOY BLANCO</td>";
const paginaHistorica = `<table><tr>${celdasHistoricas.join("")}</tr></table>`;

const b = mod.datosDeCNE(paginaHistorica, "20077927");
ok("historico: encuentra la persona", Boolean(b));
ok("historico: nombre", b?.nombre === "MARIA DE LOS ANGELES RODRIGUEZ PEREZ", b?.nombre);
ok("historico: estado", b?.estado === "LARA", b?.estado);
ok("historico: municipio", b?.municipio === "IRIBARREN", b?.municipio);

// La cedula de la pagina NO es la buscada: no se puede usar la posicion.
const c = mod.datosDeCNE(paginaHistorica, "12345678");
ok("historico: cedula distinta -> null", c === null, JSON.stringify(c));

// --- 3. Cedula fuera del padron ---------------------------------------
const sinRegistro = `<table><tr><td colspan="2">El ciudadano no se encuentra en el Registro Electoral</td></tr></table>`;
ok("sin registro -> null", mod.datosDeCNE(sinRegistro, "20077927") === null);

// --- 4. Entidades HTML y acentos --------------------------------------
const conEntidades = `<table><tr><td>Nombre y Apellido</td><td>JOS&Eacute;  MAR&Iacute;A  PE&Ntilde;A</td></tr><tr><td>Estado</td><td>EDO.&nbsp;MIRANDA</td></tr></table>`;
const d = mod.datosDeCNE(conEntidades, "20077927");
ok("entidades: nombre con acentos", d?.nombre === "JOSÉ MARÍA PEÑA", d?.nombre);
ok("entidades: estado", d?.estado === "MIRANDA", d?.estado);

// --- 5. sinPrefijo -----------------------------------------------------
ok("sinPrefijo: DISTRITO CAPITAL intacto", mod.sinPrefijo("DISTRITO CAPITAL") === "DISTRITO CAPITAL");
ok("sinPrefijo: MUNICIPIO no pierde MUN", mod.sinPrefijo("MUNICIPIO LIBERTADOR") === "LIBERTADOR");
ok("sinPrefijo: MUN. X", mod.sinPrefijo("MUN. X") === "X");
ok("sinPrefijo: palabra ajena intacta", mod.sinPrefijo("PARACOTO") === "PARACOTO");
ok("sinPrefijo: vacio", mod.sinPrefijo("") === "");

// --- 6. partirNombre ---------------------------------------------------
const n4 = mod.partirNombre("ALFREDO JOSE SANCHEZ PACHECO");
ok("nombre 4 partes", n4.primer_nombre === "ALFREDO" && n4.segundo_nombre === "JOSE" && n4.primer_apellido === "SANCHEZ" && n4.segundo_apellido === "PACHECO", JSON.stringify(n4));
const n3 = mod.partirNombre("MARIA RODRIGUEZ PEREZ");
ok("nombre 3 partes", n3.primer_nombre === "MARIA" && n3.segundo_nombre === "" && n3.primer_apellido === "RODRIGUEZ" && n3.segundo_apellido === "PEREZ", JSON.stringify(n3));
const n2 = mod.partirNombre("JUAN PEREZ");
ok("nombre 2 partes", n2.primer_nombre === "JUAN" && n2.primer_apellido === "PEREZ", JSON.stringify(n2));
const n5 = mod.partirNombre("MARIA DE LOS ANGELES GOMEZ");
ok("nombre 5 partes", n5.primer_nombre === "MARIA" && n5.segundo_nombre === "DE" && n5.primer_apellido === "LOS ANGELES" && n5.segundo_apellido === "GOMEZ", JSON.stringify(n5));

// --- 7. Se vuelven a unir en el mismo orden que el formulario ---------
const unido = [n4.primer_nombre, n4.segundo_nombre, n4.primer_apellido, n4.segundo_apellido]
  .filter(Boolean)
  .join(" ");
ok("ida y vuelta del nombre", unido === "ALFREDO JOSE SANCHEZ PACHECO", unido);

// --- 8. urlCNE escapa los parametros ----------------------------------
const u = mod.urlCNE("http://www.cne.gob.ve/web/registro_electoral/ce.php", "V", "20077927");
ok("urlCNE", u === "http://www.cne.gob.ve/web/registro_electoral/ce.php?nacionalidad=V&cedula=20077927", u);

console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLOS`);
process.exit(fallos === 0 ? 0 : 1);
