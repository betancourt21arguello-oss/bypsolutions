import { NextResponse } from "next/server";
import { asc, desc, sql } from "drizzle-orm";
import { db } from "@/db";
import { prospectNotes, prospects, type NewProspect } from "@/db/schema";
import { TARIFAS } from "@/lib/comision";

export const dynamic = "force-static";
export const revalidate = 0;

const DEMO: NewProspect[] = [
  {
    tipo: "B2B",
    nombre: "Taller Ríos C.A.",
    contacto: "+58 412 555 1020",
    zona: "Barquisimeto · Av. Vargas",
    industria: "Servicio y mantenimiento automotriz",
    empleados: 8,
    horasEstimadas: 100,
    tieneHardware: true,
    etapa: "CALIFICADO",
    notas: "Dueño interesado. Pide cálculo con 8 mecánicos. Volver el martes con números.",
  },
  {
    tipo: "B2C",
    nombre: "María Fernanda Rojas",
    contacto: "+58 414 333 8890",
    zona: "Cabudare",
    industria: "",
    empleados: 0,
    horasEstimadas: 120,
    tieneHardware: true,
    etapa: "FICHA ENVIADA",
    notas: "iPhone 13 + fibra. Cocina para la familia, quiere apuntar a 160h.",
  },
  {
    tipo: "B2C",
    nombre: "José Gregorio Pérez",
    contacto: "+58 424 118 4412",
    zona: "Santa Rosa",
    industria: "",
    empleados: 0,
    horasEstimadas: 100,
    tieneHardware: false,
    etapa: "CONTACTADO",
    notas: "Tiene S22+ pero internet ADSL. Ayudarlo a verificar velocidad de subida.",
  },
  {
    tipo: "B2B",
    nombre: "Hotel Vista Bonita",
    contacto: "+58 412 900 7741",
    zona: "Centro",
    industria: "Hotelería y housekeeping",
    empleados: 14,
    horasEstimadas: 90,
    tieneHardware: true,
    etapa: "PROSPECTO",
    notas: "Ama de llaves pidió información. Falta hablar con el dueño.",
  },
];

function comisionDe(p: NewProspect) {
  const horas =
    p.tipo === "B2C"
      ? (p.horasEstimadas ?? 0)
      : (p.horasEstimadas ?? 0) * Math.max(1, p.empleados ?? 1);
  return (horas * (p.tipo === "B2C" ? TARIFAS.B2C_POR_HORA : TARIFAS.B2B_POR_HORA)).toFixed(2);
}

export async function GET() {
  const count = await db.select({ n: sql<number>`count(*)::int` }).from(prospects);
  if ((count[0]?.n ?? 0) === 0) {
    await db
      .insert(prospects)
      .values(DEMO.map((p) => ({ ...p, comisionEstimada: comisionDe(p) })));
  }

  const rows = await db.select().from(prospects).orderBy(desc(prospects.createdAt));
  const notas = await db
    .select()
    .from(prospectNotes)
    .orderBy(asc(prospectNotes.createdAt));

  const notasPorProspecto: Record<number, { id: number; cuerpo: string; createdAt: string }[]> = {};
  for (const n of notas) {
    notasPorProspecto[n.prospectId] = notasPorProspecto[n.prospectId] ?? [];
    notasPorProspecto[n.prospectId].push({
      id: n.id,
      cuerpo: n.cuerpo,
      createdAt: n.createdAt.toISOString(),
    });
  }

  return NextResponse.json({ prospects: rows, notas: notasPorProspecto });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const nombre = String(body.nombre ?? "").trim();
    if (!nombre) {
      return NextResponse.json({ error: "El nombre es obligatorio" }, { status: 400 });
    }

    const tipo = body.tipo === "B2B" ? "B2B" : "B2C";
    const horasEstimadas = Math.max(0, Number(body.horasEstimadas) || 0);
    const empleados = Math.max(0, Number(body.empleados) || 0);
    const horas =
      tipo === "B2C" ? horasEstimadas : horasEstimadas * (empleados > 0 ? empleados : 1);
    const comisionEstimada = (horas * (tipo === "B2C" ? TARIFAS.B2C_POR_HORA : TARIFAS.B2B_POR_HORA)).toFixed(2);

    const [row] = await db
      .insert(prospects)
      .values({
        tipo,
        nombre,
        contacto: String(body.contacto ?? "").trim(),
        zona: String(body.zona ?? "").trim(),
        industria: String(body.industria ?? "").trim(),
        empleados,
        horasEstimadas,
        tieneHardware: Boolean(body.tieneHardware),
        etapa: String(body.etapa ?? "PROSPECTO"),
        comisionEstimada,
        notas: String(body.notas ?? "").trim(),
      })
      .returning();

    return NextResponse.json({ prospect: row }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "No se pudo guardar el prospecto" }, { status: 500 });
  }
}
