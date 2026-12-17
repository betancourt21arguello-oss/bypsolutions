/**
 * Autoriza el MCP de FieldMotion (OAuth 2.1 + PKCE) y obtiene:
 *   FIELD_MOTION_MCP_CLIENT_ID
 *   FIELD_MOTION_MCP_REFRESH_TOKEN
 *
 * Uso:
 *   node scripts/fieldmotion-mcp-auth.mjs
 *
 * Abre la URL que imprime el script en tu navegador con sesión de owner/manager
 * de admin.fieldmotion.ai, autoriza "ByP MCP Sync" y pega en la terminal la URL
 * completa de retorno (http://127.0.0.1:8765/callback?state=...&code=...).
 *
 * Después guarda los valores en Supabase (NUNCA en el repo):
 *   supabase secrets set FIELD_MOTION_MCP_CLIENT_ID=... FIELD_MOTION_MCP_REFRESH_TOKEN=...
 */
import crypto from "node:crypto";
import readline from "node:readline";

const REGISTER_URL = "https://admin.fieldmotion.ai/mcp/register";
const TOKEN_URL = "https://admin.fieldmotion.ai/mcp/token";
const AUTHORIZE_URL = "https://admin.fieldmotion.ai/mcp/authorize";
const MCP_RESOURCE = "https://admin.fieldmotion.ai/mcp";
const REDIRECT_URI = "http://127.0.0.1:8765/callback";

const regRes = await fetch(REGISTER_URL, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    client_name: "ByP MCP Sync",
    redirect_uris: [REDIRECT_URI],
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
  }),
});
if (!regRes.ok) {
  console.error("No se pudo registrar el cliente OAuth:", regRes.status, await regRes.text());
  process.exit(1);
}
const reg = await regRes.json();

const verifier = crypto.randomBytes(32).toString("base64url");
const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
const state = crypto.randomBytes(16).toString("base64url");

const url = new URL(AUTHORIZE_URL);
url.searchParams.set("response_type", "code");
url.searchParams.set("client_id", reg.client_id);
url.searchParams.set("redirect_uri", REDIRECT_URI);
url.searchParams.set("code_challenge", challenge);
url.searchParams.set("code_challenge_method", "S256");
url.searchParams.set("state", state);
url.searchParams.set("resource", MCP_RESOURCE);

console.log("\n1) Abre esta URL en tu navegador (con la sesión de FieldMotion admin):\n");
console.log(url.href);
console.log("\n2) Autoriza la app. El navegador irá a 127.0.0.1:8765 (puede dar error de conexión).");
console.log("3) Copia la URL completa de la barra de direcciones y pégala abajo.\n");

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const callback = await new Promise((resolve) => {
  rl.question("URL de retorno: ", (answer) => {
    rl.close();
    resolve(answer.trim());
  });
});

let parsed;
try {
  parsed = new URL(callback);
} catch {
  console.error("URL inválida.");
  process.exit(1);
}
if (parsed.searchParams.get("state") !== state) {
  console.error("State no coincide. Vuelve a intentarlo.");
  process.exit(1);
}
const code = parsed.searchParams.get("code");
if (!code) {
  console.error("La URL no trae code.");
  process.exit(1);
}

const tokenRes = await fetch(TOKEN_URL, {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
  body: new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: REDIRECT_URI,
    client_id: reg.client_id,
    code_verifier: verifier,
  }),
});
const tokenText = await tokenRes.text();
if (!tokenRes.ok) {
  console.error("No se pudo canjear el code:", tokenRes.status, tokenText.slice(0, 300));
  process.exit(1);
}
const token = JSON.parse(tokenText);
if (!token.refresh_token) {
  console.error("La respuesta no trae refresh_token.");
  process.exit(1);
}

console.log("\nGuarda estos valores como secretos de Supabase (no los subas al repo):\n");
console.log(`FIELD_MOTION_MCP_CLIENT_ID=${reg.client_id}`);
console.log(`FIELD_MOTION_MCP_REFRESH_TOKEN=${token.refresh_token}`);
console.log("\nComando:");
console.log(
  `supabase secrets set FIELD_MOTION_MCP_CLIENT_ID='${reg.client_id}' FIELD_MOTION_MCP_REFRESH_TOKEN='${token.refresh_token}' FIELD_MOTION_VENDOR_ID='eb10f3d5-0971-4e34-9ef4-76f54547d65b' FIELD_MOTION_SYNC_SECRET='f6f199272838fc1a0e000e307000441a474981285a97c0b6'`
);
