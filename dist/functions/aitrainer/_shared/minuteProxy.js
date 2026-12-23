// ============================================================
// Proxy same-origin hacia la Edge Function minute-account-create
// ------------------------------------------------------------
// Respaldo para los portales create-account y vincular: el navegador llama
// primero directo a Supabase (como el onboarding); si el preflight CORS
// falla (TypeError: Failed to fetch), reintenta contra esta Pages Function
// en el mismo origen, que reenvía el POST al Edge Function. Sin CORS de por
// medio y sin exponer nada nuevo: se usa la anon key pública (la misma que
// ya viaja en los bundles) y la validación real sigue en la Edge Function.
// ============================================================

const SUPABASE_URL_DEFAULT = "https://gqairkxdsezjodrlvsue.supabase.co";
const ANON_KEY_DEFAULT =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxYWlya3hkc2V6am9kcmx2c3VlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE4OTcwOTEsImV4cCI6MjA5NzQ3MzA5MX0.UwQloCJ3-hcpGKLleADk5HDYfHJs3efEL6ItJfdPdsk";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

export async function minuteProxy({ env = {}, request }) {
  const supabaseUrl = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || SUPABASE_URL_DEFAULT).replace(/\/+$/, "");
  const anonKey = env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || ANON_KEY_DEFAULT;

  let bodyText = "";
  try {
    bodyText = await request.text();
  } catch {
    bodyText = "";
  }

  try {
    const upstream = await fetch(`${supabaseUrl}/functions/v1/minute-account-create`, {
      method: "POST",
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        "Content-Type": "application/json",
      },
      body: bodyText || "{}",
    });
    const text = await upstream.text();
    return new Response(text, {
      status: upstream.status,
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  } catch (e) {
    return new Response(
      JSON.stringify({ ok: false, status: "error", error: "upstream_unavailable", retryable: true }),
      { status: 502, headers: { ...CORS, "Content-Type": "application/json" } }
    );
  }
}

export async function minuteProxyOptions() {
  return new Response("ok", { status: 200, headers: CORS });
}
