import { db } from "@/db";
import { leads } from "@/db/schema";
import { getSector } from "@/lib/catalog";
import { MOTIVATIONS } from "@/lib/quiz-content";
import { scoreLead, type Situation } from "@/lib/scoring";
import { desc } from "drizzle-orm";

export const dynamic = "force-dynamic";

const SITUATIONS = new Set(["idle", "saturated", "unsure"]);
const MOTIVATION_IDS = new Set(MOTIVATIONS.map((item) => item.id));

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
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
  const rif = String(payload.rif ?? "").trim().toUpperCase();
  const address = String(payload.address ?? "").trim();
  const motivation = String(payload.motivation ?? "").trim();
  const situation = String(payload.situation ?? "");
  const sector = String(payload.sector ?? "");
  const activities = Array.isArray(payload.activities)
    ? payload.activities.map((item) => String(item)).filter(Boolean)
    : [];
  const workerCount = Number(payload.workerCount);
  const hoursPerWorker = Number(payload.hoursPerWorker);
  const guaranteesVoluntary = payload.guaranteesVoluntary === true;
  const guaranteesAuthenticity = payload.guaranteesAuthenticity === true;

  if (ownerName.length < 3) {
    return Response.json({ error: "Ingresa el nombre completo del propietario" }, { status: 400 });
  }
  if (businessName.length < 2) {
    return Response.json({ error: "Ingresa el nombre comercial del negocio" }, { status: 400 });
  }
  if (rif.length < 5) {
    return Response.json({ error: "Ingresa un RIF comercial válido" }, { status: 400 });
  }
  if (address.length < 8) {
    return Response.json({ error: "Ingresa la dirección del negocio" }, { status: 400 });
  }
  if (!isValidEmail(email)) {
    return Response.json({ error: "Ingresa un correo válido" }, { status: 400 });
  }
  if (!MOTIVATION_IDS.has(motivation as (typeof MOTIVATIONS)[number]["id"])) {
    return Response.json({ error: "Selecciona qué te motiva a postular" }, { status: 400 });
  }
  if (!SITUATIONS.has(situation)) {
    return Response.json({ error: "Selecciona una situación válida" }, { status: 400 });
  }
  if (!getSector(sector)) {
    return Response.json({ error: "Selecciona un sector válido" }, { status: 400 });
  }
  if (!Number.isFinite(workerCount) || workerCount < 1) {
    return Response.json({ error: "Indica cuántas personas realizan las tareas" }, { status: 400 });
  }
  if (!Number.isFinite(hoursPerWorker) || hoursPerWorker < 1) {
    return Response.json({ error: "Indica las horas mensuales por persona" }, { status: 400 });
  }

  const estimatedHours = Math.round(workerCount * hoursPerWorker);
  const estimatedRevenue = estimatedHours * 3;

  const score = scoreLead({
    situation: situation as Situation,
    sector,
    activities,
    estimatedHours,
    guaranteesVoluntary,
    guaranteesAuthenticity,
  });

  const answers = {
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
    hasVolume: score.hasVolume,
    guaranteesVoluntary,
    guaranteesAuthenticity,
    fitScore: score.fitScore,
    qualified: score.qualified,
    status: score.status,
    failReason: score.failReason,
  };

  const [lead] = await db
    .insert(leads)
    .values({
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
      hasVolume: score.hasVolume,
      guaranteesVoluntary,
      guaranteesAuthenticity,
      fitScore: score.fitScore,
      qualified: score.qualified,
      status: score.status,
      failReason: score.failReason,
      answers,
    })
    .returning();

  const sectorInfo = getSector(sector);
  const motivationLabel =
    MOTIVATIONS.find((item) => item.id === motivation)?.label ?? motivation;

  return Response.json({
    id: lead.id,
    qualified: score.qualified,
    fitScore: score.fitScore,
    status: score.status,
    failReason: score.failReason,
    ownerName: lead.ownerName,
    businessName: lead.businessName,
    sector: sectorInfo?.name ?? sector,
    sectorId: sector,
    estimatedHours,
    estimatedRevenue,
    motivation: motivationLabel,
  });
}
