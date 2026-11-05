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

// Llamada individual a un endpoint. Nunca lanza: devuelve { ok, data, error }.
const getEndpoint = async (path, key) => {
  try {
    const r = await fetch(BASE + path, {
      headers: { Authorization: `Bearer ${key}` },
    });
    const data = await r.json().catch(() => null);
    return { ok: r.ok, path, status: r.status, data };
  } catch (e) {
    return { ok: false, path, error: String(e.message || e), data: null };
  }
};

export async function onRequestGet({ env, request }) {
  const key = env.TTAI_API_KEY;
  if (!key) return json({ ok: false, error: "TTAI_API_KEY no configurada" }, 500);

  const url = new URL(request.url);
  const type = url.searchParams.get("type") || "";

  try {
    // Solicitud específica por tipo
    if (type && ENDPOINTS[type]) {
      const result = await getEndpoint(ENDPOINTS[type], key);
      if (!result.ok) {
        return json(
          { ok: false, type, error: result.error || `HTTP ${result.status}`, data: null },
          502
        );
      }
      return json({ ok: true, type, data: result.data }, 200, 120);
    }

    // Respuesta por defecto (todos los datos): never 502, siempre devuelve lo que se pudo
    const results = await Promise.all(
      Object.entries(ENDPOINTS).map(([name, path]) => getEndpoint(path, key))
    );
    const responses = {};
    const errors = [];
    let allOk = true;
    for (const r of results) {
      responses[r.path.replace("/", "")] = r.data;
      if (!r.ok) {
        allOk = false;
        errors.push({ endpoint: r.path, error: r.error || `HTTP ${r.status}` });
      }
    }
    return json(
      {
        ok: allOk,
        contributors: responses.contributors,
        payments: responses.payments,
        environments: responses.environments,
        tasks: responses.tasks,
        roster: responses.roster,
        recordings: responses.recordings,
        ...(errors.length ? { errors } : {}),
      },
      200,
      120
    );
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
