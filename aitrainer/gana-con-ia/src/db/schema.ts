import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const leads = pgTable("leads", {
  id: serial("id").primaryKey(),
  ownerName: text("owner_name").notNull(),
  email: text("email").notNull(),
  businessName: text("business_name").notNull(),
  rif: text("rif").notNull(),
  address: text("address").notNull(),
  motivation: text("motivation").notNull(),
  situation: text("situation").notNull(),
  sector: text("sector").notNull(),
  activities: text("activities").array().notNull(),
  workerCount: integer("worker_count").notNull(),
  hoursPerWorker: integer("hours_per_worker").notNull(),
  estimatedHours: integer("estimated_hours").notNull(),
  estimatedRevenue: integer("estimated_revenue").notNull(),
  hasVolume: boolean("has_volume").notNull(),
  guaranteesVoluntary: boolean("guarantees_voluntary").notNull(),
  guaranteesAuthenticity: boolean("guarantees_authenticity").notNull(),
  fitScore: integer("fit_score").notNull(),
  qualified: boolean("qualified").notNull(),
  status: text("status").notNull(),
  failReason: text("fail_reason"),
  callDay: text("call_day"),
  callWindow: text("call_window"),
  phone: text("phone"),
  referrer: text("referrer"),
  idNumber: text("id_number"),
  pago: jsonb("pago").$type<Record<string, unknown>>().notNull().default({}),
  answers: jsonb("answers").$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});
