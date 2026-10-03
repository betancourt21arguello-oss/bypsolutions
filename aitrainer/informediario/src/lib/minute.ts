/**
 * ============================================================================
 * MINUTE — cruce de "Asesor Comercial NNN" con la actividad de Minute
 * ============================================================================
 * Datos: public.minute_scrapper vía la RPC SECURITY DEFINER get_minute_dia(p_fecha)
 * (migración 20240101000062_informe_diario_minute.sql), concedida a
 * anon/authenticated. informediario se sirve con la clave ANON, y la tabla tiene
 * RLS sin policies para anon: sin la RPC, .from() devolvería 0 filas sin error.
 *
 * POR QUÉ EL CRUCE ES POR NÚMERO Y NO POR NOMBRE
 *   El mismo puesto se escribe de varias formas según de dónde venga:
 *
 *     roster  (equipo_empowerlink)   "Asesor Comercial 001"  |  "Asesor Comercial 14"
 *     Minute  (user_label)           "Asesor Comercial"      |  "Asesor Comercial 14"
 *
 *   Comparar texto a texto haría que "Asesor Comercial" (que es el 001) no
 *   encontrara nunca a "Asesor Comercial 001", y el fallo no se vería como error:
 *   se vería como una fila sin datos. Las dos partes se reducen a un NÚMERO y se
 *   cruzan por número.
 *
 *   La posición del LADO MINUTE la calcula el servidor y llega ya hecha en
 *   `posicion` (comentada en la migración). Si el cliente la recalculara, la
 *   regla estaría en dos sitios y divergirían.
 *
 * COPIA, NO IMPORT
 *   portal-app/src/lib/minute.ts tiene el mismo módulo. Cada portal se
 *   empaqueta como bundle autocontenido y comparte código solo por copia (igual
 *   que META_DIARIA_HORAS en fechas.ts / racha.ts). Si cambia la regla, hay que
 *   mover las dos copias; `scripts/_verify_minute_mapa.mjs` falla si divergen.
 * ============================================================================
 */

/** Una fila de get_minute_dia(): la actividad de una posición, un día. */
export interface MinuteDia {
  /** 1, 2, 14, 15, 16, 17… La posición del "Asesor Comercial NNN". */
  posicion: number;
  user_label: string | null;
  organizacion: string | null;
  /** 'YYYY-MM-DD' de CALENDARIO en America/Caracas. */
  video_date: string;
  minutos: number;
  sesiones: number;
  videos: number;
  aprobados: number;
  flagged: number;
  bonus: number;
  tareas: number;
  minutos_video: number;
  calidad: string | null;
  logged_in_today: boolean;
  last_activity_at: string | null;
}

/** Las columnas numeric de Supabase pueden llegar como string ('31.54') o number. */
export function num(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (typeof v === "string") {
    const n = parseFloat(v.replace(",", "."));
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

/**
 * Número de puesto de un nombre del ROSTRO ("Asesor Comercial 001" → 1).
 *
 * Devuelve null si el nombre NO es un marcador de Asesor Comercial: es lo que
 * evita que un agente de nombre real acabe emparejado con una cuenta de Minute
 * porque los dos tuvieran algún dígito suelto.
 *
 * Se admiten ceros a la izquierda a propósito ("014" → 14): es la misma
 * posición escrita con padding, no otra posición.
 */
export function posicionDeNombre(nombre: string | null | undefined): number | null {
  if (!nombre) return null;
  const n = nombre.trim();
  if (!/^asesor\s+comercial\b/i.test(n)) return null;
  const m = n.match(/(\d+)\s*$/);
  // Sin dígitos solo puede ser el puesto 1 ("Asesor Comercial" a secas).
  return m ? parseInt(m[1], 10) : 1;
}

/**
 * Número de puesto desde una etiqueta de MINUTE. Es la MISMA regla que corre en
 * la migración, replicada aquí para poder verificarla sin base de datos.
 */
export function posicionDeLabel(label: string | null | undefined): number {
  const n = (label ?? "").trim();
  const m = n.match(/(\d+)\s*$/);
  return m ? parseInt(m[1], 10) : 1;
}

/** Indexa las filas de Minute por posición para cruzarlas contra el roster. */
export function mapPorPosicion(filas: MinuteDia[]): Map<number, MinuteDia> {
  const out = new Map<number, MinuteDia>();
  for (const f of filas) out.set(num(f.posicion), f);
  return out;
}

/**
 * Minutos → horas con un decimal (225 min → 3.8 h).
 *
 * Los minutos de Minute NO son horas de trabajo: son minutos de video
 * producido dentro de una sesión. Se muestran convertidos solo porque es como
 * el resto del panel razona; el matiz va siempre en el texto que los acompaña.
 *
 * Un valor no numérico se va a 0 y no a NaN: en pantalla, "NaN h" es un dato
 * roto, y cero se lee como lo que es, una cifra que no se pudo leer.
 */
export function horasDeMinutos(min: number): number {
  const n = Number(min);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n / 60) * 10) / 10;
}

/** "3,8 h" con coma, que es como se leen las horas en el resto del portal. */
export function formatoHoras(min: number): string {
  return horasDeMinutos(min).toFixed(1).replace(".", ",") + " h";
}

/**
 * Lo mínimo que `lineaMinute` necesita. Es un subconjunto ESTRUCTURAL de
 * MinuteDia a propósito: así las filas del informe (que guardan los campos
 * aplanados, uno por columna) pueden reusar la misma función sin fabricar un
 * MinuteDia entero y sin que las dos formas de tener el dato se separen.
 */
export interface MinuteResumen {
  minutos: number;
  videos: number;
  flagged: number;
  bonus: number;
}

/**
 * La línea de Minute de una fila.
 *
 * TRES estados, y son distintos a propósito:
 *   - con producción  → "3,8 h · 2 videos · 1 marcado"
 *   - fila con cero   → "Sin producción registrada"
 *   - sin fila        → "Sin dato de Minute"
 *
 * Por qué el cero NO dice "no trabajó": el scraper corre de 06:00 a 21:00
 * (America/Caracas) y escribe un resumen por día, así que un 0 puede ser una
 * jornada sin scrapear o el corte de las 06:05, donde todavía no había nada que
 * registrar. Lo único que el dato permite afirmar es que NO hay producción
 * REGISTRADA. La diferencia entre "no produjo" y "no lo sabemos" es justo la que
 * el informe no puede confundir, y por eso son dos cadenas distintas.
 */
export function lineaMinute(m: MinuteResumen | undefined | null): string {
  if (!m) return "Sin dato de Minute";
  if (m.videos <= 0 && m.minutos <= 0) return "Sin producción registrada";
  const partes = [formatoHoras(m.minutos)];
  partes.push(`${m.videos} video${m.videos === 1 ? "" : "s"}`);
  if (m.flagged > 0) partes.push(`${m.flagged} marcado${m.flagged === 1 ? "" : "s"}`);
  if (m.bonus > 0) partes.push(`${m.bonus} bonus`);
  return partes.join(" · ");
}
