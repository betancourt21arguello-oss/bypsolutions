import { supabase } from "./supabase";

export interface RecruiterPayload {
  full_name: string;
  email: string;
  password: string;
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

  // 1. Create the Supabase Auth user first
  const { data: authData, error: authError } = await supabase.auth.signUp({
    email: payload.email,
    password: payload.password,
    options: {
      data: {
        full_name: payload.full_name,
        role: payload.role ?? "recruiter",
      },
    },
  });

  if (authError) {
    return { ok: false, error: authError.message };
  }

  if (!authData.user) {
    return { ok: false, error: "No se pudo crear el usuario." };
  }

  const userId = authData.user.id;

  // 2. Insert the recruiter profile using the auth user's ID
  const record = {
    id: userId,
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

  const { error: insertError } = await supabase
    .from("recruiters")
    .insert(record);

  if (insertError) {
    return { ok: false, error: insertError.message };
  }

  // 3. Save the contract/signature if provided
  if (payload.signature_url) {
    await supabase.from("contracts").insert({
      recruiter_id: userId,
      signature_url: payload.signature_url,
      ip_address: null,
    });
  }

  // The user is now automatically logged in after signUp
  return { ok: true, id: userId };
}