import { supabase } from "./supabase";

export interface RecruiterPayload {
  full_name: string;
  email: string;
  phone?: string;
  id_number?: string;
  team_capacity?: number;
  role?: string;
  address?: string;
  payment_info?: Record<string, any> | null;
  agreement_accepted?: boolean;
  signature_url?: string | null;
  agreement_text_version?: string;
  [key: string]: any;
}

export interface SubmitResult {
  ok: boolean;
  id?: string;
  error?: string;
}

export async function submitRecruiter(
  payload: RecruiterPayload
): Promise<SubmitResult> {
  if (!supabase) {
    return { ok: false, error: "Supabase no está configurado." };
  }

  const id = crypto.randomUUID();
  const record = {
    id,
    full_name: payload.full_name,
    email: payload.email,
    phone: payload.phone ?? null,
    id_number: payload.id_number ?? null,
    team_capacity: payload.team_capacity ?? 20,
    role: payload.role ?? "recruiter",
    address: payload.address ?? null,
    payment_info: payload.payment_info ?? null,
    agreement_accepted: payload.agreement_accepted ?? true,
    signature_url: payload.signature_url ?? null,
    agreement_text_version: payload.agreement_text_version ?? "2026-08",
    created_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from("recruiters")
    .insert(record)
    .select("*")
    .single();

  if (error) {
    return { ok: false, error: error.message };
  }

  return { ok: true, id: data?.id ?? id };
}
