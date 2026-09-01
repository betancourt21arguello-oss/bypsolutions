import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const leads = pgTable("leads", {
  id: serial("id").primaryKey(),
  ownerName: text("owner_name").notNull(),
  email: text("email").notNull(),
  businessName: text("business_name"),
  rif: text("rif"),
  businessAddress: text("business_address"),
  motivation: text("motivation"),
  situation: text("situation").notNull(),
  sector: text("sector").notNull(),
  activities: text("activities").array().notNull(),
  workers: integer("workers").notNull().default(1),
  hoursPerWorker: integer("hours_per_worker").notNull().default(0),
  totalHours: integer("total_hours").notNull().default(0),
  estimatedMonthlyUsd: integer("estimated_monthly_usd").notNull().default(0),
  hasVolume: boolean("has_volume").notNull(),
  voluntaryCommitment: boolean("voluntary_commitment").notNull().default(false),
  guaranteesAuthenticity: boolean("guarantees_authenticity").notNull(),
  fitScore: integer("fit_score").notNull(),
  qualified: boolean("qualified").notNull(),
  status: text("status").notNull(),
  failReason: text("fail_reason"),
  callDay: text("call_day"),
  callWindow: text("call_window"),
  phone: text("phone"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});
