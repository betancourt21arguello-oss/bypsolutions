/**
 * Utilidades compartidas para hablar con PostgREST (Supabase).
 *
 * Cuando la tabla remota aún no tiene una columna que el quiz envía, PostgREST
 * responde 400 con PGRST204 y el nombre de la primera columna desconocida.
 * Estas funciones permiten reintentar el INSERT sin esa columna en lugar de
 * perder el lead completo.
 */

/** Extrae el nombre de la columna desconocida de un error PGRST204/42703. */
export function missingColumnFromError(detail: string): string | null {
  const patterns = [
    /Could not find the '([^']+)' column/i,
    /column "?([^"'\s]+)"? does not exist/i,
    /column "([^"]+)"/i,
  ];
  for (const re of patterns) {
    const match = detail.match(re);
    if (match?.[1]) return match[1];
  }
  return null;
}

/** Devuelve una copia del renglón sin las columnas que ya sabemos que no existen. */
export function withoutColumns<T extends object>(
  row: T,
  unsupported: ReadonlySet<string>,
): T {
  if (unsupported.size === 0) return row;
  return Object.fromEntries(
    Object.entries(row).filter(([key]) => !unsupported.has(key)),
  ) as T;
}
