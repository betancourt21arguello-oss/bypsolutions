// Client-side persistence for quiz leads.
//
// The gana-con-ia app is exported as a static Next.js site (output: "export")
// and deployed to Cloudflare Pages, so there is no server API to receive the
// lead. We insert directly into the Supabase `leads_empresas_ia` table using
// the public anon key. Insertion is best-effort: the quiz result is computed
// client-side and shown regardless.

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export type LeadPayload = {
  ownerName: string;
  email: string;
  businessName: string;
  rif: string;
  address: string;
  motivation: string;
  situation: string;
  sector: string;
  activities: string[];
  workerCount: number;
  hoursPerWorker: number;
  estimatedHours: number;
  estimatedRevenue: number;
  hasVolume: boolean;
  guaranteesVoluntary: boolean;
  guaranteesAuthenticity: boolean;
  fitScore: number;
  qualified: boolean;
  status: string;
  failReason: string | null;
  referrer: string | null;
  // { method: "binance", binanceId } | { method: "erc20", wallet } | {}
  pago: Record<string, string>;
};

export async function persistLead(payload: LeadPayload): Promise<void> {
  if (!supabaseUrl || !supabaseAnonKey) {
    console.warn("[gana-con-ia] Supabase env vars missing; lead not saved.");
    return;
  }

  const row = {
    owner_name: payload.ownerName,
    email: payload.email,
    business_name: payload.businessName,
    rif: payload.rif,
    address: payload.address,
    motivation: payload.motivation,
    situation: payload.situation,
    sector: payload.sector,
    activities: payload.activities,
    worker_count: payload.workerCount,
    hours_per_worker: payload.hoursPerWorker,
    estimated_hours: payload.estimatedHours,
    estimated_revenue: payload.estimatedRevenue,
    has_volume: payload.hasVolume,
    guarantees_voluntary: payload.guaranteesVoluntary,
    guarantees_authenticity: payload.guaranteesAuthenticity,
    fit_score: payload.fitScore,
    qualified: payload.qualified,
    status: payload.status,
    fail_reason: payload.failReason,
    referrer: payload.referrer || null,
    pago: payload.pago ?? {},
    answers: payload,
  };

  const response = await fetch(`${supabaseUrl}/rest/v1/leads_empresas_ia`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: supabaseAnonKey,
      Authorization: `Bearer ${supabaseAnonKey}`,
      Prefer: "return=minimal",
    },
    body: JSON.stringify(row),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(
      `Supabase leads insert failed (${response.status}): ${text.slice(0, 300)}`,
    );
  }
}