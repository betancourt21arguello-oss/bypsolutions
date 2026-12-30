// Token de lead de Inicia: payload JSON firmado con HMAC-SHA256 (Web Crypto).
// Formato: base64url(payload).base64url(firma). Secreto: INICIA_TOKEN_SECRET
// (variable de entorno de Supabase; nunca en el bundle publico).

const enc = new TextEncoder();

export type LeadTokenPayload = { lead_id: string; email: string; exp: number };

function b64urlEncode(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64urlDecode(s: string): Uint8Array {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function key(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export function tokenSecret(): string {
  return Deno.env.get("INICIA_TOKEN_SECRET") || "";
}

export async function signLeadToken(payload: LeadTokenPayload, secret: string): Promise<string> {
  const body = b64urlEncode(enc.encode(JSON.stringify(payload)));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await key(secret), enc.encode(body)));
  return `${body}.${b64urlEncode(sig)}`;
}

// Devuelve el payload si la firma es valida y no ha expirado; si no, null.
export async function verifyLeadToken(token: string, secret: string): Promise<LeadTokenPayload | null> {
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  try {
    const ok = await crypto.subtle.verify(
      "HMAC",
      await key(secret),
      b64urlDecode(parts[1]),
      enc.encode(parts[0]),
    );
    if (!ok) return null;
    const payload = JSON.parse(new TextDecoder().decode(b64urlDecode(parts[0]))) as LeadTokenPayload;
    if (!payload || typeof payload.lead_id !== "string" || typeof payload.email !== "string") return null;
    if (typeof payload.exp !== "number" || Date.now() / 1000 > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}
