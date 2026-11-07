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
 *   Esta copia se trae de aitrainer/informediario para que el bundle del portal
 *   quede autocontenido.
 * ============================================================================
 */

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

/** Numero de puesto de un nombre del ROSTRO ("Asesor Comercial 001" → 1). */
export function posicionDeNombre(nombre: string | null | undefined): number | null {
  if (!nombre) return null;
  const n = nombre.trim();
  if (!/^asesor\s+comercial\b/i.test(n)) return null;
  const m = n.match(/(\d+)\s*$/);
  return m ? parseInt(m[1], 10) : 1;
}

/** Numero de puesto desde una etiqueta de MINUTE. */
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

/** Minutos → horas con un decimal (225 min → 3.8 h). */
export function horasDeMinutos(min: number): number {
  const n = Number(min);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n / 60) * 10) / 10;
}

/** "3,8 h" con coma, que es como se leen las horas en el resto del portal. */
export function formatoHoras(min: number): string {
  return horasDeMinutos(min).toFixed(1).replace(".", ",") + " h";
}

export interface MinuteResumen {
  minutos: number;
  videos: number;
  flagged: number;
  bonus: number;
}

export function lineaMinute(m: MinuteResumen | undefined | null): string {
  if (!m) return "Sin dato de Minute";
  if (m.videos <= 0 && m.minutos <= 0) return "Sin producción registrada";
  const partes = [formatoHoras(m.minutos)];
  partes.push(`${m.videos} video${m.videos === 1 ? "" : "s"}`);
  if (m.flagged > 0) partes.push(`${m.flagged} marcado${m.flagged === 1 ? "" : "s"}`);
  if (m.bonus > 0) partes.push(`${m.bonus} bonus`);
  return partes.join(" · ");
}
