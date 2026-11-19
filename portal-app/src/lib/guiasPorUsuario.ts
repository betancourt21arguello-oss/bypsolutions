/**
 * ============================================================================
 * Guías por usuario — filtro de la hoja `#de guias`
 * ============================================================================
 * La columna F de la hoja tiene el reclutador dueño de la guía. Cada
 * usuario del portal tiene un id (Supabase auth) y sus formas de nombre
 * (registral + corto). Regla:
 *
 *   - La guía coincide con un usuario conocido → solo la ve ese usuario.
 *   - La guía no coincide con NINGÚN usuario conocido → la ven todos.
 *
 * El match acepta el nombre registral, el corto y variaciones similares
 * (acentos, mayúsculas, "Francisco Campos" vs "Franciscoe Eloy Campos
 * Medrano"): igualdad, contención, o apellido compartido con primer
 * nombre compatible.
 * ============================================================================
 */

import { normalizarNombre } from './racha';

export interface ReclutadorGuias {
  /** id del usuario en Supabase auth (user.id). */
  id: string;
  /** Formas de nombre tal como pueden aparecer en la columna F. */
  nombres: string[];
}

export const RECLUTADORES_GUIAS: ReclutadorGuias[] = [
  {
    id: '62592548-2c53-4f0b-b6d1-604e204ead65',
    nombres: ['Ana Soto', '62592548-2c53-4f0b-b6d1-604e204ead65'],
  },
  {
    id: '83723f7d-4195-4f3a-9cae-775a512b9be6',
    nombres: ['Franciscoe Eloy Campos Medrano', 'Francisco Campos'],
  },
  {
    id: '96f596b5-27a1-4b36-ba45-1efb3c46da3b',
    nombres: ['Daniela Andrea Paez', 'Daniela'],
  },
  {
    id: 'e0eb0293-ccfd-44c6-9665-0bf67af2bca9',
    nombres: ['Luz Doris Otalvaro Patiño', 'Doris'],
  },
  {
    id: 'fac442dc-b8c4-4eb0-9d4e-f4cfd78002c5',
    nombres: ['Carian Carolina Silvera Reyes', 'Carian'],
  },
];

/**
 * ¿Dos nombres son la misma persona? Acepta el nombre registral, el
 * corto y variaciones de escritura.
 */
function nombresCoinciden(a: string, b: string): boolean {
  const na = normalizarNombre(a);
  const nb = normalizarNombre(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  // Contención: "Doris" está dentro de "Luz Doris Otalvaro Patiño".
  if (na.includes(nb) || nb.includes(na)) return true;
  // Mismo apellido con primer nombre compatible: "Francisco Campos"
  // vs "Franciscoe Eloy Campos Medrano".
  const tokensA = na.split(' ');
  const tokensB = nb.split(' ');
  const primerA = tokensA[0] || '';
  const primerB = tokensB[0] || '';
  const primerCompatible =
    primerA.length >= 3 &&
    primerB.length >= 3 &&
    primerA.slice(0, 3) === primerB.slice(0, 3);
  if (!primerCompatible) return false;
  // Token compartido "distintivo" (largo) que NO sea el primer nombre:
  // evita que dos "Francisco X" distintos coincidan por el primer nombre.
  const setA = new Set(tokensA.slice(1));
  return tokensB.slice(1).some((t) => t.length >= 5 && setA.has(t));
}

/**
 * ¿La guía se le muestra a este usuario?
 *
 * - Reclutador vacío: de todos.
 * - Coincide con un usuario conocido: solo a ese usuario.
 * - No coincide con nadie conocido: de todos.
 */
export function guiaVisibleParaUsuario(
  reclutador: string,
  userId: string | undefined | null
): boolean {
  if (!normalizarNombre(reclutador)) return true;

  const dueno = RECLUTADORES_GUIAS.find((r) =>
    r.nombres.some((n) => nombresCoinciden(reclutador, n))
  );
  if (!dueno) return true;
  return dueno.id === userId;
}
