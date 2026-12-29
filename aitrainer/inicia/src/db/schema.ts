import { boolean, integer, numeric, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Espejo local de los leads del quiz.
 * La fuente principal es Supabase (public."formulario-aitrainer");
 * esta tabla alimenta el panel /admin y sirve de respaldo si Supabase falla.
 */
export const leads = pgTable("leads", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  whatsapp: text("whatsapp").notNull(),
  email: text("email"),
  phoneChoice: text("phone_choice"),
  country: text("country"),
  fiber: text("fiber"),
  headmountCommitment: text("headmount_commitment"),
  delivery: text("delivery"),
  dailyHours: integer("daily_hours"),
  workDays: text("work_days"), // JSON array de días (0=Dom)
  avgDuration: integer("avg_duration"),
  activities: text("activities"), // JSON array de ids de actividad
  monthlyHours: integer("monthly_hours"),
  rate: numeric("rate", { precision: 10, scale: 2 }),
  salary: numeric("salary", { precision: 10, scale: 2 }),
  score: integer("score"),
  schedule: text("schedule"), // JSON del plan semanal
  confirmQuality: boolean("confirm_quality"),
  confirmNoFaces: boolean("confirm_no_faces"),
  confirmHours: boolean("confirm_hours"),
  supabaseId: text("supabase_id"), // uuid de la fila en formulario-aitrainer
  idNumber: text("id_number"),
  status: text("status").default("nuevo").notNull(), // nuevo | sync_error
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
