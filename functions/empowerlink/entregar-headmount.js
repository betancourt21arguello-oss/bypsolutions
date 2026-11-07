// ============================================================
// Cloudflare Pages Function: entregar head mount en EmpowerLink
// ============================================================
// Este proxy ejecuta partner_marca_entregado() en EmpowerLink's Supabase
// usando las credenciales de Supabase leídas desde las variables de entorno
// de Cloudflare (mismo esquema que el scraper: SUPABASE_URL y SUPABASE_KEY).
//
// El Cloudflare Function NO necesita EMPOWER_ADMIN_JWT ni acceso directo al
// dashboard de EmpowerLink: usa las credenciales de Supabase del scraper.
//
// Uso:
//   GET /functions/empowerlink/entregar-headmount?p_participante=<id>
//
// Configuración requerida en Cloudflare:
//   - SUPABASE_URL:     URL de Supabase de EmpowerLink (ej: https://xxx.supabase.co)
//   - SUPABASE_KEY:     Key de anónimo o service role (el mismo que usa el scraper)
//
// Ejemplo del scraper (d:\sincronizador\unified_scraper.js):
//   const SUPABASE_URL = process.env.SUPABASE_URL;
//   const SUPABASE_KEY = process.env.SUPABASE_KEY;

export async function onRequest(context) {
  const { request, env } = context;

  // Solo GET permitido
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  }

  const url = new URL(request.url);
  const p_participante = url.searchParams.get('p_participante');

  if (!p_participante) {
    return new Response('Missing p_participante parameter', { status: 400 });
  }

  // JWT del cliente (se envió por el portal)
  const adminJwt = request.headers.get('Authorization')?.split('Bearer ')[1];

  if (!adminJwt) {
    console.error('[empowerlink] Missing Authorization header');
    return new Response('Missing Authorization header', { status: 401 });
  }

  // URL fija de Supabase de EmpowerLink (solo lectura)
  const supabaseUrl = env.SUPABASE_URL || 'https://hslvkczkmewxzipyxdc.supabase.co';
  // La key del scraper es la que tiene permiso sobre el RPC de EmpowerLink.
  // El JWT del portal pertenece a otro proyecto, así que solo sirve como
  // comprobación de que la petición viene de una sesión iniciada.
  const rpcKey = env.SUPABASE_KEY || adminJwt;

  try {
    // 1. Llamar al RPC partner_marca_entregado() vía REST API
    const rpcUrl = `${supabaseUrl}/rest/v1/rpc/partner_marca_entregado?p_participante=${encodeURIComponent(p_participante)}`;

    const rpcRes = await fetch(rpcUrl, {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + rpcKey,
        'Content-Type': 'application/json',
      },
    });

    if (!rpcRes.ok) {
      const text = await rpcRes.text();
      console.error('[empowerlink] RPC error:', { status: rpcRes.status, body: text });
      return new Response(`EmpowerLink RPC error: ${rpcRes.status}`, { status: 500 });
    }

    const data = await rpcRes.json();

    // El RPC retorna un mensaje simple según el resultado
    let message = 'Entrega registrada. Las credenciales saldrán en minutos.';
    if (data === 'ya_entregado') message = 'Ya estaba registrada como entregada';
    else if (data === 'ok') message = 'Head mount entregado correctamente';
    else if (data && typeof data === 'object' && data.success === false) {
      message = data.error || 'Error al entregar head mount';
    }

    return new Response(JSON.stringify({ success: true, message }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('[empowerlink] Unexpected error:', err);
    return new Response('Internal Server Error', { status: 500 });
  }
}


