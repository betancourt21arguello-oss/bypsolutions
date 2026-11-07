import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { quizAttempts } from "@/db/schema";
import { EXAMEN } from "@/lib/contenido";

export const dynamic = "force-static";
export const revalidate = 0;

export async function GET() {
  const rows = await db
    .select()
    .from(quizAttempts)
    .orderBy(desc(quizAttempts.createdAt))
    .limit(10);
  return NextResponse.json({
    intentos: rows.map((r) => ({
      id: r.id,
      vendedor: r.vendedor,
      aciertos: r.aciertos,
      total: r.total,
      aprobado: r.aprobado,
      createdAt: r.createdAt.toISOString(),
    })),
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const vendedor = String(body.vendedor ?? "").trim() || "Vendedor sin nombre";
    const respuestas = (body.respuestas ?? {}) as Record<string, string>;

    let aciertos = 0;
    for (const q of EXAMEN) {
      if (Number(respuestas[q.id]) === q.correcta) aciertos += 1;
    }
    const total = EXAMEN.length;
    const aprobado = aciertos >= Math.ceil(total * 0.83); // 10 de 12

    const [row] = await db
      .insert(quizAttempts)
      .values({ vendedor, aciertos, total, aprobado, respuestas })
      .returning();

    return NextResponse.json({
      intento: {
        id: row.id,
        aciertos,
        total,
        aprobado,
        vendedor,
      },
    });
  } catch {
    return NextResponse.json({ error: "No se pudo registrar el intento" }, { status: 500 });
  }
}
