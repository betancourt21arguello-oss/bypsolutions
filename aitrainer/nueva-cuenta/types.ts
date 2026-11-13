import type { CedulaNacionalidad } from "../apply/types";

export type { CedulaNacionalidad };

export interface FormState {
  step0_cedula_nacionalidad: CedulaNacionalidad;
  step0_cedula: string;
  step1_email: string;
  ip_address: string;
  user_agent: string;
}

export const emptyForm = (): FormState => ({
  step0_cedula_nacionalidad: "V",
  step0_cedula: "",
  step1_email: "",
  ip_address: "",
  user_agent: "",
});

export interface Tier2Status {
  ok: boolean;
  reason?: string;
  status?: string;
  id?: string;
  token?: string;
}
