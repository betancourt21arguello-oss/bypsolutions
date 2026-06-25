import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "https://gqairkxdsezjodrlvsue.supabase.co";
const SUPABASE_ANON = import.meta.env.VITE_SUPABASE_ANON || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxYWlya3hkc2V6am9kcmx2c3VlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE4OTcwOTEsImV4cCI6MjA5NzQ3MzA5MX0.UwQloCJ3-hcpGKLleADk5HDYfHJs3efEL6ItJfdPdsk";

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON);

export async function uploadFileToSupabase(file: File, bucketName: string): Promise<string> {
  const fileExt = file.name.split(".").pop();
  const fileName = `${Math.random()}.${fileExt}`;
  const filePath = fileName;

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