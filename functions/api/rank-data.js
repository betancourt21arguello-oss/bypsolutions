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

// El roster se pide por POST, por lo que no pasa por el GET cacheado. Al
// agregar a alguien hay que invalidar las respuestas cacheadas del dashboard
// para que el conteo de roster se actualice en la siguiente carga.
const purgeCache = async (origin, types) => {
  if (typeof caches === "undefined") return;
  const cache = caches.default;
  for (const type of types) {
    try {
      await cache.delete(cacheKeyFor(origin, type));
    } catch {}
  }
};

const esEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

// Unificacion de identidades de colaboradores.
// "alejandro barber" es un alias de Alejandro Davila (ajelandro.barber@proton.me).
// Cualquier dato que llegue bajo ese nombre se unifica bajo la identidad canonica
// y sus metricas se suman, para que el ranking no lo duplique.
const UNIFICACION = {
  "alejandro barber": { nombre: "Alejandro Davila", email: "ajelandro.barber@proton.me" },
};

const normalizarNombre = (n) => String(n ?? "").trim().toLowerCase();

/** Unifica contributors duplicados bajo la identidad canonica, sumando metricas. */
const unificarContributors = (contributors) => {
  if (!Array.isArray(contributors)) return contributors;
  const porNombre = new Map();
  for (const c of contributors) {
    const canon = UNIFICACION[normalizarNombre(c.name)];
    const nombre = canon ? canon.nombre : c.name;
    const email = canon ? canon.email : (c.email || null);
    const prev = porNombre.get(nombre);
    const suma = (campo) => Number(prev[campo] || 0) + Number(c[campo] || 0);
    if (prev) {
      prev.accepted_hours = suma("accepted_hours");
      prev.uploaded_hours = suma("uploaded_hours");
      prev.pending_hours = suma("pending_hours");
      prev.rejected_hours = suma("rejected_hours");
      prev.uploads = suma("uploads");
      if (!prev.email && email) prev.email = email;
    } else {
      porNombre.set(nombre, { ...c, nombre, email });
    }
  }
  return [...porNombre.values()].map(({ nombre, ...resto }) => ({ ...resto, name: nombre }));
};

// Agregar al roster es la unica operacion de escritura del proxy, asi que se
// protege con la misma clave de administrador que usa /rooster: RANK_TOKEN,
// ROOSTER_TOKEN o QA_TOKEN (la primera configurada). Sin clave no se escribe.
function autorizarEscritura(request, env) {
  const esperado = env.RANK_TOKEN || env.ROOSTER_TOKEN || env.QA_TOKEN || "";
  if (!esperado) {
    return {
      ok: false,
      status: 503,
      body: {
        ok: false,
        error:
          "Falta configurar RANK_TOKEN (o ROOSTER_TOKEN / QA_TOKEN) en Cloudflare Pages para agregar al roster.",
      },
    };
  }
  const recibido = request.headers.get("x-rank-token") || "";
  if (recibido !== esperado) {
    return {
      ok: false,
      status: 401,
      body: {
        ok: false,
        need_token: true,
        error: "Ingresa la clave de administrador para agregar al roster.",
      },
    };
  }
  return { ok: true };
}

export async function onRequestGet({ env, request }) {
  const key = env.TTAI_API_KEY;
  if (!key) return json({ ok: false, error: "TTAI_API_KEY no configurada" }, 500);

  const url = new URL(request.url);
  const type = url.searchParams.get("type") || "";
  const nocache = url.searchParams.get("nocache") === "1";
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const cacheKey = cacheKeyFor(url.origin, type);

  try {
    const cached = cache && !nocache ? await cache.match(cacheKey) : null;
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
      let data = result.ok ? result.data : null;
      // Unifica alias de colaboradores (p. ej. "alejandro barber" -> Alejandro Davila).
      if (name === "contributors" && data && Array.isArray(data.contributors)) {
        data = { ...data, contributors: unificarContributors(data.contributors) };
      }
      responses[name] = data;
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

export async function onRequestPost({ env, request }) {
  const auth = autorizarEscritura(request, env);
  if (!auth.ok) return json(auth.body, auth.status);

  const key = env.TTAI_API_KEY;
  if (!key) return json({ ok: false, error: "TTAI_API_KEY no configurada" }, 500);

  const url = new URL(request.url);
  const type = url.searchParams.get("type") || "roster";
  if (type !== "roster") {
    return json({ ok: false, error: "Solo se puede agregar al roster." }, 400);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "Cuerpo JSON invalido." }, 400);
  }

  const name = String(body?.name ?? "").trim();
  const email = String(body?.email ?? "").trim().toLowerCase();

  if (name.length < 2) {
    return json({ ok: false, error: "Escribe el nombre completo del colaborador." }, 400);
  }
  if (!esEmail(email)) {
    return json({ ok: false, error: "Escribe un correo electronico valido." }, 400);
  }

  try {
    const r = await fetch(BASE + ENDPOINTS.roster, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name, email }),
    });
    const data = await r.json().catch(() => null);

    if (r.ok && data?.ok !== false) {
      await purgeCache(url.origin, ["roster", ""]);
      return json({
        ok: true,
        already: false,
        message: `${name} fue agregado al roster correctamente.`,
      });
    }

    const code = data?.code;
    if (r.status === 409 && code === "email_on_another_org") {
      return json(
        {
          ok: false,
          error: "Ese correo ya esta registrado en otra organizacion de Train Them AI.",
        },
        409
      );
    }
    if (r.status === 409) {
      await purgeCache(url.origin, ["roster", ""]);
      return json({
        ok: true,
        already: true,
        message: "Ese correo ya estaba en el roster.",
      });
    }

    const status = r.status >= 400 ? r.status : 502;
    return json(
      {
        ok: false,
        error: data?.error || data?.message || `TTAI respondio HTTP ${r.status}`,
      },
      status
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
