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

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET" } });
  }

  const APP_ID = env.CEDULA_APP_ID;
  const TOKEN = env.CEDULA_TOKEN;
  if (!APP_ID || !TOKEN) {
    // No se loguea el valor, solo la ausencia: estos son secretos.
    console.error("cedula-ve: faltan CEDULA_APP_ID o CEDULA_TOKEN en el entorno");
    return json({ found: false, reason: "sin_configuracion" });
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

  const upstreamUrl =
    `${UPSTREAM}?app_id=${encodeURIComponent(APP_ID)}` +
    `&token=${encodeURIComponent(TOKEN)}` +
    `&nacionalidad=${encodeURIComponent(nac)}` +
    `&cedula=${encodeURIComponent(digitos)}`;

  // `signal` con 6s: mas que eso es tiempo de sobra para esta API y menos que
  // el AbortController del cliente, para que el timeout que se vea sea el del
  // proxy y el navegador pueda distinguished de un corte de red local.
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 6000);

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
