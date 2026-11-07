import { NextResponse } from "next/server";
import {
  insertAitrainerLead,
  isSupabaseConfigured,
  type AitrainerRow,
} from "@/lib/supabase-server";

export const dynamic = "force-static";
export const revalidate = 0;

const WHATSAPP_RE = /^\+?[0-9]{10,15}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ID_NUMBER_RE = /^(V|E)\d{6,7}$/;

function txt(v: unknown, max = 500): string | null {
  const s = String(v ?? "").trim().slice(0, max);
  return s.length > 0 ? s : null;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const ownerName = String(body?.ownerName ?? "").trim();
    const email = String(body?.email ?? "").trim().toLowerCase();
    const businessName = String(body?.businessName ?? "").trim();
    const rif = String(body?.rif ?? "").trim();
    const address = String(body?.address ?? "").trim();
    const motivation = String(body?.motivation ?? "").trim();
    const situation = String(body?.situation ?? "").trim();
    const sector = String(body?.sector ?? "").trim();
    const activities = Array.isArray(body?.activities) ? body.activities : [];
    const workerCount = Number(body?.workerCount ?? 0);
    const hoursPerWorker = Number(body?.hoursPerWorker ?? 0);
    const estimatedHours = Math.round(workerCount * hoursPerWorker);
    const estimatedRevenue = estimatedHours * 3;
    const hasVolume = body?.hasVolume ?? estimatedHours >= 100;
    const guaranteesVoluntary = body?.guaranteesVoluntary ?? false;
    const guaranteesAuthenticity = body?.guaranteesAuthenticity ?? false;
    const fitScore = Number(body?.fitScore ?? 0);
    const qualified = body?.qualified ?? false;
    const status = String(body?.status ?? "waitlist");
    const failReason = body?.failReason ?? null;
    const referrer = body?.referrer ?? null;

    const idNumberRaw = String(body?.idNumber ?? "").trim();
    const idNumber = ID_NUMBER_RE.test(idNumberRaw) ? idNumberRaw : null;

    if (ownerName.length < 3) {
      return NextResponse.json({ ok: false, error: "Nombre inválido" }, { status: 400 });
    }
    if (businessName.length < 2) {
      return NextResponse.json({ ok: false, error: "Negocio inválido" }, { status: 400 });
    }
    if (!EMAIL_RE.test(email) || email.length > 200) {
      return NextResponse.json({ ok: false, error: "Correo electrónico inválido" }, { status: 400 });
    }
    if (!idNumber) {
      return NextResponse.json({ ok: false, error: "Cédula inválida" }, { status: 400 });
    }

    const row: AitrainerRow = {
      owner_name: ownerName,
      email,
      business_name: businessName,
      rif,
      address,
      motivation,
      situation,
      sector,
      activities,
      worker_count: workerCount,
      hours_per_worker: hoursPerWorker,
      estimated_hours: estimatedHours,
      estimated_revenue: estimatedRevenue,
      has_volume: Boolean(hasVolume),
      guarantees_voluntary: Boolean(guaranteesVoluntary),
      guarantees_authenticity: Boolean(guaranteesAuthenticity),
      fit_score: fitScore,
      qualified,
      status,
      fail_reason: failReason,
      phone: txt(body?.phone, 40),
      call_day: txt(body?.callDay, 40),
      call_window: txt(body?.callWindow, 40),
      answers: {
        ownerName,
        email,
        businessName,
        rif,
        address,
        motivation,
        situation,
        sector,
        activities,
        workerCount,
        hoursPerWorker,
        estimatedHours,
        estimatedRevenue,
        hasVolume: Boolean(hasVolume),
        guaranteesVoluntary: Boolean(guaranteesVoluntary),
        guaranteesAuthenticity: Boolean(guaranteesAuthenticity),
        fitScore,
        qualified,
        status,
        failReason,
        referrer,
        idNumber,
      },
      origen: "quiz-aitrainer",
    };

    const sb = await insertAitrainerLead(row);
    if (!sb.ok && !sb.skipped) {
      console.error("[gana-con-ia] Supabase insert falló:", sb.error);
    } else if (!sb.ok && sb.skipped) {
      console.warn("[gana-con-ia] Supabase omitido:", sb.reason);
    }

    return NextResponse.json({
      ok: true,
      id: sb.ok ? sb.id : null,
      synced: sb.ok,
      supabaseConfigured: isSupabaseConfigured(),
    });
  } catch (error) {
    console.error("Error guardando lead gana-con-ia:", error);
    return NextResponse.json({ ok: false, error: "Error interno" }, { status: 500 });
  }
}
