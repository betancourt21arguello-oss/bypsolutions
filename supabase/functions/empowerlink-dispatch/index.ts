// Puente Supabase -> GitHub Actions.
//
// Se invoca desde el trigger de la migracion 20240101000045 cuando una fila
// entra en 'pending'. Llama a la API de GitHub para despertar el workflow
// empowerlink-registration, que corre con EMPOWERLINK_BATCH_SIZE=1.
//
// El token se lee de Supabase Vault ('github_actions_token') y nunca se
// escribe en logs ni en la respuesta.
//
// Nota de seguridad: el workflow NO recibe el row_id como input. Lee los
// pendientes desde la base, asi que un token filtrado solo permitiria provocar
// ejecuciones, nunca pasar parametros al worker.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const GITHUB_API = 'https://api.github.com';
const REPO = Deno.env.get('GITHUB_REPO') ?? 'betancourt21arguello-oss/bypsolutions';
const WORKFLOW_FILE = Deno.env.get('GITHUB_WORKFLOW_FILE') ?? 'empowerlink-registration.yml';
const EVENT_TYPE = 'empowerlink-pending';
const VAULT_SECRET = 'github_actions_token';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok');

  try {
    // ---- Autenticacion -------------------------------------------------
    // verify_jwt=false (esta funcion la invoca pg_net, que no manda JWT), asi
    // que se valida el origen de la llamada. Sin esto, cualquiera podria
    // disparar el workflow.
    const secretHeader = req.headers.get('x-webhook-secret');
    const expected = Deno.env.get('EMPOWERLINK_DISPATCH_SECRET');

    if (expected && secretHeader !== expected) {
      console.warn('empowerlink-dispatch: secreto de webhook invalido.');
      return json({ error: 'unauthorized' }, 401);
    }

    // ---- Token de GitHub desde Vault ----------------------------------
    const token = await readVaultSecret(VAULT_SECRET);
    if (!token) {
      console.error(`empowerlink-dispatch: falta el secreto '${VAULT_SECRET}' en Vault.`);
      return json({ error: 'missing_token' }, 500);
    }

    let body: { fallback?: unknown; row_id?: unknown } = {};
    try {
      const parsed = await req.json();
      if (parsed && typeof parsed === 'object') body = parsed as typeof body;
    } catch {
      // pg_cron envia un cuerpo valido; si llega vacio se trata como dispatch simple.
      body = {};
    }

    // ---- Si es el respaldo periodico, solo despacha si hay trabajo -----
    if (body.fallback === true) {
      const pending = await countPending();
      if (pending === 0) {
        console.log('empowerlink-dispatch: fallback sin pendientes, no se despacha.');
        return json({ dispatched: false, pending: 0 });
      }
      console.log(`empowerlink-dispatch: fallback con ${pending} pendiente(s).`);
    }

    // ---- Despertar el workflow -----------------------------------------
    const url = `${GITHUB_API}/repos/${REPO}/actions/workflows/${WORKFLOW_FILE}/dispatches`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Accept': 'application/vnd.github+json',
        'Authorization': `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'supabase-empowerlink-dispatch',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ event_type: EVENT_TYPE }),
    });

    if (res.status === 204) {
      console.log('empowerlink-dispatch: workflow despachado.', rowId(body));
      return json({ dispatched: true, row_id: rowId(body) });
    }

    const detail = await res.text();
    // 401/403 casi siempre es un PAT expirado o con el scope equivocado.
    if (res.status === 401 || res.status === 403) {
      console.error('empowerlink-dispatch: token rechazado por GitHub. Revisa el scope actions:write y la expiracion.');
    }
    console.error(`empowerlink-dispatch: GitHub respondio ${res.status}: ${detail.slice(0, 300)}`);
    return json({ error: 'github_error', status: res.status, detail: detail.slice(0, 300) }, 502);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('empowerlink-dispatch: fallo inesperado:', message);
    return json({ error: 'internal' }, 500);
  }
});

function rowId(body: { row_id?: unknown } | null | undefined) {
  return typeof body?.row_id === 'string' ? body.row_id : null;
}

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

// Lee el token desde Vault usando la service role key. Se cachea en memoria
// porque pg_cron la invoca cada 10 minutos.
let cachedToken: string | null = null;
let cachedAt = 0;
const TTL_MS = 5 * 60 * 1000;

function supabaseAdmin() {
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return null;
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

async function readVaultSecret(name: string) {
  if (cachedToken && Date.now() - cachedAt < TTL_MS) return cachedToken;

  const supabase = supabaseAdmin();
  if (!supabase) {
    console.error('empowerlink-dispatch: faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY.');
    return null;
  }

  const { data, error } = await supabase
    .from('vault.decrypted_secrets')
    .select('decrypted_secret')
    .eq('name', name)
    .maybeSingle();

  if (error || !data) {
    console.error(`empowerlink-dispatch: no se pudo leer '${name}' de Vault:`, error?.message ?? 'no existe');
    return null;
  }

  cachedToken = data.decrypted_secret;
  cachedAt = Date.now();
  return cachedToken;
}

// Cuenta pendientes reales para decidir si el respaldo vale la pena.
async function countPending() {
  const supabase = supabaseAdmin();
  if (!supabase) return 0;

  const { count, error } = await supabase
    .from('recruits')
    .select('id', { count: 'exact', head: true })
    .eq('empowerlink_registration_status', 'pending')
    .is('empowerlink_account_created_at', null);

  if (error) {
    console.error('empowerlink-dispatch: no se pudo contar pendientes:', error.message);
    return 0;
  }
  return count ?? 0;
}
