import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL?.trim();
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export const HAS_SUPABASE = !!(SUPABASE_URL && SUPABASE_ANON_KEY);

export const supabase = HAS_SUPABASE ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : (null as any);
export { SUPABASE_ANON_KEY };

export async function uploadFileToSupabase(file: File, bucketName: string, userId: string): Promise<string> {
  const fileExt = file.name.split(".").pop();
  const fileName = `${Math.random()}.${fileExt}`;
  const filePath = `${userId}/${fileName}`;

  const { error } = await supabase.storage
    .from(bucketName)
    .upload(filePath, file);

  if (error) {
    throw error;
  }

  const { data: publicUrlData } = supabase.storage
    .from(bucketName)
    .getPublicUrl(filePath);

  return publicUrlData.publicUrl;
}

export async function sendCredentialsEmail(email: string, full_name: string, username: string, password: string): Promise<void> {
  const { error } = await supabase.functions.invoke('send-credentials', {
    body: { email, full_name, portal_username: username, portal_password: password }
  });

  if (error) {
    throw error;
  }
}

export async function resendCredentialsEmail(email: string): Promise<void> {
  const { error } = await supabase.functions.invoke('send-credentials', {
    body: { email }
  });

  if (error) {
    throw error;
  }
}

export async function signUp(email: string, password: string) {
  const { data, error } = await supabase.auth.signUp({ email, password });
  return { data, error };
}

export async function signIn(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  return { data, error };
}

export async function getSession() {
  const { data, error } = await supabase.auth.getSession();
  return { session: data.session, error };
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  return { error };
}
