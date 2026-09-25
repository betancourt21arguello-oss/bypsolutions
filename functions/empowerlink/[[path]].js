// ============================================================
// Proxy inverso del portal de EmpowerLink.
//
// Por que existe esto
// ------------------
// app.empowerlinkbpo.com responde con:
//
//     X-Frame-Options: SAMEORIGIN
//     Content-Security-Policy: ... frame-ancestors 'self' ...
//
// Asi que un <iframe> directo desde bypsolutionsbpo.com lo bloquea el
// navegador. Y si el alta ocurriera en otra pestaña, no habria forma de
// saber que el usuario la termino, que es justo lo que necesitamos para
// marcar empowerlink_account_created_at.
//
// Servir el portal bajo el mismo origen (/empowerlink/*) resuelve las dos
// cosas: el iframe es legal (same-origin) y podemos escuchar el postMessage
// del bridge inyectado.
//
// Esto es una pieza de infraestructura sensible:
//
//   - NO es un relay abierto. Solo se sirven rutas de una allowlist
//     explicita y solo GET/HEAD. Cualquier otra cosa es 404.
//   - Solo se reescribe lo imprescindible (assets, origen y navegacion
//     interna). El resto del HTML del portal pasa tal cual, para que si
//     EmpowerLink cambia su markup, la pagina siga funcionando aunque
//     el prefill deje de rellenar.
//   - Se eliminan las cabeceras que impedirian el embebido y se fija una
//     CSP propia, minima.
// ============================================================

import { BRIDGE_SOURCE } from "../../aitrainer/apply/assistant/bridge";

const UPSTREAM = "https://app.empowerlinkbpo.com";
const PREFIX = "/empowerlink";

// Paginas del portal que tienen sentido dentro del flujo de alta.
// El puerto del portal lo sabe manejar el asistente; si se abre uno que no
// esta en la lista, mejor un 404 explicito que un index del sitio.
const ALLOWED_PAGES = new Set([
  "validacion.html",
  "registro.html",
  "app.html",
  "capacitacion.html",
  "examen.html",
  "firma.html",
  "cita.html",
  "pago.html",
]);

// El portal NO usa .html para navegar: sus enlaces van por rutas limpias
// relativas a la raiz (`/registro`, `/app`, `/capacitacion`). Si no las
// reescribimos, al pulsar "Crear mi cuenta" el iframe navegaria a
// https://bypsolutionsbpo.com/registro, que no es del proxy: caeria en el
// fallback SPA, el usuario veria la portada de ByP dentro del iframe y el
// bridge dejaria de existir (otra pagina, otro contenido).
//
// Nota: hoy el inline script de validacion.html parchea ese boton a
// 'registro.html?org=' en tiempo de ejecucion, asi que el caso feliz
// funciona. Esta tabla cubre el resto de enlaces y el caso en que ese
// script no llegue a correr.
const ROUTE_ALIASES = {
  "/registro": "registro.html",
  "/app": "app.html",
  "/capacitacion": "capacitacion.html",
  "/examen": "examen.html",
  "/firma": "firma.html",
  "/cita": "cita.html",
  "/pago": "pago.html",
  "/validacion": "validacion.html",
};

const HTML_PAGES = /\.(?:html?)$/i;

// Cabeceras que hay que sustituir o quitar al re-servir el HTML.
const STRIP_REQUEST_HEADERS = ["cookie", "authorization", "host"];
const STRIP_RESPONSE_HEADERS = [
  "x-frame-options",
  "content-security-policy",
  "content-security-policy-report-only",
  "set-cookie",
  "set-cookie2",
  "strict-transport-security",
  "report-to",
  "nel",
  "content-encoding",
  "content-length",
  "transfer-encoding",
  "cache-control",
  "etag",
  "age",
  "x-nf-request-id",
];

// CSP: replicamos LITERALMENTE la del propio portal, en vez de escribir una a
// mano "con lo que creo que necesita".
//
// Mi primera version permitia solo 'self', 'unsafe-inline' y jsdelivr. Parecia
// suficiente, pero assets/js/analytics.js tambien carga el pixel de Meta, el
// de Google Ads y el de TikTok, y los tres quedaron bloqueados con:
//
//   Loading the script 'https://connect.facebook.net/...' violates the
//   following Content Security Policy directive: "script-src 'self'
//   'unsafe-inline' https://cdn.jsdelivr.net"
//
// Ademas el portal puede anadir etiquetas de marketing nuevas en cualquier
// momento, y esta lista se quedaria obsoleta en silencio. Copiarla significa
// que el proxy respeta exactamente lo que el upstream considera aceptable.
//
// Unico cambio respecto al original: 'frame-ancestors' sigue siendo 'self',
// que aqui ya nos sirve, porque el iframe y la pagina padre se sirven desde el
// MISMO origen (bypsolutionsbpo.com). 'upgrade-insecure-requests' tambien se
// mantiene, ya que el sitio es https.
const CSP = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'self'",
  "upgrade-insecure-requests",
  "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://connect.facebook.net https://www.googletagmanager.com https://www.googleadservices.com https://googleads.g.doubleclick.net https://www.google.com https://analytics.tiktok.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://www.facebook.com https://*.supabase.co https://www.google.com https://www.google.com.co https://www.google.co.ve https://www.googletagmanager.com https://www.googleadservices.com https://googleads.g.doubleclick.net https://ad.doubleclick.net https://analytics.tiktok.com",
  "media-src 'self' blob: https://*.supabase.co https://pub-41ce403a1e6c428f87520adfd699204f.r2.dev",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://connect.facebook.net https://www.facebook.com https://www.google.com https://www.google.com.co https://www.google.co.ve https://www.googletagmanager.com https://www.googleadservices.com https://googleads.g.doubleclick.net https://ad.doubleclick.net https://analytics.tiktok.com",
  "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com",
  "form-action 'self'",
].join("; ");

// Opera sobre el path RELATIVO al prefijo (ya decodificado y sin slash
// inicial): 'assets/js/geo.js' o 'registro.html'.
function isAllowed(rel) {
  if (rel.startsWith("assets/")) {
    // Sin traversal hacia arriba ni rutas raras.
    return !rel.includes("..") && !rel.includes("//");
  }
  return ALLOWED_PAGES.has(rel);
}

/**
 * Reescribe el HTML servido para que siga funcionando bajo /empowerlink/*.
 * Todo lo que no sea estrictamente necesario se deja intacto.
 */
function rewriteHtml(html) {
  let out = html;

  // 1) El origen. registro.html construye el emailRedirectTo con
  //    window.location.origin + '/app.html'. Debajo del proxy eso seria
  //    https://bypsolutionsbpo.com/app.html, que no existe, y el correo de
  //    confirmacion caeria en un 404. Lo apuntamos al origen real.
  out = out.split("window.location.origin").join(JSON.stringify(UPSTREAM));

  // 2) Assets con ruta relativa ("assets/js/geo.js"). Sin esto el iframe
  //    pediria /assets/... en nuestro dominio y no existiran ahi.
  out = out.replace(/(["'])assets\//g, "$1" + PREFIX + "/assets/");

  // 3) Navegacion interna del portal. Sin esto, el salto de
  //    validacion.html a registro.html (o el avance a app.html) saldria
  //    del proxy hacia nuestro dominio y se perderia el bridge.
  for (const page of ALLOWED_PAGES) {
    out = out.replace(new RegExp("(['\"])" + page + "\\b", "g"), "$1" + PREFIX + "/" + page);
  }

  // 3b) Rutas limpias sin extension (href='/registro'). Es la forma real en
  //     que el portal navega: sin esto el iframe se sale del proxy. Solo
  //     tocamos el valor del atributo href completo, nunca un '/registro'
  //     suelto que pueda aparecer en un texto o en otro atributo.
  for (const [route, page] of Object.entries(ROUTE_ALIASES)) {
    const escaped = route.replace(/\//g, "\\/");
    out = out.replace(
      new RegExp("(\\shref=)(['\"])" + escaped + "\\2", "g"),
      "$1$2" + PREFIX + "/" + page + "$2"
    );
  }

  // 4) Inyectamos el bridge antes de cerrar el body.
  const tag = "<script data-byp-bridge>\n" + BRIDGE_SOURCE + "\n</script>";
  if (out.includes("</body>")) {
    out = out.replace("</body>", tag + "\n</body>");
  } else {
    out += tag;
  }
  return out;
}
export async function onRequest(context) {
  const { request, env } = context;

  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  }

  const url = new URL(request.url);

  // Path relativo al prefijo, sin leading slash.
  let rel = url.pathname.startsWith(PREFIX + "/")
    ? url.pathname.slice(PREFIX.length + 1)
    : url.pathname.slice(PREFIX.length);
  rel = rel.replace(/^\/+/, "");

  // Bare /empowerlink -> la primera pantalla del alta.
  if (rel === "" || rel === "/") rel = "validacion.html";

  // Decodificamos para que un %2e%2e no se cuele como traversal.
  let decoded;
  try {
    decoded = decodeURIComponent(rel);
  } catch {
    return new Response("Bad Request", { status: 400 });
  }
  if (decoded.includes("..") || decoded.includes("\\")) {
    return new Response("Bad Request", { status: 400 });
  }

  // Aceptamos tambien la forma sin extension (/empowerlink/registro) y la
  // traducimos al .html real, por si algun enlace llegara asi. Ojo: 'decoded'
  // ya viene sin slash inicial (se lo quitamos mas arriba), pero las claves
  // de ROUTE_ALIASES lo llevan, asi que hay que volver a prefixarlo.
  const alias = ROUTE_ALIASES["/" + decoded];
  if (alias) decoded = alias;

  if (!isAllowed(decoded)) {
    return new Response("Not Found", { status: 404 });
  }

  const upstreamUrl = UPSTREAM + "/" + decoded + url.search;

  const headers = new Headers();
  for (const [k, v] of request.headers) {
    if (!STRIP_REQUEST_HEADERS.includes(k.toLowerCase())) headers.set(k, v);
  }
  headers.set("accept-encoding", "identity");

  let upstream;
  try {
    upstream = await fetch(upstreamUrl, {
      method: request.method,
      headers,
      redirect: "manual",
      cf: { cacheEverything: false, cacheTtl: 0 },
    });
  } catch {
    return new Response("Upstream unreachable", { status: 502 });
  }

  const outHeaders = new Headers();
  for (const [k, v] of upstream.headers) {
    if (!STRIP_RESPONSE_HEADERS.includes(k.toLowerCase())) outHeaders.set(k, v);
  }
  outHeaders.set("Content-Security-Policy", CSP);
  outHeaders.set("X-Content-Type-Options", "nosniff");
  outHeaders.set("Referrer-Policy", "strict-origin-when-cross-origin");

  const contentType = upstream.headers.get("content-type") || "";
  const isHtml = contentType.includes("text/html");

  if (isHtml) {
    const html = await upstream.text();
    const rewritten = rewriteHtml(html);
    outHeaders.set("Content-Type", "text/html; charset=UTF-8");
    // El HTML cambia en cada request (el bridge va incrustado), asi que no
    // puede cachearse en el edge.
    outHeaders.set("Cache-Control", "no-store");
    return new Response(rewritten, { status: upstream.status, headers: outHeaders });
  }

  // Assets (JS, imagenes, video): se sirven tal cual. El propio upstream ya
  // los manda con una cache muy agressiva, asi que la respetamos.
  if (decoded.startsWith("assets/")) {
    outHeaders.set(
      "Cache-Control",
      upstream.headers.get("cache-control") || "public, max-age=3600"
    );
  } else {
    outHeaders.set("Cache-Control", "no-store");
  }

  return new Response(upstream.body, { status: upstream.status, headers: outHeaders });
}
// __APPEND__
