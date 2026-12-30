// ============================================================
// Cliente del portal create-account (cuenta de Minute con sufijo)
// ------------------------------------------------------------
// Llama a la Edge Function `minute-account-create` en sus modos "suffix-*".
// El servidor busca el correo en minute_credenciales, usa su clave guardada
// para crear la cuenta en Minute y la vincula. Aquí nunca llega la clave: la
// búsqueda solo responde si el correo existe.
//
// La anon key es pública por diseño (es la misma que ya viaja en los bundles
// de onboarding/apply).
// ============================================================

const SUPABASE_URL =
  (import.meta.env.VITE_SUPABASE_URL as string) ||
  "https://gqairkxdsezjodrlvsue.supabase.co";
const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string) ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxYWlya3hkc2V6am9kcmx2c3VlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE4OTcwOTEsImV4cCI6MjA5NzQ3MzA5MX0.UwQloCJ3-hcpGKLleADk5HDYfHJs3efEL6ItJfdPdsk";

export interface MinuteOrg {
  org: string;
  titulo: string;
}

export interface CreateSuffixAccountResult {
  ok: boolean;
  status?: "created" | "already_exists" | "error";
  email?: string;
  error?: string;
}

async function callFunction(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const payload = JSON.stringify(body);

  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/minute-account-create`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        "Content-Type": "application/json",
      },
      body: payload,
      cache: "no-store",
    });
  } catch (e) {
    // El preflight CORS puede fallar antes del POST (TypeError: Failed to
    // fetch). Reintentar en el mismo origen contra la Pages Function proxy,
    // que reenvía la misma llamada a la Edge Function.
    console.warn("minute-account-create directo falló, reintentando vía proxy same-origin:", e);
    res = await fetch("/aitrainer/create-account/api/minute-account-create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      cache: "no-store",
    });
  }

  return (await res.json()) as Record<string, unknown>;
}

/** Organizaciones de la tabla minute-orgs. */
export async function fetchMinuteOrgs(): Promise<MinuteOrg[]> {
  const data = await callFunction({ mode: "suffix-orgs" });
  if (!data.ok || !Array.isArray(data.orgs)) throw new Error("suffix-orgs");
  return data.orgs as MinuteOrg[];
}

/** true si el correo está, idéntico, en minute_credenciales. */
export async function emailIsRegistered(email: string): Promise<boolean> {
  const data = await callFunction({ mode: "suffix-lookup", email });
  if (!data.ok) throw new Error("suffix-lookup");
  return Boolean(data.found);
}

export async function createSuffixAccount(args: {
  email: string;
  suffix: string;
  code: string;
}): Promise<CreateSuffixAccountResult> {
  const data = await callFunction({ mode: "suffix-create", ...args });
  return {
    ok: Boolean(data.ok),
    status: data.status as CreateSuffixAccountResult["status"],
    email: typeof data.email === "string" ? data.email : undefined,
    error: typeof data.error === "string" && data.error ? data.error : undefined,
  };
}
