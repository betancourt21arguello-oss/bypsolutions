import { createClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const ORIGIN = Deno.env.get("ONBOARDING_ALLOWED_ORIGIN") ?? "https://bypsolutionsbpo.com";
const DB = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

const headers = { "Access-Control-Allow-Origin": ORIGIN, "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info", "Cache-Control": "no-store" };
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { ...headers, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);
  if (req.headers.get("origin") !== ORIGIN) return json({ error: "Origin not allowed" }, 403);
  if (!SUPABASE_URL || !SERVICE_KEY) return json({ error: "Lookup service is not configured" }, 503);

  const id = new URL(req.url).searchParams.get("id")?.trim() ?? "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return json({ error: "Invalid id" }, 400);

  const { data, error } = await DB.from("contributor_fieldmotion").select("id,nombre,email").eq("id", id).maybeSingle();
  if (error) return json({ error: "Database error" }, 500);
  if (!data) return json({ error: "Not found" }, 404);
  return json({ id: data.id, nombre: data.nombre, email: data.email });
});
