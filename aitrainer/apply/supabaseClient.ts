import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const HAS_SUPABASE = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = HAS_SUPABASE
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

export async function uploadFileToSupabase(
  bucket: string,
  path: string,
  file: File
): Promise<string> {
  if (!supabase) throw new Error("Supabase not configured");
  const { data, error } = await supabase.storage.from(bucket).upload(path, file, {
    cacheControl: "3600",
    upsert: true,
  });
  if (error) throw error;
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
  // Login inmediato tras crear la cuenta
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (signInError) {
    // La cuenta se creó pero el login falló (ej: confirmación de email requerida).
    // Continuamos igual para no bloquear al candidato.
    return { userId: data.user?.id };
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
    const path = `applications/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
    devicePhotoUrl = await uploadFileToSupabase("applications", path, files.devicePhoto);
  }

  if (files?.signatureBlob) {
    const path = `signatures/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.png`;
    signatureUrl = await uploadFileToSupabase("signatures", path, files.signatureBlob as File);
  }

  const record = {
    ...payload,
    device_photo_url: devicePhotoUrl,
    signature_url: signatureUrl,
  };

  const { data, error } = await supabase
    .from("recruits")
    .insert(record)
    .select("id")
    .single();

  if (error) throw error;
  return data.id;
}

export function calculateIntegrityScore(
  responses: Record<number, number>,
  durationSeconds: number
): { score: number; passed: boolean; flags: string[] } {
  const flags: string[] = [];

  if (durationSeconds < 35) {
    flags.push("duration_too_short");
  }

  const attentionCheck = responses[6];
  if (attentionCheck !== 2) {
    flags.push("attention_check_failed");
  }

  const redFlagQuestions = [1, 3, 5, 7];
  for (const q of redFlagQuestions) {
    if (responses[q] === 4 || responses[q] === 5) {
      flags.push(`red_flag_q${q}`);
    }
  }

  if (flags.length > 0 && (flags.includes("duration_too_short") || flags.includes("attention_check_failed") || flags.some(f => f.startsWith("red_flag")))) {
    return { score: 0, passed: false, flags };
  }

  const positiveQuestions = [2, 6, 9];
  const negativeQuestions = [1, 3, 4, 5, 7, 8, 10];

  let total = 0;

  for (const q of positiveQuestions) {
    const val = responses[q];
    if (val >= 1 && val <= 5) total += val;
  }

  for (const q of negativeQuestions) {
    const val = responses[q];
    if (val >= 1 && val <= 5) total += (6 - val);
  }

  const passed = total >= 38;
  return { score: total, passed, flags };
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
    "Samsung Galaxy S22",
    "Samsung Galaxy S23",
    "Samsung Galaxy S24",
    "Google Pixel 6",
    "Google Pixel 7",
    "Google Pixel 8",
  ];
  const normalized = model.trim();
  if (allowed.some(m => normalized.toLowerCase().includes(m.toLowerCase()))) {
    return "valid";
  }
  return "invalid";
}

export function readExifData(file: File): Promise<{ model?: string; make?: string }> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = function (e) {
      try {
        const view = new DataView(e.target?.result as ArrayBuffer);
        if (view.getUint16(0, false) !== 0xFFD8) {
          resolve({});
          return;
        }
        const length = view.byteLength;
        let offset = 2;
        while (offset < length) {
          if (view.getUint16(offset + 2, false) <= 8) break;
          offset += 2 + view.getUint16(offset + 2, false);
        }
        if (offset + 2 > length) { resolve({}); return; }
        const markers = view.getUint16(offset, false);
        offset += 2;
        while (offset < length) {
          const marker = view.getUint16(offset, false);
          if (marker === 0xFFE1) {
            if (view.getUint32(offset + 4, false) !== 0x45786966) { resolve({}); return; }
            const tiffOffset = offset + 10;
            const little = view.getUint16(tiffOffset, false) === 0x4949;
            const ifdOffset = view.getUint32(tiffOffset + 4, little);
            const entries = view.getUint16(tiffOffset + ifdOffset, little);
            let model: string | undefined;
            let make: string | undefined;
            for (let i = 0; i < entries; i++) {
              const entryOffset = tiffOffset + ifdOffset + 2 + (i * 12);
              const tag = view.getUint16(entryOffset, little);
              const type = view.getUint16(entryOffset + 2, little);
              const count = view.getUint32(entryOffset + 4, little);
              const valueOffset = count > 2 ? view.getUint32(entryOffset + 8, little) + tiffOffset : entryOffset + 8;
              if (tag === 0x0110 && type === 2) {
                model = readString(view, valueOffset, count);
              } else if (tag === 0x010F && type === 2) {
                make = readString(view, valueOffset, count);
              }
            }
            resolve({ model, make });
            return;
          } else if ((marker & 0xFF00) !== 0xFF00) {
            break;
          } else {
            offset += 2 + view.getUint16(offset + 2, false);
          }
        }
        resolve({});
      } catch {
        resolve({});
      }
    };
    reader.onerror = () => resolve({});
    reader.readAsArrayBuffer(file.slice(0, 65536));
  });
}

function readString(view: DataView, offset: number, count: number): string {
  let s = "";
  for (let i = 0; i < count - 1; i++) {
    s += String.fromCharCode(view.getUint8(offset + i));
  }
  return s.trim();
}

export function checkConnectionType(type: string): boolean {
  if (!type) return false;
  const normalized = type.toLowerCase();
  return normalized.includes("fibra") && normalized.includes("óptica");
}

export async function saveDigitalSignature(blob: Blob): Promise<string> {
  const file = new File([blob], `signature_${Date.now()}.png`, { type: "image/png" });
  const path = `signatures/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.png`;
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
