import { pgTable, uuid, text, integer, timestamp } from "drizzle-orm/pg-core";

export const recruiters = pgTable("recruiters", {
  id: uuid("id").primaryKey(),
  fullName: text("full_name").notNull(),
  email: text("email").notNull(),
  teamCapacity: integer("team_capacity").notNull().default(20),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Recruiter = typeof recruiters.$inferSelect;
export type NewRecruiter = typeof recruiters.$inferInsert;
