import { createClient } from "@supabase/supabase-js";
import type { Tier2Status } from "./types";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const HAS_SUPABASE = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = HAS_SUPABASE
  ? createClient(supabaseUrl as string, supabaseAnonKey as string)
  : null;

const BUCKET = "tier2_documents";

/** Sube un archivo al bucket privado. Nunca `upsert` (ver apply/supabaseClient). */
export async function uploadTier2File(
  path: string,
  bytes: Uint8Array,
  contentType: string
): Promise<string> {
  if (!supabase) throw new Error("Supabase not configured");
  const limpio = bytes.slice().buffer as ArrayBuffer;
  const file = new File([limpio], path.split("/").pop() || "archivo", { type: contentType });
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    cacheControl: "3600",
    upsert: false,
  });
  if (error) {
    const detail =
      (error as any).message || (error as any).error_description || JSON.stringify(error);
    throw new Error(`Upload a "${BUCKET}" falló (${error.status ?? "?"}): ${detail}`);
  }
  return path;
}

export async function sha256Hex(texto: string): Promise<string | null> {
  const subtle = typeof crypto !== "undefined" ? crypto.subtle : undefined;
  if (!subtle) return null;
  try {
    const buf = await subtle.digest("SHA-256", new TextEncoder().encode(texto));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return null;
  }
}

// ============================================================
// RPCs
// ============================================================

export interface Tier2StartResult {
  ok: boolean;
  reason?: string;
  resume?: boolean;
  status?: string;
  id?: string;
  token?: string;
  progress_step?: number | null;
}

export async function tier2LookupByCedula(idNumber: string): Promise<{
  ok: boolean;
  found: boolean;
  status?: string;
  headmount_propio?: boolean;
}> {
  if (!supabase) return { ok: false, found: false };
  const { data, error } = await supabase.rpc("tier2_lookup_by_cedula", {
    p_id_number: idNumber,
  });
  if (error) throw error;
  return (data as any) ?? { ok: false, found: false };
}

export async function tier2Start(args: {
  idNumber: string;
  email: string;
  recruiterId: string | null;
  reclutadorAlias: string;
  supervisor: string;
}): Promise<Tier2StartResult> {
  if (!supabase) return { ok: false, reason: "sin_supabase" };
  const { data, error } = await supabase.rpc("tier2_start", {
    p_id_number: args.idNumber,
    p_email: args.email,
    p_recruiter_id: args.recruiterId,
    p_reclutador_alias: args.reclutadorAlias || null,
    p_supervisor: args.supervisor || null,
  });
  if (error) throw error;
  return (data as Tier2StartResult) ?? { ok: false, reason: "unknown" };
}

export async function tier2Update(
  id: string,
  token: string,
  data: Record<string, unknown>
): Promise<{ ok: boolean; reason?: string }> {
  if (!supabase) return { ok: false, reason: "sin_supabase" };
  const { data: res, error } = await supabase.rpc("tier2_update", {
    p_id: id,
    p_token: token,
    p_data: data,
  });
  if (error) throw error;
  return (res as { ok: boolean; reason?: string }) ?? { ok: false };
}

export async function tier2SignDocument(args: {
  id: string;
  token: string;
  document: "comodato" | "acuerdo";
  pdfPath: string | null;
  signaturePath: string;
  version: string;
  sha256: string | null;
}): Promise<{ ok: boolean; reason?: string }> {
  if (!supabase) return { ok: false, reason: "sin_supabase" };
  const { data, error } = await supabase.rpc("tier2_sign_document", {
    p_id: args.id,
    p_token: args.token,
    p_document: args.document,
    p_pdf_path: args.pdfPath,
    p_signature_path: args.signaturePath,
    p_version: args.version,
    p_sha256: args.sha256,
  });
  if (error) throw error;
  return (data as { ok: boolean; reason?: string }) ?? { ok: false };
}

export async function tier2Finalize(
  id: string,
  token: string
): Promise<{ ok: boolean; reason?: string; already?: boolean }> {
  if (!supabase) return { ok: false, reason: "sin_supabase" };
  const { data, error } = await supabase.rpc("tier2_finalize", {
    p_id: id,
    p_token: token,
  });
  if (error) throw error;
  return (data as { ok: boolean; reason?: string; already?: boolean }) ?? { ok: false };
}

export async function tier2Status(id: string, token: string): Promise<Tier2Status> {
  if (!supabase) return { ok: false, reason: "sin_supabase" };
  const { data, error } = await supabase.rpc("tier2_status", {
    p_id: id,
    p_token: token,
  });
  if (error) throw error;
  return (data as Tier2Status) ?? { ok: false, reason: "unknown" };
}

// ============================================================
// Edge Function tier2-partner
// ============================================================

export interface PartnerResult {
  ok: boolean;
  reason?: string;
  status?: string;
  retryable?: boolean;
  found?: boolean;
}

async function invokePartner(body: Record<string, unknown>): Promise<PartnerResult> {
  if (!supabase) return { ok: false, reason: "sin_supabase", retryable: true };
  try {
    const { data, error } = await supabase.functions.invoke("tier2-partner", { body });
    if (error) {
      console.warn("tier2-partner invoke:", error.message);
      return { ok: false, reason: "upstream_unavailable", retryable: true };
    }
    return (data as PartnerResult) ?? { ok: false, reason: "upstream_unavailable", retryable: true };
  } catch (e) {
    console.warn("tier2-partner no disponible:", e);
    return { ok: false, reason: "upstream_unavailable", retryable: true };
  }
}

export function checkRoster(applicationId: string, token: string) {
  return invokePartner({ action: "check", application_id: applicationId, token });
}

export function triggerApproval(applicationId: string, token: string) {
  return invokePartner({ action: "trigger_approval", application_id: applicationId, token });
}
