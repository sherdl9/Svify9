import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

export const adminLogTable = sqliteTable("admin_log", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  action: text("action").notNull(),
  targetUserId: text("target_user_id"),
  details: text("details"),
  ipAddress: text("ip_address"),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export type AdminLog = typeof adminLogTable.$inferSelect;
