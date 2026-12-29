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
// POR QUE SE VA POR /cedula-ve Y NO DIRECTO A LA API
//
// api.cedula.com.ve no manda `Access-Control-Allow-Origin` en ningun origen, ni
// al de produccion. O sea que llamarla desde aca no falla "por un problema de
// red": el navegador la bloquea antes de que salga. Se comprobo en el deploy
// real y el unico sintoma era un error de CORS en la consola.
//
// Ademas, el token es una credencial con cuota. Este proyecto construye un HTML
// de un solo archivo, asi que cualquier cosa leida de import.meta.env queda a la
// vista en el JS que descarga el navegador. El proxy `functions/cedula-ve.js`
// deja el token en el entorno de Cloudflare y resuelve las dos cosas de una.
//
// Si el proxy no estuviera desplegado, este fetch devuelve 404 y caemos en
// `sin_red`, que es el mismo camino que una caida de la API: sin autocompletar
// y sin romper el formulario.
// ============================================================

/** Proxy server-side. Debe existir en `functions/cedula-ve.js`. */
const CEDULA_PROXY = "/cedula-ve";

/**
 * Pide la API, pero no se queda esperando indefinidamente.
 *
 * El proxy pregunta primero al CNE (padron electoral) y despues a CedulaVE, y
 * cada intento tiene su propio tope: 12s es el presupuesto de los dos. Mas que
 * eso es un candidato mirando un spinner, que es peor que no autocompletar.
 */
const TIMEOUT_MS = 12000;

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
  const digitos = cedula.replace(/\D/g, "").slice(0, 8);
  if (digitos.length < 6) return { success: false, reason: "sin_registro" };

  const url =
    `${CEDULA_PROXY}?nacionalidad=${encodeURIComponent(nacionalidad)}` +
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

    // 429 es el corte de ritmo del proxy. No es un error que haya que mostrar:
    // se traduce al mismo "no hay datos prefabricados" que cualquier otro.
    if (!res.ok) return { success: false, reason: "sin_registro" };

    // El proxy contesta siempre JSON, pero si `public/_routes.json` no enruta
    // `/cedula-ve` hacia la Function, lo que llega es el HTML de la landing con
    // un 200 (el rewrite de `_redirects`). Sin esta guarda, `res.json()` revienta
    // con `Unexpected token '<', "<!doctype "... is not valid JSON` y el error
    // crudo queda en la consola del candidato. Revisando el encabezado antes de
    // parsear, ese caso se trata como "respuesta_inesperada" y el flujo sigue.
    const tipo = res.headers.get("content-type") || "";
    if (!/application\/json/i.test(tipo)) {
      return { success: false, reason: "respuesta_inesperada" };
    }

    const json = (await res.json().catch(() => null)) as {
      found?: boolean;
      primer_nombre?: string;
      segundo_nombre?: string;
      primer_apellido?: string;
      segundo_apellido?: string;
      cne?: Partial<CedulaVEData["cne"]>;
    } | null;

    if (!json?.found) return { success: false, reason: "sin_registro" };

    return {
      success: true,
      data: {
        nacionalidad,
        cedula: digitos,
        rif: "",
        primer_nombre: json.primer_nombre || "",
        segundo_nombre: json.segundo_nombre || "",
        primer_apellido: json.primer_apellido || "",
        segundo_apellido: json.segundo_apellido || "",
        cne: {
          estado: json.cne?.estado || "",
          municipio: json.cne?.municipio || "",
          parroquia: json.cne?.parroquia || "",
          centro_electoral: json.cne?.centro_electoral || "",
        },
        request_date: "",
      },
    };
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
