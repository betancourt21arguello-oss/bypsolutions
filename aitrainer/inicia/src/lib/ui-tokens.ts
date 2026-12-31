/**
 * Tokens de interfaz del laboratorio (solo presentación).
 * El color canónico de cada camino sigue viniendo de CAMINO_META en rules.ts;
 * aquí se derivan variantes con contraste suficiente sobre fondo pastel claro.
 */
import { CAMINO_META, type Camino } from "./rules";

export const PASTEL = {
  fondo: "#F1F6FC",
  fondoSuave: "#E8F0F9",
  superficie: "#FFFFFF",
  borde: "#DCE6F2",
  bordeSuave: "#E8EFF7",
  tinta: "#233A52",
  tintaSuave: "#5B7391",
  /** Contraste AA sobre superficies claras. */
  tintaTenue: "#5E7791",
  azul: "#3F74A8",
  azulSuave: "#EAF2FB",
  azulBorde: "#B7D0E8",
  exito: "#0F7A5C",
  exitoSuave: "#E6F5EF",
  aviso: "#96600A",
  avisoSuave: "#FCF2DF",
  error: "#A33A55",
  errorSuave: "#FBEAEE",
} as const;

/** Variante legible del color canónico de cada camino sobre fondo claro. */
export const CAMINO_UI: Record<Camino, { color: string; texto: string; fondo: string; borde: string }> = {
  VANGUARDIA: { color: CAMINO_META.VANGUARDIA.color, texto: "#0A6E86", fondo: "#E4F6FA", borde: "#A9E2EE" },
  OVERCLOCK: { color: CAMINO_META.OVERCLOCK.color, texto: "#8A5206", fondo: "#FCF1DE", borde: "#EFCE93" },
  STRIKER: { color: CAMINO_META.STRIKER.color, texto: "#0B6B50", fondo: "#E4F5EE", borde: "#A6DCC7" },
};

export function caminoUi(camino: Camino | null) {
  if (!camino) {
    return { color: PASTEL.azul, texto: PASTEL.azul, fondo: PASTEL.azulSuave, borde: PASTEL.azulBorde };
  }
  return CAMINO_UI[camino];
}
