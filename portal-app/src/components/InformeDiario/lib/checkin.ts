/**
 * Lector de los mensajes de CHECK-IN que llegan por el grupo de WhatsApp.
 *
 * Esta copia se trae de aitrainer/informediario para que el bundle del portal
 * quede autocontenido.
 */

import { normalizarNombre, tokens } from "./fechas";
import { nombreVisible } from "./nombre";
import type { AgenteRoster, CheckinCrudo, CheckinResuelto } from "../types";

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

const CABECERAS: RegExp[] = [
  /^\[(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]\.?\s*m\.?)?)[,\s]+(\d{1,2}\/\d{1,2}\/\d{2,4})\]\s*([^:\n]{1,80}?)\s*:\s*/i,
  /^(\d{1,2}\/\d{1,2}\/\d{2,4})[,\s]+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]\.?\s*m\.?)?)\s*[-–]\s*([^:\n]{1,80}?)\s*:\s*/i,
];

function sinEmojis(v: string): string {
  return v
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D\u20E3]/gu, "")
    .replace(/[^\S\r\n]+/g, " ")
    .trim();
}

const ES_BANNER = /^[^\p{L}]*check[\s\-–]*(?:in|out)\b/iu;
const ES_RECOLECTOR = /^[^\p{L}]*recolector/imu;

function esBanner(texto: string): boolean {
  const t = sinEmojis(texto.split("\n")[0]);
  const m = t.match(ES_BANNER);
  if (!m) return false;
  return (t.slice(m[0].length).match(/\p{L}+/gu) ?? []).length <= 5;
}

function esMensajeCheckOut(texto: string): boolean {
  const banner = texto.split("\n").find((l) => esBanner(l));
  return banner ? /check[\s\-–]*out/iu.test(sinEmojis(banner)) : false;
}

export function parsearFecha(texto: string): string | null {
  const t = sinEmojis(texto).toLowerCase().replace(/\.$/, "").trim();
  let m = t.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${pad2(+m[2])}-${pad2(+m[3])}`;
  m = t.match(/(\d{1,2})\s*(?:de\s+)?([a-záéíóúñ]+)\s*(?:de\s+)?(\d{4})/);
  if (m && MESES[m[2]]) {
    return `${m[3]}-${pad2(MESES[m[2]])}-${pad2(+m[1])}`;
  }
  m = t.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) {
    const anio = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${anio}-${pad2(+m[2])}-${pad2(+m[1])}`;
  }
  return null;
}

export function parsearHoras(texto: string): number | null {
  const t = sinEmojis(texto).toLowerCase();
  const m = t.match(/(\d+(?:[.,]\d+)?)/);
  if (!m) return null;
  let n = parseFloat(m[1].replace(",", "."));
  if (!Number.isFinite(n)) return null;
  if (/y\s*media|y\s*30/.test(t)) n += 0.5;
  return n > 0 && n <= 24 ? n : null;
}

export function parsearTareas(texto: string): number | null {
  const t = sinEmojis(texto).toLowerCase();
  const m = t.match(/(\d+)/);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function abreCheckin(textoActual: string, linea: string): boolean {
  const conNombre = ES_RECOLECTOR.test(textoActual);
  if (ES_RECOLECTOR.test(linea)) return conNombre;
  if (esBanner(linea)) return conNombre || esBanner(textoActual);
  return false;
}

export function separarBloques(pegado: string): Bloque[] {
  const lineas = pegado.replace(/\r\n?/g, "\n").split("\n");
  const bloques: Bloque[] = [];
  let actual: Bloque | null = null;

  const cerrar = () => {
    if (actual && actual.texto.trim()) bloques.push(actual);
    actual = null;
  };

  const anadir = (linea: string) => {
    if (!actual) {
      actual = { remitente: null, horaMensaje: null, fechaMensaje: null, texto: "" };
    }
    actual.texto = actual.texto.length ? `${actual.texto}\n${linea}` : linea;
  };

  const siguienteConTexto = (desde: number): string | null => {
    for (let j = desde; j < lineas.length; j++) {
      if (lineas[j].trim()) return lineas[j];
    }
    return null;
  };

  for (let i = 0; i < lineas.length; i++) {
    const linea = lineas[i];
    const m = linea.match(CABECERAS[0]);
    const m2 = m ? null : linea.match(CABECERAS[1]);
    if (m || m2) {
      cerrar();
      const g = (m ?? m2)!;
      const conCorchete = m !== null;
      actual = {
        horaMensaje: sinEmojis(conCorchete ? g[1] : g[2]).trim(),
        fechaMensaje: parsearFecha(conCorchete ? g[2] : g[1]),
        remitente: sinEmojis(g[3]),
        texto: linea.slice(g[0].length),
      };
      continue;
    }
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
    if (actual && abreCheckin(actual.texto, linea)) cerrar();
    anadir(linea);
  }
  cerrar();
  return bloques;
}

function valorEtiqueta(texto: string, etiquetas: string[]): string | null {
  for (const etiqueta of etiquetas) {
    const re = new RegExp(`^[^\\p{L}]*${etiqueta}\\s*[:.\\-–]?\\s*(.+)$`, "imu");
    const m = texto.match(re);
    if (m) {
      const v = sinEmojis(m[1]);
      if (v) return v;
    }
  }
  return null;
}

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
  if (horasRaw === null && !esCheckOut) faltantes.push("tiempo proyectado");
  if (tareasRaw === null) faltantes.push("tareas proyectadas");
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

export interface Resolucion {
  estado: "resuelto" | "ambiguo" | "desconocido";
  agente: string | null;
  candidatos: string[];
  nivel: number | null;
}

const nivelDe = (nombre: string, norm: string, inTokens: string[], primerTokenEntrada: string): number | null => {
  const cNorm = normalizarNombre(nombre);
  if (cNorm === norm) return 1;
  const cTokens = tokens(nombre);
  const enComun = cTokens.filter((t) => inTokens.includes(t)).length;
  if (enComun === inTokens.length && cTokens[0] === primerTokenEntrada) return 2;
  if (enComun === 1 && inTokens.length === 1) return 3;
  if (enComun === inTokens.length) return 4;
  return null;
};

export function resolverAgente(escrito: string, roster: AgenteRoster[]): Resolucion {
  const exacto = (escrito || "").trim();
  const norm = normalizarNombre(exacto);
  if (!norm) return { estado: "desconocido", agente: null, candidatos: [], nivel: null };
  const inTokens = tokens(exacto);
  const primerTokenEntrada = inTokens[0];
  const porNivel = new Map<number, string[]>();
  const agregar = (nivel: number, nombre: string) => {
    const lista = porNivel.get(nivel) ?? [];
    if (!lista.includes(nombre)) lista.push(nombre);
    porNivel.set(nivel, lista);
  };
  for (const a of roster) {
    const nombre = a.nombre;
    if (nombre === exacto) {
      agregar(0, nombre);
      continue;
    }
    const nivel = nivelDe(nombre, norm, inTokens, primerTokenEntrada);
    if (nivel !== null) agregar(nivel, nombre);
    const visible = nombreVisible(nombre);
    if (visible !== nombre) {
      const nivelVisible = nivelDe(visible, norm, inTokens, primerTokenEntrada);
      if (nivelVisible !== null) agregar(nivelVisible, nombre);
    }
  }
  for (const nivel of [0, 1, 2, 3, 4]) {
    const lista = porNivel.get(nivel);
    if (!lista || lista.length === 0) continue;
    if (lista.length === 1) {
      return { estado: "resuelto", agente: lista[0], candidatos: [], nivel };
    }
    return { estado: "ambiguo", agente: null, candidatos: lista.sort(), nivel };
  }
  return { estado: "desconocido", agente: null, candidatos: [], nivel: null };
}

export interface ResultadoParseo {
  checkins: CheckinResuelto[];
  otros: number;
  sinVincular: number;
  duplicados: number;
  incompletos: number;
  checkOuts: number;
}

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
