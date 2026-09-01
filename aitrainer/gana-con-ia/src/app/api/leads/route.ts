import { db } from "@/db";
import { leads } from "@/db/schema";
import { getSector } from "@/lib/catalog";
import { scoreLead, type Situation } from "@/lib/scoring";
import { desc } from "drizzle-orm";

export const dynamic = "force-dynamic";

const SITUATIONS = new Set(["idle", "saturated", "unsure"]);

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function clampInt(value: unknown, min: number, max: number, fallback: number) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(parsed)));
}

export async function GET() {
  const rows = await db.select().from(leads).orderBy(desc(leads.createdAt));
  return Response.json({ leads: rows });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Solicitud inválida" }, { status: 400 });
  }

  const payload = body as Record<string, unknown>;
  const ownerName = String(payload.ownerName ?? "").trim();
  const email = String(payload.email ?? "").trim().toLowerCase();
  const businessName = String(payload.businessName ?? "").trim();
  const rif = String(payload.rif ?? "").trim();
  const businessAddress = String(payload.businessAddress ?? "").trim();
  const motivation = String(payload.motivation ?? "").trim();
  const situation = String(payload.situation ?? "");
  const sector = String(payload.sector ?? "");
  const activities = Array.isArray(payload.activities)
    ? payload.activities.map((item) => String(item)).filter(Boolean)
    : [];
  const workers = clampInt(payload.workers, 1, 500, 1);
  const hoursPerWorker = clampInt(payload.hoursPerWorker, 0, 300, 0);
  const voluntaryCommitment = payload.voluntaryCommitment === true;
  const guaranteesAuthenticity = payload.guaranteesAuthenticity === true;

  if (ownerName.length < 2) {
    return Response.json({ error: "Ingrese el nombre del propietario" }, { status: 400 });
  }
  if (!isValidEmail(email)) {
    return Response.json({ error: "Ingrese un correo válido" }, { status: 400 });
  }
  if (businessName.length < 2) {
    return Response.json({ error: "Ingrese el nombre comercial del negocio" }, { status: 400 });
  }
  if (rif.length < 2) {
    return Response.json({ error: "Ingrese el RIF comercial del negocio" }, { status: 400 });
  }
  if (businessAddress.length < 5) {
    return Response.json({ error: "Ingrese la dirección del negocio" }, { status: 400 });
  }
  if (motivation.length < 10) {
    return Response.json({ error: "Cuéntenos qué le motiva a postular con nosotros (mínimo 10 caracteres)" }, { status: 400 });
  }
  if (!SITUATIONS.has(situation)) {
    return Response.json({ error: "Seleccione una situación válida" }, { status: 400 });
  }
  const sectorInfo = getSector(sector);
  if (!sectorInfo) {
    return Response.json({ error: "Seleccione un sector válido" }, { status: 400 });
  }

  const validActivityIds = new Set(sectorInfo.activities.map((item) => item.id));
  const cleanActivities = activities.filter((id) => validActivityIds.has(id));

  const score = scoreLead({
    situation: situation as Situation,
    sector,
    activities: cleanActivities,
    workers,
    hoursPerWorker,
    voluntaryCommitment,
    guaranteesAuthenticity,
  });

  const [lead] = await db
    .insert(leads)
    .values({
      ownerName,
      email,
      businessName,
      rif,
      businessAddress,
      motivation,
      situation,
      sector,
      activities: cleanActivities,
      workers,
      hoursPerWorker,
      totalHours: score.totalHours,
      estimatedMonthlyUsd: score.estimatedMonthlyUsd,
      hasVolume: score.hasVolume,
      voluntaryCommitment,
      guaranteesAuthenticity,
      fitScore: score.fitScore,
      qualified: score.qualified,
      status: score.status,
      failReason: score.failReason,
    })
    .returning();

  return Response.json({
    id: lead.id,
    qualified: score.qualified,
    fitScore: score.fitScore,
    status: score.status,
    failReason: score.failReason,
    criteria: score.criteria,
    totalHours: score.totalHours,
    estimatedMonthlyUsd: score.estimatedMonthlyUsd,
    ownerName: lead.ownerName,
    businessName: lead.businessName,
    rif: lead.rif,
    email: lead.email,
    sector: sectorInfo.name,
    sectorId: sector,
  });
}
