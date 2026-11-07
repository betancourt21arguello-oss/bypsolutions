// ============================================================
// Rooster interno · API de vinculos Podio -> cuentas Tier 2
//
//   GET    /rooster/api/links          lista vinetas agrupadas por URL
//   GET    /rooster/api/catalog        agentes de Podio + cuentas Tier 2
//   POST   /rooster/api/links          { podio_url, email }
//   DELETE /rooster/api/links/<id>     elimina un vinculo
//
// Seguridad
// ---------
//   - Todas las rutas exigen `x-rooster-token` (o ?token=) que coincida con
//     env.ROOSTER_TOKEN. Si no esta configurado se usa env.QA_TOKEN.
//   - La service_role de Supabase vive solo en el Worker; el navegador nunca
//     la ve.
//   - La tabla podio_roster_links tiene RLS sin policies: solo service_role
//     (esta funcion) y las RPC SECURITY DEFINER pueden tocarla.
//   - El correo debe existir en equipo_tier2 con status=complete y solo puede
//     apuntar a una URL. Asi ninguna cuenta suma en dos metas.
// ============================================================

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex",
    },
  });

function supabaseConfig(env) {
  return {
    url: (env.SUPABASE_URL || env.VITE_SUPABASE_URL || "").replace(/\/+$/, ""),
    key: env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY || "",
  };
}

async function sb(env, path, init = {}) {
  const cfg = supabaseConfig(env);
  if (!cfg.url || !cfg.key) {
    const error = new Error("Supabase no configurado en el Worker");
    error.status = 500;
    throw error;
  }
  const res = await fetch(`${cfg.url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: cfg.key,
      Authorization: `Bearer ${cfg.key}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const error = new Error(
      (data && (data.message || data.error || data.hint)) || `Supabase HTTP ${res.status}`
    );
    error.status = res.status;
    error.code = data && data.code;
    throw error;
  }
  return data;
}

const enc = (value) => encodeURIComponent(String(value ?? ""));

function normalizarEmail(value) {
  return String(value ?? "").trim().toLowerCase();
}

function esEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function parseHoras(value) {
  let s = String(value ?? "").trim().replace(/\s/g, "");
  if (!s) return 0;
  if (s.includes(",") && s.includes(".")) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(",", ".");
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}

/**
 * La URL debe traer ?agente=<nombre>. URLSearchParams decodifica + y %20.
 * Devuelve la URL original recortada y el nombre exacto.
 */
function parsePodioUrl(raw) {
  const value = String(raw ?? "").trim();
  if (!value) return null;
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (!["http:", "https:"].includes(url.protocol)) return null;
  const agente = (url.searchParams.get("agente") || "").trim();
  if (!agente) return null;
  return { url: value, agent: agente };
}

function autorizar(request, env, url) {
  const esperado = env.ROOSTER_TOKEN || env.QA_TOKEN || "";
  if (!esperado) {
    return {
      ok: false,
      status: 500,
      body: {
        ok: false,
        error:
          "Falta configurar ROOSTER_TOKEN (o QA_TOKEN) en las variables de Cloudflare Pages.",
      },
    };
  }
  const recibido = request.headers.get("x-rooster-token") || url.searchParams.get("token") || "";
  if (recibido !== esperado) {
    return {
      ok: false,
      status: 401,
      body: { ok: false, error: "Token de administrador invalido o ausente." },
    };
  }
  return { ok: true };
}

async function cargarTier2(env) {
  return (
    (await sb(
      env,
      "equipo_tier2?select=id,email,full_name,horas_aprobadas,no_aprobadas,headmount_propio,ttai_last_sync_at&status=eq.complete&order=full_name.asc"
    )) || []
  );
}

async function handleCatalog(env) {
  const [t1, t2, links] = await Promise.all([
    sb(
      env,
      "equipo_empowerlink?select=nombre,email,fuente,origen&order=nombre.asc"
    ),
    cargarTier2(env),
    sb(env, "podio_roster_links?select=tier2_email,podio_agent"),
  ]);

  const agentes = new Map();
  for (const row of t1 || []) {
    if (String(row.origen || "equipo") === "apply") continue;
    if (String(row.fuente || "").trim().toLowerCase() === "empresa") continue;
    if (/\bcomercial\b/i.test(String(row.nombre || ""))) continue;
    if (!row.nombre) continue;
    agentes.set(row.nombre, {
      name: row.nombre,
      source: "tier1",
      email: row.email || null,
    });
  }

  const vinculados = new Map();
  for (const l of links || []) {
    vinculados.set(normalizarEmail(l.tier2_email), l.podio_agent);
  }

  for (const row of t2 || []) {
    const name = row.full_name || row.email;
    if (!name || agentes.has(name)) continue;
    const linkedTo = vinculados.get(normalizarEmail(row.email));
    // Una cuenta ya agregada a otra ficha no es un agente de Podio propio:
    // sus horas se ven en la ficha base, no en una URL suelta.
    if (linkedTo && linkedTo.trim().toLowerCase() !== name.trim().toLowerCase()) continue;
    agentes.set(name, {
      name,
      source: "tier2",
      email: row.email || null,
    });
  }

  return {
    ok: true,
    agentes: [...agentes.values()].sort((a, b) => a.name.localeCompare(b.name, "es")),
    tier2: (t2 || []).map((row) => ({
      email: row.email,
      name: row.full_name || row.email,
      horas: parseHoras(row.horas_aprobadas),
      no_aprobadas: parseHoras(row.no_aprobadas),
      synced_at: row.ttai_last_sync_at || null,
      linked_to: vinculados.get(normalizarEmail(row.email)) || null,
    })),
  };
}

async function handleList(env) {
  const [links, t2] = await Promise.all([
    sb(env, "podio_roster_links?select=id,podio_url,podio_agent,tier2_email,created_at&order=created_at.asc"),
    cargarTier2(env),
  ]);

  const porEmail = new Map();
  for (const row of t2 || []) {
    porEmail.set(normalizarEmail(row.email), row);
  }

  const grupos = new Map();
  for (const link of links || []) {
    const key = String(link.podio_agent || "").trim().toLowerCase();
    if (!grupos.has(key)) {
      grupos.set(key, {
        podio_agent: link.podio_agent,
        podio_url: link.podio_url,
        total_horas: 0,
        total_no_aprobadas: 0,
        cuentas: [],
      });
    }
    const grupo = grupos.get(key);
    const row = porEmail.get(normalizarEmail(link.tier2_email));
    const horas = parseHoras(row?.horas_aprobadas);
    const noAprobadas = parseHoras(row?.no_aprobadas);
    grupo.total_horas += horas;
    grupo.total_no_aprobadas += noAprobadas;
    grupo.cuentas.push({
      id: link.id,
      email: link.tier2_email,
      name: row?.full_name || link.tier2_email,
      horas,
      no_aprobadas: noAprobadas,
      synced_at: row?.ttai_last_sync_at || null,
      en_roster: Boolean(row),
    });
  }

  return {
    ok: true,
    grupos: [...grupos.values()].sort((a, b) =>
      a.podio_agent.localeCompare(b.podio_agent, "es")
    ),
  };
}

async function buscarAgente(env, agent) {
  const t1 =
    (await sb(
      env,
      `equipo_empowerlink?select=id,nombre,fuente,origen&nombre=eq.${enc(agent)}&limit=1`
    )) || [];
  if (t1.length) {
    const row = t1[0];
    if (String(row.origen || "equipo") === "apply") return null;
    if (String(row.fuente || "").trim().toLowerCase() === "empresa") return null;
    if (/\bcomercial\b/i.test(String(row.nombre || ""))) return null;
    return { name: row.nombre, source: "tier1" };
  }

  const t2 =
    (await sb(
      env,
      `equipo_tier2?select=id,full_name,email&full_name=eq.${enc(agent)}&status=eq.complete&limit=1`
    )) || [];
  if (t2.length) {
    return { name: t2[0].full_name || agent, source: "tier2", email: t2[0].email };
  }
  return null;
}

async function handleAdd(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "Cuerpo JSON invalido." }, 400);
  }

  const parsed = parsePodioUrl(body?.podio_url);
  if (!parsed) {
    return json(
      {
        ok: false,
        error:
          "La URL de Podio debe incluir ?agente=<nombre> (ej. .../aitrainer/podio/?agente=Jonathan+Jose+Ruiz+Perez).",
      },
      400
    );
  }

  const email = normalizarEmail(body?.email);
  if (!esEmail(email)) {
    return json({ ok: false, error: "El correo Tier 2 no es valido." }, 400);
  }

  const agente = await buscarAgente(env, parsed.agent);
  if (!agente) {
    return json(
      {
        ok: false,
        error: `No existe un agente de Podio con el nombre exacto "${parsed.agent}". Revisa la URL.`,
      },
      404
    );
  }

  if (agente.source === "tier2" && agente.email) {
    const linkAgente =
      (await sb(
        env,
        `podio_roster_links?select=id,podio_agent,tier2_email&tier2_email=eq.${enc(
          normalizarEmail(agente.email)
        )}&limit=1`
      )) || [];
    if (
      linkAgente.length &&
      String(linkAgente[0].podio_agent).trim().toLowerCase() !==
        String(agente.name).trim().toLowerCase()
    ) {
      return json(
        {
          ok: false,
          error: `La cuenta Tier 2 de "${agente.name}" ya esta agregada a otra URL (${linkAgente[0].podio_agent}).`,
        },
        409
      );
    }
  }

  const t2 =
    (await sb(
      env,
      `equipo_tier2?select=id,email,full_name,status,horas_aprobadas&email=eq.${enc(email)}&limit=1`
    )) || [];
  if (!t2.length) {
    return json(
      {
        ok: false,
        error:
          "Ese correo no esta registrado como Tier 2. Primero debe completar /aitrainer/registro.",
      },
      404
    );
  }
  if (t2[0].status !== "complete") {
    return json(
      {
        ok: false,
        error: `El correo esta en estado "${t2[0].status}"; solo se pueden vincular cuentas completas.`,
      },
      409
    );
  }

  const ya =
    (await sb(
      env,
      `podio_roster_links?select=id,podio_agent,podio_url&tier2_email=eq.${enc(email)}&limit=1`
    )) || [];

  if (ya.length) {
    const actual = ya[0];
    if (String(actual.podio_agent).trim().toLowerCase() === agente.name.trim().toLowerCase()) {
      return json({
        ok: true,
        already: true,
        message: "Ese correo ya estaba vinculado a esta misma URL.",
        link: actual,
      });
    }
    return json(
      {
        ok: false,
        error: `Ese correo ya contribuye a otra URL (${actual.podio_agent}). Un correo solo puede sumar a una meta.`,
        existing: actual,
      },
      409
    );
  }

  try {
    const inserted =
      (await sb(env, "podio_roster_links", {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({
          podio_url: parsed.url,
          podio_agent: agente.name,
          tier2_email: email,
          created_by: "rooster",
        }),
      })) || [];
    return json({
      ok: true,
      message: `Correo vinculado a ${agente.name}.`,
      link: inserted[0] || null,
    });
  } catch (e) {
    if (e.code === "23505") {
      return json(
        {
          ok: false,
          error: "Ese correo ya esta vinculado a una URL. Un correo solo puede sumar a una meta.",
        },
        409
      );
    }
    throw e;
  }
}

async function handleDelete(env, id) {
  const uuid = String(id || "").trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uuid)) {
    return json({ ok: false, error: "Id de vinculo invalido." }, 400);
  }
  const rows =
    (await sb(env, `podio_roster_links?id=eq.${enc(uuid)}`, {
      method: "DELETE",
      headers: { Prefer: "return=representation" },
    })) || [];
  if (!rows.length) {
    return json({ ok: false, error: "El vinculo ya no existe." }, 404);
  }
  return json({ ok: true, deleted: rows[0] });
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "access-control-allow-origin": url.origin,
        "access-control-allow-headers": "content-type, x-rooster-token",
        "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
      },
    });
  }

  const auth = autorizar(request, env, url);
  if (!auth.ok) return json(auth.body, auth.status);

  const path = url.pathname
    .replace(/^\/rooster\/api\/?/, "")
    .replace(/\/+$/, "");

  try {
    if (request.method === "GET" && path === "catalog") {
      return json(await handleCatalog(env));
    }
    if (request.method === "GET" && (path === "links" || path === "")) {
      return json(await handleList(env));
    }
    if (request.method === "POST" && path === "links") {
      const out = await handleAdd(request, env);
      return out instanceof Response ? out : json(out);
    }
    if (request.method === "DELETE" && path.startsWith("links/")) {
      const out = await handleDelete(env, path.slice("links/".length));
      return out instanceof Response ? out : json(out);
    }
    return json({ ok: false, error: "Ruta no encontrada." }, 404);
  } catch (e) {
    console.error("rooster api error:", e);
    return json(
      { ok: false, error: e instanceof Error ? e.message : "Error interno." },
      e?.status || 500
    );
  }
}
