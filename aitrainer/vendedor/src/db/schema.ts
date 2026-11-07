import {
  boolean,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

/**
 * Pipeline de prospección del vendedor de calle.
 * B2C = agente POV (persona que graba su rutina).
 * B2B = cliente comercial (empresa que cobra $2.50/hora aprobada por empleado).
 */
export const prospects = pgTable("prospects", {
  id: serial("id").primaryKey(),
  tipo: text("tipo").notNull().default("B2C"), // B2C | B2B
  nombre: text("nombre").notNull(),
  contacto: text("contacto").notNull().default(""),
  zona: text("zona").notNull().default(""),
  industria: text("industria").notNull().default(""),
  empleados: integer("empleados").notNull().default(0),
  horasEstimadas: integer("horas_estimadas").notNull().default(100),
  tieneHardware: boolean("tiene_hardware").notNull().default(false),
  etapa: text("etapa").notNull().default("PROSPECTO"), // PROSPECTO | CONTACTADO | CALIFICADO | FICHA ENVIADA | CERRADO | PERDIDO
  comisionEstimada: numeric("comision_estimada", { precision: 10, scale: 2 })
    .notNull()
    .default("0"),
  notas: text("notas").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** Bitácora de llamadas / visitas para no perder el hilo con nadie. */
export const prospectNotes = pgTable("prospect_notes", {
  id: serial("id").primaryKey(),
  prospectId: integer("prospect_id").notNull(),
  cuerpo: text("cuerpo").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** Examen de certificación interna del vendedor. */
export const quizAttempts = pgTable("quiz_attempts", {
  id: serial("id").primaryKey(),
  vendedor: text("vendedor").notNull(),
  aciertos: integer("aciertos").notNull().default(0),
  total: integer("total").notNull().default(0),
  aprobado: boolean("aprobado").notNull().default(false),
  respuestas: jsonb("respuestas").$type<Record<string, string>>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type Prospect = typeof prospects.$inferSelect;
export type NewProspect = typeof prospects.$inferInsert;
export type QuizAttempt = typeof quizAttempts.$inferSelect;
