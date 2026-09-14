import { db } from "@/db";
import { sql } from "drizzle-orm";

export const dynamic = "force-static";
export const revalidate = 0;

export async function GET() {
  if (!db) {
    return Response.json({ ok: false, error: "DATABASE_URL no configurada" }, { status: 503 });
  }
  try {
    await db.execute(sql`select 1`);
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}