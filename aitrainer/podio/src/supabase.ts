/// <reference types="vite/client" />
import { createClient } from "@supabase/supabase-js";
import { EquipoMember, Recruit } from "./types";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "";
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || "";

export const supabase =
  SUPABASE_URL && SUPABASE_ANON_KEY
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

export const fetchMembersFromSupabase = async (): Promise<EquipoMember[]> => {
  if (!supabase) {
    throw new Error(
      "Faltan variables VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en .env"
    );
  }

  const { data, error } = await supabase
    .from("equipo_empowerlink")
    .select("*");

  if (error) throw error;
  return (data || []) as EquipoMember[];
};

export const fetchRecruitsFromSupabase = async (): Promise<Recruit[]> => {
  if (!supabase) {
    return [];
  }

  const { data, error } = await supabase
    .from("recruits")
    .select("id, full_name, phone_model, status, created_at, refer_id, estado, municipio");

  if (error) throw error;
  return (data || []) as Recruit[];
};
