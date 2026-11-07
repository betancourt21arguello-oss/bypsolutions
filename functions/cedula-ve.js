// ============================================================
// Proxy de CedulaVE para el paso 0 del formulario de postulacion.
//
// Por que existe esto
// ------------------
// api.cedula.com.ve NO manda `Access-Control-Allow-Origin` en ningun origen.
// Verificado contra el dominio de produccion:
//
//     curl -H "Origin: https://bypsolutionsbpo.com" \
//          "https://api.cedula.com.ve/api/v1?app_id=..."
//     HTTP/1.1 200 OK        <- sin access-control-allow-origin
//
// Asi que el navegador bloquea la llamada antes de que salga, con:
//
//     Access to fetch at 'https://api.cedula.com.ve/api/v1?...' from origin
//     '...' has been blocked by CORS policy
//
// Esto no es teoria: se vio fallar en el deploy real. El formulario no se
// rompio (validateCedulaVE degrada a "sin autocompletar"), pero la funcion
// quedaba muerta sin que nadie lo notara.
//
// La segunda razon, igual de importante: el `token` de CedulaVE es una credencial
// con cuota. Llamarla desde el navegador lo pone en el bundle, que en este
// proyecto es un HTML de un solo archivo que se descarga entero. Ahi queda
// visible para cualquiera que abra las devtools. Pasando por el proxy, el token
// vive solo en `env` y nunca llega al cliente.
//
// Salvaguardas
// ------------
//   - NO es un relay abierto. Solo acepta un parametro (`cedula`) y lo acota a
//     digitos, con longitud maxima. El path fijo, el host fijo y el
//     `nacionalidad` en una allowlist: no hay forma de convertirlo en un proxy
//     hacia donde uno quiera.
//   - La respuesta se reduce a los campos que el formulario usa. No se reenvia
//     el JSON crudo del padron, que trae mas datos de los necesarios.
//   - `Cache-Control: no-store`. Un padron de cedulas es un documento de
//     identidad y no debe quedar cacheado ni en el edge ni en un CDN intermedio.
//
// Ante cualquier fallo se devuelve 200 con `{ found: false }`. El formulario
// trata eso igual que "no hay datos prefabricados" y sigue, que es justo lo que
// se quiere: una API de terceros caida no puede trabar una postulacion.
//
// Dos fuentes, en este orden
// -------------------------
// 1. CNE (padron electoral). Es la fuente natural de este formulario: el nombre
//    y el apellido se escriben en el paso 3 y el CNE los publica, sin cuota ni
//    credenciales de un tercero. Medido el 2026-09-27 desde una conexion
//    venezolana (CANTV), con Google y Cantv respondiendo 200/302 en el mismo
//    momento:
//
//      www.cne.gob.ve -> CNAME a www.gslb.cne.gob.ve, y ese nombre no resuelve
//                        ni preguntandole a ns1.cantv.net, que es la autoridad
//                        de la zona. O sea: la URL de siempre (`ce.php`) no se
//                        puede ni abrir porque su nombre no existe en DNS.
//      cne.gov.ve     -> el apex si tiene A (200.44.45.5 y 190.9.130.14), pero
//                        ninguna de las dos contesta en 80 ni en 443 (timeout
//                        de 21s).
//
//    Asi que el intento se hace con presupuesto corto y, cuando hace falta,
//    `resolveOverride` para llegar al balanceador por IP conservando el `Host`,
//    que es lo que el GSLB usa para elegir el servicio. Si el CNE esta caido
//    -como el dia de esa medicion- esto cuesta unos segundos y se sigue con la
//    fuente 2.
//
// 2. CedulaVE (api.cedula.com.ve), que si responde. Necesita `CEDULA_APP_ID` y
//    `CEDULA_TOKEN` en el entorno de Pages; sin ellos no hay forma de usarla.
//
// Lo que NO se hace: inventar datos. Si ninguna de las dos contesta, se devuelve
// `{ found: false }` y el candidato escribe sus datos a mano.
// ============================================================

const UPSTREAM = "https://api.cedula.com.ve/api/v1";

// Cantidad maxima de consultas por IP y por minuto.
//
// El paso 0 se puede reintentar varias veces (el candidato cambia un digito y
// vuelve a darle). Sin este tope, un guion de peticiones vaciaria la cuota
// compartida de toda la empresa y dejaria sin autocompletar a los demas.
const RATE_LIMIT = 20;
const RATE_WINDOW_MS = 60_000;

// Maximo de digitos que se aceptan. Una cedula venezolana no pasa de 8, asi
// que cualquier cosa mas larga es ruido o un intento de abused.
const MAX_DIGITS = 8;

const NACIONALIDADES = new Set(["V", "E"]);

const JSON_HEADERS = {
  "Content-Type": "application/json; charset=UTF-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

// ------------------------------------------------------------
// CNE · padron electoral
// ------------------------------------------------------------
// El CNE publica el nombre completo y el centro de votacion en una tabla de
// `ce.php`. Se pide por HTTP (no tiene HTTPS) y con cabeceras de navegador,
// porque a los clientes que se anuncian como bot les contesta 403.
const CNE_URLS = {
  // El nombre publicado por el CNE. Hoy no resuelve en DNS publico, pero si lo
  // vuelven a publicar esta es la URL correcta, y cuando el nombre no resuelve
  // el fallo es inmediato (no cuesta presupuesto).
  gob: "http://www.cne.gob.ve/web/registro_electoral/ce.php",
  // El mismo servicio por el dominio .gov.ve, cuyo apex si tiene IPs.
  gov: "http://www.cne.gov.ve/web/registro_electoral/ce.php",
};

/** IPs publicadas para cne.gov.ve. Se prueban con `resolveOverride`. */
const CNE_IPS = ["200.44.45.5", "190.9.130.14"];

/**
 * Presupuesto total para el CNE, en milisegundos.
 *
 * Con el CNE caido la conexion no se rechaza: se queda colgada hasta el timeout
 * (medido: 21s). Sin este tope el candidato esperaria medio minuto mirando un
 * spinner. Con el tope, el CNE tiene su oportunidad y despues se pasa a la API.
 */
const CNE_BUDGET_MS = 5500;
const CNE_INTENTO_MS = 2000;

/**
 * Cortocircuito: cuanto espera el CNE antes de volver a preguntarle.
 *
 * Con el CNE caido (medido: no resuelve en DNS y sus IPs no aceptan conexion) cada
 * consulta paga el presupuesto entero para nada: el candidato ve el spinner 5,5 s
 * y la API que si responde contesta en medio segundo. Con este flag se pregunta
 * una vez y se apaga un rato; si el CNE vuelve, la siguiente consulta lo
 * encuentra sin cambiar una linea.
 *
 * Es memoria de la instancia, igual que el limitador de peticiones: no es un
 * estado compartido, es una economia. Cada isolate lleva su propio reloj, asi
 * que lo peor es que alguna pregunta de mas.
 */
const CNE_COOLDOWN_MS = 5 * 60_000;
let cneCaidoHasta = 0;

const CNE_HEADERS = {
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "es-VE,es;q=0.9,en;q=0.5",
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
};

/**
 * Lector de la tabla del CNE.
 *
 * El runtime de Workers no tiene DOM, asi que la tabla se lee con expresiones
 * regulares. Es seguro porque esta entrada no se reenvia a ningun lado: lo unico
 * que se hace con ella es sacar texto para los cuatro campos del formulario.
 */
const ENTIDADES = {
  nbsp: " ",
  amp: "&",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
  aacute: "á",
  eacute: "é",
  iacute: "í",
  oacute: "ó",
  uacute: "ú",
  ntilde: "ñ",
  uuml: "ü",
  Aacute: "Á",
  Eacute: "É",
  Iacute: "Í",
  Oacute: "Ó",
  Uacute: "Ú",
  Ntilde: "Ñ",
};

function decodificar(texto) {
  return texto.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, codigo) => {
    if (codigo[0] === "#") {
      const hex = codigo[1] === "x" || codigo[1] === "X";
      const n = parseInt(codigo.slice(hex ? 2 : 1), hex ? 16 : 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff
        ? String.fromCodePoint(n)
        : match;
    }
    return ENTIDADES[codigo] || ENTIDADES[codigo.toLowerCase()] || match;
  });
}

/** Las celdas de la tabla, en orden, sin etiquetas y con espacios normalizados. */
function celdasDe(html) {
  const celdas = [];
  const re = /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    celdas.push(
      decodificar(m[1].replace(/<[^>]*>/g, " "))
        .replace(/\s+/g, " ")
        .trim()
    );
  }
  return celdas;
}

const normalizar = (s) =>
  (s || "").toLowerCase().replace(/[:.]/g, "").replace(/\s+/g, " ").trim();

/** El valor que sigue a la celda cuyo texto es una de esas etiquetas. */
function valorDeEtiqueta(celdas, etiquetas) {
  const buscadas = etiquetas.map(normalizar);
  for (let i = 0; i < celdas.length - 1; i++) {
    if (buscadas.includes(normalizar(celdas[i]))) {
      const valor = celdas[i + 1];
      if (valor && !buscadas.includes(normalizar(valor))) return valor;
    }
  }
  return "";
}

/**
 * Quita los prefijos con los que el CNE abrevia: "EDO. GUARICO",
 * "MP. JUAN GERMAN ROSCIO", "PARROQUIA ...".
 *
 * El formulario compara estos nombres contra las listas de `venezuela.ts`, que
 * van escritas completas. Sin esto, `mismoLugar` no encuentra la opcion y el
 * `select` queda vacio aunque el CNE haya contestado bien. El lookahead exige
 * que despues del prefijo venga un separador: asi "MUNICIPIO" no puede perder su
 * "MUN" ni una palabra que empiece igual quedar mutilada.
 */
function sinPrefijo(valor) {
  return (valor || "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(MUNICIPIO|PARROQUIA|ESTADO|EDO|MUN|PARQ|MP)(?=[\s.]|$)\s*\.?\s*/i, "")
    .trim();
}

/**
 * Parte el "Nombre y Apellido" del CNE en los cuatro campos del formulario.
 *
 * El CNE devuelve un solo texto ("ALFREDO JOSE SANCHEZ PACHECO") y el padron no
 * dice donde termina el nombre y empieza el apellido. Se usa la convencion
 * venezolana: los nombres van primero y los dos ultimos campos son apellidos.
 */
function partirNombre(completo) {
  const partes = (completo || "").split(/\s+/).filter(Boolean);
  if (partes.length <= 1) {
    return {
      primer_nombre: partes[0] || "",
      segundo_nombre: "",
      primer_apellido: "",
      segundo_apellido: "",
    };
  }
  if (partes.length === 2) {
    return {
      primer_nombre: partes[0],
      segundo_nombre: "",
      primer_apellido: partes[1],
      segundo_apellido: "",
    };
  }
  if (partes.length === 3) {
    return {
      primer_nombre: partes[0],
      segundo_nombre: "",
      primer_apellido: partes[1],
      segundo_apellido: partes[2],
    };
  }
  return {
    primer_nombre: partes[0],
    segundo_nombre: partes[1],
    primer_apellido: partes.slice(2, -1).join(" "),
    segundo_apellido: partes[partes.length - 1],
  };
}

// ------------------------------------------------------------
// Limitador de peticiones, en memoria de la instancia
// ------------------------------------------------------------
// Es por instancia, no global: no es un control de seguridad (para eso estan
// el path fijo y la validacion del parametro), es para no gastar la cuota de
// CedulaVE a lo tonto. Si el isolation level de Pages reparte las peticiones
// entre varias instancias, cada una lleva su propia cuenta y el tope efectivo
// sube; es aceptable para este caso.
const hits = new Map();

function rateLimited(ip) {
  const now = Date.now();
  const prev = hits.get(ip);
  if (!prev || now - prev.start > RATE_WINDOW_MS) {
    hits.set(ip, { start: now, n: 1 });
    // Poda opportuna: si el mapa crecio mucho, se limpian las ventanas viejas.
    if (hits.size > 5000) {
      for (const [k, v] of hits) if (now - v.start > RATE_WINDOW_MS) hits.delete(k);
    }
    return false;
  }
  prev.n += 1;
  return prev.n > RATE_LIMIT;
}

/**
 * Saca los datos de la respuesta del CNE.
 *
 * Se busca por etiqueta ("Nombre y Apellido", "Estado", ...) y no por posicion:
 * los raspadores que usan indices fijos se rompen con cualquier cambio de
 * maquetacion. Si las etiquetas no aparecen, se cae a la posicion historica (las
 * celdas impares de la zona de resultados), pero solo si la cedula que aparece
 * en la pagina termina en la cedula buscada: asi un cambio de orden no puede
 * devolver los datos de otra persona.
 *
 * Devuelve `null` cuando no hay persona: una cedula fuera del padron no es un
 * error, es una respuesta valida.
 */
function datosDeCNE(html, digitos) {
  const celdas = celdasDe(html);
  if (!celdas.length) return null;

  let nombre = valorDeEtiqueta(celdas, [
    "Nombre y Apellido",
    "Nombres y Apellidos",
    "Nombre",
  ]);
  let estado = valorDeEtiqueta(celdas, ["Estado"]);
  let municipio = valorDeEtiqueta(celdas, ["Municipio"]);
  let parroquia = valorDeEtiqueta(celdas, ["Parroquia"]);
  let centro = valorDeEtiqueta(celdas, ["Centro Electoral", "Centro", "Dirección"]);

  if (!nombre) {
    // cedula, nombre, estado, municipio, parroquia, centro (indices historicos).
    const valores = [11, 13, 15, 17, 19, 21].map((i) => celdas[i] || "");
    const cedulaEnPagina = (valores[0] || "").replace(/\D/g, "");
    if (cedulaEnPagina && cedulaEnPagina.endsWith(digitos)) {
      nombre = valores[1];
      estado = valores[2];
      municipio = valores[3];
      parroquia = valores[4];
      centro = valores[5];
    }
  }

  nombre = (nombre || "").replace(/\s+/g, " ").trim();
  // Con una sola palabra no hay nombre ni apellido que llenar, y "no se
  // encuentra en el registro" es como el CNE dice que la cedula no esta.
  if (!nombre || nombre.split(" ").length < 2) return null;
  if (/no\s+(se\s+)?encuentra|sin\s+registro/i.test(nombre)) return null;

  return {
    nombre,
    estado: sinPrefijo(estado),
    municipio: sinPrefijo(municipio),
    parroquia: sinPrefijo(parroquia),
    centro: (centro || "").replace(/\s+/g, " ").trim(),
  };
}

/** Arma la consulta de `ce.php` con los parametros ya escapados. */
function urlCNE(base, nac, digitos) {
  return (
    `${base}?nacionalidad=${encodeURIComponent(nac)}` +
    `&cedula=${encodeURIComponent(digitos)}`
  );
}

/**
 * Pregunta al CNE, con presupuesto acotado. Devuelve los datos o `null`.
 *
 * Nunca lanza: un CNE caido no puede tumbar una postulacion. El orden va de lo
 * mas barato a lo mas caro, para que el caso bueno (el CNE responde) no pague
 * intentos de mas.
 */
async function consultarCNE(nac, digitos) {
  // El CNE ya fallo hace poco: no se vuelve a preguntar. Con el servicio caido
  // esto baja la consulta de ~5,5 s a lo que tarde la otra fuente.
  if (Date.now() < cneCaidoHasta) return null;

  const intentos = [
    { url: urlCNE(CNE_URLS.gob, nac, digitos) },
    ...CNE_IPS.map((ip) => ({
      url: urlCNE(CNE_URLS.gov, nac, digitos),
      cf: { resolveOverride: ip },
    })),
    { url: urlCNE(`http://${CNE_IPS[0]}/web/registro_electoral/ce.php`, nac, digitos) },
  ];

  const limite = Date.now() + CNE_BUDGET_MS;

  for (const intento of intentos) {
    const restante = limite - Date.now();
    if (restante <= 250) break;

    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), Math.min(CNE_INTENTO_MS, restante));
    try {
      const res = await fetch(intento.url, {
        method: "GET",
        headers: CNE_HEADERS,
        signal: ctrl.signal,
        ...(intento.cf ? { cf: intento.cf } : {}),
      });
      if (!res.ok) continue;

      const datos = datosDeCNE(await res.text(), digitos);
      if (datos) {
        // Contesto: se olvida la caida anterior y se vuelve a preguntar normal.
        cneCaidoHasta = 0;
        return datos;
      }
    } catch (e) {
      console.warn("cedula-ve: el CNE no respondio:", intento.url, e?.name || e);
    } finally {
      clearTimeout(t);
    }
  }

  // Se agoto el presupuesto sin datos: el CNE no esta, se apaga un rato.
  cneCaidoHasta = Date.now() + CNE_COOLDOWN_MS;
  return null;
}

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET" } });
  }

  const url = new URL(request.url);
  const ip = request.headers.get("CF-Connecting-IP") || "desconocida";
  if (rateLimited(ip)) {
    return json({ found: false, reason: "muchas_consultas" }, 429);
  }

  const crud = url.searchParams.get("cedula") ?? "";
  const nac = (url.searchParams.get("nacionalidad") ?? "V").toUpperCase();

  if (!NACIONALIDADES.has(nac)) {
    return json({ found: false, reason: "nacionalidad_invalida" });
  }

  // Solo digitos, y acotado. Es lo que se reenvia, no lo que recibio el
  // navegador, asi que un '?cedula=../../otra-cosa' no puede colarse.
  const digitos = crud.replace(/\D/g, "").slice(0, MAX_DIGITS);
  if (digitos.length < 6) {
    return json({ found: false, reason: "cedula_invalida" });
  }

  // 1) CNE. Es la fuente natural: el padron que publica el propio CNE. Si
  // contesta, no se toca la cuota de nadie mas.
  const cne = await consultarCNE(nac, digitos);
  if (cne) {
    return json({
      found: true,
      fuente: "cne",
      nacionalidad: nac,
      cedula: digitos,
      ...partirNombre(cne.nombre),
      rif: "",
      cne: {
        estado: cne.estado,
        municipio: cne.municipio,
        parroquia: cne.parroquia,
        centro_electoral: cne.centro,
      },
    });
  }

  // 2) CedulaVE. Que falten credenciales ahora solo significa que no hay
  // segunda fuente: el intento contra el CNE de arriba ya se hizo.
  const APP_ID = env.CEDULA_APP_ID;
  const TOKEN = env.CEDULA_TOKEN;
  if (!APP_ID || !TOKEN) {
    // No se loguea el valor, solo la ausencia: estos son secretos.
    console.warn(
      "cedula-ve: sin respuesta del CNE y faltan CEDULA_APP_ID/CEDULA_TOKEN; se sigue sin autocompletar"
    );
    return json({ found: false, reason: "sin_configuracion" });
  }

  const upstreamUrl =
    `${UPSTREAM}?app_id=${encodeURIComponent(APP_ID)}` +
    `&token=${encodeURIComponent(TOKEN)}` +
    `&nacionalidad=${encodeURIComponent(nac)}` +
    `&cedula=${encodeURIComponent(digitos)}`;

  // `signal` con 4s: esta API contesta en menos de uno, y el presupuesto total
  // tiene que entrar en el AbortController del cliente (12s) despues de lo que
  // haya gastado el intento contra el CNE. Si el que corta primero es el proxy,
  // el navegador puede distinguir "el proveedor no respondio" de "se cayo mi
  // red", que es informacion util al revisar un reporte.
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 4000);

  try {
    const upstream = await fetch(upstreamUrl, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: ctrl.signal,
    });

    if (!upstream.ok) {
      return json({ found: false, reason: "servicio_no_disponible" });
    }

    const crudo = await upstream.json();
    if (crudo?.error || !crudo?.data) {
      return json({ found: false, reason: "sin_registro" });
    }

    const d = crudo.data;
    // `|| ''` en cada campo: la API a veces manda null y el formulario espera
    // string. Con null, un `.trim()` en el cliente revienta.
    return json({
      found: true,
      primer_nombre: d.primer_nombre || "",
      segundo_nombre: d.segundo_nombre || "",
      primer_apellido: d.primer_apellido || "",
      segundo_apellido: d.segundo_apellido || "",
      rif: d.rif || "",
      cne: {
        estado: d.cne?.estado || "",
        municipio: d.cne?.municipio || "",
        parroquia: d.cne?.parroquia || "",
        centro_electoral: d.cne?.centro_electoral || "",
      },
    });
  } catch (e) {
    console.warn("cedula-ve: upstream fallo o timeout:", e?.name || e);
    return json({ found: false, reason: "sin_red" });
  } finally {
    clearTimeout(t);
  }
}

// ------------------------------------------------------------
// Exportado solo para la prueba
// ------------------------------------------------------------
// `scripts/_test_cne_parser.mjs` prueba el lector de la tabla del CNE con
// paginas de ejemplo. Pages trata como handler unicamente las exportaciones
// `onRequest*`, asi que estas cuatro no cambian nada del despliegue: son la
// unica forma de ejercer el parseo sin salir a la red.
export { datosDeCNE, partirNombre, sinPrefijo, decodificar };
