import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

export const adminRolesTable = sqliteTable("admin_roles", {
  id: text("id").primaryKey(),
  name: text("name").unique().notNull(),
  description: text("description"),
  color: text("color").notNull().default("#6366f1"),
  permissions: text("permissions").notNull().default("{}"),
  isBuiltin: integer("is_builtin", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
  createdByAdminId: text("created_by_admin_id"),
});

export type AdminRole = typeof adminRolesTable.$inferSelect;
