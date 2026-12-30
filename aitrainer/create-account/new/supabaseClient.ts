// ============================================================
// Cliente del portal create-account
// ------------------------------------------------------------
// Llama a la Edge Function `minute-account-create` en modo directo
// ({ mode: "direct", email, password, code }). El servidor resuelve el
// código de organización ingresado contra MINUTE_REGISTER_CODES y crea la
// cuenta en la API de Minute; el navegador nunca habla con Minute directo.
//
// La anon key es pública por diseño (es la misma que ya viaja en los bundles
// de onboarding/apply): el secreto real es el código de organización, que se
// valida del lado del servidor.
// ============================================================

const SUPABASE_URL =
  (import.meta.env.VITE_SUPABASE_URL as string) ||
  "https://gqairkxdsezjodrlvsue.supabase.co";
const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string) ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxYWlya3hkc2V6am9kcmx2c3VlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE4OTcwOTEsImV4cCI6MjA5NzQ3MzA5MX0.UwQloCJ3-hcpGKLleADk5HDYfHJs3efEL6ItJfdPdsk";

export interface CreateMinuteAccountResult {
  ok: boolean;
  status?: "created" | "already_exists" | "error";
  email?: string;
  reason?: string;
  error?: string;
  retryable?: boolean;
  note?: string;
  httpStatus: number;
}

export async function createMinuteAccount(args: {
  email: string;
  password: string;
  code: string;
}): Promise<CreateMinuteAccountResult> {
  const payload = JSON.stringify({
    mode: "direct",
    email: args.email.trim().toLowerCase(),
    password: args.password,
    code: args.code.trim(),
  });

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

  const text = await res.text();
  let data: Record<string, unknown> | null = null;
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    data = { raw: text };
  }

  return {
    ok: Boolean(data?.ok) && res.ok,
    status: (data?.status as CreateMinuteAccountResult["status"]) ?? undefined,
    email: (data?.email as string) ?? undefined,
    reason: (data?.reason as string) ?? undefined,
    error: (data?.error as string) ?? undefined,
    retryable: Boolean(data?.retryable),
    note: (data?.note as string) ?? undefined,
    httpStatus: res.status,
  };
}
