// ============================================================
// CedulaVE · autocompletado de datos Venezolanos
// ------------------------------------------------------------
// Este servicio es un COMPLEMENTO, nunca un requisito.
//
// El paso 0 tiene que funcionar entero sin el: si la API esta caida, pasa el
// limite de peticiones, o la cedula no esta en su padron, el candidato sigue y
// escribe sus datos a mano. Por eso `validateCedulaVE` no lanza nunca y
// devuelve `{ success: false }` en cualquier fallo, y el llamador trata eso como
// "no hay datos prefabricados", no como un error.
//
// PRIVACIDAD
// Cada consulta manda la cedula del candidato a un tercero desde el navegador.
// Se pide solo cuando el candidato escribe "Verificar" (nunca en cada tecla) y
// solo para autocompletar, no para decidir si puede seguir. El paso 0 nunca
// bloquea a alguien por como responda este servicio.
//
// Las credenciales van por VITE_* y NO son secretas: `npm run build:apply`
// genera un bundle de un solo archivo, asi que todo lo que se lea de
// import.meta.env queda visible en el JS que descarga el navegador. Por eso el
// token vive en .env y no en el fuente, pero se entiende como token de cliente
// con cuota, no como una llave de servidor.
// ============================================================

const CEDULA_API_BASE = "https://api.cedula.com.ve/api/v1";

const APP_ID = (import.meta.env.VITE_CEDULA_APP_ID as string | undefined) ?? "9527";
const TOKEN = (import.meta.env.VITE_CEDULA_TOKEN as string | undefined) ?? "";

/** Pide la API, pero no se queda esperando indefinidamente. */
const TIMEOUT_MS = 8000;

export interface CedulaVEData {
  nacionalidad: string;
  cedula: string;
  rif: string;
  primer_apellido: string;
  segundo_apellido: string;
  primer_nombre: string;
  segundo_nombre: string;
  cne: {
    estado: string;
    municipio: string;
    parroquia: string;
    centro_electoral: string;
  };
  request_date: string;
}

export interface CedulaVEResult {
  success: boolean;
  data?: CedulaVEData;
  /** Traducido a espanol, para poder mostrarlo sin inventar textos. */
  reason?: "sin_registro" | "sin_credenciales" | "sin_red" | "respuesta_inesperada";
}

/**
 * Consulta la API por una cedula.
 *
 * NUNCA lanza. Cualquier fallo (red, 4xx, JSON raro, timeout) sale como
 * `{ success: false, reason }` para que el flujo siga.
 */
export async function validateCedulaVE(
  nacionalidad: "V" | "E",
  cedula: string
): Promise<CedulaVEResult> {
  if (!TOKEN) return { success: false, reason: "sin_credenciales" };

  const digitos = cedula.replace(/\D/g, "");
  if (digitos.length < 6) return { success: false, reason: "sin_registro" };

  const url =
    `${CEDULA_API_BASE}?app_id=${encodeURIComponent(APP_ID)}` +
    `&token=${encodeURIComponent(TOKEN)}` +
    `&nacionalidad=${encodeURIComponent(nacionalidad)}` +
    `&cedula=${encodeURIComponent(digitos)}`;

  // AbortController en vez de Promise.race: ademas de cortar la espera, cancela
  // la peticion de verdad y no deja sockets colgando si el candidato avanza.
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: ctrl.signal,
    });

    if (!res.ok) return { success: false, reason: "sin_registro" };

    const json = (await res.json()) as {
      error?: boolean;
      error_str?: string | boolean;
      data?: CedulaVEData | false | null;
    };

    // `data: false` es lo que devuelve la API cuando no encuentra la cedula, y
    // eso ya cae en el `!json.data`.
    if (json.error || !json.data) {
      return { success: false, reason: "sin_registro" };
    }
    return { success: true, data: json.data };
  } catch (e) {
    // Incluye el AbortError del timeout: se da por caida la API y se sigue sin
    // autocompletar, que es justo el comportamiento que pide el paso 0.
    console.warn("CedulaVE no respondio, se continua sin autocompletar:", e);
    return { success: false, reason: "sin_red" };
  } finally {
    clearTimeout(t);
  }
}

/** Los cuatro nombres que devuelve la API, en el orden que usa el formulario. */
export function fullNameFromCedulaVE(data: CedulaVEData): string {
  return [data.primer_nombre, data.segundo_nombre, data.primer_apellido, data.segundo_apellido]
    .map((p) => (p || "").trim())
    .filter(Boolean)
    .join(" ");
}

export interface CedulaVEPrefill {
  fullName: string;
  estado: string;
  municipio: string;
  parroquia: string;
}

/**
 * Adapta la respuesta a los campos del formulario.
 *
 * La API devuelve los nombres de estado/municipio/parroquia con su propia
 * grafia ("Distrito Capital", "Chacao", "Los Palos Grandes"). El formulario usa
 * las listas de `venezuela.ts`, que estan escritas de otra forma, asi que se
 * comparan sin tildes, sin mayusculas y sin apostrofos. Sin esa normalizacion
 * el `select` no encuentra la opcion y el campo queda vacio aunque la API haya
 * contestado bien.
 */
export function prefillFromCedulaVE(data: CedulaVEData): CedulaVEPrefill {
  return {
    fullName: fullNameFromCedulaVE(data),
    estado: data.cne?.estado ?? "",
    municipio: data.cne?.municipio ?? "",
    parroquia: data.cne?.parroquia ?? "",
  };
}

/** Compara dos nombres de lugar ignorando tildes, mayusculas y apostrofos. */
export function mismoLugar(a: string, b: string): boolean {
  const norm = (s: string) =>
    (s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[''`.]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .toUpperCase();
  return norm(a) === norm(b) && norm(a) !== "";
}
