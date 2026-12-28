import type { EquipoMember, Recruit } from "../types";

/**
 * Vincula un registro de recruits con su ficha de roster. Regla única usada
 * por el panel de referidos y por el cálculo de pago. Devuelve la ficha o
 * null cuando hay sin match o la coincidencia es ambigua.
 */
export function vincularReferido(
  recruit: Recruit,
  members: EquipoMember[]
): EquipoMember | null;
