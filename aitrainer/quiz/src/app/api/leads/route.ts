import { NextResponse } from "next/server";
import { db } from "@/db";
import { leads } from "@/db/schema";
import { ACTIVITY_MAP } from "@/lib/activities";
import { DAY_LABELS, WEEK_ORDER } from "@/lib/schedule";
import {
  insertAitrainerLead,
  isSupabaseConfigured,
  type AitrainerRow,
} from "@/lib/supabase-server";

export const dynamic = "force-static";
export const revalidate = 0;

const WHATSAPP_RE = /^\+?[0-9]{10,15}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const PHONE_LABEL: Record<string, string> = {
  iphone: "iPhone 12 o superior",
  samsung: "Samsung S21 o superior",
  pixel: "Google Pixel 6 o superior",
};

const DELIVERY_LABEL: Record<string, string> = {
  zoom: "Envío a oficina Zoom (cobro en destino, reembolsable en 1ª mensualidad)",
  presencial: "Retiro presencial en Caracas o Maracay",
  gratis: "Solicita envío sin costo (sin capacidad de pagar cobro en destino)",
};

/* ------------------------------ helpers ------------------------------ */

const num = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};
const int = (v: unknown): number | null => {
  const n = num(v);
  return n === null ? null : Math.round(n);
};
const txt = (v: unknown, max = 500): string | null => {
  const s = String(v ?? "").trim().slice(0, max);
  return s.length > 0 ? s : null;
};
const bool = (v: unknown): boolean | null => {
  if (typeof v === "boolean") return v;
  if (v === "si" || v === "true" || v === 1) return true;
  if (v === "no" || v === "false" || v === 0) return false;
  return null;
};
const parseJson = <T,>(v: unknown, fallback: T): T => {
  if (Array.isArray(v) || (v && typeof v === "object")) return v as T;
  if (typeof v !== "string") return fallback;
  try {
    return JSON.parse(v) as T;
  } catch {
    return fallback;
  }
};

/* -------------------------------- POST -------------------------------- */

export async function POST(request: Request) {
  try {
    const body = await request.json();

    // --- Validación de contacto ---
    const name = String(body?.name ?? "").trim();
    const whatsapp = String(body?.whatsapp ?? "")
      .replace(/[\s\-()]/g, "")
      .trim();
    const email = String(body?.email ?? "")
      .trim()
      .toLowerCase();

    if (name.length < 2) {
      return NextResponse.json({ ok: false, error: "Nombre inválido" }, { status: 400 });
    }
    if (!WHATSAPP_RE.test(whatsapp)) {
      return NextResponse.json(
        { ok: false, error: "Número de WhatsApp inválido" },
        { status: 400 },
      );
    }
    if (!EMAIL_RE.test(email) || email.length > 200) {
      return NextResponse.json(
        { ok: false, error: "Correo electrónico inválido" },
        { status: 400 },
      );
    }

    // --- Normalización de respuestas ---
    const phoneChoice = txt(body.phoneChoice, 40);
    const delivery = txt(body.delivery, 40);
    const days = parseJson<number[]>(body.workDays, []).filter(
      (d): d is number => Number.isInteger(d) && d >= 0 && d <= 6,
    );
    const activityIds = parseJson<number[]>(body.activities, []).filter(
      (a): a is number => Number.isInteger(a),
    );
    const plan = parseJson<unknown>(body.schedule, null);

    const dailyHours = num(body.dailyHours);
    const monthlyHours = int(body.monthlyHours);
    const rate = num(body.rate);
    const salary = num(body.salary);
    const score = int(body.score);

    const diasTexto = WEEK_ORDER.filter((d) => days.includes(d))
      .map((d) => DAY_LABELS[d]?.short ?? String(d))
      .join(", ");

    const actividades = activityIds.map((id) => ({
      id,
      nombre: ACTIVITY_MAP[id]?.name ?? `Actividad #${id}`,
    }));

    const confirmVenezuela = bool(body.confirmVenezuela) ?? true;
    const confirmFiber = bool(body.confirmFiber) ?? bool(body.fiber) ?? true;
    const confirmHeadmount = bool(body.confirmHeadmount) ?? bool(body.headmountCommitment) ?? true;
    const confirmQuality = bool(body.confirmQuality) ?? true;
    const confirmNoFaces = bool(body.confirmNoFaces) ?? true;
    const confirmHours = bool(body.confirmHours) ?? true;

    // --- Fila para Supabase (public."formulario-aitrainer") ---
    const row: AitrainerRow = {
      nombre: name,
      whatsapp,
      dispositivo: phoneChoice ? (PHONE_LABEL[phoneChoice] ?? phoneChoice) : null,
      disponibilidad_100h:
        monthlyHours === null
          ? null
          : monthlyHours >= 100
            ? `Sí · ${monthlyHours} h/mes proyectadas`
            : `No · ${monthlyHours} h/mes proyectadas (bajo el mínimo de 100 h)`,
      confirmo_venezuela: confirmVenezuela,
      confirmo_fibra: confirmFiber,
      confirmo_calidad: confirmQuality,
      confirmo_sin_caras: confirmNoFaces,
      confirmo_headmount: confirmHeadmount,
      fit_score: score,

      email,
      entrega_headmount: delivery,
      horas_dia: dailyHours,
      dias_semana: diasTexto || null,
      dias_por_semana: days.length || null,
      horas_mes: monthlyHours,
      tarifa_hora: rate,
      salario_estimado: salary,
      duracion_clip_min: int(body.avgDuration),
      actividades,
      plan_semanal: plan,
      confirmo_compromiso_horas: confirmHours,
      respuestas_quiz: {
        telefono: phoneChoice,
        telefono_label: phoneChoice ? PHONE_LABEL[phoneChoice] : null,
        reside_venezuela: confirmVenezuela,
        fibra_optica: confirmFiber,
        disponible_con_headmount: confirmHeadmount,
        entrega_headmount: delivery,
        entrega_headmount_label: delivery ? DELIVERY_LABEL[delivery] : null,
        acepta_3_a_5h_diarias: bool(body.confirmDailyLoad) ?? true,
        horas_dia: dailyHours,
        dias: days,
        dias_texto: diasTexto,
        actividad_ids: activityIds,
        horas_mes: monthlyHours,
        tarifa_hora: rate,
        salario_estimado: salary,
        confirma_compromiso_horas: confirmHours,
        acepta_solo_minutos_aprobados: confirmQuality,
        acepta_cero_rostros: confirmNoFaces,
        fit_score: score,
        user_agent: request.headers.get("user-agent"),
        enviado_en: new Date().toISOString(),
      },
      origen: "quiz-aitrainer",
    };

    // 1) Supabase: fuente principal (nunca lanza)
    const sb = await insertAitrainerLead(row);
    if (!sb.ok && !sb.skipped) {
      console.error("[leads] Supabase insert falló:", sb.error);
    } else if (!sb.ok && sb.skipped) {
      console.warn("[leads] Supabase omitido:", sb.reason);
    }

    // 2) Espejo local (panel /admin + respaldo)
    let localId: number | null = null;
    if (!db) {
      console.warn("[leads] DATABASE_URL no configurada; saltando espejo local.");
    } else {
      try {
        const [inserted] = await db
        .insert(leads)
        .values({
          name,
          whatsapp,
          email,
          phoneChoice,
          country: txt(body.country, 20) ?? "venezuela",
          fiber: confirmFiber ? "si" : "no",
          headmountCommitment: confirmHeadmount ? "si" : "no",
          delivery,
          dailyHours: dailyHours === null ? null : Math.round(dailyHours),
          workDays: JSON.stringify(days),
          avgDuration: int(body.avgDuration),
          activities: JSON.stringify(activityIds),
          monthlyHours,
          rate: String(rate ?? 0),
          salary: String(salary ?? 0),
          score,
          schedule: plan ? JSON.stringify(plan).slice(0, 50000) : null,
          confirmQuality,
          confirmNoFaces,
          confirmHours,
          supabaseId: sb.ok ? sb.id : null,
          status: sb.ok || sb.skipped ? "nuevo" : "sync_error",
        })
        .returning({ id: leads.id });
      localId = inserted?.id ?? null;
      } catch (err) {
        console.error("[leads] Insert local falló:", err);
      }
    }

    if (!sb.ok && localId === null) {
      return NextResponse.json(
        { ok: false, error: "No pudimos guardar tu preselección. Intenta de nuevo." },
        { status: 500 },
      );
    }

    return NextResponse.json({
      ok: true,
      id: localId,
      supabaseId: sb.ok ? sb.id : null,
      synced: sb.ok,
      supabaseConfigured: isSupabaseConfigured(),
    });
  } catch (error) {
    console.error("Error guardando lead:", error);
    return NextResponse.json({ ok: false, error: "Error interno" }, { status: 500 });
  }
}
