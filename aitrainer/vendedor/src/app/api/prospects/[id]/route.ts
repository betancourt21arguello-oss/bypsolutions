import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { prospectNotes, prospects } from "@/db/schema";
import { TARIFAS, ETAPAS } from "@/lib/comision";

export const dynamic = "force-static";
export const revalidate = 0;

async function recompute(id: number) {
  const [row] = await db.select().from(prospects).where(eq(prospects.id, id));
  if (!row) return null;
  const horas =
    row.tipo === "B2C"
      ? row.horasEstimadas
      : row.horasEstimadas * (row.empleados > 0 ? row.empleados : 1);
  const comision = horas * (row.tipo === "B2C" ? TARIFAS.B2C_POR_HORA : TARIFAS.B2B_POR_HORA);
  const [updated] = await db
    .update(prospects)
    .set({ comisionEstimada: comision.toFixed(2), updatedAt: new Date() })
    .where(eq(prospects.id, id))
    .returning();
  return updated;
}

export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id: rawId } = await ctx.params;
  const id = Number(rawId);
  if (!Number.isFinite(id)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  try {
    const body = await request.json();
    const patch: Record<string, unknown> = { updatedAt: new Date() };

    if (typeof body.etapa === "string" && (ETAPAS as readonly string[]).includes(body.etapa)) {
      patch.etapa = body.etapa;
    }
    if (typeof body.notas === "string") patch.notas = body.notas;
    if (body.horasEstimadas !== undefined) {
      patch.horasEstimadas = Math.max(0, Number(body.horasEstimadas) || 0);
    }
    if (body.empleados !== undefined) {
      patch.empleados = Math.max(0, Number(body.empleados) || 0);
    }
    if (body.tieneHardware !== undefined) patch.tieneHardware = Boolean(body.tieneHardware);

    await db.update(prospects).set(patch).where(eq(prospects.id, id));

    if (typeof body.nota === "string" && body.nota.trim()) {
      await db.insert(prospectNotes).values({ prospectId: id, cuerpo: body.nota.trim() });
    }

    const updated = await recompute(id);
    if (!updated) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
    return NextResponse.json({ prospect: updated });
  } catch {
    return NextResponse.json({ error: "No se pudo actualizar" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id: rawId } = await ctx.params;
  const id = Number(rawId);
  if (!Number.isFinite(id)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }
  await db.delete(prospectNotes).where(eq(prospectNotes.prospectId, id));
  await db.delete(prospects).where(eq(prospects.id, id));
  return NextResponse.json({ ok: true });
}
