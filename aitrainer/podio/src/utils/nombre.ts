/**
 * Nombre visible de una persona del equipo.
 *
 * `equipo_empowerlink` guarda el nombre registral. "Elio Ira Del Carmen Juárez
 * Leon" se muestra SIEMPRE como "Elionira Juárez": el nombre visible NO es el
 * que esta en la base, asi que el cambio se aplica solo al pintar y nunca a las
 * llaves (map, RPC, ?agente=, comparaciones), que siguen con el nombre crudo.
 */

interface Alias {
  visible: string;
  /** Tokens normalizados (sin tilde, minusculas) del nombre tal cual viene. */
  coincide: (tokens: string[]) => boolean;
}

const ALIASES: Alias[] = [
  {
    visible: "Elionira Juárez",
    // Cubre el nombre registral completo y sus recortes ("Elio Juárez",
    // "Elio Leon"), mas el propio "Elionira Juárez" si ya esta guardado asi.
    coincide: (t) =>
      t.includes("elionira") ||
      (t.includes("elio") &&
        (t.includes("carmen") || t.includes("leon") || t.includes("juarez"))),
  },
  {
    // Nombre registral completo ("LUIS DANIEL DIAZ MORALES") -> URL corta.
    visible: "Luis Diaz",
    coincide: (t) => t.includes("luis") && t.includes("diaz"),
  },
  {
    // "FIHAMA DAILYS JOSE VILLARROEL MARIN" -> URL sin el segundo nombre.
    visible: "Fihama Dailys Villarroel Marin",
    coincide: (t) => t.includes("fihama"),
  },
  {
    // Nombre registral en mayusculas -> URL canonica de la ficha.
    visible: "Maria Del Valle Villegas De Torin",
    coincide: (t) => t.includes("maria") && t.includes("villegas"),
  },
  {
    // "Maite chacon" -> URL canonica completa.
    visible: "Maite Lorena Chacon Macias",
    coincide: (t) => t.includes("maite") && t.includes("chacon"),
  },
];

function sinAcentos(valor: string): string {
  return valor.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function aTokens(valor: string): string[] {
  return sinAcentos(valor)
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
}

/** Como se ve la persona en pantalla. Cualquier otro nombre: sin cambios. */
export function nombreVisible(nombre: string | null | undefined): string {
  const crudo = (nombre ?? "").trim();
  if (!crudo) return "";
  const t = aTokens(crudo);
  const alias = ALIASES.find((a) => a.coincide(t));
  return alias ? alias.visible : crudo;
}

/** Iniciales del avatar, sobre el nombre visible. */
export function inicialesNombre(nombre: string | null | undefined): string {
  return nombreVisible(nombre).substring(0, 2).toUpperCase();
}

/** Un nombre escrito en un buscador: acepta el crudo y el visible. */
export function coincideNombre(consulta: string, nombre: string | null | undefined): boolean {
  const q = aTokens(consulta).join(" ");
  if (!q) return true;
  const crudo = (nombre ?? "").trim();
  const visible = nombreVisible(crudo);
  return `${sinAcentos(crudo)} ${sinAcentos(visible)}`.toLowerCase().includes(q);
}