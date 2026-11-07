import type { SheetRecord } from "./types";

/**
 * Lectura de la hoja de reclutamiento que alimenta la Oferta Laboral.
 *
 * La hoja debe estar compartida como "Cualquier persona con el enlace: Lector"
 * para que el navegador del agente pueda leerla sin backend (endpoint gviz de
 * Google Sheets, igual que src/track/track.ts).
 *
 * Mapeo de columnas (Hoja 1):
 *   A = Nombre           (nombre corto: es el valor del enlace ?reclutador=Valeria)
 *   B = cOMPLETO         (nombre y apellido completos)
 *   C = Cargo
 *   D = Salario
 *   E = Fecha de inicio
 *   F = Frecuencia de pagos
 *
 * El mapeo se hace por encabezado cuando la fila 1 los declara y, si un campo no
 * aparece, cae al orden posicional A–F para seguir funcionando aunque la hoja
 * cambie el texto de los títulos.
 */

export const DEFAULT_SHEET_ID = "1oFWVZGKIBJcl8yso_J7MiiM0KlvHqz-pgkeS7Un22hA";
export const DEFAULT_SHEET_NAME = "Hoja 1";

export const OFERTA_SHEET_ID =
  (import.meta.env.VITE_OFERTA_SHEET_ID || "").trim() || DEFAULT_SHEET_ID;
export const OFERTA_SHEET_NAME =
  (import.meta.env.VITE_OFERTA_SHEET_NAME || "").trim() || DEFAULT_SHEET_NAME;

type CampoHoja = keyof Omit<SheetRecord, "rowNumber">;

/** Alias aceptados por campo (comparados sin acentos ni mayúsculas). */
const ALIASES: Record<CampoHoja, string[]> = {
  nombre: ["nombre", "nombre del agente", "nombre agente", "agente"],
  nombreCompleto: [
    "completo",
    "nombre completo",
    "nombres completos",
    "nombre y apellido",
    "nombres y apellidos",
    "nombre completo del agente",
  ],
  cargo: ["cargo", "puesto", "posicion", "rol", "cargo a desempenar"],
  salario: ["salario", "sueldo", "salario mensual", "salario base"],
  fechaInicio: ["fecha", "fecha de inicio", "fecha inicio", "inicio", "fecha de ingreso"],
  frecuenciaPago: [
    "frecuencia",
    "frecuencia de pago",
    "frecuencia de pagos",
    "frecuencia pagos",
    "pagos",
  ],
};

/** Orden posicional por defecto (A → F). */
const POSITIONAL: Record<CampoHoja, number> = {
  nombre: 0,
  nombreCompleto: 1,
  cargo: 2,
  salario: 3,
  fechaInicio: 4,
  frecuenciaPago: 5,
};

interface GvizCell {
  v?: string | number | boolean | null;
  f?: string | null;
}

interface GvizTable {
  cols?: ({ label?: string | null } | null)[] | null;
  rows?: ({ c?: (GvizCell | null)[] | null } | null)[] | null;
}

/** Normaliza texto: sin acentos, sin espacios repetidos, minúsculas. */
export function normalizeKey(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** Nombre del reclutador/agente tomado del enlace (?reclutador=Valeria). */
export function readReclutadorParam(search?: string): string {
  const params = new URLSearchParams(
    search ?? (typeof window !== "undefined" ? window.location.search : "")
  );
  const raw = (params.get("reclutador") || params.get("agente") || "").trim();
  // URLSearchParams ya decodifica; se tolera un "+" usado como espacio.
  return raw.replace(/\+/g, " ").trim();
}

/** Enlace directo a la hoja (por si hay que revisarla). */
export function sheetUrl(): string {
  return `https://docs.google.com/spreadsheets/d/${OFERTA_SHEET_ID}/edit`;
}

function cellText(cell: GvizCell | null | undefined): string {
  if (!cell) return "";
  // `f` trae el valor formateado (fechas: "17/09/2026" en vez de Date(2026,8,17)).
  if (cell.f !== undefined && cell.f !== null && String(cell.f).trim() !== "") {
    return String(cell.f).trim();
  }
  if (cell.v === undefined || cell.v === null) return "";
  return String(cell.v).trim();
}

function mapColumns(labels: string[], header: string[]): Record<CampoHoja, number> {
  const haystack = labels.some((l) => l.trim() !== "") ? labels : header;
  const mapped = {} as Record<CampoHoja, number>;
  (Object.keys(ALIASES) as CampoHoja[]).forEach((campo) => {
    const aliases = ALIASES[campo];
    const found = haystack.findIndex((h) => aliases.includes(normalizeKey(h)));
    mapped[campo] = found >= 0 ? found : POSITIONAL[campo];
  });
  return mapped;
}

function parseGviz(text: string): GvizTable {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) {
    throw new Error("La hoja no devolvió datos legibles.");
  }
  const parsed = JSON.parse(text.substring(start, end + 1)) as {
    table?: GvizTable;
    errors?: { detailed_message?: string; message?: string }[];
  };
  if (parsed.errors?.length) {
    const first = parsed.errors[0];
    throw new Error(
      first?.detailed_message || first?.message || "La hoja reportó un error de lectura."
    );
  }
  if (!parsed.table) {
    throw new Error("La hoja no devolvió datos (verifica que esté compartida como pública).");
  }
  return parsed.table;
}

/** Descarga y normaliza las filas de la hoja de reclutamiento. */
export async function fetchOfertaRecords(): Promise<SheetRecord[]> {
  const url =
    `https://docs.google.com/spreadsheets/d/${OFERTA_SHEET_ID}/gviz/tq` +
    `?tqx=out:json&sheet=${encodeURIComponent(OFERTA_SHEET_NAME)}`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`No se pudo leer la hoja (HTTP ${res.status}). Revisa el enlace interno.`);
  }
  const table = parseGviz(await res.text());
  const labels = (table.cols || []).map((c) => String(c?.label || ""));
  const rows = (table.rows || []).map((r) => (r?.c || []).map(cellText));
  const dataRows = rows.filter((r) => r.some((v) => v !== ""));

  // Si la fila 1 es un encabezado ("Nombre"), se usa para mapear y se descarta.
  let header: string[] = [];
  let body = dataRows;
  if (dataRows.length && normalizeKey(dataRows[0][0]) === "nombre") {
    header = dataRows[0];
    body = dataRows.slice(1);
  }

  const idx = mapColumns(labels, header);
  const headerOffset = header.length ? 2 : 1;
  const pick = (row: string[], campo: CampoHoja): string => (row[idx[campo]] || "").trim();

  return body
    .map((row, i) => ({
      nombre: pick(row, "nombre"),
      nombreCompleto: pick(row, "nombreCompleto"),
      cargo: pick(row, "cargo"),
      salario: pick(row, "salario"),
      fechaInicio: pick(row, "fechaInicio"),
      frecuenciaPago: pick(row, "frecuenciaPago"),
      rowNumber: headerOffset + i,
    }))
    .filter((rec) => rec.nombre !== "" || rec.nombreCompleto !== "");
}

/**
 * Busca el registro del enlace. Coincidencia exacta (sin acentos, sin
 * mayúsculas) contra la columna A ("Nombre") y, si no hay, contra la B
 * ("Nombre completo").
 */
export function matchRecord(records: SheetRecord[], query: string): SheetRecord | null {
  const needle = normalizeKey(query);
  if (!needle) return null;
  return (
    records.find((rec) => normalizeKey(rec.nombre) === needle) ||
    records.find((rec) => normalizeKey(rec.nombreCompleto) === needle) ||
    null
  );
}