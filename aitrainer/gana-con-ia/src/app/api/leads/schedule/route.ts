import { db } from "@/db";
import { leads } from "@/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

const DAYS = new Set(["lunes", "martes", "miercoles", "jueves", "viernes"]);
const WINDOWS = new Set(["manana", "tarde"]);

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Solicitud inválida" }, { status: 400 });
  }

  const payload = body as Record<string, unknown>;
  const id = Number(payload.id);
  const callDay = String(payload.callDay ?? "");
  const callWindow = String(payload.callWindow ?? "");
  const phone = String(payload.phone ?? "").trim().slice(0, 40);

  if (!Number.isInteger(id) || id <= 0) {
    return Response.json({ error: "Lead no encontrado" }, { status: 400 });
  }
  if (!DAYS.has(callDay)) {
    return Response.json({ error: "Seleccione un día de la semana" }, { status: 400 });
  }
  if (!WINDOWS.has(callWindow)) {
    return Response.json({ error: "Seleccione un horario" }, { status: 400 });
  }

  const [existing] = await db.select().from(leads).where(eq(leads.id, id));
  if (!existing) {
    return Response.json({ error: "Lead no encontrado" }, { status: 404 });
  }
  if (!existing.qualified) {
    return Response.json(
      { error: "Solo las empresas compatibles pueden reservar la llamada de integración" },
      { status: 403 },
    );
  }

  await db
    .update(leads)
    .set({ callDay, callWindow, phone: phone || null })
    .where(eq(leads.id, id));

  return Response.json({ ok: true });
}
