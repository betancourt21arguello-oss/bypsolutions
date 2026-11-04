// Proxy de solo lectura hacia la API de partners de TrainThemAI.
// La clave (TTAI_API_KEY) vive como secreto de Cloudflare Pages y nunca llega al navegador.
// Configurar: npx wrangler pages secret put TTAI_API_KEY --project-name byp-solutions
const BASE = "https://partners.trainthemai.com/api/v1/partner";

export async function onRequestGet({ env }) {
  const key = env.TTAI_API_KEY;
  if (!key) return json({ ok: false, error: "TTAI_API_KEY no configurada" }, 500);

  const get = async (path) => {
    const r = await fetch(BASE + path, { headers: { Authorization: `Bearer ${key}` } });
    if (!r.ok) throw new Error(`${path} -> ${r.status}`);
    return r.json();
  };

  try {
    const [contributors, payments, environments] = await Promise.all([
      get("/contributors"),
      get("/payments"),
      get("/environments"),
    ]);
    return json({ ok: true, contributors, payments, environments }, 200, 120);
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
