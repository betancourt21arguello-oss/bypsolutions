import { createClient } from "@supabase/supabase-js";
import type { Tier2Status } from "./types";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const HAS_SUPABASE = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = HAS_SUPABASE
  ? createClient(supabaseUrl as string, supabaseAnonKey as string)
  : null;

export interface Tier2StartResult {
  ok: boolean;
  reason?: string;
  resume?: boolean;
  status?: string;
  id?: string;
  token?: string;
  progress_step?: number | null;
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
