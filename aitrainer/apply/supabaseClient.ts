import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const HAS_SUPABASE = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = HAS_SUPABASE
  ? createClient(supabaseUrl as string, supabaseAnonKey as string)
  : null;

export async function uploadFileToSupabase(
  bucket: string,
  path: string,
  file: File
): Promise<string> {
  if (!supabase) throw new Error("Supabase not configured");
  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    cacheControl: "3600",
    upsert: true,
  });
  if (error) {
    const detail =
      (error as any).message ||
      (error as any).error_description ||
      JSON.stringify(error);
    throw new Error(`Upload a bucket "${bucket}" falló (${error.status ?? "?"}): ${detail}`);
  }
  const { data: pub } = supabase.storage.from(bucket).getPublicUrl(path);
  return pub.publicUrl;
}

export async function signIn(
  email: string,
  password: string
): Promise<{ data: any; error: any }> {
  if (!supabase) throw new Error("Supabase not configured");
  return supabase.auth.signInWithPassword({ email, password });
}

export async function getSession(): Promise<{ data: any; error: any }> {
  if (!supabase) throw new Error("Supabase not configured");
  return supabase.auth.getSession();
}

export async function registerUser(
  email: string,
  password: string
): Promise<{ userId?: string; error?: string }> {
  if (!supabase) return { error: "Supabase not configured" };
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) {
    if (error.message?.toLowerCase().includes("already registered")) {
      return { error: "already_exists" };
    }
    return { error: error.message };
  }
  return { userId: data.user?.id };
}

export async function registerAndLogin(
  email: string,
  password: string
): Promise<{ userId?: string; error?: string }> {
  if (!supabase) return { error: "Supabase not configured" };
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) {
    if (error.message?.toLowerCase().includes("already registered")) {
      return { error: "already_exists" };
    }
    return { error: error.message };
  }
  // Cuando la confirmación de email está desactivada, signUp ya inicia la
  // sesión y devuelve data.session. En ese caso NO hace falta volver a loguear.
  if (data.session) {
    return { userId: data.user?.id };
  }
  // Fallback: login explícito si signUp no inició sesión automáticamente.
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (signInError) {
    // La cuenta existe pero no pudimos iniciar sesión (ej: confirmación de
    // email requerida o inicio por contraseña desactivado en Supabase).
    // Devolvemos el error real en lugar de continuar como si fuera anónimo.
    return { error: signInError.message };
  }
  return { userId: data.user?.id };
}

export async function saveUserProfile(profile: Record<string, any>) {
  if (!supabase) throw new Error("Supabase not configured");
  const { error } = await supabase
    .from("profiles")
    .upsert(profile, { onConflict: "id" });
  if (error) throw error;
}

export async function saveApplication(
  payload: Record<string, any>,
  files?: { devicePhoto?: File; signatureBlob?: Blob }
): Promise<string> {
  if (!supabase) throw new Error("Supabase not configured");

  let devicePhotoUrl = payload.device_photo_url || null;
  let signatureUrl = payload.signature_url || null;

  if (files?.devicePhoto) {
    const ext = files.devicePhoto.name.split(".").pop() || "jpg";
    const path = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
    devicePhotoUrl = await uploadFileToSupabase("applications", path, files.devicePhoto);
  }

  if (files?.signatureBlob) {
    const path = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.png`;
    signatureUrl = await uploadFileToSupabase("signatures", path, files.signatureBlob as File);
  }

  const record = {
    ...payload,
    device_photo_url: devicePhotoUrl,
    signature_url: signatureUrl,
  };

  // Usamos el RPC SECURITY DEFINER `submit_application` en lugar de un INSERT
  // directo: el formulario navega como rol "anon" y RLS bloquearía el INSERT
  // en recruits. El RPC se ejecuta como owner de la tabla y no pasa por RLS.
  const { data, error } = await supabase.rpc("submit_application", {
    p_data: record,
  });

  if (error) throw error;
  if (!data) {
    throw new Error("El RPC submit_application no devolvió un id de registro.");
  }
  return data as string;
}

export interface RegistrationStatus {
  status: string;
  accountCreatedAt: string | null;
  emailSentAt: string | null;
}

/**
 * Marca la cuenta de EmpowerLink como creada.
 *
 * A diferencia de antes, NO hay worker que lo haga por nosotros: lo llama el
 * navegador cuando el bridge del proxy confirma que registro.html cerro con
 * exito. El RPC es idempotente, asi que recargar la pagina y reenviar el
 * evento no duplica nada.
 *
 * @param id  id de la solicitud (el que devolvio submit_application)
 * @param emailSent  si el portal aviso que se envio el correo de confirmacion
 */
export async function markEmpowerlinkAccountCreated(
  id: string,
  emailSent: boolean
): Promise<{ accountCreatedAt: string | null; emailSentAt: string | null }> {
  if (!supabase) throw new Error("Supabase not configured");

  const { data, error } = await supabase.rpc("mark_empowerlink_account_created", {
    p_id: id,
    p_email_sent: emailSent,
  });

  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return {
    accountCreatedAt: row?.account_created_at ?? null,
    emailSentAt: row?.email_sent_at ?? null,
  };
}

/**
 * @deprecated El registro ya no lo crea un worker en segundo plano, asi que
 * no hay nada que sondear. Se mantiene porque el panel de recruiters puede
 * seguir leyendo el estado; el formulario de apply ya no lo usa.
 */
export async function getRegistrationStatus(id: string): Promise<RegistrationStatus | null> {
  if (!supabase) throw new Error("Supabase not configured");
  const { data, error } = await supabase.rpc("get_empowerlink_registration_status", {
    p_id: id,
  });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return null;
  return {
    status: String(row.registration_status || "pending"),
    accountCreatedAt: row.account_created_at || null,
    emailSentAt: row.email_sent_at || null,
  };
}

export function validateDeviceModel(model: string): "valid" | "invalid" | "unknown" {
  if (!model) return "unknown";
  const allowed = [
    "iPhone 12",
    "iPhone 13",
    "iPhone 14",
    "iPhone 15",
    "iPhone 15 Pro",
    "iPhone 15 Pro Max",
    "iPhone 16",
    "iPhone 16 Pro",
    "iPhone 16 Pro Max",
    "iPhone 17",
    "iPhone 17 Pro",
    "iPhone 17 Pro Max",
    "Samsung Galaxy S22",
    "Samsung Galaxy S23",
    "Samsung Galaxy S24",
    "Samsung Galaxy S25",
    "Google Pixel 6",
    "Google Pixel 7",
    "Google Pixel 8",
    "Google Pixel 9",
  ];
  const normalized = model.trim();
  if (allowed.some(m => normalized.toLowerCase().includes(m.toLowerCase()))) {
    return "valid";
  }
  return "invalid";
}

export function checkConnectionType(type: string): boolean {
  if (!type) return false;
  const normalized = type.toLowerCase();
  return normalized.includes("fibra") && normalized.includes("óptica");
}

export async function saveDigitalSignature(blob: Blob): Promise<string> {
  const file = new File([blob], `signature_${Date.now()}.png`, { type: "image/png" });
  const path = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.png`;
  return uploadFileToSupabase("signatures", path, file);
}

export async function updateApplicationStatus(
  id: string,
  status: string,
  reason?: string
) {
  if (!supabase) throw new Error("Supabase not configured");
  const { error } = await supabase
    .from("recruits")
    .update({ status, rejection_reason: reason || null })
    .eq("id", id);
  if (error) throw error;
}
