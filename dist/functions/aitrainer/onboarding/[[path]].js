// ============================================================================
// Cloudflare Pages Function — proxy de /aitrainer/onboarding/*
// ----------------------------------------------------------------------------
// El formulario vive como archivos estáticos en dist/aitrainer/onboarding/.
// Las rutas dinámicas se reenvían al backend Node (Playwright + Chromium), que
// NO puede correr dentro de Cloudflare Pages/Workers:
//
//   /aitrainer/onboarding/api/*     -> registro (start / verify / verify-minute)
//   /aitrainer/onboarding/admin     -> panel admin (Basic Auth)
//   /aitrainer/onboarding/admin/*   -> export CSV
//   /aitrainer/onboarding/healthz   -> healthcheck
//
// Variable de entorno del proyecto Pages (secret):
//   ONBOARDING_BACKEND_URL = https://tu-servidor-node.example.com
//     (origen del backend Node, sin barra final; el backend se sirve con
//      BASE_PATH=/aitrainer/onboarding)
// ============================================================================

const BASE = "/aitrainer/onboarding";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function isProxied(pathname) {
  if (pathname === `${BASE}/admin` || pathname.startsWith(`${BASE}/admin/`)) return true;
  if (pathname === `${BASE}/healthz`) return true;
  if (pathname.startsWith(`${BASE}/api/`)) return true;
  return false;
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);

  if (!isProxied(url.pathname)) {
    return env.ASSETS.fetch(request);
  }

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204 });
  }

  const backend = String(env.ONBOARDING_BACKEND_URL || "").trim().replace(/\/+$/, "");
  if (!backend) {
    return json(
      {
        ok: false,
        code: "backend_not_configured",
        message: "El servicio de registro aún no está configurado.",
      },
      503
    );
  }

  const suffix = url.pathname.slice(BASE.length);
  const target = `${backend}${BASE}${suffix}${url.search}`;

  const headers = new Headers();
  for (const name of ["content-type", "authorization", "accept", "accept-language", "user-agent"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const ip = request.headers.get("cf-connecting-ip");
  if (ip) headers.set("x-forwarded-for", ip);
  headers.set("x-forwarded-host", url.host);
  headers.set("x-forwarded-proto", url.protocol.replace(":", ""));

  const init = { method: request.method, headers, redirect: "manual" };
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = await request.arrayBuffer();
  }

  let res;
  try {
    res = await fetch(target, init);
  } catch {
    return json(
      {
        ok: false,
        code: "backend_unreachable",
        message: "No se pudo contactar el servicio de registro. Intenta de nuevo.",
      },
      502
    );
  }

  const outHeaders = new Headers();
  for (const name of ["content-type", "content-disposition", "www-authenticate", "location"]) {
    const value = res.headers.get(name);
    if (value) outHeaders.set(name, value);
  }
  const loc = outHeaders.get("location");
  if (loc && loc.startsWith(backend)) {
    outHeaders.set("location", loc.slice(backend.length) || "/");
  }
  outHeaders.set("Cache-Control", "no-store");

  return new Response(res.body, { status: res.status, headers: outHeaders });
}
