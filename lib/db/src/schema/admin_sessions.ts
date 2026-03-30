import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

export const adminSessionsTable = sqliteTable("admin_sessions", {
  id: text("id").primaryKey(),
  adminId: text("admin_id").notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
});

export type AdminSession = typeof adminSessionsTable.$inferSelect;
