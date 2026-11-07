/**
 * Lector de los mensajes de CHECK-IN que llegan por el grupo de WhatsApp.
 *
 * POR QUE EXISTE
 *   Nadie va a teclear 71 formularios cada manana. El supervisor copia el
 *   bloque de mensajes del grupo, lo pega en el portal y el programa tiene que
 *   sacar de ahi, solo, quien trabajo, a que hora empezo, cuanto tiempo
 *   proyectaba y cuantas tareas.
 *
 * POR QUE NO ES UN REGEX UNICO
 *   El grupo NO escribe dos veces igual. Los dos formatos reales que entraron
 *   en el mismo bloque de 6 mensajes el 2026-09-29:
 *
 *   A) Con emojis y etiquetas:            B) Sin emojis y con puntos:
 *      [8:08 a. m., 29/9/2026]              [8:17 a. m., 29/9/2026]
 *      Daniela Paez: 🟢 CHECK-IN | LOTE     Carian: Check in lote pov
 *      POV                                  Recolector florimelda
 *                                           Fecha 29/10/2026
 *      👤 Recolector: Daymir Rojas          Hora de inicio 7:30
 *      📅 Fecha: 29 de septiembre 2026      Tiempo proyectado 3 horas
 *      🕐 Hora de inicio: 11am              Tareas proyectadas. 6
 *      ⏱️ Tiempo proyectado: 4 horas
 *      🥇 Tareas proyectadas:  6 tareas
 *
 *   Nada de A se repite en B: ni los emojis, ni los dos puntos, ni el separador
 *   de la etiqueta, ni la tilde de "Paez". Por eso el lector va por capas:
 *   primero separa los mensajes, despues busca etiquetas con separador
 *   OPCIONAL, y al final limpia los emojis de los valores. Un solo regex
 *   gigante contra esto se rompe con el primer mensaje escrito distinto.
 *
 * LO QUE NO HACE (a proposito)
 *   No adivina un nombre ambiguo. Si tres personas del equipo se llaman
 *   "Valentina" y el grupo escribio "Valentina", devuelve estado 'ambiguo' con
 *   las tres candidatas y el supervisor elige. Inventar el match seria peor
 *   que preguntar: justificaria a quien no trabajo.
 */

import { normalizarNombre, tokens } from "./fechas";
import { nombreVisible } from "./nombre";
import type { AgenteRoster, CheckinCrudo, CheckinResuelto } from "../types";

/** Bloque de mensaje ya separado del pegado completo. */
interface Bloque {
  remitente: string | null;
  horaMensaje: string | null;
  fechaMensaje: string | null;
  texto: string;
}

const MESES: Record<string, number> = {
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6,
  julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10,
  noviembre: 11, diciembre: 12,
};

const pad2 = (n: number) => String(n).padStart(2, "0");

/**
 * Cabeceras de mensaje que produce WhatsApp. Se aceptan las tres familias
 * porque el mismo grupo se lee desde Android, iPhone y WhatsApp Web, y cada
 * cliente copia la fecha/hora en un orden distinto:
 *
 *   [8:08 a. m., 29/9/2026] Daniela Paez: ...   Android / iPhone (corchete)
 *   [08:17, 29/09/2026] Carian: ...             Android en formato 24h
 *   29/9/2026, 8:08 a. m. - Daniela Paez: ...   WhatsApp Web / escritorio
 *   29/9/26 8:08 - Carian: ...                  Android viejo
 */
const CABECERAS: RegExp[] = [
  /^\[(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]\.?\s*m\.?)?)[,\s]+(\d{1,2}\/\d{1,2}\/\d{2,4})\]\s*([^:\n]{1,80}?)\s*:\s*/i,
  /^(\d{1,2}\/\d{1,2}\/\d{2,4})[,\s]+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]\.?\s*m\.?)?)\s*[-–]\s*([^:\n]{1,80}?)\s*:\s*/i,
];

/** Quita emojis y variantes para poder leer el valor de una etiqueta. */
function sinEmojis(v: string): string {
  return v
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D\u20E3]/gu, "")
    .replace(/[^\S\r\n]+/g, " ")
    .trim();
}

/**
 * El banner que abre un mensaje de check-in / check-out.
 *
 * ANCLADO al principio de la linea a proposito. Un busqueda laxa ("test" en
 * cualquier parte) partiria el pegado a la mitad con un mensaje de cualquiera
 * de los 71: basta con que alguien escriba "no olviden el check-in". Aqui solo
 * cuenta lo que el grupo escribe como encabezado: "🟢 CHECK-IN | LOTE POV",
 * "🔴 CHECK-OUT | LOTE POV", "Check in lote pov".
 */
const ES_BANNER = /^[^\p{L}]*check[\s\-–]*(?:in|out)\b/iu;

/**
 * La linea que nombra a la persona: "👤 Recolector: X" / "Recolector florimelda".
 *
 * Sin `\b` a proposito, igual que el predicado de `esCheckin`: "Recolectores:"
 * (plural) tambien tiene que entrar.
 */
const ES_RECOLECTOR = /^[^\p{L}]*recolector/imu;

/**
 * La linea es el banner de un check-in / check-out.
 *
 * Se mira SOLO la primera linea del texto: cuando se le pasa un bloque entero
 * (para decidir si el bloque ya era un banner) tiene que seguir siendo la
 * linea de apertura, no cualquier linea que mentione check-in.
 */
function esBanner(texto: string): boolean {
  const t = sinEmojis(texto.split("\n")[0]);
  const m = t.match(ES_BANNER);
  if (!m) return false;
  // Tope de palabras despues del banner: "CHECK-IN | LOTE POV (corregido)" entra
  // (3), "check in que les recuerdo a todos" no. Es una segunda red, la
  // principal es el ancla del principio de linea.
  return (t.slice(m[0].length).match(/\p{L}+/gu) ?? []).length <= 5;
}

/** El mensaje es una SALIDA (check-out) y no una entrada. */
function esMensajeCheckOut(texto: string): boolean {
  const banner = texto.split("\n").find((l) => esBanner(l));
  return banner ? /check[\s\-–]*out/iu.test(sinEmojis(banner)) : false;
}

/** 'd/m/aa', 'd/m/aaaa' o '29 de septiembre 2026' -> 'YYYY-MM-DD'. */
export function parsearFecha(texto: string): string | null {
  const t = sinEmojis(texto).toLowerCase().replace(/\.$/, "").trim();

  // 2026-09-29
  let m = t.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${pad2(+m[2])}-${pad2(+m[3])}`;

  // 29 de septiembre 2026 / 29 de septiembre de 2026
  m = t.match(/(\d{1,2})\s*(?:de\s+)?([a-záéíóúñ]+)\s*(?:de\s+)?(\d{4})/);
  if (m && MESES[m[2]]) {
    return `${m[3]}-${pad2(MESES[m[2]])}-${pad2(+m[1])}`;
  }

  // 29/9/2026  |  29/09/26   (dia primero: es el orden de WhatsApp en Venezuela)
  m = t.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) {
    const anio = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${anio}-${pad2(+m[2])}-${pad2(+m[1])}`;
  }

  return null;
}

/**
 * "4 horas", "4hrs", "3h", "2 horas", "4 horas y media" -> numero de horas.
 * Se acepta coma decimal porque el exportador de EmpowerLink tambien la usa.
 */
export function parsearHoras(texto: string): number | null {
  const t = sinEmojis(texto).toLowerCase();
  const m = t.match(/(\d+(?:[.,]\d+)?)/);
  if (!m) return null;
  let n = parseFloat(m[1].replace(",", "."));
  if (!Number.isFinite(n)) return null;
  // "4 horas y media" y "4 y 30": el medio dia se pierde si no se suma, y en
  // produccion aparece escrito asi.
  if (/y\s*media|y\s*30/.test(t)) n += 0.5;
  // El techo de 24h tambien esta como CHECK en la tabla: si el parseo se fue de
  // rango es un error de lectura, no un dato. Mejor null que un numero falso.
  return n > 0 && n <= 24 ? n : null;
}

/** "6 tareas", "6 tar" -> 6 */
export function parsearTareas(texto: string): number | null {
  const t = sinEmojis(texto).toLowerCase();
  const m = t.match(/(\d+)/);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/**
 * La linea abre un check-in nuevo dentro del bloque que ya se viene leyendo.
 *
 * Deliberadamente conservadora: solo corta si el bloque en curso ya tiene un
 * "Recolector" (o ya era un banner). Asi un check-in de varias lineas nunca se
 * parte por la mitad, y la charla que menciona "check-in" tampoco.
 */
function abreCheckin(textoActual: string, linea: string): boolean {
  const conNombre = ES_RECOLECTOR.test(textoActual);
  if (ES_RECOLECTOR.test(linea)) return conNombre;
  if (esBanner(linea)) return conNombre || esBanner(textoActual);
  return false;
}

/**
 * Separar el pegado completo en bloques de mensaje.
 *
 * POR QUE NO SOLO POR CABECERAS
 *   La cabecera de WhatsApp es la forma mas comoda de cortar, pero NO esta
 *   siempre: se copia desde el movil sin la linea de fecha/hora, se reenvia un
 *   bloque copiado a mano, o la cabecera solo viene en el primer mensaje. En
 *   esos casos TODO caia en un unico bloque y el parser leia un solo
 *   "Recolector": de 6 check-ins pegados se reconocia 1, y los otros 5
 *   desaparecian SIN avisar — que en un informe de incidencias es el peor
 *   error posible, porque pareceria que no trabajan.
 *
 * POR QUE CUATRO FRONTERAS
 *   1. Cabecera de WhatsApp  -> corte seguro, siempre.
 *   2. Banner repetido       -> el grupo repite "🟢 CHECK-IN | LOTE POV".
 *   3. Segundo "Recolector"  -> es como arranca el formato sin emojis.
 *   4. Linea en blanco       -> solo si ademas viene otro check-in detras (se
 *                               mira la linea siguiente de contenido). Un
 *                               blanco DENTRO de un check-in no lo parte.
 */
export function separarBloques(pegado: string): Bloque[] {
  const lineas = pegado.replace(/\r\n?/g, "\n").split("\n");
  const bloques: Bloque[] = [];
  let actual: Bloque | null = null;

  const cerrar = () => {
    // Un bloque sin texto no tiene nada que leer: se descarta. Asi un pegado
    // vacio o en blanco devuelve 0 bloques y no 1 fantasma.
    if (actual && actual.texto.trim()) bloques.push(actual);
    actual = null;
  };

  /** Aniadir una linea al bloque en curso, abriendo uno anonimo si no habia. */
  const anadir = (linea: string) => {
    if (!actual) {
      actual = { remitente: null, horaMensaje: null, fechaMensaje: null, texto: "" };
    }
    actual.texto = actual.texto.length ? `${actual.texto}\n${linea}` : linea;
  };

  /** La primera linea con contenido a partir de `desde` (para mirar el futuro). */
  const siguienteConTexto = (desde: number): string | null => {
    for (let j = desde; j < lineas.length; j++) {
      if (lineas[j].trim()) return lineas[j];
    }
    return null;
  };

  for (let i = 0; i < lineas.length; i++) {
    const linea = lineas[i];

    // 1) Cabecera de WhatsApp, con o sin corchete.
    const m = linea.match(CABECERAS[0]);
    const m2 = m ? null : linea.match(CABECERAS[1]);
    if (m || m2) {
      cerrar();
      const g = (m ?? m2)!;
      const conCorchete = m !== null; // con corchete la hora va primero
      actual = {
        horaMensaje: sinEmojis(conCorchete ? g[1] : g[2]).trim(),
        fechaMensaje: parsearFecha(conCorchete ? g[2] : g[1]),
        remitente: sinEmojis(g[3]),
        texto: linea.slice(g[0].length),
      };
      continue;
    }

    // 2) Linea en blanco. Solo corta si el bloque ya trae nombre Y lo que sigue
    //    vuelve a abrir un check-in; si no, es un corte dentro del mismo
    //    mensaje y se perderian los campos de abajo.
    if (!linea.trim()) {
      const sig = siguienteConTexto(i + 1);
      const corta =
        actual !== null &&
        ES_RECOLECTOR.test(actual.texto) &&
        sig !== null &&
        (CABECERAS[0].test(sig) ||
          CABECERAS[1].test(sig) ||
          esBanner(sig) ||
          ES_RECOLECTOR.test(sig));
      if (corta) cerrar();
      else anadir(linea);
      continue;
    }

    // 3) La linea vuelve a abrir un check-in dentro del mensaje en curso.
    if (actual && abreCheckin(actual.texto, linea)) cerrar();

    anadir(linea);
  }

  cerrar();
  return bloques;
}

/** Busca el valor de una etiqueta, con separador opcional. */
function valorEtiqueta(texto: string, etiquetas: string[]): string | null {
  for (const etiqueta of etiquetas) {
    // ^ con flag m: la etiqueta empieza una linea (los check-in son
    // "Etiqueta: valor" uno por linea). [^\p{L}]* traga el emoji que quedo
    // delante o el guion que algunos escriben.
    const re = new RegExp(`^[^\\p{L}]*${etiqueta}\\s*[:.\\-–]?\\s*(.+)$`, "imu");
    const m = texto.match(re);
    if (m) {
      const v = sinEmojis(m[1]);
      if (v) return v;
    }
  }
  return null;
}

/**
 * Marca si el bloque es un check-in. Tres senales, de mas fuerte a mas debil:
 * la palabra "check-in" (con o sin guion, con cualquier acento), la etiqueta
 * "Recolector" (que solo aparece en los check-in) o el par hora de inicio +
 * tiempo proyectado.
 */
export function esCheckin(texto: string): boolean {
  if (/check\s*[-–]?\s*in/i.test(texto)) return true;
  if (ES_RECOLECTOR.test(texto)) return true;
  if (
    /hora\s*(?:de\s*)?(?:inicio|entrada)/i.test(texto) &&
    /tiempo\s*(?:de\s*)?proyectado/i.test(texto)
  ) {
    return true;
  }
  return false;
}

/** Lee un bloque y devuelve el check-in crudo (sin resolver el agente). */
export function parsearCheckin(bloque: Bloque): CheckinCrudo | null {
  if (!esCheckin(bloque.texto)) return null;
  const texto = bloque.texto;

  const recolector =
    valorEtiqueta(texto, [
      "recolector(?:a)?",
      "agente",
      "nombre(?:\\s+del\\s+agente)?",
    ]) ?? "";

  const horaInicio = valorEtiqueta(texto, [
    "hora\\s*(?:de\\s*)?(?:inicio|entrada|comienzo|start)",
    "inicio\\s*(?:de\\s*)?(?:labores|jornada)",
  ]);

  const horasRaw = valorEtiqueta(texto, [
    "tiempo\\s*(?:de\\s*)?proyectad[oa]s?",
    "horas?\\s*(?:proyectadas?|estimadas?|planificadas?)",
  ]);

  const tareasRaw = valorEtiqueta(texto, [
    "tareas?\\s*(?:proyectadas?|estimadas?|planificadas?)",
    "tareas?\\s*(?:del\\s*d[ií]a)?",
  ]);

  const fechaRaw = valorEtiqueta(texto, ["fecha"]);

  const esCheckOut = esMensajeCheckOut(texto);

  const faltantes: string[] = [];
  if (!recolector) faltantes.push("recolector");
  if (!horaInicio) faltantes.push("hora de inicio");
  // El CHECK-OUT no lleva "tiempo proyectado" por diseno: lleva "tiempo total
  // invertido". Avisar que falta un campo que el formato de salida jamas trae
  // seria ruido: marcaria en amarillo una fila que esta completa.
  if (horasRaw === null && !esCheckOut) faltantes.push("tiempo proyectado");
  if (tareasRaw === null) faltantes.push("tareas proyectadas");

  // Sin nombre no hay nada que cruzar: el bloque se descarta aunque tenga el
  // resto, porque asignarle horas a alguien al azar contamina el informe.
  if (!recolector) return null;

  return {
    recolector,
    horaInicio,
    horasProyectadas: horasRaw === null ? null : parsearHoras(horasRaw),
    tareasProyectadas: tareasRaw === null ? null : parsearTareas(tareasRaw),
    fechaDeclarada: fechaRaw === null ? null : parsearFecha(fechaRaw),
    remitente: bloque.remitente,
    horaMensaje: bloque.horaMensaje,
    crudo: texto.trim(),
    faltantes,
    esCheckOut,
  };
}

/** Resultado de resolver un nombre contra el equipo. */
export interface Resolucion {
  estado: "resuelto" | "ambiguo" | "desconocido";
  agente: string | null;
  candidatos: string[];
  nivel: number | null;
}

/**
 * Cruza un nombre escrito a mano con el equipo.
 *
 * Los niveles son los MISMOS que aplica public._informe_agente_canonico() en
 * SQL, y el candado tambien: un nivel solo vale si identifica a UNA persona.
 * Si la funcion de la base y esta divergieran, el portal diria "vincule 6" y
 * el RPC rechazaria una fila.
 *
 *   0. texto exacto
 *   1. sin tildes / mayusculas / espacios dobles
 *   2. subconjunto de palabras con el mismo nombre de pila
 *        "Daymir Rojas" -> "Daymir Gabriela Rojas Ceballos"
 *   3. una sola palabra que aparece en el nombre completo
 *        "vanessa" -> "Liliana Vanessa Castro Pereira"
 *   4. subconjunto de palabras sin exigir el nombre de pila
 *        "valentina rojas" -> "Alejandra Valentina Rojas Cumana"
 *
 * Cada persona se evalua con su nombre registral Y con el nombre visible: el
 * informe que se manda al grupo ya sale con el visible, asi que el grupo va a
 * responder con ese. El resultado sigue siendo el nombre CRUDO del roster, que
 * es la llave con la que se guarda.
 */
export function resolverAgente(escrito: string, roster: AgenteRoster[]): Resolucion {
  const exacto = (escrito || "").trim();
  const norm = normalizarNombre(exacto);
  if (!norm) return { estado: "desconocido", agente: null, candidatos: [], nivel: null };

  const inTokens = tokens(exacto);
  const primerTokenEntrada = inTokens[0];

  const porNivel = new Map<number, string[]>();
  // Sin esta deduplicacion, la misma persona entra dos veces al mismo nivel (una
  // por su nombre registral y otra por su visible) y el candado la declararia
  // ambigua consigo misma.
  const agregar = (nivel: number, nombre: string) => {
    const lista = porNivel.get(nivel) ?? [];
    if (!lista.includes(nombre)) lista.push(nombre);
    porNivel.set(nivel, lista);
  };

  /**
   * Nivel de acierto de un nombre del roster contra lo escrito, o null si no
   * llego a cruzarse. Se evalua una vez con el nombre tal cual y, si el nombre
   * tiene alias, otra con el visible: el grupo responde con el que vio en el
   * informe, no con el registral.
   */
  const nivelDe = (nombre: string): number | null => {
    const cNorm = normalizarNombre(nombre);

    if (cNorm === norm) return 1;

    const cTokens = tokens(nombre);
    // Cuantas palabras del NOMBRE aparecen en lo escrito. La interseccion no
    // puede superar a las palabras escritas, asi que "tantas como las
    // escritas" equivale a "todas las escritas estan en el nombre".
    const enComun = cTokens.filter((t) => inTokens.includes(t)).length;

    if (enComun === inTokens.length && cTokens[0] === primerTokenEntrada) return 2;
    if (enComun === 1 && inTokens.length === 1) return 3;
    // Escrito con varias palabras que estan TODAS en el nombre, pero sin que la
    // primera coincida. Es el caso "valentina rojas" -> "Alejandra Valentina
    // Rojas Cumana": el grupo escribio el segundo nombre y el primer apellido.
    // Sigue protegido por el candado de unicidad.
    if (enComun === inTokens.length) return 4;

    return null;
  };

  for (const a of roster) {
    const nombre = a.nombre;

    if (nombre === exacto) {
      agregar(0, nombre);
      continue;
    }

    const nivel = nivelDe(nombre);
    if (nivel !== null) agregar(nivel, nombre);

    const visible = nombreVisible(nombre);
    if (visible !== nombre) {
      const nivelVisible = nivelDe(visible);
      if (nivelVisible !== null) agregar(nivelVisible, nombre);
    }
  }

  for (const nivel of [0, 1, 2, 3, 4]) {
    const lista = porNivel.get(nivel);
    if (!lista || lista.length === 0) continue;
    if (lista.length === 1) {
      return { estado: "resuelto", agente: lista[0], candidatos: [], nivel };
    }
    // Mas de una persona en el mismo nivel: no se adivina.
    return { estado: "ambiguo", agente: null, candidatos: lista.sort(), nivel };
  }

  return { estado: "desconocido", agente: null, candidatos: [], nivel: null };
}

export interface ResultadoParseo {
  checkins: CheckinResuelto[];
  /** Bloques leidos que no eran check-in (charla del grupo). */
  otros: number;
  /** Check-in que quedaron sin vincular (ambiguos o desconocidos). */
  sinVincular: number;
  /** Check-in donde el mismo agente aparece dos veces (se conserva el ultimo). */
  duplicados: number;
  /** Check-in a los que les falta algun campo. */
  incompletos: number;
  /** Mensajes de CHECK-OUT (salida). No cuentan como proyeccion de horas. */
  checkOuts: number;
}

/**
 * Lee el pegado completo y lo cruza contra el equipo.
 *
 * Sobre los duplicados: si el mismo agente mando dos check-in, gana el ULTIMO
 * (los reenvios suelen ser correcciones de la hora o del tiempo proyectado) y
 * se cuenta cuantos hubo, para poder avisarlo en pantalla.
 */
export function parsearYResolver(
  pegado: string,
  roster: AgenteRoster[]
): ResultadoParseo {
  const bloques = separarBloques(pegado);
  const checkins: CheckinResuelto[] = [];
  let otros = 0;
  let incompletos = 0;

  for (const b of bloques) {
    const crudo = parsearCheckin(b);
    if (!crudo) {
      if (b.texto.trim()) otros++;
      continue;
    }
    if (crudo.faltantes.length) incompletos++;
    const r = resolverAgente(crudo.recolector, roster);
    checkins.push({ ...crudo, ...r });
  }

  // Deduplicar por agente resuelto, quedando el ultimo. Los que no resolvieron
  // no se pueden deduplicar (no tienen llave) asi que pasan tal cual.
  const porAgente = new Map<string, CheckinResuelto>();
  const sinLlave: CheckinResuelto[] = [];
  let duplicados = 0;

  for (const c of checkins) {
    if (!c.agente) {
      sinLlave.push(c);
      continue;
    }
    const previa = porAgente.get(c.agente);
    if (previa) {
      duplicados++;
      // Un CHECK-OUT NUNCA pisa el CHECK-IN del mismo dia, este o el anterior.
      //
      // El de salida no trae "tiempo proyectado" (trae "tiempo total
      // invertido"), asi que si llegara a ganar el upsert guardaria
      // horas_proyectadas = NULL para alguien que SI declaro, y el % de
      // cumplimiento del dia caeria por un dato que existe. Da igual el orden
      // en que se peguen los dos: el de entrada manda. La salida se guarda
      // sola cuando esa persona no mando entrada.
      if (c.esCheckOut && !previa.esCheckOut) continue;
    }
    porAgente.set(c.agente, c);
  }

  const finales = [...porAgente.values(), ...sinLlave].sort((a, b) =>
    (a.agente ?? a.recolector).localeCompare(b.agente ?? b.recolector, "es")
  );

  return {
    checkins: finales,
    otros,
    sinVincular: finales.filter((c) => c.estado !== "resuelto").length,
    duplicados,
    incompletos,
    checkOuts: finales.filter((c) => c.esCheckOut).length,
  };
}

