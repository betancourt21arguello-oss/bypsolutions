// Proxy de solo lectura hacia la API de partners de TrainThemAI.
// La clave (TTAI_API_KEY) vive como secreto de Cloudflare Pages y nunca llega al navegador.
// Configurar: npx wrangler pages secret put TTAI_API_KEY --project-name byp-solutions
const BASE = "https://partners.trainthemai.com/api/v1/partner";

// Mapeo de tipos a endpoints
const ENDPOINTS = {
  contributors: "/contributors",
  payments: "/payments",
  environments: "/environments",
  tasks: "/tasks",
  roster: "/roster",
  recordings: "/recordings",
};

// El dashboard solo necesita contributors y payments. Pedir los seis endpoints
// en cada carga dispara el rate limit de TTAI (503 "API key store is temporarily
// unavailable") y ademas /roster no admite GET: devuelve 404 siempre.
// El resto queda disponible via ?type= para los botones de acciones.
const DASHBOARD_ENDPOINTS = ["contributors", "payments"];

// TTAI limita las rafagas: con varias llamadas simultaneas responde 503 y
// mantiene el bloqueo unos segundos. Por eso el proxy llama en secuencia y
// reintenta con espera creciente.
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const isTransient = (result) => {
  if (result.error) return true;
  if (result.status === 429 || result.status >= 500) return true;
  return Boolean(
    result.data &&
      typeof result.data === "object" &&
      /temporarily unavailable/i.test(String(result.data.error || ""))
  );
};

// Llamada individual a un endpoint. Nunca lanza: devuelve { ok, data, error }.
const getEndpoint = async (path, key, attempts = 3) => {
  let last = { ok: false, path, status: 0, error: "sin respuesta", data: null };
  for (let i = 0; i < attempts; i++) {
    try {
      const r = await fetch(BASE + path, {
        headers: { Authorization: `Bearer ${key}` },
      });
      const data = await r.json().catch(() => null);
      last = { ok: r.ok, path, status: r.status, data };
    } catch (e) {
      last = { ok: false, path, status: 0, error: String(e.message || e), data: null };
    }
    if (last.ok) return last;
    if (!isTransient(last) || i === attempts - 1) return last;
    await sleep(500 * (i + 1));
  }
  return last;
};

const cacheKeyFor = (origin, type) =>
  new Request(`${origin}/api/rank-data${type ? `?type=${encodeURIComponent(type)}` : ""}`, {
    method: "GET",
  });

export async function onRequestGet({ env, request }) {
  const key = env.TTAI_API_KEY;
  if (!key) return json({ ok: false, error: "TTAI_API_KEY no configurada" }, 500);

  const url = new URL(request.url);
  const type = url.searchParams.get("type") || "";
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const cacheKey = cacheKeyFor(url.origin, type);

  try {
    const cached = cache ? await cache.match(cacheKey) : null;
    if (cached) return cached;
  } catch {
    // La Cache API es una optimizacion: si falla se sigue a TTAI.
  }

  try {
    // Solicitud específica por tipo (usada por los botones de la pagina)
    if (type && ENDPOINTS[type]) {
      const result = await getEndpoint(ENDPOINTS[type], key);
      if (!result.ok) {
        return json(
          { ok: false, type, error: result.error || `HTTP ${result.status}`, data: null },
          502
        );
      }
      const res = json({ ok: true, type, data: result.data }, 200, 120);
      try {
        if (cache) await cache.put(cacheKey, res.clone());
      } catch {}
      return res;
    }

    // Respuesta por defecto: solo lo que pinta el dashboard, en secuencia.
    const responses = {};
    const errors = [];
    for (const name of DASHBOARD_ENDPOINTS) {
      const result = await getEndpoint(ENDPOINTS[name], key);
      responses[name] = result.ok ? result.data : null;
      if (!result.ok) {
        errors.push({ endpoint: ENDPOINTS[name], error: result.error || `HTTP ${result.status}` });
      }
    }
    const allOk = errors.length === 0;
    const res = json(
      {
        ok: allOk,
        contributors: responses.contributors,
        payments: responses.payments,
        ...(errors.length ? { errors } : {}),
      },
      200,
      120
    );
    if (allOk) {
      try {
        if (cache) await cache.put(cacheKey, res.clone());
      } catch {}
    }
    return res;
  } catch (e) {
    return json({ ok: false, error: String(e.message || e) }, 502);
  }
}

function json(body, status = 200, maxAge = 0) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": maxAge ? `public, max-age=${maxAge}` : "no-store",
      "x-robots-tag": "noindex",
    },
  });
}
